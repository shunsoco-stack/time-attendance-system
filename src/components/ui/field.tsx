import {
  cloneElement,
  isValidElement,
  useId,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "./cn";

type FieldControlProps = {
  id?: string;
  required?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "false" | "true";
  "aria-required"?: boolean;
};

export interface FieldProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  label: ReactNode;
  children: ReactElement<FieldControlProps>;
  id?: string;
  description?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  optionalLabel?: ReactNode;
}

/**
 * Labels and describes one form control. The child control receives id,
 * aria-describedby, aria-invalid, and aria-required automatically.
 */
export function Field({
  children,
  className,
  description,
  error,
  id,
  label,
  optionalLabel = "任意",
  required = false,
  ...props
}: FieldProps) {
  const generatedId = useId();
  const controlId = id ?? children.props.id ?? `field-${generatedId}`;
  const descriptionId = description ? `${controlId}-description` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [children.props["aria-describedby"], descriptionId, errorId]
    .filter(Boolean)
    .join(" ") || undefined;

  const control = isValidElement<FieldControlProps>(children)
    ? cloneElement(children, {
        id: controlId,
        required: children.props.required ?? required,
        "aria-required": required || undefined,
        "aria-invalid": error ? true : children.props["aria-invalid"],
        "aria-describedby": describedBy,
      })
    : children;

  return (
    <div className={cn("ui-field", className)} {...props}>
      <div className="ui-field__label-row">
        <label className="ui-field__label" htmlFor={controlId}>
          {label}
          {required ? <span className="ui-field__required">必須</span> : null}
        </label>
        {!required && optionalLabel ? <span className="ui-field__optional">{optionalLabel}</span> : null}
      </div>
      {control}
      {description ? (
        <div className="ui-field__description" id={descriptionId}>
          {description}
        </div>
      ) : null}
      {error ? (
        <div className="ui-field__error" id={errorId} role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}

export function FieldDescription({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("ui-field__description", className)} {...props} />;
}

export function FieldError({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("ui-field__error", className)} role="alert" {...props} />;
}
