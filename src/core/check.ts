import { isDeceased, memorialDay } from "./dates.ts";
import { today } from "./lunar.ts";
import { fold, relations } from "./relations.ts";
import type { Person, Tree } from "./types.ts";

export interface Issue {
  id: string;
  text: string;
}
export interface Review {
  /** Chỗ mâu thuẫn, nhiều khả năng nhập nhầm. */
  errors: Issue[];
  /** Chỗ còn thiếu, gom theo loại. */
  missing: { label: string; ids: string[] }[];
}

export function review(tree: Tree, thisYear = today().y): Review {
  const people = Object.values(tree.people);
  const { gen } = relations(tree);
  const errors: Issue[] = [];
  const seen = new Map<string, Person>();

  for (const p of people) {
    const [born, died] = [p.birth?.y, p.death?.y];
    const add = (text: string) => errors.push({ id: p.id, text });
    if (born && died && died < born) add("Năm mất trước năm sinh.");
    if (born && died && died - born > 110)
      add(`Sinh ${born}, mất ${died}: thọ tới ${died - born + 1} tuổi.`);
    if (born && born > thisYear) add("Năm sinh ở tương lai.");
    if (died && died > thisYear) add("Năm mất ở tương lai.");
    if (born && !isDeceased(p) && thisYear - born > 110)
      add(`Đã ${thisYear - born} tuổi mà chưa ghi là đã mất.`);
    for (const id of [p.father, p.mother]) {
      const up = id ? tree.people[id] : undefined;
      if (!up) continue;
      const word = up.gender === "M" ? "cha" : "mẹ";
      if (born && up.birth?.y) {
        const gap = born - up.birth.y;
        if (gap < 13) add(`Chỉ kém ${word} (${up.name}) ${gap} tuổi.`);
        else if (word === "mẹ" && gap > 55)
          add(`Kém mẹ (${up.name}) tới ${gap} tuổi.`);
      }
      // Cha có thể mất trước khi con ra đời, nhưng không quá một năm.
      if (born && up.death?.y && born > up.death.y + (word === "cha" ? 1 : 0))
        add(`Sinh sau khi ${word} (${up.name}) mất.`);
    }
    const key = [fold(p.name), born, p.father, p.mother].join("|");
    const twin = seen.get(key);
    if (twin && (born || p.father)) add("Có thể bị nhập trùng hai lần.");
    else seen.set(key, p);
  }

  const missing = [
    {
      label: "Chưa nối vào cây",
      list: people.filter((p) => !gen.has(p.id)),
    },
    {
      label: "Đã mất nhưng chưa rõ ngày giỗ",
      list: people.filter((p) => isDeceased(p) && !memorialDay(p)),
    },
    { label: "Chưa rõ năm sinh", list: people.filter((p) => !p.birth?.y) },
    {
      label: "Đã mất nhưng chưa rõ nơi an táng",
      list: people.filter((p) => isDeceased(p) && !p.burial),
    },
    { label: "Chưa có ảnh", list: people.filter((p) => !p.photos?.length) },
  ]
    .filter((m) => m.list.length)
    .map(({ label, list }) => ({ label, ids: list.map((p) => p.id) }));
  return { errors, missing };
}
