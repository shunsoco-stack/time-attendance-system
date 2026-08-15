const jaDate = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
  timeZone: "Asia/Tokyo",
});

const jaShortDate = new Intl.DateTimeFormat("ja-JP", {
  month: "numeric",
  day: "numeric",
  weekday: "short",
  timeZone: "Asia/Tokyo",
});

const jaDateKey = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Tokyo",
});

const jaTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Tokyo",
});

export function localDateKey(date: Date): string {
  const parts = Object.fromEntries(
    jaDateKey.formatToParts(date).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function formatLongDate(value: Date | string): string {
  const date = typeof value === "string" ? new Date(`${value}T00:00:00+09:00`) : value;
  return jaDate.format(date);
}

export function formatShortDate(value: Date | string): string {
  const date = typeof value === "string" ? new Date(`${value}T00:00:00+09:00`) : value;
  return jaShortDate.format(date);
}

export function formatMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  return `${year}年${Number(month)}月`;
}

export function formatMinutes(minutes: number, compact = false): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (compact) return `${hours}:${String(rest).padStart(2, "0")}`;
  if (hours === 0) return `${rest}分`;
  return rest === 0 ? `${hours}時間` : `${hours}時間${rest}分`;
}

export function timeFromIso(value?: string | null): string {
  if (!value) return "—";
  return jaTime.format(new Date(value));
}

export function dateTimeFromIso(value: string): string {
  const date = new Date(value);
  return `${formatLongDate(date)} ${jaTime.format(date)}`;
}

export function initials(name: string): string {
  return name.replace(/[\s　]/g, "").slice(0, 2);
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
