import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge optional class names while keeping component overrides predictable. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
