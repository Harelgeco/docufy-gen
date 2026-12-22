import { useIssueGate } from "@/lib/issueGate";
import { recordDocumentsIssued } from "@/lib/usage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Download, FileText } from "lucide-react";
import { toast } from "sonner";
import Docxtemplater from "docxtemplater";
import { explainDocumentError, fillOptions, preserveWordEdges } from "@/lib/docxFill";
import { useState } from "react";
import PizZip from "pizzip";
import { saveAs } from "file-saver";
import { PDFGenerator } from "@/lib/pdfGenerator";
import { translations, Language } from "@/lib/translations";
import type { IssueDraft } from "@/lib/issueRecovery";

interface ExportOptionsProps {
  disabled?: boolean;
  selectedCount: number;
  wordFile?: File;
  excelData?: any[];
  selectedNames?: string[];
  nameColumn?: string;
  language: "he" | "en";
  recoveryDraft?: IssueDraft;
}

const normalizeKey = (s: string) =>
  (s ?? "")
    .replace(/\u00A0/g, " ")
    .replace(/<br\s*\/?\>/gi, " ")
    .replace(/\r?\n|\r|\t/g, " ")
    .replace(/\(.+?\)/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const buildTemplateData = (row: Record<string, string>, language: "he" | "en") => {
  const mapped: Record<string, string> = {};

  // Add current date as <<תאריך נוכחי>> with selected language
  const locale = language === "he" ? "he-IL" : "en-US";
  const currentDate = new Date().toLocaleDateString(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  for (const k of ["תאריך נוכחי", "תאריך היום", "date", "today", "current date"]) mapped[k] = currentDate;

  for (const [key, value] of Object.entries(row)) {
    const v = value ?? "";
    mapped[key] = v;
    const simplified = normalizeKey(key);
    if (simplified && !(simplified in mapped)) mapped[simplified] = v;
  }
  return mapped;
};

export const ExportOptions = ({
  disabled,
  selectedCount,
  wordFile,
  excelData,
  selectedNames,
  nameColumn,
  language,
  recoveryDraft,
}: ExportOptionsProps) => {
  const t = translations[language];
  const he = language === "he";
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  // One loop for both formats, so progress and failures are always reported the same way.
  const issue = async (format: "word" | "pdf") => {
    if (!wordFile || !excelData || !selectedNames?.length || !nameColumn) {
      toast.error(he ? "חסרים פרטים להפקה. ודאו שהעליתם מסמך Word וקובץ אקסל ושבחרתם לפחות שם אחד." : "Something is missing. Upload a Word document and an Excel file, and select at least one name.");
      return;
    }
    const total = selectedNames.length;
    setProgress({ done: 0, total });
    let successCount = 0;
    const failed: string[] = [];
    let reason = "";
    try {
      const templateData = await wordFile.arrayBuffer();
      for (const name of selectedNames) {
        try {
          const rowData = excelData.find((row) => row[nameColumn] === name);
          if (!rowData) throw new Error("row not found");
          const zip = new PizZip(templateData);
          const restoreEdges = preserveWordEdges(zip);
          const doc = new Docxtemplater(zip, { ...fillOptions() });
          doc.render(buildTemplateData(rowData, language));
          const outputBlob = restoreEdges(doc.getZip()).generate({
            type: "blob",
            mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          });
          const base = name.replace(/[^a-zA-Z0-9\u0590-\u05FF]/g, "_");
          if (format === "word") {
            saveAs(outputBlob, `${base}.docx`);
            await new Promise((r) => setTimeout(r, 300));
          } else {
            await new PDFGenerator().generate({ docxBlob: outputBlob, fileName: `${base}.pdf` });
            await new Promise((r) => setTimeout(r, 500));
          }
          successCount++;
        } catch (err) {
          console.error("Document generation failed for", name, err);
          failed.push(name);
          reason ||= explainDocumentError(err, language, format);
        }
        setProgress({ done: successCount + failed.length, total });
      }
    } catch (error) {
      console.error("Error in document generation:", error);
      reason ||= explainDocumentError(error, language, format);
    } finally {
      setProgress(null);
    }
    if (successCount > 0) {
      recordDocumentsIssued(successCount);
      toast.success(he ? (successCount === 1 ? "המסמך ירד למחשב" : `${successCount} מסמכים ירדו למחשב`) : `Downloaded ${successCount} document(s)`);
    }
    if (failed.length || successCount === 0) {
      const who = failed.length ? ` (${failed.slice(0, 3).join(", ")}${failed.length > 3 ? "…" : ""})` : "";
      toast.error(`${he ? "ההפקה לא הושלמה" : "Could not finish"}${who}. ${reason}`, { duration: 15000 });
    }
  };
  const generatePDFs = () => issue("pdf");
  const generateDocuments = () => issue("word");

  const { gate, dialog } = useIssueGate(recoveryDraft, { pdf: generatePDFs, word: generateDocuments });

  return (
    <Card className="p-6">
      <h3 className="text-lg font-semibold mb-4 text-foreground">{t.exportOptions}</h3>

      {/* Main action: one big, unmistakable button */}
      <Button
        className="w-full h-14 text-base font-bold gap-3 shadow-md hover:shadow-lg hover:scale-[1.02] active:scale-[0.99] transition-all"
        disabled={disabled || !!progress}
        onClick={() => gate(selectedCount, "pdf")}
      >
        <Download className="h-5 w-5 shrink-0" />
        {progress ? (he ? `מפיק מסמך ${Math.min(progress.done + 1, progress.total)} מתוך ${progress.total}…` : `Creating ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`) : t.issuePdf}
      </Button>

      {/* Secondary action */}
      <Button
        className="w-full h-11 mt-3 text-sm gap-2"
        variant="outline"
        disabled={disabled || !!progress}
        onClick={() => gate(selectedCount, "word")}
      >
        <FileText className="h-4 w-4 shrink-0" />
        {t.issueWord}
      </Button>

      <p
        role="status"
        className={`mt-4 rounded-md p-2 text-center text-sm ${disabled ? "border border-ring/50 bg-accent font-medium text-foreground" : "text-muted-foreground"}`}
      >
        {progress
          ? (he ? "ההורדה מתבצעת, אפשר להמשיך לחכות בדף הזה." : "Downloading, please stay on this page.")
          : disabled
            ? t.selectToIssue
            : selectedCount === 1
              ? t.oneDocumentSelected
              : `${selectedCount} ${t.documents} ${t.documentsSelected}`}
      </p>
    {dialog}
      </Card>
  );
};
