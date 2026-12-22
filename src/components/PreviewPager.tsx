import { useEffect, useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  /** The scrolling box that holds the rendered Word pages. */
  container: RefObject<HTMLDivElement>;
  /** Number of pages in the rendered document (changes on every render). */
  pages: number;
  language: "he" | "en";
}

/** "Page 1 of 2" with previous/next buttons for a rendered Word document. */
export function PreviewPager({ container, pages, language }: Props) {
  const [current, setCurrent] = useState(0);
  const he = language === "he";
  const sections = () => Array.from(container.current?.querySelectorAll<HTMLElement>("section") ?? []);

  useEffect(() => {
    const box = container.current;
    if (!box) return;
    const update = () => {
      const middle = box.getBoundingClientRect().top + box.clientHeight / 2;
      let index = 0;
      sections().forEach((s, i) => { if (s.getBoundingClientRect().top <= middle) index = i; });
      setCurrent(index);
    };
    update();
    box.addEventListener("scroll", update, { passive: true });
    return () => box.removeEventListener("scroll", update);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages]);

  if (pages < 2) return null;
  const go = (index: number) => {
    const box = container.current;
    const page = sections()[index];
    if (!box || !page) return;
    const top = page.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 8;
    box.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setCurrent(index);
  };
  const Prev = he ? ChevronRight : ChevronLeft;
  const Next = he ? ChevronLeft : ChevronRight;
  return (
    <div dir={he ? "rtl" : "ltr"} className="mb-2 flex items-center justify-center gap-2 text-sm text-foreground" data-testid="preview-pager">
      <Button type="button" variant="outline" size="sm" className="h-8 gap-1 px-2" disabled={current === 0} onClick={() => go(current - 1)}>
        <Prev className="h-4 w-4" aria-hidden />{he ? "העמוד הקודם" : "Previous page"}
      </Button>
      <span aria-live="polite" className="min-w-[7.5rem] text-center font-medium">
        {he ? `עמוד ${current + 1} מתוך ${pages}` : `Page ${current + 1} of ${pages}`}
      </span>
      <Button type="button" variant="outline" size="sm" className="h-8 gap-1 px-2" disabled={current >= pages - 1} onClick={() => go(current + 1)}>
        {he ? "העמוד הבא" : "Next page"}<Next className="h-4 w-4" aria-hidden />
      </Button>
    </div>
  );
}
