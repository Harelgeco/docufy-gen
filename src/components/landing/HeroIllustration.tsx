import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FileText } from "lucide-react";

type Rec = Record<"date" | "apt" | "project" | "block" | "company" | "name" | "id" | "floor", string>;

const labels: Rec = {
  date: "תאריך", apt: "מס דירה", project: "פרויקט", block: "גוש",
  company: "שם חברה", name: "שם מלא רוכש", id: "ת.ז רוכש", floor: "קומה",
};

// Made-up sample data only.
const records: Rec[] = [
  { date: "12/03/2026", apt: "14", project: "נוף הים", block: "6612", company: "אופק נדל״ן", name: "דנה לוי", id: "034512876", floor: "4" },
  { date: "14/03/2026", apt: "8", project: "גני העיר", block: "7120", company: "אופק נדל״ן", name: "ישראל ישראלי", id: "025987431", floor: "2" },
  { date: "20/03/2026", apt: "22", project: "פסגת השרון", block: "6489", company: "אופק נדל״ן", name: "מיכל אברהם", id: "031447295", floor: "7" },
];

/** Word-like page whose fields all switch together: template, then each record. */
export const HeroIllustration = () => {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0); // 0 = template
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduce || paused) return;
    const t = setInterval(() => setStep((s) => (s + 1) % (records.length + 1)), 2600);
    return () => clearInterval(t);
  }, [reduce, paused]);

  const rec = step === 0 ? null : records[step - 1];

  const F = ({ k }: { k: keyof Rec }) => (
    <span className={`rounded px-1 font-semibold ${rec ? "bg-accent/40 text-foreground" : "bg-accent text-primary"}`}>
      {rec ? rec[k] : `<<${labels[k]}>>`}
    </span>
  );

  const tabs = ["תבנית", ...records.map((r) => r.name)];

  return (
    <figure
      className="rounded-xl border border-border bg-muted/60 shadow-lg overflow-hidden"
      aria-label="המחשה: מסמך Word שהשדות בו מתמלאים לכל רשומה"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="flex items-center gap-2 bg-primary px-3 py-2 text-xs text-primary-foreground">
        <FileText className="w-4 h-4" aria-hidden="true" />
        <span>אישור_זכויות.docx</span>
        <span className="mr-auto rounded-full bg-primary-foreground/15 px-2 py-0.5">המחשה</span>
      </div>
      <div className="flex flex-wrap gap-1.5 px-3 pt-3" role="tablist" aria-label="בחירת רשומה">
        {tabs.map((t, i) => (
          <button
            key={t}
            role="tab"
            aria-selected={step === i}
            onClick={() => { setStep(i); setPaused(true); }}
            className={`min-h-9 rounded-full px-3 text-xs transition-colors ${step === i ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground border border-border hover:text-foreground"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="p-3 sm:p-4">
        <div className="mx-auto rounded-sm bg-card px-5 py-6 sm:px-7 sm:py-7 shadow-md text-[11px] sm:text-[13px] leading-7 text-foreground min-h-[300px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduce ? undefined : { opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.3, ease: "easeInOut" }}
            >
              <p className="font-bold text-left">תאריך <F k="date" /></p>
              <p className="font-bold mt-2">לכל מאן דבעי</p>
              <p className="mt-2">א.נ.,</p>
              <p className="mt-3 text-center font-bold underline underline-offset-4">
                הנדון: אישור זכויות ליחידה מספר <F k="apt" /> בפרויקט "<F k="project" />", גוש <F k="block" />
              </p>
              <p className="mt-3">חברת <F k="company" /> (להלן: "<b>החברה</b>"), מאשרת כדלקמן:</p>
              <p className="mt-1">
                1. ה"ה <F k="name" />, ת.ז. <F k="id" />, רשום/ה בספרי החברה כבעל/ת זכאות לרישום זכויותיו/ה בדירה מס' <F k="apt" /> בקומה <F k="floor" />.
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <figcaption className="sr-only">דוגמה עם נתונים מומצאים</figcaption>
    </figure>
  );
};
