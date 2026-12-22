import { useState, useEffect, useRef } from "react";
import { FileUploader } from "@/components/FileUploader";
import { PrivacyBadge } from "@/components/PrivacyBadge";
import { MobileFieldsNotice } from "@/components/MobileFieldsNotice";
import { useIsMobile } from "@/hooks/use-mobile";
import { NameSelector } from "@/components/NameSelector";
import { DocumentPreview } from "@/components/DocumentPreview";
import { ExportOptions } from "@/components/ExportOptions";
import { FieldMapping } from "@/components/FieldMapping";
import { ColumnSelector } from "@/components/ColumnSelector";
import { Header } from "@/components/Header";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import Docxtemplater from "docxtemplater";
import { explainDocumentError, fillOptions, wordFieldNames } from "@/lib/docxFill";
import { AlertCircle, ArrowDown, CheckCircle2 } from "lucide-react";
import PizZip from "pizzip";
import { translations, Language } from "@/lib/translations";
import { useSharedWordFile } from "@/lib/wordFileStore";
import { TemplateBuilder } from "@/components/TemplateBuilder";
import { ExcelFormatGuide } from "@/components/ExcelFormatGuide";
import { excelHeaderIndex } from "@/lib/excelTemplate";
import { TourHint } from "@/components/TourHint";
import { createSampleDocx } from "@/lib/sampleDocx";
import { Button } from "@/components/ui/button";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useIssueDraft } from "@/lib/useIssueDraft";
import type { IssueDraft } from "@/lib/issueRecovery";

const ExcelWorkspace = ({ draft }: { draft?: IssueDraft }) => {
  const [excelFile, setExcelFile] = useState<File | undefined>(draft?.excelFile);
  const [wordFile, setWordFile] = useSharedWordFile();
  const [validatedExcelFile, setValidatedExcelFile] = useState<File>();
  const [validatedWordFile, setValidatedWordFile] = useState<File>();
  const nextStepRef = useRef<HTMLDivElement>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const isMobile = useIsMobile();
  const [excelGuideOpen, setExcelGuideOpen] = useState(false);
  const lastScrolledFiles = useRef<[File, File]>();
  const [selectedNames, setSelectedNames] = useState<string[]>(draft?.selectedNames ?? []);
  const [names, setNames] = useState<string[]>([]);
  const [excelHeaders, setExcelHeaders] = useState<string[]>(Object.keys(draft?.excelData?.[0] ?? {}));
  const [excelData, setExcelData] = useState<any[]>(draft?.excelData ?? []);
  const [wordPlaceholders, setWordPlaceholders] = useState<string[]>([]);
  const [selectedNameColumn, setSelectedNameColumn] = useState<string>(draft?.nameColumn ?? "שם מלא רוכש 1");
  const [wordError, setWordError] = useState<string>();
  const [excelError, setExcelError] = useState<string>();
  // The file the field editor handed back: never reopen the editor for it on its own.
  const fromEditor = useRef<File>();
  const restoredNames = useRef(Boolean(draft));
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem("preferred-language");
    return draft?.language ?? ((saved === "he" || saved === "en") ? saved : "he");
  });
  const t = translations[language];
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [tourOn, setTourOn] = useState(() => params.get("tour") === "1");
  const endTour = () => { setTourOn(false); localStorage.setItem("tour-done", "1"); };
  useEffect(() => { if (tourOn && excelFile) endTour(); }, [tourOn, excelFile]);
  const tourStep = !tourOn || isMobile ? null : !wordFile ? "word" : builderOpen ? (wordPlaceholders.length ? "marked" : "mark") : wordPlaceholders.length && !excelFile ? "excel" : null;

  // Save language preference
  useEffect(() => {
    localStorage.setItem("preferred-language", language);
  }, [language]);

  useEffect(() => {
    if (excelFile && excelFile !== draft?.excelFile) {
      parseExcelFile(excelFile);
    }
  }, [excelFile]);

  useEffect(() => {
    if (excelData.length > 0 && selectedNameColumn) {
      updateNamesFromColumn(selectedNameColumn);
    }
  }, [selectedNameColumn, excelData]);

  useEffect(() => {
    if (wordFile) {
      parseWordTemplate(wordFile);
    }
  }, [wordFile]);

  useEffect(() => {
    if (!excelFile || !wordFile || validatedExcelFile !== excelFile || validatedWordFile !== wordFile) return;
    const previous = lastScrolledFiles.current;
    if (previous?.[0] === excelFile && previous?.[1] === wordFile) return;
    let frame = 0;
    const cancelScroll = () => cancelAnimationFrame(frame);
    const timer = window.setTimeout(() => {
      if (!nextStepRef.current) return;
      lastScrolledFiles.current = [excelFile, wordFile];
      const start = window.scrollY;
      const target = Math.max(0, Math.min(
        start + nextStepRef.current.getBoundingClientRect().top - 24,
        document.documentElement.scrollHeight - window.innerHeight
      ));
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        window.scrollTo({ top: target, behavior: "instant" });
        return;
      }
      const started = performance.now();
      const animate = (now: number) => {
        const progress = Math.min((now - started) / 1200, 1);
        const eased = progress * progress * (3 - 2 * progress);
        window.scrollTo({ top: start + (target - start) * eased, behavior: "instant" });
        if (progress < 1) frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    }, 350);
    window.addEventListener("wheel", cancelScroll, { passive: true });
    window.addEventListener("touchstart", cancelScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", cancelScroll);
      window.removeEventListener("touchstart", cancelScroll);
    };
  }, [excelFile, wordFile, validatedExcelFile, validatedWordFile]);

  const parseExcelFile = async (file: File) => {
    setValidatedExcelFile(undefined);
    setExcelError(undefined);
    const noData = language === "he"
      ? "לא מצאנו נתונים באקסל. ודאו שבשורה הראשונה יש כותרות (שמות השדות) ומתחתיה לפחות שורה אחת, והעלו שוב."
      : "No data found in the Excel file. Make sure the first row has headers (the field names) with at least one row below, then upload again.";
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: "array" });
      
      // Use the first sheet
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[];
      
      if (jsonData.length === 0) {
        setExcelData([]);
        setExcelError(noData);
        toast.error(noData);
        return;
      }
      
      const headerIndex = excelHeaderIndex(jsonData);
      const headerRow = jsonData[headerIndex];

      // Normalize header text: preserve structure but clean up
      const normalize = (val: any) => {
        const str = String(val ?? "");
        // Replace NBSP and various whitespace characters with regular space
        return str
          .replace(/\u00A0/g, " ")
          .replace(/<br\s*\/?>/gi, " ")
          .replace(/[\r\n\t]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      };
      
      const rawHeaders: string[] = (headerRow || []).map((h: any) => {
        const normalized = normalize(h);
        // Log headers for debugging
        if (normalized) {
          console.log(`Header: "${normalized}"`);
        }
        return normalized;
      });

      // Handle duplicate headers by adding suffixes
      const headers: string[] = [];
      const headerCounts: { [key: string]: number } = {};
      rawHeaders.forEach((h) => {
        let key = h;
        if (headerCounts[key]) {
          headerCounts[key]++;
          key = `${key} ${headerCounts[key]}`;
        } else {
          headerCounts[key] = 1;
        }
        headers.push(key);
      });
      
      setExcelHeaders(headers);
      
      // Determine data start row
      const startIndex = headerIndex + 1;

      // Store all data rows starting from data start
      const dataRows = jsonData.slice(startIndex).map((row: any, rowIndex: number) => {
        const rowData: any = {};
        headers.forEach((header: string, index: number) => {
          const cellValue = normalize(row[index]);
          rowData[header] = cellValue;
          
          // Debug log for first few rows to verify data mapping
          if (rowIndex < 3) {
            console.log(`Row ${rowIndex + 1}, "${header}": "${cellValue}"`);
          }
        });
        return rowData;
      });

      if (!headers.some(Boolean) || !dataRows.some((row) => Object.values(row).some(Boolean))) {
        setExcelData([]);
        setExcelError(noData);
        toast.error(noData);
        return;
      }
      
      setExcelData(dataRows);
      setValidatedExcelFile(file);
      
      // Set default column if it exists
      if (headers.includes("שם מלא רוכש 1")) {
        setSelectedNameColumn("שם מלא רוכש 1");
      } else if (headers.length > 0) {
        setSelectedNameColumn(headers[0]);
      }
      
      toast.success(`Loaded ${dataRows.length} rows and ${headers.length} columns`);
    } catch (error) {
      console.error("Error parsing Excel file:", error);
      const message = language === "he"
        ? "לא הצלחנו לקרוא את קובץ האקסל. שמרו אותו כקובץ xlsx והעלו שוב."
        : "We could not read the Excel file. Save it as .xlsx and upload it again.";
      setExcelData([]);
      setExcelError(message);
      toast.error(message);
    }
  };

  const updateNamesFromColumn = (columnName: string) => {
    if (!excelData.length) return;
    
    console.log("=== DEBUG updateNamesFromColumn ===");
    console.log("Selected column:", columnName);
    console.log("Available headers:", excelHeaders);
    console.log("First row data:", excelData[0]);
    
    const extractedNames = excelData
      .map((row: any) => String(row[columnName] ?? "").trim())
      .filter((name: string) => name !== "");
    
    console.log("Extracted names:", extractedNames.slice(0, 5));
    
    setNames(extractedNames);
    if (restoredNames.current) restoredNames.current = false;
    else setSelectedNames([]);
    
    toast.success(`נטענו ${extractedNames.length} ערכים מעמודה "${columnName}"`);
  };

  const parseWordTemplate = async (file: File) => {
    setValidatedWordFile(undefined);
    setWordPlaceholders([]);
    setWordError(undefined);
    try {
      const data = await file.arrayBuffer();
      const zip = new PizZip(data);
      const doc = new Docxtemplater(zip, {
        ...fillOptions(),
      });

      // Fields can sit anywhere in the document: body, header, footer or notes.
      void doc;
      const fields = wordFieldNames(zip);
      // A readable Word template is valid even without body placeholders
      // (for example, when fields are in a header).
      setValidatedWordFile(file);
      
      if (fields.length) {
        setWordPlaceholders(fields);
        toast.success(language === "he" ? `נמצאו ${fields.length} שדות במסמך` : `Found ${fields.length} fields in the document`);
      } else if (fromEditor.current !== file) {
        setBuilderOpen(true);
      }
    } catch (error) {
      console.error("Error parsing Word template:", error);
      const message = explainDocumentError(error, language);
      setWordError(message);
      toast.error(message, { duration: 15000 });
    }
  };

  const removeWordFile = () => {
    setWordFile(undefined);
    setValidatedWordFile(undefined);
    setWordPlaceholders([]);
    setWordError(undefined);
    setBuilderOpen(false);
  };

  const removeExcelFile = () => {
    setExcelFile(undefined);
    setValidatedExcelFile(undefined);
    setExcelData([]);
    setExcelHeaders([]);
    setNames([]);
    setSelectedNames([]);
    setExcelError(undefined);
    lastScrolledFiles.current = undefined;
  };

  const handleNameSelection = (name: string, checked: boolean) => {
    if (checked) {
      setSelectedNames([...selectedNames, name]);
    } else {
      setSelectedNames(selectedNames.filter((n) => n !== name));
    }
  };

  // What the user has to do next, so the flow never ends without a way forward.
  const he = language === "he";
  const simplify = (s: string) => s.replace(/\(.+?\)/g, " ").replace(/\s+/g, " ").trim();
  const automatic = ["תאריך נוכחי", "תאריך היום", "date", "today", "current date"];
  const unmatched = excelData.length
    ? wordPlaceholders.filter((f) => !automatic.includes(f) && !excelHeaders.some((h) => h === f || simplify(h) === f))
    : [];
  const unmatchedNote = unmatched.length
    ? he
      ? `שימו לב: לשדות ${unmatched.map((f) => `"${f}"`).join(", ")} אין עמודה באותו שם באקסל, ולכן הם יישארו ריקים.`
      : `Note: the fields ${unmatched.map((f) => `"${f}"`).join(", ")} have no Excel column with the same name and will stay empty.`
    : undefined;
  const nextStep = !wordFile
    ? null
    : wordError
      ? { tone: "error", icon: AlertCircle, text: wordError, note: undefined, action: null }
      : validatedWordFile !== wordFile
        ? null
      : !wordPlaceholders.length
        ? {
            tone: "todo", icon: ArrowDown, note: undefined,
            text: isMobile
              ? he ? "במסמך עדיין אין שדות. סימון השדות נעשה במחשב - פתחו את האתר במחשב, או נסו את המסמך לדוגמה." : "The document has no fields yet. Fields are marked on a computer."
              : he ? "במסמך עדיין אין שדות. סמנו את הפרטים שמשתנים בין מסמך למסמך." : "The document has no fields yet. Mark the details that change between documents.",
            action: isMobile ? null : <Button size="sm" onClick={() => setBuilderOpen(true)}>{he ? "סמן שדות" : "Mark fields"}</Button>,
          }
        : !excelFile
          ? {
              tone: "todo", icon: ArrowDown, note: undefined,
              text: he ? `סומנו ${wordPlaceholders.length} שדות. עכשיו העלו קובץ אקסל עם הפרטים, או מלאו אותם ידנית.` : `${wordPlaceholders.length} fields are marked. Now upload an Excel file with the details, or fill them in by hand.`,
              action: <Button asChild size="sm" variant="outline"><Link to="/manual">{he ? "מילוי ידני" : "Fill in by hand"}</Link></Button>,
            }
          : excelError
            ? { tone: "error", icon: AlertCircle, text: excelError, note: undefined, action: null }
            : !excelData.length
              ? null
              : !selectedNames.length
                ? {
                    tone: "todo", icon: ArrowDown, note: unmatchedNote,
                    text: he ? `נשאר רק לבחור: סמנו ברשימה שלמטה את השמות שעבורם יופקו מסמכים (${names.length} בקובץ).` : `One step left: tick the names below to issue documents for (${names.length} in the file).`,
                    action: null,
                  }
                : {
                    tone: "ok", icon: CheckCircle2, note: unmatchedNote,
                    text: he ? `הכול מוכן: ${selectedNames.length === 1 ? "מסמך אחד" : `${selectedNames.length} מסמכים`}. לחצו למטה על ״הנפק PDF״ או ״הורד קובץ Word״.` : `All set: ${selectedNames.length} document(s). Press “Issue PDF” or “Download Word file” below.`,
                    action: null,
                  };

  return (
    <div className="min-h-screen bg-background">
      <Header language={language} onLanguageChange={setLanguage} />

      {/* Main Content */}
      <main className="container mx-auto px-4 py-12">
        {/* Hero Section */}
        <div className="text-center mb-12 max-w-3xl mx-auto">
          <h2 className="text-4xl font-bold mb-4 text-foreground">
            {t.heroTitle}
          </h2>
          <p className="text-lg text-muted-foreground">
            {t.heroDescription}
          </p>
        </div>

        {tourStep === "word" && (
          <TourHint target='[data-tour="word-upload"]' title={'העלו מסמך Word מוכן משלכם\nאו התנסו במסמך לדוגמה, וערכו אותו בעצמכם!'} onClose={endTour}>
            <Button size="sm" variant="secondary" className="mt-1" onClick={() => { setWordFile(createSampleDocx()); setBuilderOpen(true); }}>טען מסמך לדוגמה</Button>
          </TourHint>
        )}
        {tourStep === "excel" && !excelGuideOpen && (
          <TourHint target='[data-tour="excel-upload"], [data-tour="excel-guide"]' title="עכשיו העלו קובץ אקסל עם הפרטים" onClose={endTour}>
            הורידו אקסל מוכן לשדות שלכם, מלאו והעלו. בלי אקסל? מלאו ידנית.
          </TourHint>
        )}

        {/* File Upload Section */}
        <PrivacyBadge className="mb-4" />
        {isMobile && <MobileFieldsNotice tour={tourOn} onEndTour={endTour} />}
        <div className="grid md:grid-cols-2 gap-x-6 gap-y-2 mb-12 items-stretch">
            <div className={`order-1 flex flex-col gap-2 ${tourStep === "excel" ? "tour-glow" : ""}`}>
            <FileUploader
            tourTarget="excel-upload"
            className="min-h-[336px] md:h-[380px]"
            title={t.uploadExcel}
            description={t.uploadExcelDesc}
            accept=".xlsx,.xls"
            onFileSelect={setExcelFile}
            selectedFile={excelFile}
            language={language}
            onRemoveFile={excelFile ? removeExcelFile : undefined}
            removeLabel={t.removeFile}
            />
            <p className="text-center text-sm text-muted-foreground">
              {t.noExcelHint}{" "}
              <Link to="/manual" className="font-medium text-primary underline-offset-4 hover:underline">
                {t.noExcelManualLink}
              </Link>
            </p>
            </div>
            <FileUploader
              tourTarget="word-upload"
              className={`order-3 min-h-[336px] md:h-[380px] md:self-start md:order-2 ${tourStep === "word" ? "tour-glow" : ""}`}
              title={t.uploadWord}
              description={t.uploadWordDesc}
              accept=".docx,.doc"
              onFileSelect={setWordFile}
              selectedFile={wordFile}
              language={language}
              onRemoveFile={wordFile ? removeWordFile : undefined}
              removeLabel={t.removeFile}
              onEditFile={wordFile ? () => setBuilderOpen(true) : undefined}
              editLabel={
                language === "he"
                  ? wordPlaceholders.length
                    ? `המשך סימון שדות (סומנו ${wordPlaceholders.length})`
                    : "סמן שדות על המסמך"
                  : wordPlaceholders.length
                    ? `Continue marking fields (${wordPlaceholders.length} marked)`
                    : "Mark fields on the document"
              }
            />
          <div data-tour="excel-guide" className="order-2 md:order-3">
            <ExcelFormatGuide fields={wordPlaceholders} language={language} onOpenChange={setExcelGuideOpen} />
          </div>
        </div>
        <TemplateBuilder file={wordFile} open={builderOpen && !isMobile} onOpenChange={setBuilderOpen} onComplete={(f) => { fromEditor.current = f; setWordFile(f); }} onFinish={() => { if (!excelFile) { if (tourOn) endTour(); navigate("/manual"); } }} language={language} tourOn={tourOn} onEndTour={endTour} />

        {nextStep && (
          <div
            role="status"
            data-testid="next-step"
            dir={language === "he" ? "rtl" : "ltr"}
            className={`mx-auto mb-8 flex max-w-3xl flex-col items-center gap-3 rounded-xl border p-4 text-sm sm:flex-row ${nextStep.tone === "error" ? "border-destructive/40 bg-destructive/5" : "border-ring/50 bg-accent"}`}
          >
            <nextStep.icon aria-hidden className={`h-5 w-5 shrink-0 ${nextStep.tone === "error" ? "text-destructive" : "text-primary"}`} />
            <div className="min-w-0 flex-1 text-center sm:text-start">
              <p className="font-medium text-foreground">{nextStep.text}</p>
              {nextStep.note && <p className="mt-1 text-muted-foreground">{nextStep.note}</p>}
            </div>
            {nextStep.action}
          </div>
        )}

        {/* Column Selection */}
        <div ref={nextStepRef} className="scroll-mt-6">
        {excelFile && excelHeaders.length > 0 && (
          <ColumnSelector
            columns={excelHeaders}
            selectedColumn={selectedNameColumn}
            onColumnChange={setSelectedNameColumn}
            language={language}
          />
        )}
        </div>

        {/* Field Mapping Section */}
        {excelFile && wordFile && excelHeaders.length > 0 && wordPlaceholders.length > 0 && (
          <FieldMapping
            excelHeaders={excelHeaders}
            wordPlaceholders={wordPlaceholders}
            language={language}
          />
        )}

        {/* Processing Section */}
        {excelFile && wordFile && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1">
              <NameSelector
                key={selectedNameColumn}
                names={names}
                selectedNames={selectedNames}
                onSelectionChange={handleNameSelection}
                language={language}
                columnName={selectedNameColumn}
              />
              <div className="mt-6">
                <ExportOptions
                  disabled={selectedNames.length === 0}
                  selectedCount={selectedNames.length}
                  wordFile={wordFile}
                  excelData={excelData}
                  selectedNames={selectedNames}
                  nameColumn={selectedNameColumn}
                  language={language}
                  recoveryDraft={wordFile && excelFile ? { kind: "excel", wordFile, excelFile, excelData, selectedNames, nameColumn: selectedNameColumn, language } : undefined}
                />
              </div>
            </div>
            <div className="lg:col-span-2">
              <DocumentPreview
                templateName={wordFile.name}
                selectedName={selectedNames[0]}
                excelData={excelData}
                nameColumn={selectedNameColumn}
                wordFile={wordFile}
                language={language}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const Index = () => {
  const { ready, draft } = useIssueDraft("excel");
  return ready ? <ExcelWorkspace draft={draft} /> : <p role="status" className="p-8 text-center text-muted-foreground">משחזרים את העבודה…</p>;
};

export default Index;
