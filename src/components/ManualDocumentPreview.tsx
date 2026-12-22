import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import Docxtemplater from "docxtemplater";
import { explainDocumentError, fillOptions, preserveWordEdges } from "@/lib/docxFill";
import PizZip from "pizzip";
import { translations, Language } from "@/lib/translations";
import ImageModule from "docxtemplater-image-module-free";
import { UploadedImage } from "@/components/ImageUploader";
import { renderWordDocument } from "@/lib/docxRenderPrep";
import { PreviewPager } from "@/components/PreviewPager";

interface ManualDocumentPreviewProps {
  wordFile: File;
  fieldValues: Record<string, string>;
  language: Language;
  images?: UploadedImage[];
}

const normalizeKey = (s: string) =>
  s
    .replace(/\u00A0/g, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const ManualDocumentPreview = ({
  wordFile,
  fieldValues,
  language,
  images = [],
}: ManualDocumentPreviewProps) => {
  const t = translations[language];
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const [pages, setPages] = useState(0);

  // Convert base64 data URL to ArrayBuffer for docxtemplater-image-module-free
  const base64DataURLToArrayBuffer = (dataURL: string): ArrayBuffer | false => {
    const base64Regex =
      /^data:image\/(png|jpg|jpeg|gif|svg|svg\+xml|webp);base64,/;
    if (!base64Regex.test(dataURL)) {
      return false;
    }
    const stringBase64 = dataURL.replace(base64Regex, "");
    const binaryString = window.atob(stringBase64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  };

  const fileToBase64DataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  useEffect(() => {
    const renderPreview = async () => {
      // Only render when the panel is actually open .
      if (!open) return;
      if (!wordFile || !containerRef.current) return;

      try {
        setError(null);
        const data = await wordFile.arrayBuffer();
        const zip = new PizZip(data);
        const restoreEdges = preserveWordEdges(zip);

        // Screen-only tokens: empty fields stay visible here, never in exports.
        const emptyFields: string[] = [];
        const emptyFieldToken = (name: string) => {
          const normalized = normalizeKey(name);
          let index = emptyFields.indexOf(normalized);
          if (index === -1) index = emptyFields.push(normalized) - 1;
          return `\uE000${index}\uE001`;
        };

        const imageModule = new ImageModule({
          centered: false,
          fileType: "docx" as const,
          getImage: (tagValue: string) => base64DataURLToArrayBuffer(tagValue),
          getSize: () => [400, 300],
        });

        const doc = new Docxtemplater(zip, {
          ...fillOptions(),
          nullGetter: (part: { value: string }) => part.value.startsWith("%") ? "" : emptyFieldToken(part.value),
          modules: /\{%[^}]+\}/.test(Object.keys(zip.files).filter((n) => /^word\/.*\.xml$/.test(n)).map((n) => (zip.file(n)?.asText() || "").replace(/<[^>]+>/g, "")).join("")) ? [imageModule] : [],
        });

        // Build template data from field values
        const templateData: Record<string, string> = {};
        Object.entries(fieldValues).forEach(([key, value]) => {
          const normalizedKey = normalizeKey(key);
          // Format date values for display
          if (value && !isNaN(Date.parse(value))) {
            const date = new Date(value);
            templateData[normalizedKey] = date.toLocaleDateString(
              language === "he" ? "he-IL" : "en-US"
            );
          } else {
            templateData[normalizedKey] = value?.trim() ? value : emptyFieldToken(normalizedKey);
          }
        });

        // Add current date automatically
        const today = new Date();
        const dateStr = today.toLocaleDateString(language === "he" ? "he-IL" : "en-US");
        templateData["תאריך נוכחי"] = dateStr;
        templateData["תאריך היום"] = dateStr;
        templateData["תאריך"] = dateStr;
        templateData["date"] = dateStr;
        templateData["current date"] = dateStr;
        templateData["today"] = dateStr;

        // Add images (for {%תמונות} / {%images} tags)
        if (images.length > 0) {
          const imageDataUrls = await Promise.all(
            images.map((img) => fileToBase64DataUrl(img.file))
          );

          if (imageDataUrls[0]) {
            templateData["תמונות"] = imageDataUrls[0];
            templateData["תמונה"] = imageDataUrls[0];
            templateData["images"] = imageDataUrls[0];
            templateData["image"] = imageDataUrls[0];
          }

          imageDataUrls.forEach((dataUrl, index) => {
            templateData[`תמונה${index + 1}`] = dataUrl;
            templateData[`image${index + 1}`] = dataUrl;
          });
        }

        doc.render(templateData);

        const outputBlob = restoreEdges(doc.getZip()).generate({
          type: "blob",
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        const rendered = await renderWordDocument(outputBlob, containerRef.current, {
          className: "docx-preview",
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          experimental: true,
          trimXmlDeclaration: true,
          useBase64URL: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
        });
        setPages(rendered.pages);

        // Use text nodes, not HTML, so field names cannot inject markup.
        const walker = document.createTreeWalker(containerRef.current, NodeFilter.SHOW_TEXT);
        const nodes: Text[] = [];
        while (walker.nextNode()) nodes.push(walker.currentNode as Text);
        for (const node of nodes) {
          const text = node.textContent || "";
          const matches = [...text.matchAll(/\uE000(\d+)\uE001/g)];
          if (!matches.length) continue;
          const fragment = document.createDocumentFragment();
          let offset = 0;
          for (const match of matches) {
            fragment.append(document.createTextNode(text.slice(offset, match.index)));
            const badge = document.createElement("span");
            badge.textContent = `<<${emptyFields[Number(match[1])]}>>`;
            badge.dir = "auto";
            badge.dataset.previewField = emptyFields[Number(match[1])];
            badge.className = "rounded bg-accent px-1 font-semibold text-foreground ring-1 ring-ring/60";
            fragment.append(badge);
            offset = match.index! + match[0].length;
          }
          fragment.append(document.createTextNode(text.slice(offset)));
          node.replaceWith(fragment);
        }
      } catch (err) {
        console.error("Error rendering preview:", err);
        setError(explainDocumentError(err, language));
      }
    };

    renderPreview();
  }, [open, wordFile, fieldValues, language, images]);

  return (
    <Card className="p-0 overflow-hidden">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex w-full items-center justify-between gap-4 p-6 text-start transition-colors hover:bg-muted/60 cursor-pointer">
          <div className="min-w-0">
            <span className="block text-lg font-semibold text-foreground">
              {t.documentPreview}
            </span>
            <span className="block truncate text-sm text-muted-foreground">
              {open ? t.previewCollapseHint : t.previewExpandHint}
            </span>
          </div>
          <ChevronDown
            aria-hidden
            className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300 ${
              open ? "rotate-180" : ""
            }`}
          />
        </CollapsibleTrigger>

        <CollapsibleContent>
          <div className="px-6 pb-6">
            {error ? (
              <div dir={language === "he" ? "rtl" : "ltr"} className="text-destructive text-center py-8">{error}</div>
            ) : (
              <>
              <PreviewPager container={containerRef} pages={pages} language={language} />
              <div
                ref={containerRef}
                className="border rounded-lg overflow-auto max-h-[70vh] bg-white"
                style={{ minHeight: "400px" }}
              />
              </>
            )}

          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
};
