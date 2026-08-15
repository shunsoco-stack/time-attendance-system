import { LoaderCircle } from "lucide-react";
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "./cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "link";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingLabel?: string;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  fullWidth?: boolean;
}

export function buttonClassName({
  className,
  fullWidth = false,
  size = "md",
  variant = "primary",
}: Pick<ButtonProps, "className" | "fullWidth" | "size" | "variant"> = {}): string {
  return cn(
    "ui-button",
    `ui-button--${variant}`,
    `ui-button--${size}`,
    fullWidth && "ui-button--wide",
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    children,
    className,
    disabled,
    endIcon,
    fullWidth = false,
    isLoading = false,
    loadingLabel = "処理中",
    size = "md",
    startIcon,
    type = "button",
    variant = "primary",
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClassName({ className, fullWidth, size, variant })}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      data-loading={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <LoaderCircle className="ui-spinner" aria-hidden="true" />
      ) : startIcon ? (
        <span aria-hidden="true">{startIcon}</span>
      ) : null}
      <span>{isLoading ? loadingLabel : children}</span>
      {!isLoading && endIcon ? <span aria-hidden="true">{endIcon}</span> : null}
    </button>
  );
});
