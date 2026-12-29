export type Refusal = "replaced" | "ended" | "over_limit" | "invalid" | "error";
export interface Reservation {
  status: "ok" | Refusal;
  reservationId?: string | null;
  remaining?: number | null;
}

/**
 * The server approves and counts first, then documents are produced.
 * Whatever failed to be produced goes back to the allowance.
 */
export async function runReserved(
  count: number,
  reserve: (count: number) => Promise<Reservation>,
  run: () => Promise<number>,
  release: (reservationId: string, count: number) => Promise<void>,
): Promise<Reservation & { issued: number }> {
  const reservation = await reserve(count);
  if (reservation.status !== "ok") return { ...reservation, issued: 0 };
  let issued = 0;
  try {
    issued = await run();
  } finally {
    const missing = count - issued;
    if (missing > 0 && reservation.reservationId) await release(reservation.reservationId, missing);
  }
  return { ...reservation, issued };
}
