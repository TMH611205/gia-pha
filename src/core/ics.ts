import { addDays, lunarText, occasions } from "./dates.ts";
import { toJd, today } from "./lunar.ts";
import type { Solar } from "./lunar.ts";
import type { Tree } from "./types.ts";

const stamp = ({ d, m, y }: Solar) =>
  `${y}${String(m).padStart(2, "0")}${String(d).padStart(2, "0")}`;
const escape = (text: string) =>
  text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Chuẩn iCalendar giới hạn mỗi dòng 75 byte. */
function fold(line: string): string {
  let out = "";
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 73) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

/** Lịch giỗ và việc họ trong `years` năm tới, để nhập vào Google Calendar, Outlook, điện thoại. */
export function toIcs(
  tree: Tree,
  years: number,
  remindDays: number,
  now = today(),
): string {
  const list = occasions(tree, now, addDays(now, Math.round(years * 365.25)));
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Gia Pha//VI",
    `X-WR-CALNAME:${escape(tree.name)}`,
  ];
  for (const o of list) {
    if (o.kind === "sinhnhat") continue;
    const title = o.kind === "gio" ? `Giỗ ${o.title}` : o.title;
    const day = o.day.lunar ? `${lunarText(o.day)} âm lịch` : "";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${o.key}-${tree.id}@giapha`,
      `DTSTAMP:${stamp(now)}T000000Z`,
      `DTSTART;VALUE=DATE:${stamp(o.date)}`,
      `DTEND;VALUE=DATE:${stamp(addDays(o.date, 1))}`,
      `SUMMARY:${escape(title)}`,
      `DESCRIPTION:${escape([o.detail, day].filter(Boolean).join(", "))}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(title)}`,
      `TRIGGER:-P${remindDays}D`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR", "");
  return lines.map(fold).join("\r\n");
}

export const daysUntil = (date: Solar, now = today()) => toJd(date) - toJd(now);
