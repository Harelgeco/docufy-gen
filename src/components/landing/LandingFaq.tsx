import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const faqs = [
  { q: "האם הקבצים או הנתונים שלי נשמרים אצלכם?", a: "לא. קובצי ה-Word וה-Excel מעובדים בתוך הדפדפן, במכשיר שלכם בלבד. הם לא נשלחים לשרת ולא נשמרים אצלנו. נשמרים רק האימייל שלכם ומספר המסמכים שהפקתם." },
  { q: "אילו קבצים צריך להכין?", a: "מסמך Word (‎.docx) וקובץ Excel עם הנתונים. בקובץ ה-Excel שורת הכותרות מגדירה את שמות העמודות, וכל שורה מתחתיה היא רשומה." },
  { q: "איך מסמנים שדות במסמך?", a: "מעלים את המסמך ולוחצים ״סמן שדות על המסמך״ - מסמנים בעכבר את הטקסט שמשתנה בין מסמך למסמך. אפשר גם לכתוב את שם השדה בין סוגריים משולשים, למשל <<שם מלא>>." },
  { q: "אפשר לבחור רק חלק מהרשומות?", a: "כן. אחרי העלאת הקבצים מופיעה רשימת השמות, ובוחרים רק את הרשומות שעבורן רוצים מסמכים." },
  { q: "אפשר למלא מסמך בלי Excel?", a: "כן. במצב הזנה ידנית מעלים רק מסמך Word, והמערכת מציגה טופס עם השדות שנמצאו בו." },
  { q: "באילו פורמטים מורידים את התוצאה?", a: "PDF או Word. אפשר לצפות בתצוגה מקדימה לפני ההורדה." },
];

export const LandingFaq = () => (
  <section id="faq" aria-labelledby="faq-title" className="scroll-mt-16 py-16 md:py-24">
    <div className="container mx-auto px-4 max-w-3xl">
      <h2 id="faq-title" className="text-2xl md:text-3xl font-bold text-center mb-8">שאלות נפוצות</h2>
      <Accordion type="single" collapsible className="rounded-xl border border-border bg-card px-5">
        {faqs.map((f, i) => (
          <AccordionItem key={f.q} value={`q${i}`} className={i === faqs.length - 1 ? "border-b-0" : ""}>
            <AccordionTrigger className="text-right text-base font-semibold min-h-11">{f.q}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground leading-relaxed">{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  </section>
);
