// Dàn phả đồ. Tính theo hai trục: b (bề ngang của một đời) và t (hướng các đời nối nhau),
// rồi mới đổi sang x, y tùy cây dọc hay ngang.
import { descendants, relations } from "./relations.ts";
import type { Person, Tree } from "./types.ts";

export interface LayoutOptions {
  mode: "descendants" | "ancestors";
  rootId: string;
  horizontal: boolean;
  card: { w: number; h: number };
  spouses: boolean;
  /** Hiện con cháu của con gái. */
  daughters: boolean;
  maxDepth: number;
  /** Những người không vẽ con. */
  collapsed: Pick<ReadonlySet<string>, "has">;
  /** Giãn khoảng cách giữa các đời bao nhiêu lần. */
  gap?: number;
  /** Giãn khoảng cách giữa anh em, giữa các nhánh bao nhiêu lần. */
  air?: number;
}
export interface LayoutNode {
  key: string;
  id: string;
  x: number;
  y: number;
  depth: number;
  spouse: boolean;
  /** Số con cháu đang ẩn dưới người này. */
  hidden: number;
  hasChildren: boolean;
}
export interface LayoutEdge {
  key: string;
  /** Người con ở cuối đường nối. */
  id: string;
  /** Cha hoặc mẹ ở đầu kia. */
  parent: string;
  d: string;
  dashed: boolean;
}
export interface Layout {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  marriages: { key: string; d: string; dashed: boolean }[];
  /** Tâm mỗi đời trên trục t. */
  rows: { depth: number; at: number }[];
  box: { x: number; y: number; w: number; h: number };
}

interface Unit {
  person: Person;
  mates: Person[];
  divorced: boolean[];
  groups: { drop: number; kids: Unit[] }[];
  depth: number;
  hidden: number;
  hasChildren: boolean;
  b: number;
}

const MATE_GAP = 14;
const SIBLING_GAP = 18;
const FAMILY_GAP = 34;
export const ROW_GAP = 62;

export function layout(tree: Tree, options: LayoutOptions): Layout {
  const { card, horizontal, mode, collapsed, maxDepth } = options;
  const { children, spouses, parents } = relations(tree);
  const up = mode === "ancestors";
  const breadth = horizontal ? card.h : card.w;
  const length = horizontal ? card.w : card.h;
  const step = length + ROW_GAP * (options.gap ?? 1);
  const pitch = breadth + MATE_GAP;
  const air = options.air ?? 1;
  const expanded = new Set<string>();

  const build = (person: Person, depth: number): Unit => {
    const mates = up || !options.spouses ? [] : spouses(person.id);
    let next = up ? parents(person.id) : children(person.id);
    if (!up && !options.daughters && person.gender === "F" && depth > 0)
      next = [];
    const hasChildren = next.length > 0;
    let hidden = 0;
    if (
      collapsed.has(person.id) ||
      depth + 1 >= maxDepth ||
      expanded.has(person.id)
    ) {
      if (hasChildren && !up) hidden = descendants(tree, person.id).size - 1;
      next = [];
    } else expanded.add(person.id);

    const unit: Unit = {
      person,
      mates: mates.map((m) => m.person),
      divorced: mates.map((m) => !!m.union.divorced),
      groups: [],
      depth,
      hidden,
      hasChildren,
      b: 0,
    };
    // Con chia theo mẹ: nhiều vợ thì đường nối xuất phát từ đúng người mẹ.
    const byMate = new Map<number, Person[]>();
    for (const kid of next) {
      const i = up
        ? 0
        : unit.mates.findIndex(
            (m) => m.id === kid.mother || m.id === kid.father,
          );
      byMate.set(i, [...(byMate.get(i) ?? []), kid]);
    }
    for (const [i, kids] of [...byMate].sort((a, b) => a[0] - b[0]))
      unit.groups.push({
        drop:
          up || i < 0
            ? 0
            : unit.mates.length === 1
              ? pitch / 2
              : (i + 1) * pitch,
        kids: kids.map((kid) => build(kid, depth + 1)),
      });
    return unit;
  };

  /** Đặt các con sát nhau theo đường viền từng đời, rồi canh cha mẹ vào giữa. */
  const place = (unit: Unit): { left: number[]; right: number[] } => {
    const left: number[] = [];
    const right: number[] = [];
    const kids = unit.groups.flatMap((g) => g.kids);
    const firsts = new Set(unit.groups.map((g) => g.kids[0]));
    kids.forEach((kid, i) => {
      const edge = place(kid);
      if (i > 0) {
        kid.b = -Infinity;
        for (let d = 0; d < Math.min(right.length, edge.left.length); d++) {
          const gap = d > 0 || firsts.has(kid) ? FAMILY_GAP : SIBLING_GAP;
          kid.b = Math.max(kid.b, right[d] - edge.left[d] + gap * air);
        }
      }
      edge.left.forEach((l, d) => {
        left[d] = Math.min(left[d] ?? Infinity, kid.b + l);
        right[d] = Math.max(right[d] ?? -Infinity, kid.b + edge.right[d]);
      });
    });
    if (kids.length) {
      const drops = unit.groups.map((g) => g.drop);
      const shift =
        (kids[0].b + kids.at(-1)!.b) / 2 -
        (Math.min(...drops) + Math.max(...drops)) / 2;
      for (const kid of kids) kid.b -= shift;
      for (let d = 0; d < left.length; d++) {
        left[d] -= shift;
        right[d] -= shift;
      }
    }
    return {
      left: [-breadth / 2, ...left],
      right: [breadth / 2 + unit.mates.length * pitch, ...right],
    };
  };

  const out: Layout = {
    nodes: [],
    edges: [],
    marriages: [],
    rows: [],
    box: { x: 0, y: 0, w: 0, h: 0 },
  };
  const at = (b: number, t: number) => (horizontal ? [t, b] : [b, t]);
  const point = (b: number, t: number) =>
    at(b, t)
      .map((n) => Math.round(n * 10) / 10)
      .join(" ");
  const used = new Map<string, number>();
  const node = (
    person: Person,
    b: number,
    unit: Unit,
    spouse: boolean,
  ): void => {
    const n = used.get(person.id) ?? 0;
    used.set(person.id, n + 1);
    const [x, y] = at(b, unit.depth * step * (up ? -1 : 1));
    out.nodes.push({
      key: n ? `${person.id}#${n}` : person.id,
      id: person.id,
      x,
      y,
      depth: unit.depth,
      spouse,
      hidden: spouse ? 0 : unit.hidden,
      hasChildren: !spouse && unit.hasChildren,
    });
  };

  const walk = (unit: Unit, b: number) => {
    const sign = up ? -1 : 1;
    const t = unit.depth * step * sign;
    node(unit.person, b, unit, false);
    unit.mates.forEach((mate, i) => {
      const c = b + (i + 1) * pitch;
      node(mate, c, unit, true);
      const [from, to] = [c - pitch + breadth / 2, c - breadth / 2];
      out.marriages.push({
        key: `${unit.person.id}+${mate.id}`,
        d: [-2.5, 2.5]
          .map((o) => `M${point(from, t + o)}L${point(to, t + o)}`)
          .join(""),
        dashed: unit.divorced[i],
      });
    });
    unit.groups.forEach(({ drop, kids }, g) => {
      const b0 = b + drop;
      const couple = !up && unit.mates.length === 1 && drop > 0;
      const t0 = t + (couple ? 2.5 : length / 2) * sign;
      const end = (unit.depth + 1) * step * sign - (length / 2) * sign;
      const stagger = (g - (unit.groups.length - 1) / 2) * 8;
      const bus = (t + (length / 2) * sign + end) / 2 + stagger;
      for (const kid of kids) {
        const b1 = b + kid.b;
        const dx = b1 - b0;
        const r = Math.min(8, Math.abs(dx) / 2);
        const s = Math.sign(dx);
        out.edges.push({
          key: `${unit.person.id}>${kid.person.id}`,
          id: up ? unit.person.id : kid.person.id,
          parent: up ? kid.person.id : unit.person.id,
          dashed: !up && !!kid.person.adopted,
          d:
            r < 0.5
              ? `M${point(b0, t0)}L${point(b0, end)}`
              : `M${point(b0, t0)}L${point(b0, bus - r * sign)}` +
                `Q${point(b0, bus)} ${point(b0 + r * s, bus)}L${point(b1 - r * s, bus)}` +
                `Q${point(b1, bus)} ${point(b1, bus + r * sign)}L${point(b1, end)}`,
        });
        walk(kid, b1);
      }
    });
  };

  const root = tree.people[options.rootId];
  if (!root) return out;
  const top = build(root, 0);
  place(top);
  walk(top, 0);

  let [x0, y0, x1, y1, deepest] = [Infinity, Infinity, -Infinity, -Infinity, 0];
  for (const n of out.nodes) {
    x0 = Math.min(x0, n.x - card.w / 2);
    x1 = Math.max(x1, n.x + card.w / 2);
    y0 = Math.min(y0, n.y - card.h / 2);
    y1 = Math.max(y1, n.y + card.h / 2);
    deepest = Math.max(deepest, n.depth);
  }
  out.box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  for (let depth = 0; depth <= deepest; depth++)
    out.rows.push({ depth, at: depth * step * (up ? -1 : 1) });
  return out;
}
