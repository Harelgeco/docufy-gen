import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/UserMenu";
import { useAuthUser } from "@/hooks/useAuthUser";
import { CONTACT_EMAIL, planMailto } from "@/lib/plans";

type Billing = "monthly" | "yearly";

const PRO: Record<Billing, { price: string; terms: string; name: string }> = {
  monthly: { price: "79 ₪", terms: "לחודש", name: "Pro חודשי" },
  yearly: { price: "790 ₪", terms: "לשנה", name: "Pro שנתי" },
};

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const Feature = ({ children }: { children: string }) => (
  <p className="mb-8 mt-5 flex items-start gap-2 text-base">
    <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
    <span>{children}</span>
  </p>
);

const Price = ({ price, terms }: { price: string; terms: string }) => (
  <p className="mt-3">
    <span className="block whitespace-nowrap text-4xl font-extrabold tracking-tight">{price}</span>
    <span className="mt-1 block text-base font-medium text-foreground">{terms}</span>
  </p>
);

/** The address stays visible for visitors whose device has no mail app. */
const ContactToPay = ({ plan, variant }: { plan: string; variant?: "outline" }) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      toast.success("הכתובת הועתקה");
    } catch {
      toast.error("ההעתקה לא הצליחה. אפשר לסמן את הכתובת ולהעתיק ידנית.");
    }
  };

  return (
    <div className="mt-auto">
      <Button asChild variant={variant} className="h-auto min-h-12 w-full whitespace-normal px-3 text-center text-base">
        <a href={planMailto(plan)}>צרו קשר לתשלום והטמעה</a>
      </Button>
      <div className="mt-2 flex items-center justify-center gap-1">
        <bdi className="select-all whitespace-nowrap text-sm text-muted-foreground md:max-lg:text-xs">{CONTACT_EMAIL}</bdi>
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={copy} aria-label="העתקת כתובת האימייל" title="העתקת כתובת האימייל">
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
};

const cardClass = "flex min-w-0 flex-col rounded-xl border border-border bg-card p-6";

const Pricing = () => {
  const user = useAuthUser();
  const [billing, setBilling] = useState<Billing>("monthly");
  const pro = PRO[billing];

  return (
    <div dir="rtl" className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <header className="border-b border-border">
        <div className="container mx-auto flex h-16 items-center justify-between gap-2 px-4">
          <Link to="/" className={`flex items-center gap-2 rounded-md text-lg font-bold ${focusRing}`}>
            <FileText className="h-6 w-6 text-primary" aria-hidden="true" />
            <span>רגע-דוק</span>
          </Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" className="h-11 px-3"><Link to="/pricing" aria-current="page">מחירים</Link></Button>
            {user && <UserMenu user={user} />}
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-5xl px-4 py-10 md:py-14">
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
          בחרו איך לשלם על המסמכים שלכם
        </h1>

        <section aria-label="מסלולים" className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          <article className={cardClass}>
            <h2 className="text-xl font-bold">חינם</h2>
            <Price price="0 ₪" terms="3 מסמכים בחודש" />
            <p className="mb-8 mt-5 text-base leading-7 text-muted-foreground">כדי לנסות על מסמך משלכם</p>
            <Button asChild variant="outline" className="mt-auto h-12 w-full text-base md:mb-[52px]">
              <Link to="/excel?tour=1">התחילו בחינם</Link>
            </Button>
          </article>

          <article className={cardClass}>
            <h2 className="text-xl font-bold">כרטיסיית 50 מסמכים</h2>
            <Price price="39 ₪" terms="בתשלום חד-פעמי" />
            <p className="mt-5 text-base leading-7 text-muted-foreground">לפרויקט חד-פעמי עם כמה מסמכים</p>
            <Feature>ללא תוקף</Feature>
            <ContactToPay plan="כרטיסיית 50 מסמכים" variant="outline" />
          </article>

          <article className={cardClass}>
            <h2 className="text-xl font-bold">Pro</h2>
            <fieldset className="mt-8 w-full max-w-[260px]">
              <legend className="sr-only">חודשי או שנתי</legend>
              <div dir="ltr" className="flex rounded-full bg-secondary p-1">
                {(["monthly", "yearly"] as Billing[]).map((b) => (
                  <label key={b} className="relative min-w-0 flex-1 cursor-pointer text-center">
                    {b === "yearly" && (
                      <span dir="rtl" className="absolute -top-7 right-0 whitespace-nowrap rounded px-2 py-1 text-[10px] font-medium leading-none bg-success text-success-foreground">
                        חודשיים מתנה
                      </span>
                    )}
                    <input
                      type="radio"
                      name="billing"
                      aria-label={b === "monthly" ? "חודשי" : "שנתי"}
                      aria-describedby={b === "yearly" ? "annual-promotion" : undefined}
                      className="peer sr-only"
                      checked={billing === b}
                      onChange={() => setBilling(b)}
                    />
                    <span className="block rounded-full px-4 py-1 text-sm font-medium text-foreground transition-colors peer-checked:bg-card peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 motion-reduce:transition-none">
                      {b === "monthly" ? "חודשי" : "שנתי"}
                    </span>
                  </label>
                ))}
              </div>
              <p id="annual-promotion" className="sr-only">חודשיים מתנה במנוי שנתי</p>
            </fieldset>
            <div aria-live="polite">
              <Price price={pro.price} terms={pro.terms} />
            </div>
            <p className="mt-5 text-base leading-7 text-muted-foreground">למשרדים שמפיקים מסמכים באופן קבוע</p>
            <Feature>הפקת מסמכים ללא הגבלה חודשית</Feature>
            <ContactToPay plan={pro.name} />
          </article>
        </section>

        <p className="mt-6 text-center text-base font-medium">
          בכל המסלולים: מילוי מאקסל או בהזנה ידנית, והורדה ב-Word או ב-PDF
        </p>
      </main>
    </div>
  );
};

export default Pricing;
