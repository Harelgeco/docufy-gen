import { supabase } from "@/integrations/supabase/client";
import type { Reservation } from "./issueReservation";

export type SessionStatus = "active" | "replaced" | "ended";
export interface Account {
  status: SessionStatus;
  tier: string | null;
  used: number | null;
  /** null = unlimited */
  monthlyLimit: number | null;
}

/** The server decides whether this sign-in is still the user's newest one. */
export async function getAccount(): Promise<Account> {
  const { data, error } = await supabase.rpc("get_account_status");
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error("no account status");
  return { status: row.status as SessionStatus, tier: row.tier, used: row.used, monthlyLimit: row.monthly_limit };
}

export async function reserveDocuments(count: number): Promise<Reservation> {
  const { data, error } = await supabase.rpc("reserve_documents", { _count: count });
  const row = data?.[0];
  if (error || !row) return { status: "error" };
  return { status: row.status as Reservation["status"], reservationId: row.reservation_id, remaining: row.remaining };
}

export async function releaseDocuments(reservationId: string, count: number): Promise<void> {
  const { error } = await supabase.rpc("release_documents", { _reservation_id: reservationId, _count: count });
  if (error) console.warn("could not return unused documents", error.message);
}
