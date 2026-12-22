// Cách xưng hô trong họ. Vai trên dưới tính theo nhánh (con của anh là anh, con của em là em),
// không tính theo tuổi.
import { relations } from "./relations.ts";
import type { Gender, Person, Tree } from "./types.ts";

export type Region = "bac" | "nam";

export interface Step {
  id: string;
  /** Người này là gì của người đứng trước trong chuỗi. */
  via: "" | "cha" | "mẹ" | "con" | "vợ" | "chồng";
}
export interface Kinship {
  /** Vai vế đầy đủ, ví dụ "chú họ". */
  term: string;
  /** Tiếng gọi hằng ngày, ví dụ "chú"; rỗng nếu không có lệ cố định. */
  call: string;
  path: Step[];
  note?: string;
}

type Words = [term: string, call: string];
/** Cách gọi một người và cách gọi vợ hoặc chồng của người đó. */
interface Pair {
  own: Words;
  spouse: Words;
}

const PARENT = {
  bac: { father: "bố", mother: "mẹ" },
  nam: { father: "ba", mother: "má" },
};
const DOWN = ["", "con", "cháu", "chắt", "chút", "chít"];

/** Cụ, kỵ (miền Nam: cố, sơ) và xa hơn. */
function elder(n: number, male: boolean, region: Region): Words {
  if (n >= 5) return [`cụ tổ ${n} đời`, "cụ tổ"];
  if (region === "nam") {
    const word = `${male ? "ông" : "bà"} ${n === 3 ? "cố" : "sơ"}`;
    return [word, word];
  }
  const word = n === 3 ? "cụ" : "kỵ";
  return [`${word} ${male ? "ông" : "bà"}`, word];
}

/** Anh chị em của cha hoặc mẹ. */
function uncle(
  parent: Gender,
  self: Gender,
  senior: boolean,
  region: Region,
): string {
  if (senior && (region === "bac" || (parent === "M" && self === "M")))
    return "bác";
  if (parent === "M") return self === "M" ? "chú" : "cô";
  return self === "M" ? "cậu" : "dì";
}

function uncleSpouse(kind: string, male: boolean, region: Region): Words {
  if (kind === "bác") return [male ? "bác gái" : "bác trai", "bác"];
  if (kind === "chú") return ["thím", "thím"];
  if (kind === "cậu") return ["mợ", "mợ"];
  return region === "nam" ? ["dượng", "dượng"] : [`chú (chồng ${kind})`, "chú"];
}

export function kinship(
  tree: Tree,
  a: string,
  b: string,
  region: Region = "bac",
): Kinship | null {
  const { people } = tree;
  const { children, parents, spouses } = relations(tree);
  if (a === b || !people[a] || !people[b]) return null;
  const get = (id: string) => people[id];
  const male = (id: string) => people[id].gender === "M";

  /** Đường ngắn nhất từ một người lên từng vị tổ tiên; bên cha xét trước. */
  const ancestry = (id: string) => {
    const paths = new Map([[id, [id]]]);
    for (const [current, path] of paths)
      for (const p of parents(current))
        if (!paths.has(p.id)) paths.set(p.id, [...path, p.id]);
    return paths;
  };
  const meet = (x: string, y: string) => {
    const other = ancestry(y);
    let best: { up: string[]; down: string[] } | undefined;
    for (const [id, up] of ancestry(x)) {
      const down = other.get(id);
      if (
        down &&
        (!best || up.length + down.length < best.up.length + best.down.length)
      )
        best = { up, down };
    }
    return best;
  };
  const finish = (ids: string[], words: Words, note?: string): Kinship => ({
    term: words[0],
    call: words[1],
    note,
    path: ids.map((id, i): Step => {
      if (i === 0) return { id, via: "" };
      const before = get(ids[i - 1]);
      if (before.father === id) return { id, via: "cha" };
      if (before.mother === id) return { id, via: "mẹ" };
      if (get(id).father === before.id || get(id).mother === before.id)
        return { id, via: "con" };
      return { id, via: male(id) ? "chồng" : "vợ" };
    }),
  });

  /** up: từ người gọi lên tổ chung; down: từ người được gọi lên tổ chung. */
  const bloodWords = (up: string[], down: string[]): Pair => {
    const dA = up.length - 1;
    const dB = down.length - 1;
    const him = male(down[0]);
    const side = (id: string) => (male(id) ? "nội" : "ngoại");
    const P = PARENT[region];

    if (dB === 0) {
      const child = get(up[0]);
      if (dA === 1) {
        const adopted = child.adopted ? " nuôi" : "";
        const wives = spouses(down[0]).map((s) => s.person.id);
        const step = (id: string): Words => {
          if (!child.mother) return [`vợ của ${P.father}`, P.mother];
          return wives.indexOf(id) < wives.indexOf(child.mother)
            ? [`${P.mother} già (vợ trước của ${P.father})`, P.mother]
            : [`${P.mother} kế`, "dì"];
        };
        return him
          ? { own: [P.father + adopted, P.father], spouse: step(b) }
          : {
              own: [P.mother + adopted, P.mother],
              spouse: child.father
                ? [`${P.father} dượng`, "dượng"]
                : [`chồng của ${P.mother}`, P.father],
            };
      }
      const s = side(up[1]);
      if (dA === 2)
        return him
          ? { own: [`ông ${s}`, "ông"], spouse: [`bà ${s} kế`, "bà"] }
          : { own: [`bà ${s}`, "bà"], spouse: [`ông ${s} kế`, "ông"] };
      const [term, call] = elder(dA, him, region);
      const other = elder(dA, !him, region);
      return {
        own: [dA < 5 ? `${term} ${s}` : term, call],
        spouse: [dA < 5 ? `${other[0]} ${s}` : other[0], other[1]],
      };
    }

    const inLaw = him ? "dâu" : "rể";
    if (dA === 0) {
      if (dB === 1)
        return {
          own: [
            get(down[0]).adopted ? "con nuôi" : him ? "con trai" : "con gái",
            "con",
          ],
          spouse: [`con ${inLaw}`, "con"],
        };
      const name = DOWN[dB] ?? `cháu ${dB} đời`;
      return {
        own: [DOWN[dB] ? `${name} ${side(down[dB - 1])}` : name, "cháu"],
        spouse: [`${name} ${inLaw}`, "cháu"],
      };
    }

    const order = children(up[dA]).map((c) => c.id);
    const senior = order.indexOf(down[dB - 1]) < order.indexOf(up[dA - 1]);
    const far = Math.min(dA, dB) >= 2 ? " họ" : "";
    const diff = dA - dB;

    if (diff === 0) {
      const word = senior ? (him ? "anh" : "chị") : "em";
      let own = word + (him ? " trai" : " gái");
      if (far) own = `${word} họ`;
      else {
        const [x, y] = [get(up[0]), get(down[0])];
        if (x.mother && y.mother && x.mother !== y.mother)
          own += " cùng cha khác mẹ";
        else if (x.father && y.father && x.father !== y.father)
          own += " cùng mẹ khác cha";
      }
      return {
        own: [own, word],
        spouse: senior
          ? him
            ? [`chị dâu${far}`, "chị"]
            : [`anh rể${far}`, "anh"]
          : [`em ${inLaw}${far}`, "em"],
      };
    }
    if (diff === 1) {
      const kind = uncle(
        get(up[1]).gender,
        get(down[0]).gender,
        senior,
        region,
      );
      const [term, call] = uncleSpouse(kind, him, region);
      return {
        own: [kind + far, kind],
        spouse: [term.replace(/^(\S+( gái| trai)?)/, `$1${far}`), call],
      };
    }
    if (diff === 2) {
      const kind = uncle(
        get(up[2]).gender,
        get(down[0]).gender,
        senior,
        region,
      );
      const [me, partner] = him ? ["ông", "bà"] : ["bà", "ông"];
      const [, call] = uncleSpouse(kind, him, region);
      const viaAunt = kind === "cô" || kind === "dì";
      return {
        own: [`${me} ${kind}${far}`, me],
        spouse: [
          viaAunt && region === "bac"
            ? `ông (chồng bà ${kind}${far})`
            : `${partner} ${call}${far}`,
          partner,
        ],
      };
    }
    if (diff >= 3) {
      const [term, call] = elder(diff, him, region);
      const other = elder(diff, !him, region);
      return {
        own: [term + far, call],
        spouse: [other[0] + far, other[1]],
      };
    }
    const below = -diff;
    const name =
      below === 1 ? "cháu" : (DOWN[below] ?? `cháu dưới ${below} đời`);
    const hint = below === 2 ? " (kém hai đời)" : "";
    return {
      own: [name + far + hint, "cháu"],
      spouse: [`${name} ${inLaw}${far}${hint}`, "cháu"],
    };
  };

  // Xét chính hai người và vợ chồng của họ, lấy đường gần nhất.
  type Link = {
    x: string;
    y: string;
    up: string[];
    down: string[];
    cost: number;
  };
  let best: Link | undefined;
  for (const x of [a, ...spouses(a).map((s) => s.person.id)]) {
    for (const y of [b, ...spouses(b).map((s) => s.person.id)]) {
      const link = meet(x, y);
      if (!link) continue;
      const cost =
        link.up.length +
        link.down.length +
        (x === a ? 0 : 1) +
        (y === b ? 0 : 1);
      if (!best || cost < best.cost) best = { ...link, x, y, cost };
    }
  }
  if (!best) return inLaws();

  const { x, y, up, down } = best;
  const ids = [
    ...(x === a ? [] : [a]),
    ...up,
    ...down.slice(0, -1).reverse(),
    ...(y === b ? [] : [b]),
  ];
  const side = male(x) ? "chồng" : "vợ";

  if (x === y) {
    if (x === a || y === b) {
      const union = spouses(a).find((s) => s.person.id === b)!.union;
      const word = male(b) ? "chồng" : "vợ";
      return finish(
        [a, b],
        [union.divorced ? `${word} cũ` : word, male(b) ? "anh" : "em"],
      );
    }
    const order = spouses(x).map((s) => s.person.id);
    const earlier = order.indexOf(b) < order.indexOf(a);
    const word = earlier ? (male(b) ? "anh" : "chị") : "em";
    const role = `${male(b) ? "chồng" : "vợ"} ${earlier ? "trước" : "sau"} của ${side}`;
    return finish(ids, [role, word]);
  }

  const pair = bloodWords(up, down);
  const [term, call] = y === b ? pair.own : pair.spouse;
  const dA = up.length - 1;
  const dB = down.length - 1;
  if (x === a) return finish(ids, [term, call], branchNote());

  // Người gọi là dâu hoặc rể: gọi theo vợ, chồng.
  if (dA === 0)
    return finish(ids, [
      dB === 1 && y === b ? `con riêng của ${side}` : `${term} của ${side}`,
      call,
    ]);
  if (dB === 0) return finish(ids, [`${term} ${side}`, call]);
  if (dA === 1 && dB === 1) {
    const order = children(up[1]).map((c) => c.id);
    const senior = order.indexOf(y) < order.indexOf(x);
    // Vai dưới thì gọi thay con: chú, cô, cậu, dì, thím, mợ.
    const kind = uncle(get(x).gender, get(y).gender, false, region);
    const word = senior
      ? call
      : y === b
        ? kind
        : uncleSpouse(kind, male(y), region)[1];
    if (y !== b && male(a) === male(b))
      return finish(ids, [
        male(b)
          ? `anh em cọc chèo (vai ${senior ? "anh" : "em"})`
          : `chị em dâu (vai ${senior ? "chị" : "em"})`,
        word,
      ]);
    const plain = senior ? term.replace(/ (trai|gái).*/, "") : term;
    return finish(ids, [`${plain} ${side}`, word]);
  }
  return finish(ids, [`${term} bên ${side}`, call]);

  function branchNote(): string | undefined {
    if (dA !== dB || dA < 2 || y !== b) return undefined;
    const [me, you] = [get(a).birth?.y, get(b).birth?.y];
    if (!me || !you || me === you) return undefined;
    return you > me !== (call === "em")
      ? "Vai anh, chị, em tính theo nhánh trên hay dưới, không theo tuổi."
      : undefined;
  }

  function inLaws(): Kinship | null {
    for (const child of children(a))
      for (const { person } of spouses(child.id))
        if (parents(person.id).some((p) => p.id === b)) {
          const word = male(b) ? "ông" : "bà";
          return finish(
            [a, child.id, person.id, b],
            [`${word} thông gia`, word],
          );
        }
    const from = new Map<string, string>([[a, ""]]);
    const near = (id: string): Person[] => [
      ...parents(id),
      ...children(id),
      ...spouses(id).map((s) => s.person),
    ];
    for (const id of from.keys())
      for (const p of near(id)) if (!from.has(p.id)) from.set(p.id, id);
    if (!from.has(b)) return null;
    const ids: string[] = [];
    for (let id = b; id; id = from.get(id)!) ids.unshift(id);
    return finish(ids, ["họ hàng bên thông gia", ""]);
  }
}

/** Người nói tự xưng là gì, suy từ tiếng người kia gọi mình. */
export function selfWord(callBack: string, region: Region): string {
  return callBack === "cháu" && region === "nam" ? "con" : callBack;
}
