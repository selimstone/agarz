import type { InputHTMLAttributes } from "react";

export type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  fieldClassName?: string;
};

export function Field({
  label,
  hint,
  className = "",
  fieldClassName = "",
  ...props
}: FieldProps) {
  return (
    <label className={["ui-field", fieldClassName].filter(Boolean).join(" ")}>
      <span className="ui-field__label">{label}</span>
      <input
        {...props}
        className={["ui-input", className].filter(Boolean).join(" ")}
      />
      {hint ? <small className="ui-field__hint">{hint}</small> : null}
    </label>
  );
}
