import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Eraser, Calendar, Image, Check } from "lucide-react";
import { translations, Language } from "@/lib/translations";
import { SmartFieldInput, isAutoFilledField, getFieldType } from "./SmartFieldInput";
import { ImageUploader, UploadedImage } from "./ImageUploader";

interface ManualFieldsFormProps {
  placeholders: string[];
  fieldValues: Record<string, string>;
  onFieldChange: (field: string, value: string) => void;
  onClear: () => void;
  language: Language;
  images: UploadedImage[];
  onImagesChange: (images: UploadedImage[]) => void;
  hasImagePlaceholder?: boolean;
}

export const ManualFieldsForm = ({
  placeholders,
  fieldValues,
  onFieldChange,
  onClear,
  language,
  images,
  onImagesChange,
  hasImagePlaceholder = false,
}: ManualFieldsFormProps) => {
  const t = translations[language];

  // Filter out auto-filled fields
  const visiblePlaceholders = placeholders.filter(
    (p) => !isAutoFilledField(p)
  );

  // Group placeholders: regular fields first, then images (from placeholders)
  const regularFields = visiblePlaceholders.filter(
    (p) => getFieldType(p) !== "images"
  );
  const imageFields = visiblePlaceholders.filter(
    (p) => getFieldType(p) === "images"
  );

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold text-foreground">{t.fillFields}</h3>
          <p className="text-sm text-muted-foreground">{t.fillFieldsDesc}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onClear}>
          <Eraser className="w-4 h-4 mr-2" />
          {t.clearFields}
        </Button>
      </div>

      {/* Auto-filled fields notice */}
      {placeholders.some(isAutoFilledField) && (
        <div className="mb-4 p-3 bg-accent rounded-lg border border-ring/40 flex items-center gap-2">
          <Calendar className="w-5 h-5 shrink-0 text-success" />
          <span className="text-sm font-medium text-foreground">
            {language === "he"
              ? "תאריך נוכחי יתמלא אוטומטית"
              : "Current date will be filled automatically"}
          </span>
        </div>
      )}

      <div className="space-y-5 max-h-[60vh] overflow-y-auto pr-2">
        {/* Regular fields */}
        {regularFields.map((placeholder) => (
          <div key={placeholder} className="space-y-3 rounded-xl border border-ring/40 bg-accent/50 p-3 transition-colors focus-within:border-ring focus-within:bg-accent">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={placeholder} className="inline-flex rounded-md bg-ring/20 px-2 py-1 text-sm font-semibold text-foreground">
                <bdi>{`<<${placeholder}>>`}</bdi>
              </Label>
              {fieldValues[placeholder]?.trim() && (
                <span role="status" aria-label={language === "he" ? `${placeholder} מולא` : `${placeholder} filled`} className="rounded-full bg-success/15 p-1 text-success">
                  <Check aria-hidden="true" className="h-4 w-4" />
                </span>
              )}
            </div>
            <SmartFieldInput
              fieldName={placeholder}
              value={fieldValues[placeholder] || ""}
              onChange={(value) => onFieldChange(placeholder, value)}
              language={language}
              className="border-ring/50 bg-card focus-visible:ring-ring"
            />
          </div>
        ))}

        {/* Image fields from placeholders */}
        {imageFields.map((placeholder) => (
          <div key={placeholder} className="space-y-2 pt-4 border-t">
            <Label htmlFor={placeholder} className="inline-flex rounded-md bg-ring/20 px-2 py-1 text-sm font-semibold text-foreground">
              <bdi>{`<<${placeholder}>>`}</bdi>
            </Label>
            <SmartFieldInput
              fieldName={placeholder}
              value=""
              onChange={() => {}}
              language={language}
              images={images}
              onImagesChange={onImagesChange}
            />
          </div>
        ))}

        {/* ALWAYS show image upload section for {%תמונות} placeholders */}
        {imageFields.length === 0 && hasImagePlaceholder && (
          <div className="space-y-2 pt-4 border-t">
            <Label className="text-sm font-medium flex items-center gap-2">
              <Image className="w-4 h-4" />
              {language === "he" ? "תמונות" : "Images"}
            </Label>
            <p className="text-xs text-muted-foreground mb-2">
              {language === "he"
                ? "התמונות יוכנסו ל-{%תמונות} במסמך"
                : "Images will be inserted into {%images} in the document"}
            </p>
            <ImageUploader
              images={images}
              onImagesChange={onImagesChange}
              language={language}
            />
          </div>
        )}
      </div>
    </Card>
  );
};
