import { useNavigate } from "react-router-dom";
import { Monitor, Sparkles, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createSampleDocx } from "@/lib/sampleDocx";
import { setSharedWordFile } from "@/lib/wordFileStore";
import { TourHint } from "@/components/TourHint";

/** Phones can't comfortably mark fields: offer a pre-marked demo in manual mode and a link to open on a computer. */
export function MobileFieldsNotice({ tour, onEndTour }: { tour?: boolean; onEndTour?: () => void } = {}) {
  const navigate = useNavigate();
  const startDemo = () => {
    setSharedWordFile(createSampleDocx(true));
    navigate(tour ? "/manual?tour=1" : "/manual");
  };
  const share = async () => {
    const url = `${window.location.origin}/excel`;
    const text = "רגע-דוק - לפתוח מהמחשב כדי לסמן שדות במסמך Word";
    if (navigator.share) {
      try { await navigator.share({ title: "רגע-דוק", text, url }); } catch { /* cancelled */ }
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank");
    }
  };
  return (
    <div dir="rtl" className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-5 text-right">
      <div className="mb-2 flex items-center gap-2 font-semibold text-foreground">
        <Monitor className="h-5 w-5 text-primary" />
        סימון שדות במסמך מותאם למחשב
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        אבל אפשר להתנסות כבר עכשיו מהטלפון: נטען מסמך לדוגמה שהשדות בו כבר מוגדרים, ואתם רק ממלאים מה ייכנס בהם.
      </p>
      {tour && (
        <TourHint target='[data-tour="mobile-demo"]' title="מהטלפון מתחילים מהדגמה מוכנה" onClose={() => onEndTour?.()}>
          לחצו כאן - נטען מכתב לדוגמה שהשדות בו כבר מסומנים, ותראו איך ממלאים אותו.
        </TourHint>
      )}
      <Button data-tour="mobile-demo" className="w-full gap-2" onClick={startDemo}>
        <Sparkles className="h-4 w-4" />
        להדגמה עם שדות מוכנים
      </Button>
      <Button variant="ghost" size="sm" className="mt-2 w-full gap-2" onClick={share}>
        <Share2 className="h-4 w-4" />
        שלחו לעצמכם קישור לפתיחה במחשב
      </Button>
    </div>
  );
}
