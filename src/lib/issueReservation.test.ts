import { test } from "node:test";
import { deepStrictEqual, rejects, strictEqual } from "node:assert";
import { runReserved, type Refusal } from "./issueReservation";

const approve = async () => ({ status: "ok" as const, reservationId: "r1" });

test("nothing is produced when the server refuses", async () => {
  for (const status of ["replaced", "ended", "over_limit", "error"] as Refusal[]) {
    let ran = false;
    const result = await runReserved(1, async () => ({ status }), async () => { ran = true; return 1; }, async () => {});
    strictEqual(ran, false);
    strictEqual(result.status, status);
  }
});

test("only documents that failed return to the allowance", async () => {
  const released: [string, number][] = [];
  const release = async (id: string, n: number) => { released.push([id, n]); };
  await runReserved(3, approve, async () => 3, release);
  deepStrictEqual(released, []);
  await runReserved(3, approve, async () => 1, release);
  deepStrictEqual(released, [["r1", 2]]);
});

test("a crash during production returns the whole reservation", async () => {
  const released: number[] = [];
  await rejects(runReserved(2, approve, async () => { throw new Error("boom"); }, async (_id, n) => { released.push(n); }));
  deepStrictEqual(released, [2]);
});
