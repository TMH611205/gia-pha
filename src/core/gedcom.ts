// GEDCOM 5.5.1: định dạng trao đổi với các phần mềm gia phả khác.
import { formatDate, isDeceased, parseDate, toSolar } from "./dates.ts";
import { createTree, marry } from "./edit.ts";
import { fold } from "./relations.ts";
import type { PDate, Person, TextField, Tree } from "./types.ts";
import { parseTree } from "./validate.ts";

const MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");

/** Trường chữ và thẻ GEDCOM tương ứng; thẻ bắt đầu bằng "_" là thẻ riêng của phần mềm này. */
const TAGS: [TextField, string][] = [
  ["job", "OCCU"],
  ["education", "EDUC"],
  ["titles", "TITL"],
  ["bio", "NOTE"],
  ["hanNom", "_HANNOM"],
  ["taboo", "_HUY"],
  ["courtesy", "_TU"],
  ["pseudonym", "_HIEU"],
  ["posthumous", "_THUY"],
  ["hometown", "_QUE"],
  ["branch", "_CHI"],
];

const plain = ({ d, m, y }: PDate) =>
  [d, m && MONTHS[m - 1], y].filter(Boolean).join(" ");

function dateValue(p?: PDate): string | undefined {
  if (!p || !(p.d || p.m || p.y)) return undefined;
  if (!p.lunar) return `${p.about ? "ABT " : ""}${plain(p)}`;
  const solar = toSolar(p);
  const phrase = `(${formatDate(p)})`;
  return solar ? `INT ${plain(solar)} ${phrase}` : phrase;
}

export function toGedcom(tree: Tree): string {
  const out: string[] = [];
  const put = (level: number, tag: string, value?: string) => {
    if (value === undefined) {
      out.push(`${level} ${tag}`);
      return;
    }
    value.split(/\r?\n/).forEach((line, i) => {
      const parts = line.match(/.{1,120}/gsu) ?? [""];
      parts.forEach((part, j) => {
        const text = part.replace(/@/g, "@@");
        if (i === 0 && j === 0) out.push(`${level} ${tag} ${text}`.trimEnd());
        else out.push(`${level + 1} ${j === 0 ? "CONT" : "CONC"} ${text}`);
      });
    });
  };

  put(0, "HEAD");
  put(1, "SOUR", "GIAPHA");
  put(1, "GEDC");
  put(2, "VERS", "5.5.1");
  put(2, "FORM", "LINEAGE-LINKED");
  put(1, "CHAR", "UTF-8");
  out.push("1 SUBM @U1@", "0 @U1@ SUBM");
  put(1, "NAME", tree.name);

  interface Family {
    id: string;
    father?: string;
    mother?: string;
    kids: Person[];
    date?: PDate;
    divorced?: boolean;
  }
  const families = new Map<string, Family>();
  const family = (father?: string, mother?: string) => {
    const key = `${father ?? ""}+${mother ?? ""}`;
    let found = families.get(key);
    if (!found) {
      found = { id: `F${families.size + 1}`, father, mother, kids: [] };
      families.set(key, found);
    }
    return found;
  };
  for (const u of tree.unions) {
    const flip =
      tree.people[u.a].gender === "F" && tree.people[u.b].gender === "M";
    const f = flip ? family(u.b, u.a) : family(u.a, u.b);
    f.date = u.date;
    f.divorced = u.divorced;
  }
  for (const p of Object.values(tree.people))
    if (p.father || p.mother) family(p.father, p.mother).kids.push(p);

  const childOf = new Map<string, Family>();
  const spouseIn = new Map<string, Family[]>();
  for (const f of families.values()) {
    for (const kid of f.kids) childOf.set(kid.id, f);
    for (const id of [f.father, f.mother])
      if (id) spouseIn.set(id, [...(spouseIn.get(id) ?? []), f]);
  }

  for (const p of Object.values(tree.people)) {
    out.push(`0 @${p.id}@ INDI`);
    const [surname, ...given] = p.name.split(/\s+/);
    put(1, "NAME", `/${surname}/ ${given.join(" ")}`);
    put(1, "SEX", p.gender);
    if (p.birth || p.birthPlace) {
      put(1, "BIRT");
      const value = dateValue(p.birth);
      if (value) put(2, "DATE", value);
      if (p.birthPlace) put(2, "PLAC", p.birthPlace);
    }
    if (isDeceased(p)) {
      put(1, "DEAT", "Y");
      const value = dateValue(p.death);
      if (value) put(2, "DATE", value);
    }
    if (p.burial) {
      put(1, "BURI");
      put(2, "PLAC", p.burial);
    }
    for (const [field, tag] of TAGS) if (p[field]) put(1, tag, p[field]);
    if (p.order) put(1, "_THU", String(p.order));
    if (p.address || p.phone || p.email) {
      put(1, "RESI");
      if (p.address) put(2, "ADDR", p.address);
      if (p.phone) put(2, "PHON", p.phone);
      if (p.email) put(2, "EMAIL", p.email);
    }
    const birthFamily = childOf.get(p.id);
    if (birthFamily) {
      out.push(`1 FAMC @${birthFamily.id}@`);
      if (p.adopted) put(2, "PEDI", "adopted");
    }
    for (const f of spouseIn.get(p.id) ?? []) out.push(`1 FAMS @${f.id}@`);
  }
  for (const f of families.values()) {
    out.push(`0 @${f.id}@ FAM`);
    if (f.father) out.push(`1 HUSB @${f.father}@`);
    if (f.mother) out.push(`1 WIFE @${f.mother}@`);
    for (const kid of f.kids) out.push(`1 CHIL @${kid.id}@`);
    const married = dateValue(f.date);
    if (married) {
      put(1, "MARR");
      put(2, "DATE", married);
    }
    if (f.divorced) put(1, "DIV", "Y");
  }
  put(0, "TRLR");
  return `${out.join("\r\n")}\r\n`;
}

interface Line {
  tag: string;
  id?: string;
  value: string;
  kids: Line[];
}

function parseLines(text: string): Line[] {
  const root: Line = { tag: "ROOT", value: "", kids: [] };
  const stack: Line[] = [root];
  for (const raw of text.split(/\r\n|\n|\r/)) {
    const match =
      /^\s*(\d+)\s+(?:@([^@]+)@\s+)?([A-Za-z0-9_]+)(?: (.*))?$/.exec(raw);
    if (!match) continue;
    const level = Number(match[1]);
    const line: Line = {
      id: match[2],
      tag: match[3].toUpperCase(),
      value: (match[4] ?? "").replace(/@@/g, "@"),
      kids: [],
    };
    const parent = stack[level];
    if (!parent) continue;
    if (line.tag === "CONT") parent.value += `\n${line.value}`;
    else if (line.tag === "CONC") parent.value += line.value;
    else {
      parent.kids.push(line);
      stack.length = level + 1;
      stack.push(line);
    }
  }
  return root.kids;
}

function readDate(line?: Line): PDate | undefined {
  if (!line) return undefined;
  const phrase = /\((.*)\)/.exec(line.value);
  const own = phrase && parseDate(phrase[1]);
  if (own) return own;
  const text = line.value.toUpperCase().replace(/@#[^@]*@/g, " ");
  const match =
    /(?:(\d{1,2}) +)?(?:(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]* +)?(\d{3,4})\b/.exec(
      text,
    );
  if (!match) return undefined;
  const p: PDate = { y: Number(match[3]) };
  if (match[2]) p.m = MONTHS.indexOf(match[2]) + 1;
  if (match[1] && p.m) p.d = Number(match[1]);
  if (/\b(ABT|EST|CAL|BEF|AFT|BET)\b/.test(text)) p.about = true;
  return p;
}

/** Tên Việt viết họ trước, kể cả khi tệp ghi kiểu "Văn An /Nguyễn/". */
function readName(value: string): string {
  const match = /^(.*?)\/([^/]*)\/(.*)$/.exec(value);
  const parts = match ? [match[2], match[1], match[3]] : [value];
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function fromGedcom(text: string, fallbackName: string): Tree {
  const lines = parseLines(text.replace(/^\uFEFF/, ""));
  if (lines[0]?.tag !== "HEAD")
    throw new Error("Tệp này không phải tệp GEDCOM.");
  const get = (line: Line | undefined, tag: string) =>
    line?.kids.find((k) => k.tag === tag);
  const notes = new Map(
    lines.filter((l) => l.tag === "NOTE" && l.id).map((l) => [l.id, l.value]),
  );
  const ref = (line?: Line) => /@([^@]+)@/.exec(line?.value ?? "")?.[1];

  const submitter = lines.find((l) => l.tag === "SUBM");
  const own = get(lines[0], "SOUR")?.value === "GIAPHA";
  let tree = createTree((own && get(submitter, "NAME")?.value) || fallbackName);
  const ids = new Map<string, string>();
  for (const l of lines)
    if (l.tag === "INDI" && l.id) ids.set(l.id, `P${ids.size + 1}`);

  for (const l of lines) {
    if (l.tag !== "INDI" || !l.id) continue;
    const birth = get(l, "BIRT");
    const death = get(l, "DEAT");
    const home = get(l, "RESI");
    const person: Person = {
      id: ids.get(l.id)!,
      name: readName(get(l, "NAME")?.value ?? ""),
      gender: get(l, "SEX")?.value.trim().toUpperCase() === "F" ? "F" : "M",
      birth: readDate(get(birth, "DATE")),
      birthPlace: get(birth, "PLAC")?.value,
      death: readDate(get(death, "DATE")),
      burial: get(get(l, "BURI"), "PLAC")?.value,
      address: get(home, "ADDR")?.value,
      phone: (get(home, "PHON") ?? get(l, "PHON"))?.value,
      email: (get(home, "EMAIL") ?? get(l, "EMAIL"))?.value,
      order: Number(get(l, "_THU")?.value) || undefined,
    };
    if (death || get(l, "BURI")) person.deceased = true;
    if (/adopt/i.test(get(get(l, "FAMC"), "PEDI")?.value ?? ""))
      person.adopted = true;
    for (const [field, tag] of TAGS) {
      const values = l.kids
        .filter((k) => k.tag === tag)
        .map((k) => notes.get(ref(k)) ?? k.value)
        .filter(Boolean);
      if (values.length) person[field] = values.join("\n");
    }
    tree.people[person.id] = person;
  }

  for (const l of lines) {
    if (l.tag !== "FAM") continue;
    const father = ids.get(ref(get(l, "HUSB")) ?? "");
    const mother = ids.get(ref(get(l, "WIFE")) ?? "");
    if (father && mother)
      tree = marry(tree, father, mother, {
        date: readDate(get(get(l, "MARR"), "DATE")),
        divorced: !!get(l, "DIV"),
      });
    l.kids
      .filter((k) => k.tag === "CHIL")
      .forEach((k, i) => {
        const kid = tree.people[ids.get(ref(k) ?? "") ?? ""];
        if (!kid) return;
        kid.father ??= father;
        kid.mother ??= mother;
        kid.order ??= i + 1;
      });
  }
  if (Object.keys(tree.people).length === 0)
    throw new Error("Tệp GEDCOM không có người nào.");
  return parseTree(tree);
}

/** GEDCOM cũ có thể dùng UTF-16 hoặc bảng mã Windows tiếng Việt. */
export function decodeGedcom(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1258").decode(bytes).normalize("NFC");
  }
}

export const fileName = (name: string) =>
  fold(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "gia-pha";
