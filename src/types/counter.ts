export type SyncStatus = "local" | "pending" | "synced";

/**
 * Core counter entity.
 * `id` is a stable unique identifier independent of display `order`.
 * Template placeholders ({1}, {2}, ...) ALWAYS resolve by sorted `order`, never `id`.
 */
export interface Counter {
  id: string;
  name: string;
  value: number;
  order: number;
  createdAt: string;
  updatedAt: string;
  /** Reserved for future cloud sync support */
  version?: number;
  syncStatus?: SyncStatus;
}

/**
 * Text template entity.
 * MVP stores a single active template, structured so multiple templates can be added later.
 */
export interface TemplateRecord {
  id: string;
  name: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  version?: number;
  syncStatus?: SyncStatus;
}

export interface AppSettings {
  activeTemplateId: string;
  hapticsEnabled: boolean;
  updatedAt: string;
}

export const DEFAULT_TEMPLATE_ID = "default";

export const DEFAULT_TEMPLATE_CONTENT =
  "일반 {1}명 / VIP {2}명 / 단체 {-2}명 / 예약 {-1}명\n{3}";

export const LEGACY_DEFAULT_TEMPLATE_CONTENT =
  "일반 {1}명 / VIP {2}명 / 단체 {3}명 / 예약 {4}명\n{5}";

export const DEFAULT_COUNTER_SEED_NAMES = ["일반", "VIP", "단체", "예약"];
