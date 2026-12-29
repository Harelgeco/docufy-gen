import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useAuthUser } from "@/hooks/useAuthUser";
import { getAccount } from "@/lib/account";
import { canUpgrade } from "@/lib/plans";

interface UpgradeLinkProps {
  className?: string;
  label?: string;
  current?: boolean;
}

/** The upgrade entry is visible only to an active, signed-in free account. */
export const UpgradeLink = ({ className, label = "שדרג ל-Pro", current = false }: UpgradeLinkProps) => {
  const user = useAuthUser();
  const { data: account } = useQuery({
    queryKey: ["account", user?.id],
    queryFn: getAccount,
    enabled: !!user,
    staleTime: 60_000,
  });

  if (!user || !canUpgrade(account)) return null;

  return (
    <Button asChild variant="ghost" className={className}>
      <Link to="/pricing" aria-current={current ? "page" : undefined}>{label}</Link>
    </Button>
  );
};
