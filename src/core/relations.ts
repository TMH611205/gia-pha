import type { Person, Tree, Union } from "./types.ts";

export interface Spouse {
  person: Person;
  union: Union;
}

/** Các quan hệ suy ra từ phả, tính một lần cho mỗi phiên bản của `Tree`. */
export interface Relations {
  root?: Person;
  children: (id: string) => Person[];
  spouses: (id: string) => Spouse[];
  parents: (id: string) => Person[];
  /** Đời thứ mấy; undefined nếu không nối được với cụ khởi tổ. */
  gen: Map<string, number>;
  /** Tên chi được thừa hưởng. */
  branch: Map<string, string>;
  /** Người cùng huyết thống với cụ khởi tổ. */
  blood: Set<string>;
}

const cache = new WeakMap<Tree, Relations>();

export function relations(tree: Tree): Relations {
  let found = cache.get(tree);
  if (!found) cache.set(tree, (found = build(tree)));
  return found;
}

/** Anh em xếp theo thứ trong nhà, rồi ngày sinh, rồi thứ tự nhập. */
const siblingKey = (p: Person) => [
  p.order ?? 999,
  p.birth?.y ?? 9999,
  p.birth?.m ?? 99,
  p.birth?.d ?? 99,
];
function bySeniority(a: Person, b: Person): number {
  const ka = siblingKey(a);
  const kb = siblingKey(b);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
  return 0;
}

function build(tree: Tree): Relations {
  const { people } = tree;
  const childMap = new Map<string, Person[]>();
  const spouseMap = new Map<string, Spouse[]>();
  const push = <T>(map: Map<string, T[]>, key: string, value: T) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  for (const p of Object.values(people)) {
    if (p.father) push(childMap, p.father, p);
    if (p.mother) push(childMap, p.mother, p);
  }
  for (const list of childMap.values()) list.sort(bySeniority);
  for (const union of tree.unions) {
    push(spouseMap, union.a, { person: people[union.b], union });
    push(spouseMap, union.b, { person: people[union.a], union });
  }
  const children = (id: string) => childMap.get(id) ?? [];
  const spouses = (id: string) => spouseMap.get(id) ?? [];
  const parents = (id: string) =>
    [people[id]?.father, people[id]?.mother]
      .filter((x) => x !== undefined)
      .map((x) => people[x]);

  const blood = new Set<string>();
  const descend = (start: string) => {
    const seen = new Set([start]);
    for (const id of seen) for (const c of children(id)) seen.add(c.id);
    return seen;
  };
  let root = tree.rootId ? people[tree.rootId] : undefined;
  if (!root) {
    let best = 0;
    for (const p of Object.values(people)) {
      if (p.father || p.mother) continue;
      const size = descend(p.id).size + (p.gender === "M" ? 0.5 : 0);
      if (size > best) [best, root] = [size, p];
    }
  }

  const gen = new Map<string, number>();
  const branch = new Map<string, string>();
  if (root) {
    for (const id of descend(root.id)) blood.add(id);
    // Đời tính theo cha trước; cha ngoài họ thì theo mẹ.
    const clanParent = (id: string) => {
      const p = people[id];
      if (id === root.id) return undefined;
      return p.father && blood.has(p.father) ? p.father : p.mother;
    };
    const genOf = (id: string): number => {
      const known = gen.get(id);
      if (known !== undefined) return known;
      const up = clanParent(id);
      const value = up ? genOf(up) + 1 : tree.rootGen;
      gen.set(id, value);
      const name = people[id].branch ?? (up && branch.get(up));
      if (name) branch.set(id, name);
      return value;
    };
    for (const id of blood) genOf(id);
    const queue = [...blood];
    const visit = (id: string, value: number) => {
      if (gen.has(id)) return;
      gen.set(id, value);
      queue.push(id);
    };
    for (const id of queue) {
      const g = gen.get(id)!;
      for (const s of spouses(id)) {
        const name = s.person.branch ?? branch.get(id);
        if (name && !branch.has(s.person.id)) branch.set(s.person.id, name);
        visit(s.person.id, g);
      }
      for (const c of children(id)) visit(c.id, g + 1);
      for (const p of parents(id)) visit(p.id, g - 1);
    }
  }
  return { root, children, spouses, parents, gen, branch, blood };
}

/** `id` và mọi con cháu của người đó. */
export function descendants(tree: Tree, id: string): Set<string> {
  const { children } = relations(tree);
  const seen = new Set([id]);
  for (const x of seen) for (const c of children(x)) seen.add(c.id);
  return seen;
}

/** Bỏ dấu tiếng Việt để tìm kiếm. */
export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
