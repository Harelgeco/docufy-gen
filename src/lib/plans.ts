import type { Account } from "./account";

export const CONTACT_EMAIL = "support@regadoc.com";

/** Only an active sign-in on the free plan is offered an upgrade; unknown counts as no. */
export const canUpgrade = (account?: Pick<Account, "status" | "tier">): boolean =>
  account?.status === "active" && account.tier === "free";

/** Opens the visitor's mail app with the chosen plan in the subject. */
export const planMailto = (plan: string): string =>
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`תשלום והטמעה - ${plan}`)}`;
