import { dateError } from "./dates.ts";
import { TEXT_FIELDS } from "./types.ts";
import type { ClanEvent, PDate, Person, Photo, Tree, Union } from "./types.ts";

type Raw = Record<string, unknown>;
const isObject = (x: unknown): x is Raw =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const text = (x: unknown, max = 50_000) =>
  typeof x === "string" && x.trim() ? x.trim().slice(0, max) : undefined;
const int = (x: unknown) => (Number.isInteger(x) ? (x as number) : undefined);

/** Mã người: chữ, số, gạch nối; không bắt đầu bằng gạch dưới để tránh `__proto__`. */
export const isId = (x: unknown): x is string =>
  typeof x === "string" && /^[A-Za-z0-9][\w-]{0,63}$/.test(x);
export const isPhotoFile = (x: unknown): x is string =>
  typeof x === "string" && /^[a-f0-9]{64}\.jpg$/.test(x);

function date(raw: unknown): PDate | undefined {
  if (!isObject(raw)) return undefined;
  const p: PDate = { d: int(raw.d), m: int(raw.m), y: int(raw.y) };
  if (!p.d && !p.m && !p.y) return undefined;
  if (raw.lunar === true) p.lunar = true;
  if (raw.lunar === true && raw.leap === true) p.leap = true;
  if (raw.about === true) p.about = true;
  return dateError(p) ? undefined : p;
}

/**
 * Đọc phả từ dữ liệu ngoài (tệp nhập, tệp trên đĩa): chỉ giữ trường hợp lệ,
 * bỏ liên kết tới người không tồn tại và cắt vòng lặp cha con.
 */
export function parseTree(raw: unknown): Tree {
  if (!isObject(raw) || !isObject(raw.people))
    throw new Error("Tệp này không phải tệp gia phả.");
  if (typeof raw.format === "number" && raw.format > 1)
    throw new Error(
      "Tệp được tạo bằng bản phần mềm mới hơn. Hãy cập nhật phần mềm rồi mở lại.",
    );

  const people: Record<string, Person> = {};
  for (const [id, value] of Object.entries(raw.people)) {
    if (!isId(id) || !isObject(value)) continue;
    const person: Person = {
      id,
      name: text(value.name, 200) ?? "Chưa rõ tên",
      gender: value.gender === "F" ? "F" : "M",
      father: text(value.father),
      mother: text(value.mother),
      order: int(value.order),
      birth: date(value.birth),
      death: date(value.death),
    };
    if (value.adopted === true) person.adopted = true;
    if (value.deceased === true) person.deceased = true;
    for (const field of TEXT_FIELDS) person[field] = text(value[field]);
    const photos = list(value.photos)
      .filter(isObject)
      .filter((p) => isPhotoFile(p.file))
      .map((p): Photo => ({
        file: p.file as string,
        caption: text(p.caption, 500),
      }));
    if (photos.length) person.photos = photos;
    if (isPhotoFile(value.grave)) person.grave = value.grave;
    people[id] = person;
  }
  const exists = (id: unknown): id is string =>
    typeof id === "string" && Object.hasOwn(people, id);

  for (const p of Object.values(people)) {
    if (!exists(p.father) || p.father === p.id) delete p.father;
    if (!exists(p.mother) || p.mother === p.id || p.mother === p.father)
      delete p.mother;
  }
  const done = new Set<string>();
  const cutLoops = (id: string, trail: Set<string>) => {
    if (done.has(id)) return;
    trail.add(id);
    for (const key of ["father", "mother"] as const) {
      const up = people[id][key];
      if (!up) continue;
      if (trail.has(up)) delete people[id][key];
      else cutLoops(up, trail);
    }
    trail.delete(id);
    done.add(id);
  };
  for (const id of Object.keys(people)) cutLoops(id, new Set());

  const unions: Union[] = [];
  const paired = new Set<string>();
  for (const u of list(raw.unions)) {
    if (!isObject(u) || !exists(u.a) || !exists(u.b) || u.a === u.b) continue;
    const key = [u.a, u.b].sort().join(" ");
    if (paired.has(key)) continue;
    paired.add(key);
    const union: Union = { a: u.a, b: u.b, date: date(u.date) };
    if (u.divorced === true) union.divorced = true;
    unions.push(union);
  }

  const events: ClanEvent[] = [];
  for (const e of list(raw.events)) {
    if (!isObject(e)) continue;
    const [d, m, title] = [int(e.d), int(e.m), text(e.title, 200)];
    const lunar = e.lunar !== false;
    if (!title || !d || !m || dateError({ d, m, lunar })) continue;
    events.push({
      id: isId(e.id) ? e.id : `E${events.length + 1}`,
      title,
      d,
      m,
      lunar,
      place: text(e.place, 500),
      note: text(e.note),
    });
  }

  const rootGen = int(raw.rootGen) ?? 1;
  return {
    format: 1,
    id: isId(raw.id) ? raw.id : crypto.randomUUID(),
    name: text(raw.name, 200) ?? "Gia phả",
    motto: text(raw.motto, 100),
    coupletRight: text(raw.coupletRight, 200),
    coupletLeft: text(raw.coupletLeft, 200),
    hometown: text(raw.hometown, 500),
    hall: text(raw.hall, 500),
    history: text(raw.history, 500_000),
    rules: text(raw.rules, 500_000),
    rootId: exists(raw.rootId) ? raw.rootId : undefined,
    rootGen: rootGen >= 1 && rootGen <= 200 ? rootGen : 1,
    people,
    unions,
    events,
    updatedAt: text(raw.updatedAt, 40) ?? new Date().toISOString(),
  };
}
