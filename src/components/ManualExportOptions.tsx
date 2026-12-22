import { useIssueGate } from "@/lib/issueGate";
import { recordDocumentsIssued } from "@/lib/usage";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Download, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import Docxtemplater from "docxtemplater";
import { explainDocumentError, fillOptions, preserveWordEdges } from "@/lib/docxFill";
import PizZip from "pizzip";
import { saveAs } from "file-saver";
import { PDFGenerator } from "@/lib/pdfGenerator";
import { translations, Language } from "@/lib/translations";
import { UploadedImage } from "./ImageUploader";
import ImageModule from "docxtemplater-image-module-free";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";

interface ManualExportOptionsProps {
  disabled: boolean;
  wordFile: File;
  fieldValues: Record<string, string>;
  language: Language;
  images: UploadedImage[];
  /** Why the buttons are disabled and what to do about it. */
  hint?: string;
}

const normalizeKey = (s: string) =>
  s
    .replace(/\u00A0/g, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const buildTemplateData = (
  fieldValues: Record<string, string>,
  language: Language
) => {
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
      templateData[normalizedKey] = value || "";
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

  return templateData;
};

// Convert base64 data URL to ArrayBuffer for docxtemplater-image-module-free
const base64DataURLToArrayBuffer = (dataURL: string): ArrayBuffer | false => {
  const base64Regex = /^data:image\/(png|jpg|jpeg|gif|svg|svg\+xml|webp);base64,/;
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
  return bytes.buffer; // Return ArrayBuffer, not Uint8Array
};

// Convert image File to base64 data URL
const fileToBase64DataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result as string);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const ManualExportOptions = ({
  disabled,
  wordFile,
  fieldValues,
  language,
  images,
  hint,
}: ManualExportOptionsProps) => {
  const t = translations[language];
  const [generating, setGenerating] = useState(false);

  const generateDocument = async (): Promise<Blob | null> => {
    try {
      const data = await wordFile.arrayBuffer();
      const zip = new PizZip(data);
        const restoreEdges = preserveWordEdges(zip);

      // Configure image module - uses {%tagName} syntax (separate from text delimiters)
      const imageOpts = {
        centered: false,
        fileType: "docx" as const,
        getImage: (tagValue: string) => {
          // tagValue is base64 data URL - convert to ArrayBuffer
          return base64DataURLToArrayBuffer(tagValue);
        },
        getSize: () => {
          // Return default size in pixels [width, height]
          return [400, 300];
        },
      };

      const imageModule = new ImageModule(imageOpts);

      const doc = new Docxtemplater(zip, {
        ...fillOptions(),
        modules: /\{%[^}]+\}/.test(Object.keys(zip.files).filter((n) => /^word\/.*\.xml$/.test(n)).map((n) => (zip.file(n)?.asText() || "").replace(/<[^>]+>/g, "")).join("")) ? [imageModule] : [],
      });

      // Build template data including images
      const templateData = buildTemplateData(fieldValues, language);

      // Convert images to base64 data URLs and add to template data
      if (images.length > 0) {
        const imageDataUrls = await Promise.all(
          images.map((img) => fileToBase64DataUrl(img.file))
        );

        // Add first image for simple placeholder
        // Template should use: %<<תמונות>> or %<<image>>
        if (imageDataUrls[0]) {
          templateData["תמונות"] = imageDataUrls[0];
          templateData["תמונה"] = imageDataUrls[0];
          templateData["images"] = imageDataUrls[0];
          templateData["image"] = imageDataUrls[0];
        }

        // Add numbered images for multiple placeholders
        // Template should use: %<<תמונה1>>, %<<תמונה2>>, etc.
        imageDataUrls.forEach((dataUrl, index) => {
          templateData[`תמונה${index + 1}`] = dataUrl;
          templateData[`image${index + 1}`] = dataUrl;
        });
      }

      doc.render(templateData);

      return restoreEdges(doc.getZip()).generate({
        type: "blob",
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    } catch (error) {
      console.error("Error generating document:", error);
      throw error;
    }
  };

  const handleDownloadWord = async () => {
    setGenerating(true);
    try {
      const blob = await generateDocument();
      if (blob) {
        const fileName = `document_${new Date().toISOString().split("T")[0]}.docx`;
        saveAs(blob, fileName);
        recordDocumentsIssued(1);
        toast.success(
          language === "he" ? "המסמך הורד בהצלחה" : "Document downloaded successfully"
        );
      } else {
        throw new Error("Failed to generate document");
      }
    } catch (error) {
      toast.error(explainDocumentError(error, language, "word"), { duration: 15000 });
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPDF = async () => {
    setGenerating(true);
    try {
      const blob = await generateDocument();
      if (!blob) {
        throw new Error("Failed to generate document");
      }

      const pdfGenerator = new PDFGenerator();
      const fileName = `document_${new Date().toISOString().split("T")[0]}.pdf`;

      await pdfGenerator.generate({
        docxBlob: blob,
        fileName,
        onProgress: (status) => console.log("PDF Generation:", status),
      });

      recordDocumentsIssued(1);
      toast.success(
        language === "he" ? "ה-PDF הורד בהצלחה" : "PDF downloaded successfully"
      );
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast.error(explainDocumentError(error, language, "pdf"), { duration: 15000 });
    } finally {
      setGenerating(false);
    }
  };

  const hasImages = images.length > 0;
  const { gate, dialog } = useIssueGate(
    { kind: "manual", wordFile, fieldValues, language, images },
    { pdf: handleDownloadPDF, word: handleDownloadWord },
  );

  return (
    <Card className="p-6">
      <h3 className="text-lg font-semibold mb-4 text-foreground">
        {t.exportOptions}
      </h3>

      {/* Image syntax notice */}
      {hasImages && (
        <Alert className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>
            {language === "he" ? "שים לב" : "Note"}
          </AlertTitle>
          <AlertDescription className="text-xs" dir={language === "he" ? "rtl" : "ltr"}>
            {language === "he"
              ? "כדי שתמונות יופיעו במסמך, צריך שיהיה בו: {%תמונות} או {%תמונה1}"
              : "For images to appear in the document, it must contain {%images} or {%image1}"}
          </AlertDescription>
        </Alert>
      )}

      {/* Main action: one big, unmistakable button */}
      <Button
        className="w-full h-14 text-base font-bold gap-3 shadow-md hover:shadow-lg hover:scale-[1.02] active:scale-[0.99] transition-all"
        onClick={() => gate(1, "pdf")}
        disabled={disabled || generating}
      >
        <Download className="h-5 w-5 shrink-0" />
        {t.issuePdf}
      </Button>

      {/* Secondary action */}
      <Button
        className="w-full h-11 mt-3 text-sm gap-2"
        variant="outline"
        onClick={() => gate(1, "word")}
        disabled={disabled || generating}
      >
        <FileText className="h-4 w-4 shrink-0" />
        {t.issueWord}
      </Button>
      {(generating || (disabled && hint)) && (
        <p role="status" dir={language === "he" ? "rtl" : "ltr"} className="mt-4 rounded-md border border-ring/50 bg-accent p-2 text-center text-sm font-medium text-foreground">
          {generating ? (language === "he" ? "מפיקים את המסמך, רק רגע…" : "Creating your document…") : hint}
        </p>
      )}
    {dialog}
      </Card>
  );
};
