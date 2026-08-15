import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type FeedbackTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface FeedbackBannerProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  tone?: FeedbackTone;
}

const defaultIcons: Record<FeedbackTone, ReactNode> = {
  neutral: <Info />,
  info: <Info />,
  success: <CheckCircle2 />,
  warning: <TriangleAlert />,
  danger: <AlertCircle />,
};

export function FeedbackBanner({
  action,
  className,
  description,
  icon,
  title,
  tone = "neutral",
  ...props
}: FeedbackBannerProps) {
  return (
    <div
      className={cn("ui-feedback", `ui-feedback--${tone}`, className)}
      role={tone === "danger" ? "alert" : "status"}
      {...props}
    >
      <span className="ui-feedback__icon" aria-hidden="true">
        {icon ?? defaultIcons[tone]}
      </span>
      <div>
        <div className="ui-feedback__title">{title}</div>
        {description ? <div className="ui-feedback__description">{description}</div> : null}
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  );
}
