import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, CircleAlert, CircleCheck, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isPreviewHost } from "@/lib/previewHost";
import NotFound from "./NotFound";

type Billing = "monthly" | "yearly";
type Step = "summary" | "checking" | "approved" | "failed";
type Outcome = "approved" | "failed";
interface Choice { name: string; amount: string; renewal: string }

const PRO: Record<Billing, { price: string; terms: string; name: string }> = {
  monthly: { price: "79 ₪", terms: "לחודש, מתחדש מדי חודש", name: "Pro חודשי" },
  yearly: { price: "790 ₪ לשנה", terms: "חיוב אחד עכשיו, מתחדש מדי שנה", name: "Pro שנתי" },
};

const nextRenewal = (billing: Billing) => {
  const d = new Date();
  if (billing === "monthly") d.setMonth(d.getMonth() + 1);
  else d.setFullYear(d.getFullYear() + 1);
  return d.toLocaleDateString("he-IL");
};

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const Features = ({ items }: { items: string[] }) => (
  <ul className="mb-8 mt-5 space-y-2 text-base">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2">
        <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const Price = ({ price, terms }: { price: string; terms: string }) => (
  <p className="mt-3">
    <span className="block whitespace-nowrap text-4xl font-extrabold tracking-tight">{price}</span>
    <span className="mt-1 block text-base font-medium text-foreground">{terms}</span>
  </p>
);

const cardClass = "flex min-w-0 flex-col rounded-xl border border-border bg-card p-6";

const Val = ({ children }: { children: string }) => (
  <mark className="rounded bg-accent px-1 font-semibold text-foreground">{children}</mark>
);

const Pricing = () => {
  const [billing, setBilling] = useState<Billing>("monthly");
  const [choice, setChoice] = useState<Choice | null>(null);
  const [step, setStep] = useState<Step>("summary");
  const [outcome, setOutcome] = useState<Outcome>("approved");
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (step !== "checking") return;
    const t = setTimeout(() => setStep(outcome), 1400);
    return () => clearTimeout(t);
  }, [step, outcome]);

  // Move keyboard focus to the new state so it is announced and never lost.
  useEffect(() => {
    if (choice && step !== "summary") panel.current?.focus();
  }, [step, choice]);

  if (!isPreviewHost(window.location.hostname)) return <NotFound />;

  const open = (c: Choice) => {
    setChoice(c);
    setStep("summary");
    setOutcome("approved");
  };
  const close = () => setChoice(null);
  const pro = PRO[billing];

  return (
    <div dir="rtl" className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <p className="bg-secondary px-4 py-2 text-center text-sm font-medium text-foreground">
        תצוגה מקדימה | המחירים לבדיקה בלבד
      </p>
      <header className="border-b border-border">
        <div className="container mx-auto flex h-16 items-center px-4">
          <Link to="/" className={`flex items-center gap-2 rounded-md text-lg font-bold ${focusRing}`}>
            <FileText className="h-6 w-6 text-primary" aria-hidden="true" />
            <span>רגע-דוק</span>
          </Link>
        </div>
      </header>

      <main className="container mx-auto max-w-5xl px-4 py-10 md:py-14">
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
          בחרו איך לשלם על המסמכים שלכם
        </h1>

        <section aria-label="דוגמה למה שמקבלים" className="mt-8 rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">משורה אחת באקסל לאישור זכויות מוכן</h2>
            <p className="rounded-full bg-secondary px-3 py-0.5 text-xs font-medium text-foreground">נתוני דוגמה</p>
          </div>
          <div className="mt-5 grid gap-5 md:grid-cols-2 md:items-stretch">
            <section aria-labelledby="excel-example-title" className="min-w-0 rounded-lg border border-border bg-background p-4">
              <h3 id="excel-example-title" className="mb-3 text-base font-bold">שורה אחת באקסל</h3>
              <dl className="grid grid-cols-2 overflow-hidden rounded-md border border-border text-right sm:grid-cols-3">
                {[
                  ["שם מלא", "דנה לוי"],
                  ["ת.ז.", "034512876"],
                  ["פרויקט", "נוף הים"],
                  ["יחידה", "14"],
                  ["קומה", "4"],
                  ["גוש", "6612"],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0 border-b border-l border-border p-3 last:border-b-0 sm:[&:nth-last-child(-n+2)]:border-b-0">
                    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                    <dd className="mt-1 break-words text-sm sm:text-base"><Val>{value}</Val></dd>
                  </div>
                ))}
              </dl>
            </section>
            <figure className="min-w-0 rounded-lg border border-border bg-background p-5 text-base leading-8 sm:p-6 sm:text-lg sm:leading-9">
              <figcaption className="mb-3 text-base font-bold">אישור הזכויות שהופק ממנה</figcaption>
              <p className="font-bold underline underline-offset-4">
                הנדון: אישור זכויות ליחידה מספר <Val>14</Val> בפרויקט "<Val>נוף הים</Val>", גוש <Val>6612</Val>
              </p>
              <p className="mt-3">
                ה"ה <Val>דנה לוי</Val>, ת.ז. <Val>034512876</Val>, רשום/ה בספרי החברה כבעל/ת זכאות לרישום זכויותיו/ה בדירה מס'{" "}
                <Val>14</Val> בקומה <Val>4</Val>.
              </p>
            </figure>
          </div>
        </section>

        <section aria-label="מסלולים" className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          <article className={cardClass}>
            <h2 className="text-xl font-bold">חינם</h2>
            <Price price="0 ₪" terms="3 מסמכים בחודש" />
            <p className="mb-8 mt-5 text-base leading-7 text-muted-foreground">כדי לנסות על מסמך משלכם</p>
            <Button asChild variant="outline" className="mt-auto h-12 w-full text-base">
              <Link to="/excel?tour=1">התחילו בחינם</Link>
            </Button>
          </article>

          <article className={cardClass}>
            <h2 className="text-xl font-bold">כרטיסיית 50 מסמכים</h2>
            <Price price="39 ₪" terms="בתשלום חד-פעמי" />
            <p className="mt-5 text-base leading-7 text-muted-foreground">לפרויקט חד-פעמי עם כמה מסמכים</p>
            <Features items={["ללא תוקף", "ללא חידוש אוטומטי"]} />
            <Button
              variant="outline"
              className="mt-auto h-12 w-full text-base"
              onClick={() =>
                open({ name: "כרטיסיית 50 מסמכים", amount: "39 ₪", renewal: "תשלום חד-פעמי. לא מתחדש ואין לו תוקף." })
              }
            >
              בחרו בכרטיסייה
            </Button>
          </article>

          <article className={cardClass}>
            <h2 className="text-xl font-bold">Pro</h2>
            <fieldset className="mt-3">
              <legend className="sr-only">תקופת חיוב</legend>
              <div className="inline-flex rounded-lg border border-border bg-muted p-1">
                {(["monthly", "yearly"] as Billing[]).map((b) => (
                  <label key={b} className="cursor-pointer">
                    <input
                      type="radio"
                      name="billing"
                      className="peer sr-only"
                      checked={billing === b}
                      onChange={() => setBilling(b)}
                    />
                    <span className="block rounded-md px-4 py-1.5 text-sm font-medium text-muted-foreground transition-colors peer-checked:bg-card peer-checked:text-foreground peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 motion-reduce:transition-none">
                      {b === "monthly" ? "חודשי" : "שנתי"}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div aria-live="polite">
              <Price price={pro.price} terms={pro.terms} />
            </div>
            <p className="mt-5 text-base leading-7 text-muted-foreground">למשרדים שמפיקים מסמכים באופן קבוע</p>
            <Features items={["הפקת מסמכים ללא הגבלה חודשית"]} />
            <Button
              className="mt-auto h-12 w-full text-base"
              onClick={() =>
                open({
                  name: pro.name,
                  amount: billing === "monthly" ? "79 ₪" : "790 ₪",
                  renewal:
                    billing === "monthly"
                      ? `מתחדש מדי חודש ב-79 ₪. החידוש הבא: ${nextRenewal(billing)}.`
                      : `מתחדש מדי שנה ב-790 ₪ בחיוב אחד. החידוש הבא: ${nextRenewal(billing)}.`,
                })
              }
            >
              בחרו Pro
            </Button>
          </article>
        </section>

        <p className="mt-6 text-center text-base font-medium">
          בכל המסלולים: מילוי מאקסל או בהזנה ידנית, והורדה ב-Word או ב-PDF
        </p>
        <p className="mt-3 text-sm text-muted-foreground">כל הפעולות במסך הזה הן להמחשה בלבד. לא מתבצע חיוב.</p>
      </main>

      <Dialog open={!!choice} onOpenChange={(o) => !o && close()}>
        <DialogContent dir="rtl" className="max-w-md">
          {choice && (
            <div
              key={step}
              ref={panel}
              tabIndex={-1}
              className="outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
            >
              <DialogHeader className="pr-8 text-right sm:text-right">
                <DialogTitle className="flex items-center gap-2 text-xl">
                  {step === "checking" && <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />}
                  {step === "approved" && <CircleCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />}
                  {step === "failed" && <CircleAlert className="h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />}
                  {step === "summary" && "סיכום הבחירה"}
                  {step === "checking" && "בודקים את התשלום"}
                  {step === "approved" && "התשלום אושר בהדמיה"}
                  {step === "failed" && "התשלום לא הושלם בהדמיה"}
                </DialogTitle>
                <DialogDescription className="text-right">הדמיה בלבד. לא נאספים פרטי כרטיס ולא מתבצע חיוב.</DialogDescription>
              </DialogHeader>

              <p role="status" aria-live="polite" className="sr-only">
                {step === "checking" && "בודקים את התשלום"}
                {step === "approved" && "התשלום אושר בהדמיה"}
                {step === "failed" && "התשלום לא הושלם בהדמיה"}
              </p>

              <dl className="mt-4 space-y-3 rounded-lg border border-border bg-muted/50 p-4 text-base">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">מסלול</dt>
                  <dd className="font-semibold">{choice.name}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">סכום מלא</dt>
                  <dd className="text-xl font-extrabold">{choice.amount}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">חידוש</dt>
                  <dd className="font-medium">{choice.renewal}</dd>
                </div>
              </dl>

              {step === "summary" && (
                <>
                  <fieldset className="mt-4">
                    <legend className="text-sm font-medium">איזו תוצאה להדגים?</legend>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                      {([["approved", "תשלום שאושר"], ["failed", "תשלום שלא הושלם"]] as [Outcome, string][]).map(([v, label]) => (
                        <label key={v} className="flex cursor-pointer items-center gap-2">
                          <input
                            type="radio"
                            name="outcome"
                            className={`h-4 w-4 accent-[hsl(var(--primary))] ${focusRing}`}
                            checked={outcome === v}
                            onChange={() => setOutcome(v)}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-start">
                    <Button className="h-11 text-base" onClick={() => setStep("checking")}>הדמיית תשלום</Button>
                    <Button variant="outline" className="h-11 text-base" onClick={close}>ביטול</Button>
                  </div>
                </>
              )}

              {step === "approved" && (
                <Button className="mt-6 h-11 w-full text-base" onClick={close}>חזרה לתמחור</Button>
              )}

              {step === "failed" && (
                <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                  <Button
                    className="h-11 text-base"
                    onClick={() => {
                      setOutcome("approved");
                      setStep("checking");
                    }}
                  >
                    נסו שוב
                  </Button>
                  <Button variant="outline" className="h-11 text-base" onClick={close}>חזרה לתמחור</Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Pricing;
