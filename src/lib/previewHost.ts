const SUFFIXES = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];

/** True on the dev server and on preview addresses; false on the published site and custom domains. */
export function isPreviewHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1") return true;
  if (/\.lovableproject(-dev)?\.com$/.test(h)) return true;
  const suffix = SUFFIXES.find((s) => h.endsWith(s));
  if (!suffix) return false;
  const labels = h.slice(0, -suffix.length).split(".");
  const first = labels[0];
  if (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(first)) return labels.length <= 2;
  if (/^project--[0-9a-f-]{36}-dev$/.test(first)) return labels.length === 1;
  if (/^live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?$/.test(first)) return labels.length === 2;
  return false;
}
