import type { IssueDraft } from "./issueRecovery";
import type { SessionStatus } from "./account";

/** Lets the export screen and the session guard talk without depending on each other. */
export type EndReason = Exclude<SessionStatus, "active">;

let readWork: (() => IssueDraft | undefined) | undefined;
let onEnded: ((reason: EndReason) => void) | undefined;
let issuing = 0;

export const registerOpenWork = (read: () => IssueDraft | undefined) => {
  readWork = read;
  return () => { if (readWork === read) readWork = undefined; };
};
export const openWork = () => readWork?.();

export const listenSessionEnded = (listener: (reason: EndReason) => void) => {
  onEnded = listener;
  return () => { if (onEnded === listener) onEnded = undefined; };
};
export const reportSessionEnded = (reason: EndReason) => onEnded?.(reason);

/** A running batch is never cut off; the guard waits until it finishes. */
export const isIssuing = () => issuing > 0;
export async function whileIssuing<T>(run: () => Promise<T>): Promise<T> {
  issuing++;
  try { return await run(); } finally { issuing--; }
}
