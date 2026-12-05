import { useNavigate } from "react-router-dom";
import { Monitor, Sparkles, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createSampleDocx } from "@/lib/sampleDocx";
import { setSharedWordFile } from "@/lib/wordFileStore";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Phones can't comfortably mark fields: offer a pre-marked demo in manual mode and a link to open on a computer. */
export function MobileFieldsNotice({ tour, onEndTour }: { tour?: boolean; onEndTour?: () => void } = {}) {
  const navigate = useNavigate();
  const startDemo = () => {
    setSharedWordFile(createSampleDocx(true));
    navigate(tour ? "/manual?tour=1" : "/manual");
  };
  const share = async () => {
    const url = `${window.location.origin}/excel`;
    const text = "רגע-דוק — לפתוח מהמחשב כדי לסמן שדות במסמך Word";
    if (navigator.share) {
      try { await navigator.share({ title: "רגע-דוק", text, url }); } catch { /* cancelled */ }
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank");
    }
  };
  const [open, setOpen] = useState(true);
  const close = (next: boolean) => { setOpen(next); if (!next) onEndTour?.(); };
  return (
    <>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent dir="rtl" className="w-[calc(100vw-2rem)] max-w-sm rounded-2xl text-right">
          <DialogHeader className="text-right sm:text-right">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <Monitor className="h-6 w-6 text-primary" />
            </div>
            <DialogTitle className="text-center text-lg">נכנסתם מהטלפון</DialogTitle>
            <DialogDescription className="text-center leading-relaxed">
              סימון שדות במסמך Word משלכם מתאים למחשב — בטלפון קשה לסמן מילים בדיוק.
              <br />
              <strong className="text-foreground">אבל אפשר להתנסות כבר עכשיו:</strong> נטען מכתב לדוגמה שהשדות בו כבר מוגדרים, ואתם רק ממלאים מה ייכנס בהם ומורידים את המסמך.
            </DialogDescription>
          </DialogHeader>
          <Button size="lg" className="w-full gap-2" onClick={startDemo}>
            <Sparkles className="h-4 w-4" />
            להדגמה עם שדות מוכנים
          </Button>
          <Button variant="outline" className="w-full gap-2" onClick={share}>
            <Share2 className="h-4 w-4" />
            שלחו לעצמכם קישור לפתיחה במחשב
          </Button>
        </DialogContent>
      </Dialog>
      {!open && (
        <div dir="rtl" className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
          <span className="flex items-center gap-2 text-muted-foreground"><Monitor className="h-4 w-4 text-primary" />בטלפון — נסו את ההדגמה המוכנה</span>
          <Button size="sm" onClick={() => setOpen(true)}>פתיחה</Button>
        </div>
      )}
    </>
  );
}
