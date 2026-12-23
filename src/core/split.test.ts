import assert from "node:assert/strict";
import { test } from "node:test";
import { layout } from "./layout.ts";
import type { LayoutOptions } from "./layout.ts";
import { CLEAR, namePoints, sheets } from "./paper.ts";
import { relations } from "./relations.ts";
import { sampleTree } from "./sample.ts";
import { onPage, split } from "./split.ts";
import type { Page } from "./split.ts";
import type { Tree } from "./types.ts";
import { parseTree } from "./validate.ts";

const view = (tree: Tree, change: Partial<LayoutOptions> = {}) => ({
  mode: "descendants" as const,
  rootId: relations(tree).root!.id,
  horizontal: false,
  card: { w: 140, h: 64 },
  spouses: true,
  daughters: true,
  maxDepth: Infinity,
  collapsed: new Set<string>(),
  ...change,
});

/** Tách rồi đối chiếu với cây vẽ trên một tờ. */
function check(
  tree: Tree,
  options: LayoutOptions,
  fits: (page: Page) => boolean,
) {
  const whole = layout(tree, options);
  const pages = split(whole, fits);
  const drawn = pages.map((p) => layout(tree, onPage(options, p)));
  const lines = drawn.flatMap((d) => d.edges.map((e) => e.key));
  assert.deepEqual(
    lines.sort(),
    whole.edges.map((e) => e.key).sort(),
    "mỗi đường nối nằm trên đúng một tờ",
  );
  const on = new Map<string, Set<number>>();
  drawn.forEach(({ nodes }, i) => {
    for (const { id } of nodes) on.set(id, (on.get(id) ?? new Set()).add(i));
  });
  assert.deepEqual(
    [...on.keys()].sort(),
    [...new Set(whole.nodes.map((n) => n.id))].sort(),
    "ai cũng có mặt",
  );
  pages.forEach((page, i) => {
    assert.equal(page.no, i + 1);
    assert.equal(page.of, pages.length);
    assert.equal(drawn[i].nodes[0].id, page.rootId);
    if (!i) return assert.equal(page.from, undefined);
    // Trên tờ trước, người đứng đầu nhánh là thẻ cuối, chỉ sang đúng tờ này.
    const before = drawn[page.from! - 1].nodes.find(
      (n) => n.id === page.rootId && !n.spouse,
    )!;
    assert.ok(page.from! < page.no && before.hidden > 0);
    assert.equal(page.home.get(page.rootId), page.no);
    assert.equal(page.depth, pages[page.from! - 1].depth + before.depth);
  });
  return { pages, on };
}

test("tách nhánh: ai cũng có mặt, tên đọc rõ, chỉ người đầu nhánh lặp lại", () => {
  const tree = sampleTree();
  const { children, spouses } = relations(tree);
  const eldest = children(relations(tree).root!.id)[0].id;
  for (const change of [
    {},
    { horizontal: true },
    { spouses: false },
    { daughters: false },
    { maxDepth: 5 },
    { rootId: eldest },
    { collapsed: new Set([eldest]) },
  ]) {
    const options = view(tree, change);
    const points = (page: Page) => {
      const { box } = layout(tree, onPage(options, page));
      return namePoints(
        sheets({ w: box.w + 80, h: box.h + 140 }, "A4", 1).scale,
      );
    };
    const { pages, on } = check(tree, options, (p) => points(p) >= CLEAR);
    assert.ok(pages.length > 1);
    for (const page of pages) assert.ok(points(page) >= CLEAR);
    const heads = pages.slice(1).map((p) => p.rootId);
    const twice = new Set(
      heads.flatMap((id) => [id, ...spouses(id).map((s) => s.person.id)]),
    );
    for (const [id, at] of on)
      assert.equal(at.size > 1, twice.has(id), tree.people[id].name);
  }
});

test("tách nhánh: vừa một tờ thì thôi, nhà quá đông con thì tách hết nhánh", () => {
  const tree = sampleTree();
  assert.equal(check(tree, view(tree), () => true).pages.length, 1);
  const parents = new Set(layout(tree, view(tree)).edges.map((e) => e.parent));
  assert.equal(check(tree, view(tree), () => false).pages.length, parents.size);
});

test("tách nhánh: vợ chồng cùng họ thì con cháu chỉ vẽ một lần", () => {
  const person = (id: string, father?: string, mother?: string) => ({
    id,
    name: id,
    gender: id.startsWith("nu") ? "F" : "M",
    father,
    mother,
  });
  const people = [
    person("to"),
    person("anh", "to"),
    person("em", "to"),
    person("nam", "anh"),
    person("nu", "em"),
    person("con", "nam", "nu"),
    person("chau", "con"),
    person("chat", "chau"),
  ];
  const tree = parseTree({
    format: 1,
    id: "x",
    name: "x",
    rootId: "to",
    people: Object.fromEntries(people.map((p) => [p.id, p])),
    unions: [{ id: "u", a: "nam", b: "nu" }],
  });
  for (const most of [1, 2, 3, 99])
    check(tree, view(tree), (page) => page.home.size <= most);
});
