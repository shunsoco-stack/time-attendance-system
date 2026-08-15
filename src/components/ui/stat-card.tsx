import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type StatCardTone = "accent" | "info" | "success" | "warning" | "danger";

export interface StatCardProps extends HTMLAttributes<HTMLDivElement> {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  icon?: ReactNode;
  support?: ReactNode;
  tone?: StatCardTone;
}

export function StatCard({
  className,
  icon,
  label,
  support,
  tone = "accent",
  unit,
  value,
  ...props
}: StatCardProps) {
  return (
    <div className={cn("ui-stat-card", `ui-stat-card--${tone}`, className)} {...props}>
      <div className="ui-stat-card__top">
        <span className="ui-stat-card__label">{label}</span>
        {icon ? <span className="ui-stat-card__icon" aria-hidden="true">{icon}</span> : null}
      </div>
      <div>
        <div className="ui-stat-card__value-row">
          <strong className="ui-stat-card__value">{value}</strong>
          {unit ? <span className="ui-stat-card__unit">{unit}</span> : null}
        </div>
        {support ? <div className="ui-stat-card__support">{support}</div> : null}
      </div>
    </div>
  );
}
