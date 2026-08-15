"use client";

import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "./button";
import { cn } from "./cn";

export type ToastTone = "info" | "success" | "warning" | "danger";

export interface ToastOptions {
  title: ReactNode;
  description?: ReactNode;
  tone?: ToastTone;
  duration?: number;
  action?: ReactNode;
}

interface ToastRecord extends ToastOptions {
  id: string;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const toastIcons = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  danger: AlertCircle,
} satisfies Record<ToastTone, typeof Info>;

export interface ToastProps extends ToastOptions {
  onDismiss?: () => void;
  closeLabel?: string;
  className?: string;
}

export function Toast({
  action,
  className,
  closeLabel = "通知を閉じる",
  description,
  duration = 5000,
  onDismiss,
  title,
  tone = "info",
}: ToastProps) {
  const Icon = toastIcons[tone];
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || duration <= 0 || !onDismiss) return;
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDismiss, paused]);

  return (
    <div
      className={cn("ui-toast", `ui-toast--${tone}`, className)}
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <span className="ui-toast__icon" aria-hidden="true"><Icon /></span>
      <div>
        <div className="ui-toast__title">{title}</div>
        {description ? <div className="ui-toast__description">{description}</div> : null}
        {action ? <div className="ui-empty-state__action">{action}</div> : null}
      </div>
      {onDismiss ? (
        <Button
          className="ui-toast__close"
          variant="ghost"
          size="icon"
          onClick={onDismiss}
          aria-label={closeLabel}
        >
          <X aria-hidden="true" />
        </Button>
      ) : <span />}
    </div>
  );
}

export interface ToastProviderProps {
  children: ReactNode;
  closeLabel?: string;
  limit?: number;
}

export function ToastProvider({ children, closeLabel = "通知を閉じる", limit = 4 }: ToastProviderProps) {
  const [items, setItems] = useState<ToastRecord[]>([]);
  const providerId = useId().replaceAll(":", "");
  const counter = useRef(0);

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const dismissAll = useCallback(() => setItems([]), []);

  const toast = useCallback((options: ToastOptions) => {
    counter.current += 1;
    const id = `${providerId}-${counter.current}`;
    setItems((current) => [...current, { ...options, id }].slice(-Math.max(1, limit)));
    return id;
  }, [limit, providerId]);

  const value = useMemo(() => ({ dismiss, dismissAll, toast }), [dismiss, dismissAll, toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="ui-toast-viewport" aria-label="通知">
        {items.map((item) => (
          <Toast
            key={item.id}
            {...item}
            closeLabel={closeLabel}
            onDismiss={() => dismiss(item.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast は ToastProvider の内側で使用してください。");
  return context;
}
