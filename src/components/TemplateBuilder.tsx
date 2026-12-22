import { useEffect, useRef, useState, Fragment , type ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Download, ArrowLeft, Tag, Undo2, HelpCircle, RefreshCw, MousePointer2, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ExampleTable } from "@/components/ExcelFormatGuide";
import { toast } from "sonner";
import { TourHint } from "@/components/TourHint";
import {
  openTemplateSession, listParagraphs, replaceSelection, findOccurrences, removeField,
  cleanFieldName, buildFile, TemplateSession, BuilderParagraph, UnsafeDocumentError, edgesWithDrawings,
} from "@/lib/templateBuilder";
import { WordPageEdge } from "@/components/WordPageEdges";

interface Props {
  file?: File;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onComplete: (file: File) => void;
  /** Called after the user presses finish (not on close). */
  onFinish?: () => void;
  language: "he" | "en";
  tourOn?: boolean;
  onEndTour?: () => void;
}

interface Pending { pid: string; part: string; index: number; start: number; end: number; text: string; x: number; y: number }

const T = {
  he: {
    title: "סימון השדות במסמך",
    desc: "סמנו בעכבר טקסט שמשתנה בין מסמך למסמך (למשל שם), ותנו לו שם שדה.",
    fieldName: "שם השדה (למשל: שם פרטי)",
    replace: "הפוך לשדה",
    onlyHere: "רק כאן",
    all: (n: number) => `כל ${n} המופעים`,
    occurrencesHint: (n: number) => `מצאנו את הטקסט הזה מופיע ${n} פעמים במסמך. תרצו להגדיר את כולם באופן זהה?`,
    fields: "שדות שנוצרו",
    none: "עדיין לא נוצרו שדות",
    continue: "המשך להפקת מסמכים",
    needField: "כדי להמשיך, סמנו בעכבר לפחות פרט אחד במסמך ותנו לו שם.",
    download: "הורד את המסמך עם השדות",
    undo: "בטל אחרון",
    bad: "שם שדה לא תקין (עד 60 תווים, בלי < > { } & \" / \\)",
    oneLine: "יש לסמן טקסט בתוך שורה אחת",
    unsafe: "הקובץ נחסם: מבנה לא בטוח או לא נתמך",
    header: "כותרת עליונה", footer: "כותרת תחתונה",
    dateSuggest: "זה התאריך של היום? לחצו כאן כדי שימולא אוטומטית בכל הנפקה (תאריך נוכחי)",
  },
  en: {
    title: "Mark the fields in your document",
    desc: "Select text that changes between documents (e.g. a name) and give it a field name.",
    fieldName: "Field name (e.g. First name)",
    replace: "Make field",
    onlyHere: "Only here",
    all: (n: number) => `All ${n} occurrences`,
    occurrencesHint: (n: number) => `We found this text in ${n} places. Want to define them all the same way?`,
    fields: "Created fields",
    none: "No fields yet",
    continue: "Continue to generate",
    needField: "To continue, select at least one detail in the document and name it.",
    download: "Download the marked document",
    undo: "Undo last",
    bad: "Invalid field name (max 60 chars, no < > { } & \" / \\)",
    oneLine: "Select text within a single line",
    unsafe: "File blocked: unsafe or unsupported structure",
    header: "Header", footer: "Footer",
    dateSuggest: "Is this today's date? Click to fill it automatically on every export (תאריך נוכחי)",
  },
};

/** Side-panel tips. Add another entry here and it shows up in both languages' panels. */
const TIPS: { he: Tip[]; en: Tip[] } = {
  he: [
    { text: "שמות השדות יהיו הכותרות של העמודות בקובץ האקסל.", withExample: true },
    { text: 'סמנו תאריך וקראו לשדה "תאריך נוכחי" - היום ימולא לבד.' },
    { text: "התוכנה מייצרת לכם אקסל מותאם לשדות שבחרתם. תוכלו להוריד אותו בחלון הבא, באזור העלאת האקסל." },
    { text: "משתמשים באותו מסמך שוב ושוב? הורידו אותו עכשיו, אחרי סימון השדות - בפעם הבאה רק העלו אותו, השדות כבר יש בו." },
  ],
  en: [
    { text: "Field names become the column headers in your Excel file.", withExample: true },
    { text: 'Select a date and name it "תאריך נוכחי" - today fills in automatically.' },
    { text: "A personalized Excel is created for your fields. Download it in the next window, in the Excel upload area." },
    { text: "Using the same document again and again? Download it now, with the fields marked - next time just upload it, the fields are already there." },
  ],
};

interface Tip { text: string; withExample?: boolean }

const CURRENT_DATE = "תאריך נוכחי";
/** Walkthrough order on the sample letter: exact text to drag over and the suggested field name. */
const TOUR_STEPS = [
  { text: "ישראל ישראלי", field: "שם מלא", what: "השם המלא" },
  { text: "123456789", field: "תעודת זהות", what: "מספר תעודת הזהות" },
  { text: "95", field: "ציון", what: "הציון" },
  { text: "08/11/2026", field: CURRENT_DATE, what: "התאריך" },
];
const HE_MONTHS = "ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר";
const looksLikeDate = (s: string) =>
  /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(s) ||
  /\b\d{4}[./-]\d{1,2}[./-]\d{1,2}\b/.test(s) ||
  new RegExp(`(${HE_MONTHS})`).test(s) ||
  /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(s);

export function TemplateBuilder({ file, open, onOpenChange, onComplete, onFinish, language, tourOn, onEndTour }: Props) {
  const t = T[language];
  const [session, setSession] = useState<TemplateSession>();
  const [paras, setParas] = useState<BuilderParagraph[]>([]);
  const [pending, setPending] = useState<Pending>();
  const [name, setName] = useState("");
  const [fields, setFields] = useState<string[]>([]);
  const [tipIndex, setTipIndex] = useState(0);
  const history = useRef<ArrayBuffer[]>([]);
  const originals = useRef(new Map<string, string>());
  const fileRef = useRef<File>();
  const paperRef = useRef<HTMLDivElement>(null);

  const load = async (f: File) => {
    try {
      const s = await openTemplateSession(f);
      setSession(s);
      setParas(listParagraphs(s));
      const existing = [...new Set(listParagraphs(s).flatMap((p) => [...p.text.matchAll(/<<([^<>]+)>>/g)].map((m) => m[1])))];
      setFields(existing);
    } catch (e) {
      console.error(e);
      toast.error(e instanceof UnsafeDocumentError ? t.unsafe : t.unsafe);
      onOpenChange(false);
    }
  };

  useEffect(() => {
    if (open && file && fileRef.current !== file) {
      fileRef.current = file;
      history.current = [];
      originals.current = new Map();
      setPending(undefined);
      load(file);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, file]);

  const onMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const el = (n: Node | null) => (n instanceof Element ? n : n?.parentElement)?.closest("[data-pid]") as HTMLElement | null;
    const a = el(range.startContainer), b = el(range.endContainer);
    if (!a || a !== b) { toast.info(t.oneLine); return; }
    const pre = document.createRange();
    pre.selectNodeContents(a);
    pre.setEnd(range.startContainer, range.startOffset);
    let start = pre.toString().length;
    let text = range.toString();
    // Trim surrounding spaces from the selection
    const lead = text.length - text.trimStart().length;
    start += lead;
    text = text.trim();
    if (!text) return;
    const para = paras.find((p) => p.id === a.dataset.pid);
    if (!para || !paperRef.current) return;
    const rect = range.getBoundingClientRect();
    const box = paperRef.current.getBoundingClientRect();
    setPending({
      pid: para.id, part: para.part, index: para.index, start, end: start + text.length, text,
      x: rect.left - box.left + rect.width / 2, y: rect.bottom - box.top + paperRef.current.scrollTop + 6,
    });
    setName("");
    // Our own highlight shows the chosen words while the name box has focus.
    sel.removeAllRanges();
  };

  const snapshot = () => {
    if (!session) return;
    // Snapshot only parts edited before this action. Serializing every part
    // here would silently rewrite untouched headers before buildFile runs.
    const z = session.zip;
    const ser = new XMLSerializer();
    for (const part of session.dirty) z.file(part, ser.serializeToString(session.docs.get(part)!));
    history.current.push(z.generate({ type: "arraybuffer" }) as ArrayBuffer);
  };

  const apply = (all: boolean) => {
    if (!session || !pending) return;
    const clean = cleanFieldName(name);
    if (!clean) { toast.error(t.bad); return; }
    snapshot();
    const tag = `<<${clean}>>`;
    if (!originals.current.has(clean)) originals.current.set(clean, pending.text);
    replaceSelection(session, pending, tag, all);
    setParas(listParagraphs(session));
    setFields((f) => (f.includes(clean) ? f : [...f, clean]));
    setPending(undefined);
    window.getSelection()?.removeAllRanges();
  };

  const deleteField = (f: string) => {
    if (!session) return;
    snapshot();
    removeField(session, f, originals.current.get(f));
    originals.current.delete(f);
    setParas(listParagraphs(session));
    setFields((list) => list.filter((x) => x !== f));
  };

  const undo = async () => {
    const buf = history.current.pop();
    if (!buf || !session) return;
    const s = await openTemplateSession(new File([buf], session.fileName));
    setSession(s);
    const ps = listParagraphs(s);
    setParas(ps);
    setFields([...new Set(ps.flatMap((p) => [...p.text.matchAll(/<<([^<>]+)>>/g)].map((m) => m[1])))]);
  };

  const download = () => {
    if (!session) return;
    const f = buildFile(session);
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url; a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const finish = () => {
    if (!session) return;
    const f = buildFile(session);
    fileRef.current = f;
    onComplete(f);
    onOpenChange(false);
    onFinish?.();
  };

  // Closing keeps the work: the edited document replaces the uploaded file,
  // so reopening the editor continues from where the user stopped.
  const close = (o: boolean) => {
    if (o) return onOpenChange(true);
    setPending(undefined);
    if (session && history.current.length) {
      const f = buildFile(session);
      fileRef.current = f;
      onComplete(f);
    }
    onOpenChange(false);
  };

  const edges = session ? edgesWithDrawings(session) : { header: false, footer: false };
  // The course title stays after the name is marked, so the walkthrough keeps going.
  const isSample = paras.some((p) => p.text.includes("ישראל ישראלי") || p.text.includes("אישור השתתפות בקורס"));
  // Only the first sample field is demonstrated step by step. Everything after
  // that is an optional suggestion, never a required sequence.
  const step = tourOn && isSample && paras.some((p) => p.text.includes(TOUR_STEPS[0].text)) ? TOUR_STEPS[0] : undefined;
  const stepPara = step ? paras.find((p) => p.text.includes(step.text)) : undefined;
  const pendingSuggestion = pending ? TOUR_STEPS.find((st) => st.text === pending.text) : undefined;
  const occurrences = pending && session ? findOccurrences(session, pending.text).length : 0;

  // Rotate through the tips automatically; the arrows let the user flip manually.
  useEffect(() => {
    if (TIPS[language].length < 2) return;
    const id = setInterval(() => setTipIndex((i) => (i + 1) % TIPS[language].length), 7000);
    return () => clearInterval(id);
  }, [language]);
  const tip = TIPS[language][tipIndex % TIPS[language].length];

  const renderText = (text: string) =>
    text.split(/(<<[^<>]+>>)/g).map((chunk, i) =>
      /^<<[^<>]+>>$/.test(chunk) ? (
        <span key={i} className="rounded bg-accent px-1 font-semibold text-primary ring-1 ring-ring/40">{chunk}</span>
      ) : (
        <Fragment key={i}>{chunk}</Fragment>
      )
    );

  // Paragraph with optional marks: the pending selection, the tour's moving pointer, and one-time hint underlines.
  const renderPara = (p: BuilderParagraph) => {
    type Seg = { start: number; end: number; kind: "pending" | "ghost" | "hint" };
    const segs: Seg[] = [];
    if (pending && pending.pid === p.id) segs.push({ start: pending.start, end: pending.end, kind: "pending" });
    else if (!pending && (step || (tourOn && isSample && fields.length > 0))) {
      const suggestions = step ? [step] : TOUR_STEPS.slice(1);
      for (const st of suggestions) {
        const i = p.text.indexOf(st.text);
        if (i < 0) continue;
        if (st !== step) segs.push({ start: i, end: i + st.text.length, kind: "hint" });
        else if (p.id === stepPara?.id) segs.push({ start: i, end: i + st.text.length, kind: "ghost" });
      }
    }
    if (!segs.length) return renderText(p.text);
    segs.sort((a, b) => a.start - b.start);
    const out: ReactNode[] = [];
    let at = 0;
    segs.forEach((g, n) => {
      if (g.start < at) return;
      out.push(<Fragment key={`t${n}`}>{renderText(p.text.slice(at, g.start))}</Fragment>);
      const txt = p.text.slice(g.start, g.end);
      out.push(g.kind === "pending" ? (
        <mark key={n} className="rounded bg-ring/35 px-0.5 text-foreground ring-2 ring-ring">{txt}</mark>
      ) : g.kind === "hint" ? (
        <span key={n} className="tour-hint-underline relative">{txt}</span>
      ) : (
        <span key={n} data-tour="mark-text" className="tour-ghost relative">
          {txt}
          <span aria-hidden="true" className="tour-ghost-sweep pointer-events-none absolute inset-y-0 rounded bg-ring/35" />
          <MousePointer2 aria-hidden="true" className="tour-ghost-cursor pointer-events-none absolute top-1/2 h-4 w-4 fill-primary text-primary-foreground" />
        </span>
      ));
      at = g.end;
    });
    out.push(<Fragment key="end">{renderText(p.text.slice(at))}</Fragment>);
    return out;
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="max-w-6xl h-[94vh] flex flex-col gap-2"
        dir={language === "he" ? "rtl" : "ltr"}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          setPending(undefined);
          window.getSelection()?.removeAllRanges();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.desc}</DialogDescription>
        </DialogHeader>
        <div className="flex-1 min-h-0 grid md:grid-cols-[1fr_260px] gap-4">
          <div ref={paperRef} className="relative overflow-auto rounded-md bg-muted p-4" onMouseUp={onMouseUp}>
            <div data-tour="paper" className="mx-auto max-w-[800px] min-h-full bg-card shadow-sm px-10 py-12 text-foreground" dir="auto">
              {edges.header && file && <WordPageEdge file={file} edge="header" className="-mx-10 -mt-12 mb-4" />}
              {paras.map((p) =>
                p.text.trim() === "" ? (p.location === "body" ? <div key={p.id} className="h-3" /> : null) : (
                  <p
                    key={p.id}
                    data-pid={p.id}
                                        dir="auto"
                    className={`mb-2 leading-relaxed selection:bg-ring/30 ${p.bold ? "font-semibold" : ""} ${p.location !== "body" ? "text-sm text-muted-foreground" : ""}`}
                    style={{ textAlign: p.align, ...(p.size && p.location === "body" ? { fontSize: `${Math.round(Math.min(26, Math.max(16, (p.size * 2) / 3)))}px` } : {}) }}
                  >
                    {renderPara(p)}
                  </p>
                )
              )}
              {edges.footer && file && <WordPageEdge file={file} edge="footer" className="-mx-10 -mb-12 mt-4" />}
            </div>
            {pending && (
              <div
                data-tour="field-name"
                className="absolute z-10 w-72 -translate-x-1/2 rounded-md border bg-popover p-3 shadow-lg space-y-2"
                style={{ left: Math.min(Math.max(150, pending.x), (paperRef.current?.clientWidth ?? 600) - 150), top: pending.y }}
                onMouseUp={(e) => e.stopPropagation()}
              >
                <div className="text-xs text-muted-foreground truncate">“{pending.text}”</div>
                <Input
                  autoFocus
                  value={name}
                  maxLength={60}
                  placeholder={t.fieldName}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(false); } if (e.key === "Escape") setPending(undefined); }}
                />
                {looksLikeDate(pending.text) && name !== CURRENT_DATE && (
                  <button
                    type="button"
                    className="w-full rounded border border-ring/40 bg-accent p-2 text-start text-xs text-primary hover:bg-accent/70"
                    onClick={() => setName(CURRENT_DATE)}
                  >
                    {t.dateSuggest}
                  </button>
                )}
                {occurrences > 1 ? (
                  <div className="space-y-2">
                    <p className="text-xs leading-snug text-muted-foreground">{t.occurrencesHint(occurrences)}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" className="flex-1" onClick={() => apply(false)}>{t.onlyHere}</Button>
                      <Button size="sm" className="flex-1" onClick={() => apply(true)}>{t.all(occurrences)}</Button>
                    </div>
                  </div>
                ) : (
                  <Button size="sm" className="w-full" onClick={() => apply(false)}><Tag className="h-4 w-4" />{t.replace}</Button>
                )}
              </div>
            )}
          </div>
          <aside className="flex min-h-0 flex-col gap-2">
            <h4 className="shrink-0 font-semibold">{t.fields} ({fields.length})</h4>
            <div className="min-h-0 flex-1 overflow-auto space-y-1.5">
              <div className="space-y-1">
                {fields.length === 0 && <p className="text-sm text-muted-foreground">{t.none}</p>}
                {fields.map((f) => (
                  <div key={f} className="flex items-center gap-1 rounded border bg-accent px-2 py-1 text-sm text-primary">
                    <span className="flex-1 break-all">&lt;&lt;{f}&gt;&gt;</span>
                    <button type="button" onClick={() => deleteField(f)} aria-label={language === "he" ? `מחק את השדה ${f}` : `Delete field ${f}`} title={language === "he" ? "מחק שדה והחזר את הטקסט המקורי" : "Delete field and restore the original text"} className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex shrink-0 items-start gap-1 rounded border border-ring/40 bg-accent p-1.5 text-xs text-primary">
              <span key={tipIndex} className="tip-slide flex-1">💡 {tip.text}</span>
              {tip.withExample && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" aria-label={language === "he" ? "הצג דוגמה" : "Show example"} className="shrink-0 rounded-full hover:text-ring"><HelpCircle className="h-4 w-4" /></button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 space-y-2" dir={language === "he" ? "rtl" : "ltr"}>
                    <p className="text-xs font-medium">{language === "he" ? "במסמך הוורד:" : "In the Word document:"}</p>
                    <p className="rounded border bg-card p-2 text-sm">{language === "he" ? "ברכות " : "Greetings "}<span className="rounded bg-accent px-1 font-semibold text-primary">&lt;&lt;{(fields[0] ?? (language === "he" ? "שם מלא" : "Full name"))}&gt;&gt;</span></p>
                    <p className="text-xs font-medium">{language === "he" ? "בקובץ האקסל (כותרת העמודה):" : "In the Excel file (column header):"}</p>
                    <ExampleTable headers={[fields[0] ?? (language === "he" ? "שם מלא" : "Full name")]} rows={[[language === "he" ? "ישראל ישראלי" : "Jane Doe"], [language === "he" ? "דנה כהן" : "John Smith"]]} />
                  </PopoverContent>
                </Popover>
              )}
              {TIPS[language].length > 1 && (
                <button
                  type="button"
                  aria-label={language === "he" ? "טיפ הבא" : "Next tip"}
                  title={language === "he" ? "טיפ הבא" : "Next tip"}
                  onClick={() => setTipIndex((i) => (i + 1) % TIPS[language].length)}
                  className="shrink-0 rounded-full hover:text-ring"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex shrink-0 flex-col gap-1.5">
              <div className="flex flex-col gap-1.5">
                <Button variant="outline" size="sm" className="w-full" onClick={download} disabled={!fields.length}><Download className="h-4 w-4" />{t.download}</Button>
                <Button variant="ghost" size="sm" className="w-full" onClick={undo} disabled={!history.current.length}><Undo2 className="h-4 w-4" />{t.undo}</Button>
              </div>
              <Button data-tour="continue" size="lg" onClick={finish} disabled={!fields.length}>{t.continue}<ArrowLeft className={`h-4 w-4 ${language === "en" ? "rotate-180" : ""}`} /></Button>
              {!fields.length && <p className="text-center text-xs text-muted-foreground">{t.needField}</p>}
            </div>
          </aside>
        </div>
        {tourOn && onEndTour && paras.length > 0 && (
          <TourHint
            target={pending ? '[data-tour="field-name"]' : step ? '[data-tour="mark-text"]' : '[data-tour="paper"]'}
            pad={6}
            padX={step && !pending ? 26 : 6}
            title={pending
              ? step && pending.text === step.text
                ? `תנו לשדה את השם "${step.field}" ולחצו על הכפתור כדי לשמור`
                : pendingSuggestion
                  ? `אפשר לקרוא לשדה "${pendingSuggestion.field}" - או לבחור שם אחר`
                  : "תנו לשדה שם שמתאר את הפרט שסימנתם"
              : step
                ? 'סמנו בעכבר את "ישראל ישראלי"'
                : fields.length
                  ? "התבנית שלכם מוכנה!"
                  : "סמנו בעכבר פרט שמשתנה בין מסמך למסמך"}
            onClose={onEndTour}
          >
            {pending
              ? pendingSuggestion?.field === CURRENT_DATE
                ? <>זו הצעה בלבד. השם "תאריך נוכחי" ימלא את התאריך של היום בכל הנפקה.</>
                : pendingSuggestion && !(step && pending.text === step.text)
                  ? <>אין צורך לסמן את כל הפרטים - רק את אלה שאתם צריכים.</>
                  : undefined
              : step
                ? <>ככה מגדירים את הפרטים שתרצו לשנות כל טופס</>
                : fields.length
                  ? <>קיימים במסמך לדוגמא פרטים נוספים שניתן לסמן, אתם&nbsp;מוזמנים להמשיך להגדיר את התבנית שלכם!<br /><br /><br />כשאתם מוכנים, לחצו על "המשך להפקת מסמכים"</>
                  : <>גררו עליו (למשל שם) ותנו לו שם. לחיצה כפולה מסמנת מילה אחת.</>}
          </TourHint>
        )}
      </DialogContent>
    </Dialog>
  );
}
