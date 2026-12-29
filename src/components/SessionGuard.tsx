import { useCallback, useEffect, useRef, useState } from "react";
import { AuthDialog, type AuthMode } from "@/components/AuthDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { getAccount } from "@/lib/account";
import { recoveryId, recoveryUrl, saveIssueDraft } from "@/lib/issueRecovery";
import { isIssuing, listenSessionEnded, openWork, type EndReason } from "@/lib/sessionEvents";

const NOTICE_KEY = "session-ended-notice";
const CHECK_EVERY_MS = 60_000;

const storedNotice = (): EndReason | null => {
  const value = localStorage.getItem(NOTICE_KEY);
  return value === "replaced" || value === "ended" ? value : null;
};

/** Keeps one active sign-in per user. The server decides; this only reacts and keeps open work. */
export const SessionGuard = () => {
  const [notice, setNotice] = useState<EndReason | null>(storedNotice);
  const [authOpen, setAuthOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("login");
  const [returnTo, setReturnTo] = useState<string>();
  const [workSaved, setWorkSaved] = useState(false);
  const ending = useRef(false);

  const end = useCallback(async (reason: EndReason) => {
    if (ending.current) return;
    ending.current = true;
    try {
      const work = openWork();
      if (work) {
        // Survives a full-page Google sign-in; without a format nothing downloads by itself.
        try {
          const url = recoveryUrl(await saveIssueDraft(work, undefined, recoveryId() ?? undefined));
          window.history.replaceState(window.history.state, "", url);
          setReturnTo(url);
          setWorkSaved(true);
        } catch (error) {
          console.warn("could not store a copy of the open work", error);
        }
      }
      localStorage.setItem(NOTICE_KEY, reason);
      await supabase.auth.signOut({ scope: "local" });
      setNotice(reason);
    } finally {
      ending.current = false;
    }
  }, []);

  useEffect(() => {
    let checking = false;
    const check = async () => {
      if (checking || document.visibilityState !== "visible" || isIssuing()) return;
      checking = true;
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) return;
        const { status } = await getAccount();
        if (status === "active" || isIssuing()) return;
        // A new sign-in may have replaced this session while the answer was on its way.
        const now = await supabase.auth.getSession();
        if (now.data.session?.access_token === data.session.access_token) await end(status);
      } catch {
        // Offline or a brief outage: keep the user signed in; issuing is still checked on the server.
      } finally {
        checking = false;
      }
    };
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) return;
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        localStorage.removeItem(NOTICE_KEY);
        setNotice(null);
        setTimeout(check, 0);
      }
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key === NOTICE_KEY) setNotice(storedNotice());
    };
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    const stopListening = listenSessionEnded(end);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("storage", onStorage);
    return () => {
      data.subscription.unsubscribe();
      window.clearInterval(timer);
      stopListening();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("storage", onStorage);
    };
  }, [end]);

  const dismiss = () => {
    localStorage.removeItem(NOTICE_KEY);
    setNotice(null);
  };

  return (
    <>
      <Dialog open={notice !== null && !authOpen} onOpenChange={(open) => { if (!open) dismiss(); }}>
        <DialogContent dir="rtl" className="max-w-[calc(100vw-2rem)] rounded-lg sm:max-w-md">
          <DialogHeader className="pr-8 text-right sm:text-right">
            <DialogTitle className="text-xl leading-snug">
              {notice === "replaced" ? "התנתקתם כי נכנסתם לחשבון ממקום אחר" : "החיבור לחשבון הסתיים"}
            </DialogTitle>
            <DialogDescription className="text-base">
              {workSaved ? "העבודה שלכם נשארה כאן. התחברו כדי להמשיך." : "התחברו כדי להמשיך."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-start">
            <Button className="h-11 w-full sm:w-auto sm:px-8" onClick={() => { setMode("login"); setAuthOpen(true); }}>התחברות</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AuthDialog
        open={authOpen}
        mode={mode}
        onModeChange={setMode}
        onOpenChange={setAuthOpen}
        onAuthComplete={() => { setAuthOpen(false); dismiss(); }}
        returnTo={returnTo}
      />
    </>
  );
};
