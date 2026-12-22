import { useEffect, useRef, useState } from "react";
import { renderWordDocument } from "@/lib/docxRenderPrep";

interface Props {
  file: File;
  /** Which edge of the first page to show. */
  edge: "header" | "footer";
  className?: string;
}

const CLASS = "docx-edge";

/**
 * Shows the real Word header or footer of a document (logo, floating text
 * boxes, lines) exactly as the preview and PDF draw it, cropped from the
 * first page and scaled to the available width. Read-only.
 */
export function WordPageEdge({ file, edge, className }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{ node: HTMLElement; top: number; height: number; width: number }>();
  const [scale, setScale] = useState(1);

  useEffect(() => {
    let cancelled = false;
    const staging = document.createElement("div");
    staging.setAttribute("aria-hidden", "true");
    staging.style.cssText = "position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;";
    document.body.appendChild(staging);
    (async () => {
      try {
        await renderWordDocument(file, staging, { className: CLASS, inWrapper: false, breakPages: true });
        if (cancelled) return;
        const page = staging.querySelector<HTMLElement>(`section.${CLASS}`);
        const part = page?.querySelector<HTMLElement>(edge);
        // Floating objects (logos, text boxes, lines) are drawn on the page itself, tagged with their edge.
        const floats = page ? Array.from(page.querySelectorAll<HTMLElement>(`[data-float-edge="${edge}"]`)) : [];
        if (!page || !part || !floats.length && !part.querySelector("img, svg") && !part.textContent?.trim()) return setView(undefined);
        const p = page.getBoundingClientRect();
        const rects = [part, ...Array.from(part.querySelectorAll<HTMLElement>("*")), ...floats.flatMap((f) => Array.from(f.querySelectorAll<HTMLElement>("*")))]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 || r.height > 0);
        const pad = 8;
        const top = edge === "header" ? 0 : Math.max(0, Math.min(...rects.map((r) => r.top)) - p.top - pad);
        const bottom = edge === "header" ? Math.min(p.height, Math.max(...rects.map((r) => r.bottom)) - p.top + pad) : p.height;
        const node = page.cloneNode(true) as HTMLElement;
        node.querySelectorAll<HTMLElement>("article").forEach((a) => (a.style.visibility = "hidden"));
        node.querySelectorAll<HTMLElement>(edge === "header" ? "footer" : "header").forEach((a) => (a.style.visibility = "hidden"));
        node.querySelectorAll<HTMLElement>("[data-float-edge]").forEach((f) => { if (f.dataset.floatEdge !== edge) f.style.visibility = "hidden"; });
        node.querySelectorAll<HTMLElement>("img, svg").forEach((i) => { i.style.maxWidth = "none"; i.style.maxHeight = "none"; });
        Object.assign(node.style, { margin: "0", boxShadow: "none", position: "absolute", left: "0", transformOrigin: "0 0" });
        setView({ node, top, height: bottom - top, width: p.width });
      } catch (e) {
        console.error("Could not draw the Word header/footer", e);
        setView(undefined);
      }
    })();
    return () => {
      cancelled = true;
      staging.remove();
    };
  }, [file, edge]);

  // Keep the cropped page scaled to the space it has.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || !view) return;
    const fit = () => setScale(Math.min(1, box.clientWidth / view.width));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [view]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !view) return;
    const inner = box.firstElementChild as HTMLElement;
    inner.replaceChildren(view.node);
    view.node.style.transform = `scale(${scale})`;
    view.node.style.top = `${-view.top * scale}px`;
    view.node.style.left = `${(box.clientWidth - view.width * scale) / 2}px`;
  }, [view, scale]);

  if (!view) return null;
  return (
    <div
      ref={boxRef}
      data-testid={`word-${edge}`}
      dir="ltr"
      className={`relative select-none pointer-events-none overflow-hidden ${className ?? ""}`}
      style={{ height: view.height * scale }}
    >
      <div />
    </div>
  );
}
