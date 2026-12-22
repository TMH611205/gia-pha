// Bảng Excel: xuất ra, sửa trong Excel, nhập lại. Người có mã trùng thì được cập nhật.
import { formatDate, isDeceased, parseDate } from "./dates.ts";
import { marry, nextId } from "./edit.ts";
import { fold, relations } from "./relations.ts";
import { FIELD_LABELS, TEXT_FIELDS } from "./types.ts";
import type { PDate, Person, Tree } from "./types.ts";
import { isId, parseTree } from "./validate.ts";

export const HEADERS = [
  "Mã",
  "Họ và tên",
  "Giới tính",
  "Mã cha",
  "Mã mẹ",
  "Mã vợ/chồng",
  "Con thứ",
  "Ngày sinh",
  "Ngày mất",
  "Đã mất",
  ...TEXT_FIELDS.map((f) => FIELD_LABELS[f]),
];

export function toRows(tree: Tree): string[][] {
  const { gen, spouses } = relations(tree);
  const people = Object.values(tree.people).sort(
    (a, b) => (gen.get(a.id) ?? 999) - (gen.get(b.id) ?? 999),
  );
  return [
    HEADERS,
    ...people.map((p) => [
      p.id,
      p.name,
      p.gender === "M" ? "Nam" : "Nữ",
      p.father ?? "",
      p.mother ?? "",
      spouses(p.id)
        .map((s) => s.person.id)
        .join(", "),
      p.order ? String(p.order) : "",
      formatDate(p.birth),
      formatDate(p.death),
      isDeceased(p) ? "x" : "",
      ...TEXT_FIELDS.map((f) => p[f] ?? ""),
    ]),
  ];
}

export interface SheetResult {
  tree: Tree;
  added: number;
  updated: number;
  warnings: string[];
}

export function fromRows(base: Tree, rows: unknown[][]): SheetResult {
  const clean = (x: unknown) => (x == null ? "" : String(x).trim());
  const key = (x: unknown) => fold(clean(x)).replace(/[^a-z0-9]/g, "");
  const head = rows.findIndex((r) =>
    r.some((c) => ["hovaten", "hoten"].includes(key(c))),
  );
  if (head < 0)
    throw new Error(
      'Không tìm thấy cột "Họ và tên". Hãy dùng tệp mẫu để nhập đúng cột.',
    );
  const columns = new Map<string, number>();
  rows[head].forEach((c, i) => columns.set(key(c), i));
  const find = (label: string, ...others: string[]) =>
    [label, ...others].map(key).find((k) => columns.has(k));
  const col = {
    id: find("Mã"),
    name: find("Họ và tên", "Họ tên"),
    gender: find("Giới tính"),
    father: find("Mã cha", "Cha"),
    mother: find("Mã mẹ", "Mẹ"),
    spouse: find("Mã vợ/chồng", "Vợ/chồng"),
    order: find("Con thứ"),
    birth: find("Ngày sinh", "Năm sinh"),
    death: find("Ngày mất", "Năm mất"),
    deceased: find("Đã mất"),
  };

  const warnings: string[] = [];
  let tree: Tree = { ...base, people: { ...base.people } };
  const byCode = new Map<string, string>();
  const byName = new Map<string, string | null>();
  const note = (p: Person) => {
    byCode.set(p.id.toLowerCase(), p.id);
    const name = fold(p.name);
    byName.set(
      name,
      byName.has(name) && byName.get(name) !== p.id ? null : p.id,
    );
  };
  Object.values(base.people).forEach(note);

  const items: { id: string; line: number; cell: (k?: string) => unknown }[] =
    [];
  let added = 0;
  rows.slice(head + 1).forEach((row, i) => {
    const line = head + i + 2;
    const cell = (k?: string) => (k ? row[columns.get(k)!] : undefined);
    const name = clean(cell(col.name));
    if (!name) {
      if (row.some((c) => clean(c)))
        warnings.push(`Dòng ${line}: thiếu họ tên, đã bỏ qua.`);
      return;
    }
    const code = clean(cell(col.id));
    let id = byCode.get(code.toLowerCase());
    if (id && items.some((x) => x.id === id)) {
      warnings.push(`Dòng ${line}: mã ${code} bị trùng, đã bỏ qua dòng này.`);
      return;
    }
    if (!id) {
      id = isId(code) ? code : nextId(tree);
      added++;
    }
    const old: Person | undefined = tree.people[id];
    const text = (k: string | undefined, before?: string) =>
      k ? clean(cell(k)) || undefined : before;
    const date = (k: string | undefined, before?: PDate) => {
      if (!k) return before;
      const raw = cell(k);
      if (raw instanceof Date)
        return {
          d: raw.getUTCDate(),
          m: raw.getUTCMonth() + 1,
          y: raw.getUTCFullYear(),
        };
      if (!clean(raw)) return undefined;
      const parsed = parseDate(raw);
      if (!parsed)
        warnings.push(`Dòng ${line}: không đọc được ngày "${clean(raw)}".`);
      return parsed ?? before;
    };
    const genderText = key(cell(col.gender));
    const order = Number(clean(cell(col.order)));
    const person: Person = {
      ...old,
      id,
      name,
      gender: genderText
        ? ["nu", "f", "female", "gai"].includes(genderText)
          ? "F"
          : "M"
        : (old?.gender ?? "M"),
      order: col.order
        ? Number.isInteger(order) && order > 0
          ? order
          : undefined
        : old?.order,
      birth: date(col.birth, old?.birth),
      death: date(col.death, old?.death),
      deceased: col.deceased
        ? !!clean(cell(col.deceased)) &&
          !["khong", "0", "false"].includes(key(cell(col.deceased)))
        : old?.deceased,
    };
    for (const field of TEXT_FIELDS)
      person[field] = text(find(FIELD_LABELS[field]), old?.[field]);
    tree.people[id] = person;
    if (code) byCode.set(code.toLowerCase(), id);
    note(person);
    items.push({ id, line, cell });
  });

  // Liên kết sau khi đã biết mọi mã. Không có mã thì dò theo họ tên nếu tên là duy nhất.
  const lookup = (raw: unknown, line: number, what: string) => {
    const value = clean(raw);
    if (!value) return undefined;
    const id = byCode.get(value.toLowerCase()) ?? byName.get(fold(value));
    if (!id)
      warnings.push(
        `Dòng ${line}: không tìm thấy ${what} "${value}"${id === null ? " (trùng tên nhiều người, hãy dùng mã)" : ""}.`,
      );
    return id ?? undefined;
  };
  for (const { id, line, cell } of items) {
    const person = { ...tree.people[id] };
    if (col.father) person.father = lookup(cell(col.father), line, "cha");
    if (col.mother) person.mother = lookup(cell(col.mother), line, "mẹ");
    tree.people[id] = person;
    if (person.father && person.mother)
      tree = marry(tree, person.father, person.mother);
    for (const code of clean(cell(col.spouse)).split(/[,;]/)) {
      const mate = lookup(code, line, "vợ/chồng");
      if (mate && mate !== id) tree = marry(tree, id, mate);
    }
  }
  const result = parseTree(tree);
  const line = (row: string[]) => row.join("\t");
  const before = new Map(toRows(base).map((row) => [row[0], line(row)]));
  return {
    tree: result,
    added,
    // Chỉ đếm người có thông tin khác trước, không đếm mọi dòng trong bảng.
    updated: toRows(result).filter(
      (row) => before.has(row[0]) && before.get(row[0]) !== line(row),
    ).length,
    warnings,
  };
}
