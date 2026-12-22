// Bảng Excel: xuất ra, sửa trong Excel, nhập lại. Người có mã trùng thì được cập nhật.
import { formatDate, isDeceased, parseDate } from "./dates.ts";
import { marry, nextId } from "./edit.ts";
import { today } from "./lunar.ts";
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
  "Ngày cưới",
  "Mã vợ/chồng đã ly hôn",
  "Con thứ",
  "Con nuôi",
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
    ...people.map((p) => {
      const mates = spouses(p.id);
      const wed = mates.map((s) => formatDate(s.union.date));
      const codes = (list: typeof mates) =>
        list.map((s) => s.person.id).join(", ");
      return [
        p.id,
        p.name,
        p.gender === "M" ? "Nam" : "Nữ",
        p.father ?? "",
        p.mother ?? "",
        codes(mates),
        // Nhiều vợ hoặc chồng thì các ngày xếp theo thứ tự cột mã, thiếu ngày thì để trống giữa hai dấu phẩy.
        wed.some(Boolean) ? wed.join(", ") : "",
        codes(mates.filter((s) => s.union.divorced)),
        p.order ? String(p.order) : "",
        p.adopted ? "x" : "",
        formatDate(p.birth),
        formatDate(p.death),
        isDeceased(p) ? "x" : "",
        ...TEXT_FIELDS.map((f) => p[f] ?? ""),
      ];
    }),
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
    wed: find("Ngày cưới"),
    divorced: find("Mã vợ/chồng đã ly hôn", "Đã ly hôn", "Ly hôn"),
    order: find("Con thứ"),
    adopted: find("Con nuôi"),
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

  const readDate = (raw: unknown, line: number, before?: PDate) => {
    if (raw instanceof Date) {
      const p = {
        d: raw.getUTCDate(),
        m: raw.getUTCMonth() + 1,
        y: raw.getUTCFullYear(),
      };
      // Gõ "10/2" thì Excel tự thêm năm nay, gõ "3/1910" thì tự thêm ngày 1.
      if (p.d === 1 || p.y >= today().y - 1)
        warnings.push(
          `Dòng ${line}: Excel ghi ngày ${formatDate(p)}. Nếu lúc gõ không có đủ ngày, tháng, năm thì hãy sửa lại.`,
        );
      return p;
    }
    if (!clean(raw)) return undefined;
    const parsed = parseDate(raw);
    if (!parsed)
      warnings.push(`Dòng ${line}: không đọc được ngày "${clean(raw)}".`);
    return parsed ?? before;
  };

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
    const date = (k: string | undefined, before?: PDate) =>
      k ? readDate(cell(k), line, before) : before;
    const yes = (k: string | undefined, before?: boolean) =>
      k
        ? !!clean(cell(k)) && !["khong", "0", "false"].includes(key(cell(k)))
        : before;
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
      deceased: yes(col.deceased, old?.deceased),
      adopted: yes(col.adopted, old?.adopted),
    };
    for (const field of TEXT_FIELDS)
      person[field] = text(find(FIELD_LABELS[field]), old?.[field]);
    tree.people[id] = person;
    const { death } = person;
    if (col.death && death?.d && !death.y && !death.lunar)
      warnings.push(
        `Dòng ${line}: ngày mất ${formatDate(death)} không ghi ÂL nên chưa tính được ngày giỗ. Nếu là ngày âm thì gõ ${formatDate({ ...death, lunar: true })}.`,
      );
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
  /** Các cặp vợ chồng đã gặp ở một dòng trước. */
  const met = new Set<string>();
  const union = (of: Tree, a: string, b: string) =>
    of.unions.find((u) => (u.a === a && u.b === b) || (u.a === b && u.b === a));
  for (const { id, line, cell } of items) {
    const person = { ...tree.people[id] };
    if (col.father) person.father = lookup(cell(col.father), line, "cha");
    if (col.mother) person.mother = lookup(cell(col.mother), line, "mẹ");
    tree.people[id] = person;
    if (person.father && person.mother)
      tree = marry(tree, person.father, person.mother);
    const split = (raw: unknown) => clean(raw).split(/[,;]/);
    const mates = split(cell(col.spouse)).map((code) =>
      lookup(code, line, "vợ/chồng"),
    );
    const wed = cell(col.wed);
    const dates = (wed instanceof Date ? [wed] : split(wed)).map((x) =>
      readDate(x, line),
    );
    if (dates.some((date, i) => date && !mates[i]))
      warnings.push(`Dòng ${line}: có ngày cưới nhưng thiếu mã vợ/chồng.`);
    // Đánh "x" thay cho mã nghĩa là đã ly hôn với mọi người ghi ở cột vợ/chồng.
    const left =
      key(cell(col.divorced)) === "x"
        ? mates
        : split(cell(col.divorced)).map((code) =>
            lookup(code, line, "vợ/chồng đã ly hôn"),
          );
    for (const mate of new Set([...mates, ...left])) {
      if (!mate || mate === id) continue;
      // Một cặp nằm ở hai dòng: sửa ở dòng nào cũng nhận, xóa thì phải xóa cả hai.
      const pair = [id, mate].sort().join(" ");
      const known = met.has(pair) ? union(tree, id, mate) : undefined;
      met.add(pair);
      const date = dates[mates.indexOf(mate)];
      const changed =
        formatDate(date) !== formatDate(union(base, id, mate)?.date);
      tree = marry(tree, id, mate, {
        ...(col.wed && {
          date: date && changed ? date : (known?.date ?? date),
        }),
        ...(col.divorced && {
          divorced: known?.divorced || left.includes(mate) || undefined,
        }),
      });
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
