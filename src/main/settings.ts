import { readFileSync } from "node:fs";
import type { Settings } from "../shared/api.ts";
import { writeSafely } from "./library.ts";

/** Phần chỉ tiến trình chính cần nhớ, không đưa sang giao diện. */
export interface Stored extends Settings {
  version: string;
  notifiedOn: string;
  window: {
    x: number;
    y: number;
    width: number;
    height: number;
    maximized: boolean;
  };
}

const DEFAULTS: Stored = {
  theme: "auto",
  zoom: 1,
  region: "bac",
  notify: true,
  remindDays: 7,
  autostart: false,
  backupDir: "",
  lastTree: "",
  view: {
    antique: true,
    horizontal: false,
    spouses: true,
    daughters: true,
    photos: true,
    colorBy: "gender",
    depth: 0,
  },
  version: "",
  notifiedOn: "",
  // NaN: chưa có vị trí cũ, cửa sổ tự nằm giữa màn hình. JSON ghi NaN thành null nên đọc lại vẫn đúng.
  window: { x: NaN, y: NaN, width: 1360, height: 860, maximized: false },
};

/** Giữ các khóa đã biết và đúng kiểu; còn lại dùng mặc định. */
function merge<T extends object>(base: T, raw: unknown): T {
  if (typeof raw !== "object" || raw === null) return base;
  const out = { ...base };
  for (const key of Object.keys(base) as (keyof T)[]) {
    const value = (raw as T)[key];
    if (typeof value !== typeof base[key]) continue;
    out[key] =
      typeof base[key] === "object"
        ? (merge(base[key] as object, value) as T[keyof T])
        : value;
  }
  return out;
}

export function openSettings(path: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    // Lần đầu mở, hoặc tệp hỏng: dùng mặc định.
  }
  let current = merge(DEFAULTS, raw);
  let writing: Promise<unknown> = Promise.resolve();
  return {
    get: () => current,
    set(patch: unknown): Promise<unknown> {
      current = merge(current, patch);
      const text = JSON.stringify(current, null, 2);
      writing = writing.then(() => writeSafely(path, text)).catch(() => {});
      return writing;
    },
    flush: () => writing,
  };
}
export type SettingsStore = ReturnType<typeof openSettings>;
