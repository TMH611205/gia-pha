// Tách phả đồ ra nhiều tờ in, mỗi nhánh một tờ, để tên người trên tờ nào cũng đọc được.
import type { Layout, LayoutOptions } from "./layout.ts";

/** Một tờ: cây của `rootId`, vẽ tới những người có tờ riêng thì dừng. */
export interface Page {
  rootId: string;
  /** Kém người gốc của cả cây mấy đời. */
  depth: number;
  no: number;
  of: number;
  /** Tờ có người này ở cuối nhánh. Tờ đầu không có. */
  from?: number;
  /** Con của mỗi người vẽ trên tờ số mấy. */
  home: ReadonlyMap<string, number>;
}

/** Cách dàn phần cây nằm trên một tờ, khi cả cây dàn theo `whole`. */
export const onPage = (whole: LayoutOptions, page: Page): LayoutOptions => ({
  ...whole,
  rootId: page.rootId,
  maxDepth: Infinity,
  collapsed: { has: (id) => page.home.get(id) !== page.no },
});

/**
 * Đi từ đời dưới lên, tờ nào chưa vừa thì đưa nhánh con đông nhất sang tờ riêng.
 * `fits` cho biết một tờ in ra có đọc được không. Các tờ đánh số theo thứ tự
 * trong nhà: hết nhánh này mới tới nhánh sau.
 */
export function split(whole: Layout, fits: (page: Page) => boolean): Page[] {
  const kids = new Map<string, string[]>();
  const met = new Set<string>();
  for (const { parent, id } of whole.edges) {
    const list = kids.get(parent) ?? [];
    kids.set(parent, list);
    // Cha mẹ cùng họ thì con được vẽ hai lần, chỉ lần đầu kèm con cháu.
    if (!met.has(id)) list.push(id);
    met.add(id);
  }
  const root = whole.nodes[0].id;
  const heads = new Set([root]);

  /** Những người được vẽ con trên tờ của `id`. */
  const parents = (id: string): string[] => {
    const list = kids.get(id);
    if (!list) return [];
    return [id, ...list.filter((k) => !heads.has(k)).flatMap(parents)];
  };
  const size = (id: string) =>
    parents(id).reduce((sum, p) => sum + kids.get(p)!.length, 0);
  const visit = (id: string, depth: number) => {
    const rest = (kids.get(id) ?? []).filter((k) => kids.has(k));
    for (const k of rest) visit(k, depth + 1);
    rest.sort((a, b) => size(a) - size(b));
    // Chưa đánh số nên tạm coi là tờ 1; chỉ cần biết có phải tờ đầu không.
    const page = (): Page => ({
      rootId: id,
      depth,
      no: 1,
      of: 2,
      from: depth ? 1 : undefined,
      home: new Map(parents(id).map((p) => [p, 1])),
    });
    while (rest.length && !fits(page())) heads.add(rest.pop()!);
  };
  visit(root, 0);

  const pages: Page[] = [];
  const home = new Map<string, number>();
  const walk = (id: string, depth: number, from?: number) => {
    if (heads.has(id)) {
      const no = pages.length + 1;
      pages.push({ rootId: id, depth, no, of: heads.size, from, home });
    }
    const no = heads.has(id) ? pages.length : from!;
    if (kids.has(id)) home.set(id, no);
    for (const k of kids.get(id) ?? []) walk(k, depth + 1, no);
  };
  walk(root, 0);
  return pages;
}
