import { descendants, relations } from "./relations.ts";
import type { Person, Tree, Union } from "./types.ts";

export function createTree(name: string): Tree {
  return {
    format: 1,
    id: crypto.randomUUID(),
    name,
    rootGen: 1,
    people: {},
    unions: [],
    events: [],
    updatedAt: new Date().toISOString(),
  };
}

export function nextId(tree: Tree): string {
  let max = 0;
  for (const id of Object.keys(tree.people)) {
    const n = Number(/^P(\d{1,9})$/.exec(id)?.[1] ?? 0);
    if (n > max) max = n;
  }
  return `P${max + 1}`;
}

const isPair = (u: Union, a: string, b: string) =>
  (u.a === a && u.b === b) || (u.a === b && u.b === a);

export function marry(
  tree: Tree,
  a: string,
  b: string,
  extra: Partial<Union> = {},
): Tree {
  const known = tree.unions.some((u) => isPair(u, a, b));
  return {
    ...tree,
    unions: known
      ? tree.unions.map((u) => (isPair(u, a, b) ? { ...u, ...extra } : u))
      : [...tree.unions, { a, b, ...extra }],
  };
}

export const unmarry = (tree: Tree, a: string, b: string): Tree => ({
  ...tree,
  unions: tree.unions.filter((u) => !isPair(u, a, b)),
});

/** Thêm hoặc sửa một người. Có đủ cha mẹ thì cha mẹ thành vợ chồng. */
export function savePerson(tree: Tree, person: Person): Tree {
  const next = {
    ...tree,
    people: { ...tree.people, [person.id]: person },
  };
  return person.father && person.mother
    ? marry(next, person.father, person.mother)
    : next;
}

/** Gắn cha hoặc mẹ (tùy giới tính của `parentId`) cho một người. */
export function addParent(tree: Tree, childId: string, parentId: string): Tree {
  const child = tree.people[childId];
  const key = tree.people[parentId].gender === "M" ? "father" : "mother";
  const { root } = relations(tree);
  const next = savePerson(tree, { ...child, [key]: parentId });
  // Thêm cha cho cụ khởi tổ thì người cha thành khởi tổ mới.
  return root?.id === childId && key === "father"
    ? { ...next, rootId: parentId }
    : next;
}

export function removePerson(tree: Tree, id: string): Tree {
  const people: Record<string, Person> = {};
  for (const p of Object.values(tree.people)) {
    if (p.id === id) continue;
    if (p.father !== id && p.mother !== id) {
      people[p.id] = p;
      continue;
    }
    const copy = { ...p };
    if (copy.father === id) delete copy.father;
    if (copy.mother === id) delete copy.mother;
    people[p.id] = copy;
  }
  return {
    ...tree,
    people,
    unions: tree.unions.filter((u) => u.a !== id && u.b !== id),
    rootId: tree.rootId === id ? undefined : tree.rootId,
  };
}

/** Nhận `parentId` làm cha mẹ của `childId` có tạo vòng lặp không. */
export const wouldLoop = (tree: Tree, childId: string, parentId: string) =>
  !!tree.people[childId] && descendants(tree, childId).has(parentId);
