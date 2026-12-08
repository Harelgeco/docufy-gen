import { useState } from "react";
import { Upload, Wand2, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { translations, Language } from "@/lib/translations";

interface FileUploaderProps {
  title: string;
  description: string;
  accept: string;
  onFileSelect: (file: File) => void;
  selectedFile?: File;
  language: Language;
  /** Shown under the file name when the file can be edited in place. */
  onEditFile?: () => void;
  editLabel?: string;
  /** When given, a small "remove" button clears the selected file. */
  onRemoveFile?: () => void;
  removeLabel?: string;
  className?: string;
  tourTarget?: string;
}

export const FileUploader = ({
  title,
  description,
  accept,
  onFileSelect,
  selectedFile,
  language,
  onEditFile,
  editLabel,
  onRemoveFile,
  removeLabel,
  className = "",
  tourTarget,
}: FileUploaderProps) => {
  const t = translations[language];
  const [dragDepth, setDragDepth] = useState(0);
  const isDragging = dragDepth > 0;

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragDepth(0);
    const file = e.dataTransfer.files[0];
    if (file) onFileSelect(file);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelect(file);
  };

  return (
    <Card
      data-tour={tourTarget}
      onDragEnter={(e) => {
        e.preventDefault();
        setDragDepth((d) => d + 1);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => setDragDepth((d) => Math.max(0, d - 1))}
      onDrop={handleDrop}
      className={`p-8 border border-solid transition-all duration-200 ${className} ${
        isDragging
          ? "border-primary bg-primary/10 scale-[1.02] shadow-lg ring-4 ring-primary/20"
          : "bg-dropzone border-dropzone-border hover:border-gold"
      }`}
    >
      <div className="flex flex-col items-center justify-center space-y-4">
        <div
          className={`p-4 rounded-full transition-colors ${
            isDragging ? "bg-primary text-primary-foreground animate-bounce" : "bg-card text-dropzone-icon"
          }`}
        >
          <Upload className="w-8 h-8" />
        </div>
        <div className="text-center space-y-2">
          <h3 className="text-lg font-semibold text-foreground">{title}</h3>
          <p className={`text-sm ${isDragging ? "text-primary font-medium" : "text-muted-foreground"}`}>
            {isDragging
              ? language === "he"
                ? "שחרר את הקובץ כאן"
                : "Drop the file here"
              : description}
          </p>
        </div>
        <label className="cursor-pointer block w-full max-w-[360px]">
          <input
            type="file"
            accept={accept}
            onChange={handleFileInput}
            className="hidden"
          />
          <div className="flex items-center gap-2 px-8 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium">
            <span className="min-w-0 flex-1 text-center truncate" title={selectedFile?.name}>
              {selectedFile ? selectedFile.name : t.chooseFile}
            </span>
            {selectedFile && onRemoveFile && (
              <button
                type="button"
                onClick={(e) => {
                  // Keep the label from opening the file picker when clearing the file.
                  e.preventDefault();
                  e.stopPropagation();
                  onRemoveFile();
                }}
                title={removeLabel}
                aria-label={removeLabel}
                data-tour-keep=""
                className="shrink-0 rounded-full p-1 text-primary-foreground/85 transition-colors hover:bg-white/25 hover:text-primary-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </label>
        {selectedFile && onEditFile && (
          <button
            type="button"
            onClick={onEditFile}
            className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-accent/60 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-accent"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {editLabel}
          </button>
        )}
      </div>
    </Card>
  );
};
