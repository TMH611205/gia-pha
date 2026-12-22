import assert from "node:assert/strict";
import { test } from "node:test";
import { kinship, selfWord } from "./kinship.ts";
import type { Region } from "./kinship.ts";
import { relations } from "./relations.ts";
import type { Gender, Person, Tree, Union } from "./types.ts";

const people: Record<string, Person> = {};
const unions: Union[] = [];
const add = (
  id: string,
  gender: Gender,
  father?: string,
  mother?: string,
  extra: Partial<Person> = {},
) => (people[id] = { id, name: id, gender, father, mother, ...extra });
const wed = (a: string, b: string) => unions.push({ a, b });

add("Tổ", "M");
add("BàTổ", "F");
wed("Tổ", "BàTổ");
add("Cả", "M", "Tổ", "BàTổ", { order: 1 });
add("Hai", "F", "Tổ", "BàTổ", { order: 2 });
add("Ba", "M", "Tổ", "BàTổ", { order: 3 });
add("VợCả", "F");
add("ChồngHai", "M");
// Bên ngoại của các con ông Ba.
add("ÔngNgoại", "M");
add("BácNgoại", "M", "ÔngNgoại", undefined, { order: 1 });
add("VợBa", "F", "ÔngNgoại", undefined, { order: 2 });
add("Cậu", "M", "ÔngNgoại", undefined, { order: 3 });
add("Dì", "F", "ÔngNgoại", undefined, { order: 4 });
add("VợHaiCủaBa", "F");
wed("Cả", "VợCả");
wed("ChồngHai", "Hai");
wed("Ba", "VợBa");
wed("Ba", "VợHaiCủaBa");
add("C1", "M", "Cả", "VợCả", { order: 1, birth: { y: 1960 } });
add("C2", "F", "Cả", "VợCả", { order: 2 });
add("H1", "M", "ChồngHai", "Hai", { order: 1 });
add("B1", "M", "Ba", "VợBa", { order: 1, birth: { y: 1955 } });
add("B2", "F", "Ba", "VợBa", { order: 2 });
add("B3", "M", "Ba", "VợHaiCủaBa", { order: 3 });
add("VợC1", "F");
add("VợB1", "F");
wed("C1", "VợC1");
wed("B1", "VợB1");
add("CC1", "M", "C1", "VợC1");
add("BB1", "F", "B1", "VợB1");
add("BBB1", "M", undefined, "BB1");
add("NgườiLạ", "M");

const tree: Tree = {
  format: 1,
  id: "t",
  name: "Thử",
  rootGen: 1,
  people,
  unions,
  events: [],
  updatedAt: "",
};
const check = (region: Region, cases: [string, string, string, string?][]) => {
  for (const [a, b, term, call] of cases) {
    const found = kinship(tree, a, b, region);
    assert.equal(found?.term, term, `${a} gọi ${b}`);
    if (call) assert.equal(found?.call, call, `${a} gọi ${b}`);
  }
};

test("huyết thống, miền Bắc", () => {
  check("bac", [
    ["B1", "Ba", "bố"],
    ["B1", "VợBa", "mẹ"],
    ["B1", "Tổ", "ông nội"],
    ["B1", "ÔngNgoại", "ông ngoại"],
    ["H1", "BàTổ", "bà ngoại"],
    ["BB1", "Tổ", "cụ ông nội", "cụ"],
    ["BBB1", "BàTổ", "kỵ bà ngoại", "kỵ"],
    ["Tổ", "Ba", "con trai"],
    ["Tổ", "C1", "cháu nội"],
    ["Tổ", "H1", "cháu ngoại"],
    ["Tổ", "CC1", "chắt nội"],
    ["Tổ", "BBB1", "chút nội"],
    ["Cả", "Hai", "em gái"],
    ["Ba", "Cả", "anh trai"],
    ["Ba", "Hai", "chị gái"],
    ["B1", "Cả", "bác"],
    ["B1", "Hai", "bác"],
    ["C1", "Ba", "chú"],
    ["C1", "Hai", "cô"],
    ["H1", "Cả", "bác"],
    ["H1", "Ba", "cậu"],
    ["B1", "BácNgoại", "bác"],
    ["B1", "Cậu", "cậu"],
    ["B1", "Dì", "dì"],
    ["Cả", "B1", "cháu"],
    ["B1", "C1", "anh họ", "anh"],
    ["C1", "B1", "em họ", "em"],
    ["B1", "H1", "anh họ"],
    ["H1", "C1", "anh họ"],
    ["BB1", "C1", "bác họ"],
    ["CC1", "B1", "chú họ", "chú"],
    ["CC1", "B2", "cô họ"],
    ["CC1", "BB1", "em họ"],
    ["BB1", "Cả", "ông bác", "ông"],
    ["CC1", "Ba", "ông chú"],
    ["CC1", "Hai", "bà cô"],
    ["BB1", "Dì", "bà dì"],
    ["Ba", "CC1", "cháu (kém hai đời)"],
    ["BBB1", "C1", "ông bác họ"],
    ["BBB1", "Cả", "cụ ông"],
    ["Cả", "BBB1", "chắt"],
    ["B1", "B3", "em trai cùng cha khác mẹ", "em"],
  ]);
});

test("huyết thống, miền Nam", () => {
  check("nam", [
    ["B1", "Ba", "ba"],
    ["B1", "Hai", "cô"],
    ["B1", "Cả", "bác"],
    ["H1", "Cả", "cậu"],
    ["B1", "BácNgoại", "cậu"],
    ["BB1", "Tổ", "ông cố nội", "ông cố"],
    ["BBB1", "BàTổ", "bà sơ ngoại"],
    ["BB1", "Hai", "bà cô"],
  ]);
});

test("dâu, rể và bên vợ, bên chồng", () => {
  check("bac", [
    ["Ba", "VợBa", "vợ"],
    ["VợBa", "Ba", "chồng", "anh"],
    ["Tổ", "VợBa", "con dâu"],
    ["Tổ", "ChồngHai", "con rể"],
    ["Tổ", "VợC1", "cháu dâu"],
    ["C1", "VợBa", "thím"],
    ["B1", "VợCả", "bác gái", "bác"],
    ["H1", "VợBa", "mợ"],
    ["C1", "ChồngHai", "chú (chồng cô)", "chú"],
    ["CC1", "VợBa", "bà thím", "bà"],
    ["CC1", "ChồngHai", "ông (chồng bà cô)", "ông"],
    ["CC1", "VợB1", "thím họ", "thím"],
    ["Ba", "VợCả", "chị dâu"],
    ["Cả", "VợBa", "em dâu"],
    ["Cả", "ChồngHai", "em rể"],
    ["B1", "VợC1", "chị dâu họ"],
    ["VợBa", "Tổ", "bố chồng", "bố"],
    ["Ba", "ÔngNgoại", "bố vợ", "bố"],
    ["VợB1", "Tổ", "ông nội chồng", "ông"],
    ["VợBa", "Cả", "anh chồng", "anh"],
    ["VợCả", "Ba", "em trai chồng", "chú"],
    ["VợCả", "Hai", "em gái chồng", "cô"],
    ["Ba", "BácNgoại", "anh vợ"],
    ["Ba", "Cậu", "em trai vợ", "cậu"],
    ["Ba", "Dì", "em gái vợ", "dì"],
    ["VợBa", "VợCả", "chị em dâu (vai chị)", "chị"],
    ["VợCả", "VợBa", "chị em dâu (vai em)", "thím"],
    ["VợCả", "ChồngHai", "em rể chồng", "chú"],
    ["VợB1", "C1", "anh họ bên chồng", "anh"],
    ["B1", "VợHaiCủaBa", "mẹ kế", "dì"],
    ["B3", "VợBa", "mẹ già (vợ trước của bố)"],
    ["VợHaiCủaBa", "B1", "con riêng của chồng", "con"],
    ["VợBa", "VợHaiCủaBa", "vợ sau của chồng", "em"],
    ["Tổ", "ÔngNgoại", "ông thông gia", "ông"],
    ["VợCả", "ÔngNgoại", "họ hàng bên thông gia", ""],
  ]);
  check("nam", [
    ["C1", "ChồngHai", "dượng"],
    ["CC1", "ChồngHai", "ông dượng"],
  ]);
});

test("đường nối, ghi chú vai theo nhánh, người lạ", () => {
  const found = kinship(tree, "B1", "C1")!;
  assert.deepEqual(
    found.path.map((s) => `${s.via}:${s.id}`),
    [":B1", "cha:Ba", "cha:Tổ", "con:Cả", "con:C1"],
  );
  assert.match(found.note!, /nhánh/);
  assert.equal(kinship(tree, "B1", "NgườiLạ"), null);
  assert.equal(kinship(tree, "B1", "B1"), null);
  assert.equal(selfWord("cháu", "nam"), "con");
  assert.equal(selfWord("cháu", "bac"), "cháu");
});

test("đời, chi và gốc phả", () => {
  const branched: Tree = {
    ...tree,
    rootGen: 5,
    people: { ...people, Ba: { ...people.Ba, branch: "Chi Ba" } },
  };
  const r = relations(branched);
  assert.equal(r.root?.id, "Tổ");
  assert.equal(r.gen.get("Tổ"), 5);
  assert.equal(r.gen.get("BB1"), 8);
  assert.equal(r.gen.get("VợB1"), 7);
  assert.equal(r.gen.get("ÔngNgoại"), 5);
  assert.equal(r.gen.get("NgườiLạ"), undefined);
  assert.equal(r.branch.get("BB1"), "Chi Ba");
  assert.equal(r.branch.get("VợB1"), "Chi Ba");
  assert.equal(r.branch.get("C1"), undefined);
  assert.ok(!r.blood.has("VợBa") && r.blood.has("BBB1"));
});
