import {
  forwardRef,
  type HTMLAttributes,
  type TableHTMLAttributes,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from "react";
import { cn } from "./cn";

export interface TableContainerProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
}

export const TableContainer = forwardRef<HTMLDivElement, TableContainerProps>(
  function TableContainer({ className, label, ...props }, ref) {
    return (
      <div
        ref={ref}
        className={cn("ui-table-container", className)}
        role="region"
        aria-label={label}
        tabIndex={0}
        {...props}
      />
    );
  },
);

export interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  stackedOnMobile?: boolean;
}

export const Table = forwardRef<HTMLTableElement, TableProps>(function Table(
  { className, stackedOnMobile = false, ...props },
  ref,
) {
  return (
    <table
      ref={ref}
      className={cn("ui-table", stackedOnMobile && "ui-table--stacked", className)}
      {...props}
    />
  );
});

export function TableHeader({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={className} {...props} />;
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={className} {...props} />;
}

export function TableFooter({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tfoot className={className} {...props} />;
}

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={className} {...props} />;
}

export function TableHead({ className, scope = "col", ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={className} scope={scope} {...props} />;
}

export interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  label?: string;
  numeric?: boolean;
  actions?: boolean;
  muted?: boolean;
}

export function TableCell({
  actions = false,
  className,
  label,
  muted = false,
  numeric = false,
  ...props
}: TableCellProps) {
  return (
    <td
      className={cn(
        numeric && "ui-table__numeric",
        actions && "ui-table__actions",
        muted && "ui-table__muted",
        className,
      )}
      data-label={label}
      {...props}
    />
  );
}

export function TableCaption({ className, ...props }: HTMLAttributes<HTMLTableCaptionElement>) {
  return <caption className={className} {...props} />;
}
