import type { InputHTMLAttributes, LabelHTMLAttributes } from "react";

export function Field({
  label,
  hint,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  wrapperProps?: LabelHTMLAttributes<HTMLLabelElement>;
}) {
  const { wrapperProps } = props as typeof props & {
    wrapperProps?: LabelHTMLAttributes<HTMLLabelElement>;
  };
  const inputProps = { ...props };
  delete (
    inputProps as { wrapperProps?: LabelHTMLAttributes<HTMLLabelElement> }
  ).wrapperProps;

  return (
    <label
      {...wrapperProps}
      className={["ui-field", wrapperProps?.className ?? ""]
        .filter(Boolean)
        .join(" ")}
    >
      <span className="ui-field__label">{label}</span>
      <input
        {...inputProps}
        className={["ui-input", className].filter(Boolean).join(" ")}
      />
      {hint ? <small className="ui-field__hint">{hint}</small> : null}
    </label>
  );
}
