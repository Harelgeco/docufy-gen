import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface Props {
  title: string;
  children?: ReactNode;
  onClose: () => void;
  floating?: boolean;
  className?: string;
  target?: string;
  /** Extra room (px) added around the highlighted element, so a drag can start just outside it. */
  pad?: number;
  /** Wider/taller room on one axis only, so the highlight never covers the neighbouring line. */
  padX?: number;
  padY?: number;
}

/** Temporary guide card for the free-trial walkthrough. */
export function TourHint({ title, children, onClose, floating, className, target, pad = 6, padX, padY }: Props) {
  const px = padX ?? pad;
  const py = padY ?? pad;
  const anchor = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement>();
  const [layout, setLayout] = useState<{ x: number; y: number; w: number; h: number; left: number; top: number; cw: number; ch: number; width: number; height: number }>();
  useEffect(() => {
    const dismissOutside = (event: MouseEvent) => {
      if (!(event.target instanceof Node) || card.current?.contains(event.target)) return;
      // Keep the highlighted upload/naming controls usable during their guided step.
      const control = event.target instanceof Element ? event.target.closest("button, input, label, select, textarea, a") : null;
      // Controls that only change what is on screen (removing a file) keep the guide open.
      if (control?.closest("[data-tour-keep]")) return;
      if (target && control && [...document.querySelectorAll(target)].some((element) => element.contains(control))) return;
      // A drag selecting Word text is not an outside click. Keep its naming guidance.
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed) return;
      onClose();
    };
    document.addEventListener("click", dismissOutside, true);
    return () => document.removeEventListener("click", dismissOutside, true);
  }, [onClose, target]);
  useLayoutEffect(() => {
    if (!target) return;
    const dialog = anchor.current?.closest<HTMLElement>('[role="dialog"]');
    setHost(dialog ?? document.body);
    let frame = 0;
    let previousTarget: Element | null = null;
    const update = () => {
      const element = document.querySelector(target);
      if (element) {
        if (element !== previousTarget) {
          element.scrollIntoView({ block: "center", behavior: "instant" });
          previousTarget = element;
        }
        const origin = dialog?.getBoundingClientRect();
        const width = origin?.width ?? window.innerWidth;
        const height = origin?.height ?? window.innerHeight;
        const elements = [...document.querySelectorAll(target)];
        const rects = elements.map((item) => {
          // On narrow screens, spotlight the upload button rather than a tall box,
          // leaving enough room for the guidance without covering the action.
          const upload = width < 640 ? item.querySelector("label") : null;
          return (upload ?? item).getBoundingClientRect();
        });
        const rect = { left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)), right: Math.max(...rects.map((r) => r.right)), bottom: Math.max(...rects.map((r) => r.bottom)) };
        const x = Math.max(4, rect.left - (origin?.left ?? 0) - px);
        const y = Math.max(4, rect.top - (origin?.top ?? 0) - py);
        const w = Math.max(0, Math.min(rect.right - (origin?.left ?? 0) + px, width - 4) - x);
        const h = Math.max(0, Math.min(rect.bottom - (origin?.top ?? 0) + py, height - 4) - y);
        const cw = Math.min(360, width - 24);
        const ch = card.current?.offsetHeight ?? 150;
        let left = x + w / 2 - cw / 2;
        let top = y + h + 22;
        if (x >= cw + 32) { left = x - cw - 22; top = y + h / 2 - ch / 2; }
        else if (width - x - w >= cw + 32) { left = x + w + 22; top = y + h / 2 - ch / 2; }
        else if (top + ch > height - 12) top = y - ch - 22;
        left = Math.max(12, Math.min(left, width - cw - 12));
        top = Math.max(12, Math.min(top, height - ch - 12));
        // Whole pixels keep the dimmer panels seamless (no light hairlines between them).
        const next = { x: Math.floor(x), y: Math.floor(y), w: Math.ceil(w), h: Math.ceil(h), left, top, cw, ch, width, height };
        setLayout((old) => old && Object.keys(next).every((key) => old[key as keyof typeof next] === next[key as keyof typeof next]) ? old : next);
      }
      frame = requestAnimationFrame(update);
    };
    update();
    return () => cancelAnimationFrame(frame);
  }, [target, pad, padX, padY]);
  const hint = (
    <div
      ref={card}
      dir="rtl"
      role="status"
      className={cn(
        "tour-hint-in pointer-events-auto flex items-start gap-3 rounded-lg border border-ring/40 bg-card p-4 text-card-foreground shadow-lg",
        !target && floating && "fixed bottom-4 left-1/2 z-[60] w-[min(92vw,460px)] -translate-x-1/2",
        target && "absolute z-10",
        className,
      )}
      style={target && layout ? { left: layout.left, top: layout.top, width: layout.cw } : undefined}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Lightbulb className="h-4 w-4" />
      </span>
      <div className="flex-1 space-y-2">
        <p className="whitespace-pre-line font-semibold text-sm leading-snug">{title}</p>
        {children && <div className="text-sm text-muted-foreground">{children}</div>}
      </div>
       <Button type="button" variant="ghost" size="icon" aria-label="סגור הדרכה" onClick={onClose} className="h-6 w-6 shrink-0 text-muted-foreground">
        <X className="h-4 w-4" />
       </Button>
    </div>
  );
  if (!target) return hint;
  return <><span ref={anchor} />{host && layout && createPortal(
    <div className={cn("tour-spotlight pointer-events-none inset-0 z-[60]", host === document.body ? "fixed" : "absolute")}>
      {/* One dimmer with a cut-out hole: a single layer has no seams between pieces.
          It never captures clicks - the document listener closes the guide, so the
          control under the pointer (e.g. removing a file) still works. */}
      <div
        className="tour-dimmer pointer-events-none absolute inset-0"
        style={{ clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${layout.x}px ${layout.y}px, ${layout.x}px ${layout.y + layout.h}px, ${layout.x + layout.w}px ${layout.y + layout.h}px, ${layout.x + layout.w}px ${layout.y}px, ${layout.x}px ${layout.y}px)` }}
      />
      <div className="absolute rounded-md ring-2 ring-ring" style={{ left: layout.x, top: layout.y, width: layout.w, height: layout.h }} />
      <svg className="absolute inset-0 h-full w-full overflow-visible text-ring" aria-hidden="true">
        <defs><marker id="tour-arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10" fill="currentColor" /></marker></defs>
        <line x1={layout.left + layout.cw / 2} y1={layout.top + layout.ch / 2} x2={Math.max(layout.x, Math.min(layout.left + layout.cw / 2, layout.x + layout.w))} y2={Math.max(layout.y, Math.min(layout.top + layout.ch / 2, layout.y + layout.h))} stroke="currentColor" strokeWidth="3" markerEnd="url(#tour-arrow)" />
      </svg>
      {hint}
    </div>, host)}</>;
}
