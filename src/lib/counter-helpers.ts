import type { Counter } from "@/types/counter";

/**
 * Generates a default counter name like "카운터 1", "카운터 2", ...
 * Uses the smallest unused positive integer starting from 1 so deletions
 * don't create awkward jumps.
 */
export function getNextDefaultCounterName(counters: Counter[]): string {
  const existing = new Set(counters.map((c) => c.name.trim()));
  let index = 1;
  while (existing.has(`카운터 ${index}`)) {
    index += 1;
  }
  return `카운터 ${index}`;
}

export function sanitizeCounterName(raw: string): string {
  return raw.replace(/\r?\n/g, " ").trim();
}

export function triggerHaptic(pattern: number | number[] = 8): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration failures on unsupported devices
    }
  }
}
