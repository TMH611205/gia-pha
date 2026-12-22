import {
  anniversary,
  fromJd,
  lunarMonth,
  lunarToSolar,
  solarToLunar,
  toJd,
  today,
} from "./lunar.ts";
import type { Lunar, Solar } from "./lunar.ts";
import { fold, relations } from "./relations.ts";
import type { PDate, Person, Tree } from "./types.ts";

export function formatDate(p?: PDate): string {
  if (!p || !(p.d || p.m || p.y)) return "";
  const text =
    p.m && !p.d && !p.y
      ? `tháng ${p.m}`
      : [p.d, p.m, p.y].filter(Boolean).join("/");
  return `${p.about ? "khoảng " : ""}${text}${p.lunar ? " ÂL" : ""}${p.lunar && p.leap ? " nhuận" : ""}`;
}

/** Đọc ngày người dùng gõ: "12/3/1950", "3/1950", "1950", "12/3 âm lịch", "khoảng 1950". */
export function parseDate(input: unknown): PDate | undefined {
  const text = fold(String(input ?? "")).trim();
  const n = (text.match(/\d+/g) ?? []).map(Number);
  if (n.length === 0 || n.length > 3) return undefined;
  if (n.length === 3 && n[0] > 31) n.reverse();
  const p: PDate = {};
  if (n.length === 3) [p.d, p.m, p.y] = n;
  else if (n.length === 2 && n[1] > 31) [p.m, p.y] = n;
  else if (n.length === 2) [p.d, p.m] = n;
  else if (n[0] > 31) p.y = n[0];
  else p.m = n[0];
  if (/\b(al|am)\b/.test(text)) p.lunar = true;
  if (p.lunar && /\bnhuan\b/.test(text)) p.leap = true;
  if (/^(khoang|~|k\.|abt)/.test(text)) p.about = true;
  return dateError(p) ? undefined : p;
}

/** Lý do ngày không hợp lệ, hoặc undefined nếu dùng được. */
export function dateError(p?: PDate): string | undefined {
  if (!p) return undefined;
  const { d, m, y } = p;
  if (m !== undefined && (m < 1 || m > 12)) return "Tháng phải từ 1 đến 12.";
  if (y !== undefined && (y < 1 || y > 2199)) return "Năm phải từ 1 đến 2199.";
  if (d === undefined) return undefined;
  if (!m) return "Có ngày thì cần nhập cả tháng.";
  if (d < 1 || d > (p.lunar ? 30 : 31))
    return `Ngày phải từ 1 đến ${p.lunar ? 30 : 31}.`;
  if (!p.lunar) {
    const back = fromJd(toJd({ d, m, y: y ?? 2000 }));
    return back.d === d
      ? undefined
      : `Tháng ${m}${y ? `/${y}` : ""} không có ngày ${d}.`;
  }
  if (!y) return undefined;
  const month = lunarMonth(m, y, p.leap);
  if (!month) return `Năm ${y} không nhuận tháng ${m}.`;
  return d > month.length
    ? `Tháng ${m} âm năm ${y} chỉ có ${month.length} ngày.`
    : undefined;
}

export function toSolar(p?: PDate): Solar | null {
  if (!p?.d || !p.m || !p.y) return null;
  const { d, m, y } = p;
  return p.lunar ? lunarToSolar({ d, m, y, leap: !!p.leap }) : { d, m, y };
}

export function toLunar(p?: PDate): Lunar | null {
  const solar = toSolar(p);
  return solar && solarToLunar(solar);
}

/** Năm âm lịch của một ngày, để tính tuổi ta. Sinh trước Tết thì vẫn thuộc năm cũ. */
const lunarYear = (p?: PDate) => toLunar(p)?.y ?? p?.y;

const WEEKDAYS = [
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
  "Chủ Nhật",
];
export const weekday = (s: Solar) => WEEKDAYS[toJd(s) % 7];
export const solarText = (s: Solar) => `${s.d}/${s.m}/${s.y}`;
export const lunarText = (l: Pick<Lunar, "d" | "m">) =>
  `${l.d <= 10 ? `mồng ${l.d}` : l.d} tháng ${l.m === 1 ? "Giêng" : l.m === 12 ? "Chạp" : l.m}`;

/** Ngày giỗ theo âm lịch, suy từ ngày mất. */
export function memorialDay(p: Person): { d: number; m: number } | undefined {
  const { death } = p;
  if (!death?.d || !death.m) return undefined;
  if (death.lunar) return { d: death.d, m: death.m };
  const lunar = toLunar(death);
  return lunar ? { d: lunar.d, m: lunar.m } : undefined;
}

export const isDeceased = (p: Person) => !!(p.deceased || p.death);

/** Tuổi người còn sống, hoặc tuổi ta lúc mất. */
export function ageText(p: Person, now = today()): string {
  const { birth } = p;
  if (!birth?.y) return "";
  if (isDeceased(p)) {
    if (!p.death?.y) return "";
    const age = lunarYear(p.death)! - lunarYear(birth)! + 1;
    if (age < 1) return "";
    return `${age >= 60 ? "hưởng thọ" : "hưởng dương"} ${age} tuổi`;
  }
  const solar = toSolar(birth);
  const passed =
    !solar || now.m > solar.m || (now.m === solar.m && now.d >= solar.d);
  const age = now.y - (solar?.y ?? birth.y) - (passed ? 0 : 1);
  return age >= 0 && age <= 120 ? `${age} tuổi` : "";
}

/** "1921 – 1989", "sinh 1950", "mất 1989". */
export function lifeText(p: Person): string {
  const [from, to] = [p.birth?.y, p.death?.y];
  if (from && to) return `${from} – ${to}`;
  if (from) return isDeceased(p) ? `${from} – ?` : `sinh ${from}`;
  if (to) return `mất ${to}`;
  return "";
}

export interface Occasion {
  key: string;
  kind: "gio" | "sinhnhat" | "viecho";
  title: string;
  /** "Giỗ đầu", "Giỗ lần thứ 12", "Tròn 70 tuổi"... */
  detail: string;
  date: Solar;
  jd: number;
  /** Ngày gốc để nhắc lại hằng năm. */
  day: { d: number; m: number; lunar: boolean };
  personId?: string;
}

/** Mọi ngày giỗ, sinh nhật, việc họ trong khoảng [from, to]. */
export function occasions(tree: Tree, from: Solar, to: Solar): Occasion[] {
  const [start, end] = [toJd(from), toJd(to)];
  const found: Occasion[] = [];
  const add = (
    base: Omit<Occasion, "date" | "jd" | "detail" | "key">,
    key: string,
    detail: (year: number) => string | null,
  ) => {
    const { d, m, lunar } = base.day;
    const first = lunar ? solarToLunar(from).y : from.y;
    const last = lunar ? solarToLunar(to).y : to.y;
    for (let y = first; y <= last; y++) {
      const date = lunar
        ? anniversary(d, m, y)
        : // Sinh 29/2 thì năm không nhuận lùi về 28/2.
          { d: dateError({ d, m, y }) ? 28 : d, m, y };
      const jd = toJd(date);
      const text = jd >= start && jd <= end ? detail(y) : null;
      if (text !== null)
        found.push({ ...base, key: `${key}-${y}`, date, jd, detail: text });
    }
  };

  for (const p of Object.values(tree.people)) {
    if (isDeceased(p)) {
      const day = memorialDay(p);
      if (!day) continue;
      const died = p.death?.lunar ? p.death.y : toLunar(p.death)?.y;
      add(
        {
          kind: "gio",
          title: p.name,
          day: { ...day, lunar: true },
          personId: p.id,
        },
        `gio-${p.id}`,
        (year) => {
          if (!died) return "Ngày giỗ";
          const n = year - died;
          if (n < 1) return null;
          return n === 1 ? "Giỗ đầu" : n === 2 ? "Giỗ hết" : `Giỗ lần thứ ${n}`;
        },
      );
    } else if (p.birth?.d && p.birth.m) {
      const { d, m, y, lunar } = p.birth;
      add(
        {
          kind: "sinhnhat",
          title: p.name,
          day: { d, m, lunar: !!lunar },
          personId: p.id,
        },
        `sn-${p.id}`,
        (year) =>
          !y ? "Sinh nhật" : year > y ? `Tròn ${year - y} tuổi` : null,
      );
    }
  }
  for (const e of tree.events)
    add(
      {
        kind: "viecho",
        title: e.title,
        day: { d: e.d, m: e.m, lunar: e.lunar },
      },
      `vh-${e.id}`,
      () => e.place ?? "Việc họ",
    );
  return found.sort(
    (a, b) => a.jd - b.jd || a.title.localeCompare(b.title, "vi"),
  );
}

export const addDays = (date: Solar, days: number) => fromJd(toJd(date) + days);

/** Các cụ đến tuổi mừng thọ (70, 75, 80...) trong năm âm lịch y, tính tuổi ta. */
export function longevity(tree: Tree, y: number) {
  const { gen } = relations(tree);
  return Object.values(tree.people)
    .filter((p) => !isDeceased(p) && p.birth?.y && !p.birth.about)
    .map((person) => ({ person, age: y - lunarYear(person.birth)! + 1 }))
    .filter(({ age }) => age >= 70 && age <= 120 && age % 5 === 0)
    .sort(
      (a, b) =>
        b.age - a.age ||
        (gen.get(a.person.id) ?? 0) - (gen.get(b.person.id) ?? 0),
    );
}
