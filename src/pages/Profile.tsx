import { useState } from "react";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { AuthDialog, type AuthMode } from "@/components/AuthDialog";
import { UserMenu } from "@/components/UserMenu";
import { Button } from "@/components/ui/button";
import { useAuthUser } from "@/hooks/useAuthUser";
import { getAccount } from "@/lib/account";

const TIERS: Record<string, string> = { free: "חינם", pro: "Pro", enterprise: "Enterprise" };

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1 py-5 sm:flex-row sm:items-baseline sm:gap-6">
    <dt className="shrink-0 text-muted-foreground sm:w-40">{label}</dt>
    <dd className="min-w-0 break-words text-lg font-semibold">{children}</dd>
  </div>
);

const Profile = () => {
  const user = useAuthUser();
  const [authOpen, setAuthOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("login");
  const { data, isError, refetch } = useQuery({
    queryKey: ["account", user?.id],
    queryFn: getAccount,
    enabled: !!user,
    refetchOnMount: "always",
  });
  const account = data?.status === "active" ? data : undefined;
  const remaining = account && account.monthlyLimit !== null
    ? Math.max(0, account.monthlyLimit - (account.used ?? 0))
    : null;

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto flex h-16 items-center justify-between gap-2 px-4">
          <Link to="/" className="inline-flex items-center gap-2 text-lg font-bold">
            <FileText className="h-6 w-6 text-primary" aria-hidden="true" /> רגע-דוק
          </Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" className="h-11 px-3"><Link to="/pricing">מחירים</Link></Button>
            {user && <UserMenu user={user} />}
          </div>
        </div>
      </header>
      <main className="container mx-auto max-w-2xl px-4 py-12">
        <h1 className="mb-8 text-3xl font-bold">הפרופיל שלי</h1>
        {user === null ? (
          <div>
            <p className="mb-5 text-muted-foreground">התחברו כדי לראות את פרטי החשבון.</p>
            <Button className="h-11 px-8" onClick={() => setAuthOpen(true)}>התחברות</Button>
          </div>
        ) : isError ? (
          <div role="alert">
            <p className="mb-5">לא הצלחנו לטעון את פרטי החשבון.</p>
            <Button variant="outline" className="h-11" onClick={() => refetch()}>נסו שוב</Button>
          </div>
        ) : !user || !account ? (
          <p role="status" className="text-muted-foreground">טוענים את פרטי החשבון…</p>
        ) : (
          <>
            <dl className="divide-y divide-border rounded-xl border border-border bg-card px-6">
              <Row label="אימייל"><bdi>{user.email}</bdi></Row>
              <Row label="מסלול נוכחי">{TIERS[account.tier ?? ""] ?? account.tier}</Row>
              <Row label="מסמכים שנשארו">
                {remaining === null ? "ללא הגבלה" : `${remaining} מתוך ${account.monthlyLimit} החודש`}
              </Row>
            </dl>
            <Button asChild className="mt-8 h-11 px-8"><Link to="/manual">להפקת מסמך</Link></Button>
          </>
        )}
      </main>
      <AuthDialog open={authOpen} mode={mode} onOpenChange={setAuthOpen} onModeChange={setMode} />
    </div>
  );
};

export default Profile;
