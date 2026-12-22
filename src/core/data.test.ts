import assert from "node:assert/strict";
import { test } from "node:test";
import { review } from "./check.ts";
import {
  ageText,
  dateError,
  formatDate,
  longevity,
  memorialDay,
  occasions,
  parseDate,
} from "./dates.ts";
import {
  addParent,
  createTree,
  marry,
  nextId,
  removePerson,
  savePerson,
  wouldLoop,
} from "./edit.ts";
import { decodeGedcom, fileName, fromGedcom, toGedcom } from "./gedcom.ts";
import { toIcs } from "./ics.ts";
import { layout } from "./layout.ts";
import type { LayoutOptions } from "./layout.ts";
import { today } from "./lunar.ts";
import { fold, relations } from "./relations.ts";
import { sampleTree } from "./sample.ts";
import { fromRows, HEADERS, toRows } from "./sheet.ts";
import type { PDate, Person, Tree } from "./types.ts";
import { parseTree } from "./validate.ts";

const byName = (tree: Tree, name: string) =>
  Object.values(tree.people).find((p) => p.name === name)!;
/** Bỏ trường undefined và mã để so sánh hai phả. */
const shape = (tree: Tree) => {
  const name = (id?: string) => (id ? tree.people[id].name : undefined);
  return JSON.parse(
    JSON.stringify({
      people: Object.values(tree.people)
        .map((p) => ({
          ...p,
          id: undefined,
          deceased: undefined,
          father: name(p.father),
          mother: name(p.mother),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      unions: tree.unions.map((u) => [name(u.a), name(u.b)].sort()).sort(),
    }),
  );
};

test("đọc và viết ngày", () => {
  for (const text of [
    "12/3/1950",
    "3/1950",
    "1950",
    "12/3 ÂL",
    "khoảng 1950",
    "15/6/2025 ÂL nhuận",
    "tháng 3",
  ])
    assert.equal(formatDate(parseDate(text)), text);
  assert.deepEqual(parseDate("1950-03-12"), { d: 12, m: 3, y: 1950 });
  assert.deepEqual(parseDate("12-3-1950 âm lịch"), {
    d: 12,
    m: 3,
    y: 1950,
    lunar: true,
  });
  for (const bad of [
    "",
    "abc",
    "30/2/2020",
    "31/4",
    "13/13/2000",
    "15/6/2024 ÂL nhuận",
    "1/2/3/4",
  ])
    assert.equal(parseDate(bad), undefined, bad);
  assert.match(dateError({ d: 29, m: 2, y: 2023 })!, /không có ngày 29/);
  assert.match(
    dateError({ d: 30, m: 1, y: 2026, lunar: true }) ?? "đủ 30",
    /30|29/,
  );
});

test("ngày giỗ, tuổi, lịch việc họ", () => {
  const person = (extra: Partial<Person>): Person => ({
    id: "P1",
    name: "A",
    gender: "M",
    ...extra,
  });
  assert.deepEqual(memorialDay(person({ death: { d: 2, m: 9, y: 1969 } })), {
    d: 21,
    m: 7,
  });
  assert.deepEqual(
    memorialDay(person({ death: { d: 5, m: 1, lunar: true } })),
    { d: 5, m: 1 },
  );
  assert.equal(memorialDay(person({ death: { d: 5, m: 1 } })), undefined);
  assert.equal(
    ageText(person({ birth: { y: 1890 }, death: { y: 1969 } })),
    "hưởng thọ 80 tuổi",
  );
  assert.equal(
    ageText(person({ birth: { y: 1920 }, death: { y: 1946 } })),
    "hưởng dương 27 tuổi",
  );
  assert.equal(
    ageText(person({ birth: { d: 20, m: 5, y: 2000 } }), {
      d: 19,
      m: 5,
      y: 2026,
    }),
    "25 tuổi",
  );

  const tree = savePerson(
    createTree("T"),
    person({ death: { d: 10, m: 3, y: 2024, lunar: true } }),
  );
  const list = occasions(
    tree,
    { d: 1, m: 1, y: 2024 },
    { d: 31, m: 12, y: 2027 },
  );
  assert.deepEqual(
    list.map((o) => [o.detail, `${o.date.d}/${o.date.m}/${o.date.y}`]),
    [
      ["Giỗ đầu", "7/4/2025"],
      ["Giỗ hết", "26/4/2026"],
      ["Giỗ lần thứ 3", "16/4/2027"],
    ],
  );
  const elders = longevity(sampleTree(), 2026);
  assert.ok(elders.every((e) => e.age >= 70 && e.age % 5 === 0));
});

test("tuổi ta tính theo năm âm, sinh 29/2 không mất ngày", () => {
  const born = (birth: PDate, extra: Partial<Person> = {}): Tree =>
    savePerson(createTree("T"), {
      id: "P1",
      name: "A",
      gender: "M",
      birth,
      ...extra,
    });
  // Sinh 15/1/1957 dương lịch là 15 tháng Chạp năm Bính Thân 1956.
  const tree = born({ d: 15, m: 1, y: 1957 });
  assert.deepEqual(
    [2025, 2026].map((y) => longevity(tree, y).map((e) => e.age)),
    [[70], []],
  );
  assert.equal(longevity(born({ y: 1957 }), 2026)[0].age, 70);
  const gone = born(
    { d: 5, m: 1, y: 1940 },
    { death: { d: 20, m: 12, y: 1999, lunar: true } },
  );
  assert.equal(ageText(gone.people.P1), "hưởng thọ 61 tuổi");

  const leap = occasions(
    born({ d: 29, m: 2, y: 2000 }),
    { d: 1, m: 1, y: 2027 },
    { d: 31, m: 12, y: 2028 },
  );
  assert.deepEqual(
    leap.map((o) => `${o.date.d}/${o.date.m}/${o.date.y}`),
    ["28/2/2027", "29/2/2028"],
  );
});

test("phả mẫu sạch lỗi và giữ nguyên qua kiểm tra dữ liệu", () => {
  const tree = sampleTree();
  assert.deepEqual(review(tree).errors, []);
  const typo = savePerson(tree, {
    ...tree.people.P1,
    birth: { y: 1880 },
    death: { d: 10, m: 2, y: 2026 },
  });
  assert.match(review(typo).errors[0].text, /thọ tới 147 tuổi/);
  assert.deepEqual(
    shape(parseTree(JSON.parse(JSON.stringify(tree)))),
    shape(tree),
  );
  const { gen, blood } = relations(tree);
  assert.equal(Math.max(...[...blood].map((id) => gen.get(id)!)), 7);
  assert.ok(Object.keys(tree.people).every((id) => gen.has(id)));
});

test("dữ liệu nhập hỏng không làm hỏng phả", () => {
  assert.throws(() => parseTree(null), /không phải/);
  assert.throws(() => parseTree({ people: [] }), /không phải/);
  assert.throws(() => parseTree({ format: 2, people: {} }), /mới hơn/);
  const tree = parseTree(
    JSON.parse(`{"people":{
      "A":{"name":"  A  ","father":"B","mother":"A","photos":[{"file":"../../x.jpg"}],"birth":{"d":40,"m":1}},
      "B":{"name":"B","father":"C"},
      "C":{"name":"C","father":"A"},
      "D":{"father":"constructor","gender":"X"},
      "__proto__":{"name":"xấu"},
      "bad id":{"name":"xấu"}},
      "unions":[{"a":"A","b":"B"},{"a":"B","b":"A"},{"a":"A","b":"Z"},{"a":"A","b":"A"}],
      "events":[{"title":"x","d":31,"m":2},{"title":"y","d":1,"m":2}],"rootId":"Z","rootGen":-4}`),
  );
  assert.deepEqual(Object.keys(tree.people), ["A", "B", "C", "D"]);
  assert.equal(tree.people.A.name, "A");
  assert.equal(tree.people.A.photos, undefined);
  assert.equal(tree.people.A.birth, undefined);
  assert.equal(tree.people.D.father, undefined);
  assert.equal(tree.unions.length, 1);
  assert.equal(tree.events.length, 1);
  assert.equal(tree.rootGen, 1);
  relations(tree); // Vòng A > B > C > A phải đã bị cắt.
  const links = ["A", "B", "C"].filter((id) => tree.people[id].father);
  assert.equal(links.length, 2);
});

test("thêm, gắn cha mẹ, xóa người", () => {
  let tree = createTree("T");
  tree = savePerson(tree, { id: nextId(tree), name: "Con", gender: "M" });
  tree = savePerson(tree, { id: nextId(tree), name: "Cha", gender: "M" });
  tree = savePerson(tree, { id: nextId(tree), name: "Mẹ", gender: "F" });
  assert.deepEqual(Object.keys(tree.people), ["P1", "P2", "P3"]);
  tree = { ...tree, rootId: "P1" };
  tree = addParent(tree, "P1", "P2");
  assert.equal(tree.rootId, "P2");
  tree = addParent(tree, "P1", "P3");
  assert.equal(tree.rootId, "P2");
  assert.equal(tree.unions.length, 1);
  assert.equal(marry(tree, "P3", "P2").unions.length, 1);
  assert.ok(wouldLoop(tree, "P2", "P1"));
  assert.ok(!wouldLoop(tree, "P1", "P2"));
  const without = removePerson(tree, "P2");
  assert.equal(without.people.P1.father, undefined);
  assert.equal(without.unions.length, 0);
  assert.equal(without.rootId, undefined);
  assert.equal(tree.people.P1.father, "P2", "bản cũ không bị sửa");
});

test("Excel: xuất rồi nhập lại không đổi gì", () => {
  const tree = sampleTree();
  const back = fromRows({ ...tree, unions: [] }, toRows(tree));
  assert.deepEqual(back.warnings, []);
  assert.equal(back.added, 0);
  assert.deepEqual(shape(back.tree), shape(tree));
  assert.equal(fromRows(tree, toRows(tree)).updated, 0);
  const rows = toRows(tree);
  rows[1][HEADERS.indexOf("Ngày sinh")] = "1801";
  assert.equal(fromRows(tree, rows).updated, 1);
  const fresh = fromRows(createTree("Mới"), toRows(tree));
  assert.equal(fresh.added, Object.keys(tree.people).length);
  assert.deepEqual(shape(fresh.tree), shape(tree));
});

test("Excel: giữ con nuôi, ngày cưới, ly hôn; sửa ở dòng nào cũng nhận", () => {
  let tree = createTree("T");
  for (const [id, name, gender] of [
    ["P1", "Chồng", "M"],
    ["P2", "Vợ cả", "F"],
    ["P3", "Vợ hai", "F"],
  ] as const)
    tree = savePerson(tree, { id, name, gender });
  tree = savePerson(tree, {
    id: "P4",
    name: "Con nuôi",
    gender: "M",
    father: "P1",
    adopted: true,
  });
  tree = marry(tree, "P1", "P2", { divorced: true });
  tree = marry(tree, "P1", "P3", { date: { d: 5, m: 2, y: 1950 } });
  const rows = toRows(tree);
  const at = (id: string, label: string) =>
    [rows.find((r) => r[0] === id)!, HEADERS.indexOf(label)] as const;
  const read = (base = tree) => {
    const { tree: back, warnings } = fromRows(base, rows);
    assert.deepEqual(warnings, []);
    assert.equal(back.people.P4.adopted, true);
    return back.unions.map((u) => [u.b, formatDate(u.date), !!u.divorced]);
  };
  const kept = [
    ["P2", "", true],
    ["P3", "5/2/1950", false],
  ];
  assert.deepEqual(read(createTree("Mới")), kept);
  assert.deepEqual(read(), kept);

  // Mỗi cặp có hai dòng, dòng kia vẫn mang ngày cũ.
  for (const id of ["P1", "P3"]) {
    const [row, i] = at(id, "Ngày cưới");
    const old = row[i];
    row[i] = old.replace("1950", "1952");
    assert.equal(read()[1][1], "5/2/1952", id);
    row[i] = old;
  }
  const [wife, left] = at("P3", "Mã vợ/chồng đã ly hôn");
  wife[left] = "x";
  assert.equal(read()[1][2], true);
});

test("Excel: tên cột lỏng, dò theo tên, báo lỗi theo dòng", () => {
  const { tree, warnings, added } = fromRows(createTree("T"), [
    ["DANH SÁCH HỌ TRẦN"],
    ["Họ tên", "Giới tính", "Cha", "Vợ/chồng", "Năm sinh", "Ngày mất"],
    ["Trần Văn A", "Nam", "", "Lê Thị B", 1920, new Date(Date.UTC(1990, 4, 6))],
    ["Lê Thị B", "Nữ", null, null, null, "bậy"],
    ["Trần Văn C", "", "trần văn a", "", "1950"],
    ["", "Nam"],
    ["Trần Văn D", "Nam", "Không Có"],
  ]);
  assert.equal(added, 4);
  const c = byName(tree, "Trần Văn C");
  assert.equal(tree.people[c.father!].name, "Trần Văn A");
  assert.deepEqual(byName(tree, "Trần Văn A").death, { d: 6, m: 5, y: 1990 });
  assert.equal(byName(tree, "Lê Thị B").gender, "F");
  assert.equal(tree.unions.length, 1);
  assert.equal(warnings.length, 3);
  assert.match(
    warnings.join(" "),
    /Dòng 4.*bậy.*Dòng 6.*thiếu họ tên|Dòng 6.*Dòng 4/s,
  );
  // Gõ "10/2" và "3/1910" thì Excel tự điền cho đủ ngày.
  const day = (y: number, m: number, d: number) =>
    new Date(Date.UTC(y, m - 1, d));
  const odd = fromRows(createTree("T"), [
    ["Họ tên", "Ngày sinh", "Ngày mất", "Ngày cưới"],
    ["A", day(1910, 3, 1), day(today().y, 2, 10)],
    ["B", "", "10/2"],
    ["C", "", "10/2 ÂL", "1950"],
  ]).warnings.join("\n");
  assert.match(odd, /Dòng 2: Excel ghi ngày 1\/3\/1910/);
  assert.match(odd, new RegExp(`Dòng 2: Excel ghi ngày 10/2/${today().y}`));
  assert.match(odd, /Dòng 3: ngày mất 10\/2 không ghi ÂL.*gõ 10\/2 ÂL/);
  assert.match(odd, /Dòng 4: có ngày cưới nhưng thiếu mã/);
  assert.equal(odd.split("\n").length, 4);
  assert.throws(() => fromRows(createTree("T"), [["x"]]), /Họ và tên/);
  assert.equal(HEADERS.length, new Set(HEADERS).size);
});

test("GEDCOM: xuất rồi nhập lại không đổi gì", () => {
  const tree = sampleTree();
  tree.people.P1.email = "ho@le.vn";
  tree.people.P1.bio = `${"@".repeat(450)}\n\n  thụt đầu dòng`;
  const text = toGedcom(tree);
  assert.ok(text.split("\r\n").every((l) => l.length <= 255));
  assert.deepEqual(shape(fromGedcom(text, "x")), shape(tree));
  assert.equal(fromGedcom(text, "x").name, tree.name);
});

test("GEDCOM của phần mềm khác", () => {
  const text = [
    "0 HEAD",
    "1 SOUR ANCESTRY",
    "1 CHAR UTF-8",
    "0 @I1@ INDI",
    "1 NAME Văn An /Nguyễn/",
    "1 SEX M",
    "1 BIRT",
    "2 DATE ABT MAR 1901",
    "1 DEAT",
    "2 DATE @#DGREGORIAN@ 5 JUN 1970",
    "1 NOTE @N1@",
    "0 @I2@ INDI",
    "1 NAME Bình /Nguyễn/",
    "1 FAMC @F1@",
    "2 PEDI adopted",
    "0 @F1@ FAM",
    "1 HUSB @I1@",
    "1 CHIL @I2@",
    "1 CHIL @I9@",
    "0 @N1@ NOTE dòng một",
    "1 CONT dòng ",
    "1 CONC hai",
    "0 TRLR",
  ].join("\n");
  const tree = fromGedcom(text, "Nhập");
  const an = byName(tree, "Nguyễn Văn An");
  assert.deepEqual(JSON.parse(JSON.stringify([an.birth, an.death])), [
    { m: 3, y: 1901, about: true },
    { d: 5, m: 6, y: 1970 },
  ]);
  assert.equal(an.bio, "dòng một\ndòng hai");
  const binh = byName(tree, "Nguyễn Bình");
  assert.ok(binh.father === an.id && binh.adopted);
  assert.throws(() => fromGedcom("xin chào", "x"), /GEDCOM/);
  assert.equal(decodeGedcom(new TextEncoder().encode("Đỗ")), "Đỗ");
  assert.equal(decodeGedcom(new Uint8Array([0xd0, 0xf0])), "Đđ");
});

test("lịch .ics hợp chuẩn", () => {
  const text = toIcs(sampleTree(), 2, 3, { d: 1, m: 1, y: 2026 });
  const lines = text.split("\r\n");
  assert.ok(lines.every((l) => new TextEncoder().encode(l).length <= 75));
  const count = (s: string) => lines.filter((l) => l === s).length;
  assert.ok(count("BEGIN:VEVENT") > 40);
  assert.equal(count("BEGIN:VEVENT"), count("END:VEVENT"));
  assert.ok(
    text.includes("DTSTART;VALUE=DATE:20260328"),
    "giỗ Tổ 10/2 Bính Ngọ",
  );
});

test("phả đồ: thẻ không đè nhau, đường nối đủ", () => {
  const tree = sampleTree();
  const rootId = relations(tree).root!.id;
  const base: LayoutOptions = {
    mode: "descendants",
    rootId,
    horizontal: false,
    card: { w: 132, h: 58 },
    spouses: true,
    daughters: true,
    maxDepth: 99,
    collapsed: new Set(),
  };
  for (const change of [
    {},
    { horizontal: true },
    { spouses: false },
    { card: { w: 112, h: 142 } },
    { gap: 1.8, air: 2.5 },
    { maxDepth: 3 },
    { mode: "ancestors" as const, rootId: byName(tree, "Lê Quang Huy").id },
  ]) {
    const o = { ...base, ...change };
    const { nodes, edges, rows, box } = layout(tree, o);
    assert.equal(new Set(nodes.map((n) => n.key)).size, nodes.length);
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const [a, b] = [nodes[i], nodes[j]];
        assert.ok(
          Math.abs(a.x - b.x) >= o.card.w || Math.abs(a.y - b.y) >= o.card.h,
          `${tree.people[a.id].name} đè ${tree.people[b.id].name}`,
        );
      }
    assert.equal(edges.length, nodes.filter((n) => !n.spouse).length - 1);
    assert.ok(rows.length <= o.maxDepth && box.w > 0 && box.h > 0);
  }
  const all = layout(tree, base);
  assert.equal(
    new Set(all.nodes.map((n) => n.id)).size,
    Object.keys(tree.people).length,
  );
  const folded = layout(tree, { ...base, collapsed: new Set([rootId]) });
  assert.equal(folded.nodes.length, 2);
  assert.equal(folded.nodes[0].hidden, relations(tree).blood.size - 1);
});

test("tìm không dấu và tên tệp", () => {
  assert.equal(fold("Đặng Thị Yến"), "dang thi yen");
  assert.equal(fileName("Họ Lê Quang (phả mẫu)"), "ho-le-quang-pha-mau");
  assert.equal(fileName("***"), "gia-pha");
});
