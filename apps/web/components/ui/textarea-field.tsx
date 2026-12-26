import type { TextareaHTMLAttributes } from "react";

export type TextareaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  hint?: string;
  fieldClassName?: string;
};

export function TextareaField({
  label,
  hint,
  className = "",
  fieldClassName = "",
  ...props
}: TextareaFieldProps) {
  return (
    <label className={["ui-field", fieldClassName].filter(Boolean).join(" ")}>
      <span className="ui-field__label">{label}</span>
      <textarea
        {...props}
        className={["ui-input", "ui-textarea", className].filter(Boolean).join(" ")}
      />
      {hint ? <small className="ui-field__hint">{hint}</small> : null}
    </label>
  );
}
