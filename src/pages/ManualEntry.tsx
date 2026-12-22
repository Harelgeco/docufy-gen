import { useState, useEffect } from "react";
import { FileUploader } from "@/components/FileUploader";
import { ManualFieldsForm } from "@/components/ManualFieldsForm";
import { ManualDocumentPreview } from "@/components/ManualDocumentPreview";
import { ManualExportOptions } from "@/components/ManualExportOptions";
import { Header } from "@/components/Header";
import { toast } from "sonner";
import Docxtemplater from "docxtemplater";
import { explainDocumentError, fillOptions } from "@/lib/docxFill";
import PizZip from "pizzip";
import { translations, Language } from "@/lib/translations";
import { UploadedImage } from "@/components/ImageUploader";
import { useSharedWordFile } from "@/lib/wordFileStore";
import { TemplateBuilder } from "@/components/TemplateBuilder";
import { PrivacyBadge } from "@/components/PrivacyBadge";
import { MobileFieldsNotice } from "@/components/MobileFieldsNotice";
import { useIsMobile } from "@/hooks/use-mobile";
import { useIssueDraft } from "@/lib/useIssueDraft";
import type { IssueDraft } from "@/lib/issueRecovery";
import { Button } from "@/components/ui/button";
import { Link, useSearchParams } from "react-router-dom";
import { TourHint } from "@/components/TourHint";
import { AlertCircle, FileText, Upload, Wand2, X } from "lucide-react";

const ManualWorkspace = ({ draft }: { draft?: IssueDraft }) => {
  const [wordFile, setWordFile] = useSharedWordFile();
  const [placeholders, setPlaceholders] = useState<string[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>(draft?.fieldValues ?? {});
  const [images, setImages] = useState<UploadedImage[]>(() => (draft?.images ?? []).map((image) => ({ ...image, preview: URL.createObjectURL(image.file) })));
  const [hasImagePlaceholder, setHasImagePlaceholder] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [wordError, setWordError] = useState<string>();
  const [checkedFile, setCheckedFile] = useState<File>();
  const isMobile = useIsMobile();
  const [params] = useSearchParams();
  const [mobileTour, setMobileTour] = useState(() => params.get("tour") === "1");
  const [tourIntroDone, setTourIntroDone] = useState(false);
  const endMobileTour = () => { setMobileTour(false); localStorage.setItem("tour-done", "1"); };

  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem("preferred-language");
    return draft?.language ?? ((saved === "he" || saved === "en") ? saved : "he");
  });
  const t = translations[language];

  useEffect(() => {
    localStorage.setItem("preferred-language", language);
  }, [language]);

  useEffect(() => {
    if (wordFile) {
      parseWordTemplate(wordFile);
    }
  }, [wordFile]);

  const parseWordTemplate = async (file: File) => {
    setWordError(undefined);
    try {
      const data = await file.arrayBuffer();
      const zip = new PizZip(data);
      const doc = new Docxtemplater(zip, {
        ...fillOptions(),
      });

      // Read text directly from every Word part (body, headers, footers),
      // paragraph by paragraph, so placeholders split across runs/fields are found.
      const decode = (s: string) =>
        s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
         .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
      const parts = Object.keys(zip.files).filter((n) =>
        /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n)
      );
      let allText = doc.getFullText() + "\n";
      let imgTag = false;
      for (const name of parts) {
        const xml = zip.file(name)?.asText() || "";
        for (const para of xml.split(/<\/w:p>/)) {
          const texts = [...para.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => decode(m[1]));
          const line = texts.join("");
          allText += line + "\n";
          if (/\{%[^}]+\}/.test(line)) imgTag = true;
        }
      }
      setHasImagePlaceholder(imgTag);
      setCheckedFile(file);
      const matches = [...allText.matchAll(/<<([^<>]+)>>/g)].map((m) =>
        m[1].replace(/\s+/g, " ").trim()
      );

      if (matches.length) {
        const uniquePlaceholders = [...new Set(matches)].filter(Boolean);
        setPlaceholders(uniquePlaceholders);
        
        // Initialize empty field values
        const initialValues: Record<string, string> = {};
        uniquePlaceholders.forEach((p) => {
          initialValues[p] = "";
        });
        setFieldValues(wordFile === draft?.wordFile ? { ...initialValues, ...draft.fieldValues } : initialValues);
        
        toast.success(
          language === "he"
            ? `נמצאו ${uniquePlaceholders.length} שדות במסמך`
            : `Found ${uniquePlaceholders.length} fields in the document`
        );
      } else {
        setPlaceholders([]);
        setFieldValues({});
        setBuilderOpen(true);
      }
    } catch (error) {
      console.error("Error parsing Word template:", error);
      const message = explainDocumentError(error, language);
      setPlaceholders([]);
      setFieldValues({});
      setWordError(message);
      setCheckedFile(file);
      toast.error(message, { duration: 15000 });
    }
  };

  const handleFieldChange = (field: string, value: string) => {
    setFieldValues((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleClearFields = () => {
    const clearedValues: Record<string, string> = {};
    placeholders.forEach((p) => {
      clearedValues[p] = "";
    });
    setFieldValues(clearedValues);
    setImages([]);
  };

  const removeWordFile = () => {
    setWordFile(undefined);
    setPlaceholders([]);
    setFieldValues({});
    setHasImagePlaceholder(false);
    setWordError(undefined);
    setBuilderOpen(false);
  };

  const isFormValid =
    images.length > 0 || placeholders.some((p) => fieldValues[p]?.trim() !== "");

  const allFilled = placeholders.length > 0 && placeholders.every((p) => fieldValues[p]?.trim());

  const noFieldsHint = language === "he"
    ? isMobile
      ? "במסמך עדיין אין שדות. סימון השדות נעשה במחשב - פתחו את האתר במחשב, או החליפו למסמך שכבר סומנו בו שדות."
      : "במסמך עדיין אין שדות למילוי. סמנו את הפרטים שמשתנים בין מסמך למסמך, ואז מלאו אותם כאן."
    : "The document has no fields to fill in yet. Mark the details that change between documents, then fill them in here.";

  const uploadBlock = (
    <div className={wordFile ? "" : "max-w-xl mx-auto mb-12"}>
          {!wordFile && <PrivacyBadge className="mb-4" />}
          {isMobile && !wordFile && <MobileFieldsNotice />}
          {wordFile ? (
            <div dir={language === "he" ? "rtl" : "ltr"} className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium" title={wordFile.name}>{wordFile.name}</span>
              <label className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-primary" title={language === "he" ? "החלף קובץ" : "Replace file"}>
                <Upload className="h-4 w-4" />
                <input type="file" accept=".docx,.doc" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setWordFile(f); e.target.value = ""; }} />
              </label>
              <button
                type="button"
                onClick={removeWordFile}
                title={language === "he" ? "הסר קובץ" : "Remove file"}
                aria-label={language === "he" ? "הסר קובץ" : "Remove file"}
                data-tour-keep=""
                className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
              {!isMobile && (
                <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => setBuilderOpen(true)}>
                  <Wand2 className="h-3.5 w-3.5" />
                  {language === "he" ? (placeholders.length ? `ערוך שדות (${placeholders.length})` : "סמן שדות") : (placeholders.length ? `Edit fields (${placeholders.length})` : "Mark fields")}
                </Button>
              )}
            </div>
          ) : (
          <FileUploader
              title={t.uploadWord}
              description={t.uploadWordDesc}
              accept=".docx,.doc"
              onFileSelect={setWordFile}
              selectedFile={wordFile}
              language={language}
              className={wordFile ? "!p-4" : ""}
              onEditFile={wordFile ? () => setBuilderOpen(true) : undefined}
              editLabel={
                language === "he"
                  ? placeholders.length
                    ? `המשך סימון שדות (סומנו ${placeholders.length})`
                    : "סמן שדות על המסמך"
                  : placeholders.length
                    ? `Continue marking fields (${placeholders.length} marked)`
                    : "Mark fields on the document"
              }
            />
            )}
          <TemplateBuilder file={wordFile} open={builderOpen && !isMobile} onOpenChange={setBuilderOpen} onComplete={setWordFile} language={language} />
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <Header language={language} onLanguageChange={setLanguage} />

      <main className="container mx-auto px-4 py-12">
        {/* Hero Section */}
        <div className={`text-center max-w-3xl mx-auto ${wordFile ? "mb-6" : "mb-12"}`}>
          <h2 className={`font-bold text-foreground ${wordFile ? "text-2xl" : "text-4xl mb-4"}`}>
            {t.manualHeroTitle}
          </h2>
          {!wordFile && (
            <p className="text-lg text-muted-foreground">
              {t.manualHeroDescription}
            </p>
          )}
        </div>

        {!wordFile && uploadBlock}

        {wordFile && placeholders.length > 0 && (
          <div dir={language === "he" ? "rtl" : "ltr"} className="max-w-3xl mx-auto mb-8 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
            <p className="text-sm font-medium text-foreground">
              {language === "he" ? "צריכים להפיק את המסמך הזה לעשרות אנשים בבת אחת?" : "Need this document for dozens of people at once?"}
            </p>
            <Button asChild size="sm"><Link to="/excel">{language === "he" ? "עברו להפקה מאקסל ⚡" : "Switch to Excel ⚡"}</Link></Button>
          </div>
        )}

        {/* Form and Preview */}
        {wordFile && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 space-y-6 min-w-0">
              {uploadBlock}
              {mobileTour && isMobile && !tourIntroDone && (
                <TourHint target='[data-tour="manual-preview"]' title="הכנו לכם מסמך לדוגמה - השדות כבר מסומנים" onClose={endMobileTour}>
                  <p>במחשב מסמנים בעכבר את המקומות שמשתנים בכל מסמך. מהטלפון עשינו את זה בשבילכם - במכתב הזה סימנו:</p>
                  <div className="my-2 flex flex-wrap gap-1.5">
                    {placeholders.map((p) => <span key={p} className="rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{`<<${p}>>`}</span>)}
                  </div>
                  <p>גללו למטה למסמך וראו איפה כל שדה נמצא - בכל אחד מהם ייכנס הערך שתמלאו.</p>
                  <Button size="sm" className="mt-3 w-full" onClick={() => setTourIntroDone(true)}>הבנתי, בואו נמלא</Button>
                </TourHint>
              )}
              {mobileTour && isMobile && tourIntroDone && (
                <TourHint target={allFilled ? '[data-tour="manual-export"]' : undefined} title={allFilled ? "מעולה! עכשיו הפיקו את המסמך" : "מלאו מה ייכנס בכל שדה"} onClose={endMobileTour}>
                  {allFilled ? "לחצו על הפקת PDF או הורדת Word - המסמך ייצא עם הערכים שמילאתם." : "הקלידו שם, תעודת זהות, ציון ותאריך. התצוגה המקדימה למטה תתעדכן בהתאם."}
                </TourHint>
              )}
              {checkedFile === wordFile && (wordError || (!placeholders.length && !hasImagePlaceholder)) && (
                <div role="status" data-testid="next-step" dir={language === "he" ? "rtl" : "ltr"} className={`flex flex-col gap-3 rounded-xl border p-4 text-sm ${wordError ? "border-destructive/40 bg-destructive/5" : "border-ring/50 bg-accent"}`}>
                  <p className="flex items-start gap-2 font-medium text-foreground">
                    <AlertCircle aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${wordError ? "text-destructive" : "text-primary"}`} />
                    {wordError ?? noFieldsHint}
                  </p>
                  {!wordError && !isMobile && <Button size="sm" onClick={() => setBuilderOpen(true)}>{language === "he" ? "סמן שדות" : "Mark fields"}</Button>}
                </div>
              )}
              <div data-tour="manual-fields">
              <ManualFieldsForm
                placeholders={placeholders}
                fieldValues={fieldValues}
                onFieldChange={handleFieldChange}
                onClear={handleClearFields}
                language={language}
                images={images}
                onImagesChange={setImages}
                hasImagePlaceholder={hasImagePlaceholder}
              />
              </div>
              <div data-tour="manual-export">
              <ManualExportOptions
                disabled={!isFormValid}
                wordFile={wordFile}
                fieldValues={fieldValues}
                language={language}
                images={images}
                hint={wordError ?? (!placeholders.length && !hasImagePlaceholder ? noFieldsHint : language === "he" ? "כדי להפיק, מלאו לפחות שדה אחד בטופס שמעל." : "To issue, fill in at least one field in the form above.")}
              />
              </div>
            </div>
            <div data-tour="manual-preview" className="lg:col-span-2 min-w-0 overflow-x-auto">
              <ManualDocumentPreview
                wordFile={wordFile}
                fieldValues={mobileTour && isMobile && !tourIntroDone ? Object.fromEntries(placeholders.map((p) => [p, `<<${p}>>`])) : fieldValues}
                language={language}
                images={images}
              />
            </div>
          </div>
        )}

        {/* Empty state */}
        {!wordFile && (
          <div className="text-center py-12 text-muted-foreground">
            {t.uploadTemplateToStart}
          </div>
        )}
      </main>
    </div>
  );
};

const ManualEntry = () => {
  const { ready, draft } = useIssueDraft("manual");
  return ready ? <ManualWorkspace draft={draft} /> : <p role="status" className="p-8 text-center text-muted-foreground">משחזרים את העבודה…</p>;
};

export default ManualEntry;
