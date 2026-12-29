import { useRef } from "react";
import { ChevronDown, CircleHelp, LogOut, Tag, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { getAccount } from "@/lib/account";
import { canUpgrade } from "@/lib/plans";
import { cn } from "@/lib/utils";
import type { Language } from "@/lib/translations";

const LABELS = {
  he: { menu: "תפריט משתמש", profile: "הפרופיל שלי", upgrade: "שדרגו ל-Pro", help: "עזרה", signOut: "התנתקות", failed: "ההתנתקות נכשלה, נסו שוב" },
  en: { menu: "User menu", profile: "My profile", upgrade: "Upgrade to Pro", help: "Help", signOut: "Sign out", failed: "Could not sign out, try again" },
};

export const displayName = (user: User): string =>
  user.user_metadata?.full_name || user.user_metadata?.name || user.email || "";

const itemClass = "min-h-11 cursor-pointer gap-3 px-3 text-base";

export const UserMenu = ({ user, language = "he" }: { user: User; language?: Language }) => {
  const t = LABELS[language];
  const name = displayName(user);
  const { data: account } = useQuery({ queryKey: ["account", user.id], queryFn: getAccount, staleTime: 60_000 });
  const goingToHelp = useRef(false);
  const signOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) toast.error(t.failed);
  };

  return (
    <DropdownMenu dir={language === "he" ? "rtl" : "ltr"} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="h-11 min-w-11 shrink-0 gap-2 px-3" aria-label={`${t.menu}: ${name}`}>
          <UserRound className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="hidden max-w-40 truncate md:inline" dir="auto">{name}</span>
          <ChevronDown className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        collisionPadding={12}
        className="w-64 max-w-[calc(100vw-1.5rem)]"
        onCloseAutoFocus={(event) => {
          // Returning focus to the button would stop the scroll to the FAQ.
          if (goingToHelp.current) event.preventDefault();
          goingToHelp.current = false;
        }}
      >
        <DropdownMenuLabel className="px-3 text-sm font-medium text-muted-foreground">
          <span dir="auto" className={cn("block truncate", language === "he" ? "text-right" : "text-left")}>{name}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className={itemClass}>
          <Link to="/profile"><UserRound className="h-4 w-4" aria-hidden="true" />{t.profile}</Link>
        </DropdownMenuItem>
        {canUpgrade(account) && (
          <DropdownMenuItem asChild className={itemClass}>
            <Link to="/pricing"><Tag className="h-4 w-4" aria-hidden="true" />{t.upgrade}</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild className={itemClass} onSelect={() => { goingToHelp.current = true; }}>
          <Link to="/#faq"><CircleHelp className="h-4 w-4" aria-hidden="true" />{t.help}</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className={itemClass} onSelect={() => void signOut()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />{t.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
