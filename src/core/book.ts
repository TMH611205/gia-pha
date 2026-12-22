// Sách gia phả: một trang HTML tĩnh, khổ A4, để in ra PDF.
import {
  ageText,
  formatDate,
  isDeceased,
  lunarText,
  memorialDay,
  toLunar,
} from "./dates.ts";
import { canChi, today } from "./lunar.ts";
import { relations } from "./relations.ts";
import { FIELD_LABELS } from "./types.ts";
import type { PDate, Person, TextField, Tree } from "./types.ts";

interface Html {
  html: string;
}
type Part = string | number | Html | Part[] | false | undefined | "";
const render = (part: Part): string => {
  if (Array.isArray(part)) return part.map(render).join("");
  if (typeof part === "object") return part.html;
  if (part === false || part === undefined) return "";
  return String(part).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
};
/** Mọi chữ chèn vào đều được mã hóa, trừ những mảnh cũng do `html` tạo ra. */
const html = (strings: TemplateStringsArray, ...parts: Part[]): Html => ({
  html: strings.reduce((out, s, i) => out + render(parts[i - 1]) + s),
});

const EXTRA: TextField[] = [
  "taboo",
  "courtesy",
  "pseudonym",
  "posthumous",
  "job",
  "education",
  "titles",
  "birthPlace",
  "hometown",
  "address",
];

const paragraphs = (text?: string) =>
  (text ?? "")
    .split(/\n+/)
    .filter((line) => line.trim())
    .map((line) => html`<p>${line}</p>`);

const fullDate = (p?: PDate): string => {
  if (!p) return "";
  const lunar = p.lunar ? undefined : toLunar(p);
  return `${formatDate(p)}${lunar ? ` (${lunarText(lunar)} năm ${canChi(lunar.y)})` : p.lunar && p.y ? ` (năm ${canChi(p.y)})` : ""}`;
};

export function bookHtml(
  tree: Tree,
  options: {
    fonts: string;
    /** Trả về địa chỉ ảnh, hoặc undefined nếu không in ảnh. */
    photo: (file: string) => string | undefined;
    contacts: boolean;
  },
): string {
  const { gen, blood, spouses, children, branch, root } = relations(tree);
  const now = today();
  const generations = new Map<number, Person[]>();
  // Duyệt từ cụ khởi tổ xuống để anh em đứng cạnh nhau trong mỗi đời.
  const queue = root ? [root] : [];
  const seen = new Set<string>();
  for (const p of queue) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const g = gen.get(p.id)!;
    generations.set(g, [...(generations.get(g) ?? []), p]);
    queue.push(...children(p.id));
  }
  const code = new Map<string, string>();
  for (const [g, people] of generations)
    people.forEach((p, i) => code.set(p.id, `${g}.${i + 1}`));

  const link = (p: Person) =>
    code.has(p.id)
      ? html`<a href="#${p.id}">${p.name}</a> (${code.get(p.id)})`
      : html`${p.name}`;
  const joinLinks = (people: Person[]) =>
    people.map((p, i) => html`${i ? ", " : ""}${link(p)}`);

  const facts = (p: Person): Part[] => {
    const day = isDeceased(p) ? memorialDay(p) : undefined;
    const line = (label: string, value: Part) =>
      value &&
      html`<div>
        <dt>${label}</dt>
        <dd>${value}</dd>
      </div>`;
    const age = isDeceased(p) ? ageText(p) : "";
    return [
      line("Sinh", fullDate(p.birth)),
      isDeceased(p) &&
        line(
          "Mất",
          [fullDate(p.death) || "chưa rõ ngày", age].filter(Boolean).join(", "),
        ),
      day && line("Ngày giỗ", `${lunarText(day)} âm lịch`),
      isDeceased(p) && line("An táng", p.burial),
      ...EXTRA.filter((f) => f !== "address" || options.contacts).map((f) =>
        line(FIELD_LABELS[f], p[f]),
      ),
      options.contacts && line(FIELD_LABELS.phone, p.phone),
      options.contacts && line(FIELD_LABELS.email, p.email),
    ];
  };
  const portrait = (p: Person) => {
    const file = p.photos?.[0]?.file;
    const url = file && options.photo(file);
    return url && html`<img src="${url}" alt="" />`;
  };

  const entry = (p: Person) => {
    const parents = [p.father, p.mother]
      .filter((id) => id !== undefined)
      .map((id) => tree.people[id]);
    const mates = spouses(p.id);
    const kids = children(p.id);
    const place = [
      p.order && p.id !== root?.id && `con thứ ${p.order}`,
      p.adopted && "con nuôi",
      branch.get(p.id),
    ].filter((x) => typeof x === "string");
    return html`<article id="${p.id}">
      ${portrait(p)}
      <h3><span>${code.get(p.id)}</span> ${p.name}</h3>
      ${
        parents.length > 0 &&
        html`<p class="line">
          Con của
          ${joinLinks(parents)}${place.length ? `, ${place.join(", ")}` : ""}
        </p>`
      }
      <dl>${facts(p)}</dl>
      ${mates.map(({ person: mate, union }, i) => {
        const word = p.gender === "M" ? "Vợ" : "Chồng";
        const wed = formatDate(union.date);
        const note = [wed && `cưới ${wed}`, union.divorced && "đã ly hôn"]
          .filter((x) => typeof x === "string" && x)
          .join(", ");
        return html`<section class="mate">
          ${portrait(mate)}
          <h4>
            ${word}${mates.length > 1 && ` thứ ${i + 1}`}:
            ${link(mate)}${note && `, ${note}`}
          </h4>
          ${
            !blood.has(mate.id) && [
              html`<dl>${facts(mate)}</dl>`,
              ...paragraphs(mate.bio),
            ]
          }
        </section>`;
      })}
      ${
        kids.length > 0 &&
        html`<p class="line">
          Sinh hạ ${kids.length} người con: ${joinLinks(kids)}.
        </p>`
      }
      ${paragraphs(p.bio)}
    </article>`;
  };

  const memorials = Object.values(tree.people)
    .filter(isDeceased)
    .flatMap((p) => {
      const day = memorialDay(p);
      return day ? [{ p, ...day }] : [];
    })
    .sort((a, b) => a.m - b.m || a.d - b.d);
  const index = [...code.keys()]
    .map((id) => tree.people[id])
    .concat(
      Object.values(tree.people).filter(
        (p) => !code.has(p.id) && gen.has(p.id),
      ),
    )
    .map((p) => ({ p, key: p.name.trim().split(/\s+/).at(-1)! }))
    .sort(
      (a, b) =>
        a.key.localeCompare(b.key, "vi") ||
        a.p.name.localeCompare(b.p.name, "vi"),
    );
  const ofMate = (p: Person) => {
    const mate = spouses(p.id).find((s) => code.has(s.person.id))?.person;
    return (
      code.get(p.id) ??
      (mate && `${mate.gender === "M" ? "vợ" : "chồng"} ${code.get(mate.id)}`)
    );
  };

  const body = html`
    <section class="cover">
      <div class="slip">
        <b>Gia phả</b
        >${tree.name.split(/\s+/).map((w) => html`<span>${w}</span>`)}
      </div>
      <div class="foot">
        ${tree.hometown && html`<p>${tree.hometown}</p>`}
        <p>Lập năm ${canChi(toLunar(now)!.y)}, ${now.y}</p>
      </div>
    </section>
    ${
      (tree.motto || tree.hall || tree.history) &&
      html`<section class="chapter">
        ${tree.motto && html`<p class="motto">${tree.motto}</p>`}
        ${
          tree.coupletRight &&
          tree.coupletLeft &&
          html`<p class="couplet">
            ${tree.coupletRight}<br />${tree.coupletLeft}
          </p>`
        }
        <h2>Lịch sử dòng họ</h2>
        ${tree.hall && html`<p class="line">Từ đường: ${tree.hall}</p>`}
        ${paragraphs(tree.history)}
      </section>`
    }
    ${
      tree.rules &&
      html`<section class="chapter">
        <h2>Tộc ước, gia huấn</h2>
        ${paragraphs(tree.rules)}
      </section>`
    }
    ${[...generations].map(
      ([g, people]) =>
        html`<section class="chapter">
          <h2>Đời thứ ${g}</h2>
          ${people.map(entry)}
        </section>`,
    )}
    ${
      memorials.length > 0 &&
      html`<section class="chapter">
        <h2>Ngày giỗ trong năm</h2>
        <table>
          <thead>
            <tr>
              <th>Ngày âm lịch</th>
              <th>Họ tên</th>
              <th>Mã số</th>
              <th>Nơi an táng</th>
            </tr>
          </thead>
          <tbody>
            ${memorials.map(
              ({ p, d, m }) =>
                html`<tr>
                  <td>${lunarText({ d, m })}</td>
                  <td>${p.name}</td>
                  <td>${ofMate(p)}</td>
                  <td>${p.burial}</td>
                </tr>`,
            )}
          </tbody>
        </table>
      </section>`
    }
    <section class="chapter">
      <h2>Bảng tra tên</h2>
      <p class="line">
        Số đứng trước dấu chấm là đời, số đứng sau là thứ tự trong đời đó.
      </p>
      <div class="index">
        ${index.map(({ p }) => html`<p><span>${p.name}</span><i>${ofMate(p)}</i></p>`)}
      </div>
    </section>
  `;

  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${render(tree.name)}</title><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>${options.fonts}${CSS}</style></head><body>${body.html}</body></html>`;
}

const CSS = `
@page { size: A4; margin: 22mm 21mm 22mm; @bottom-center { content: counter(page); font: 9pt "Be Vietnam Pro"; color: #6b625c; } }
@page cover { margin: 0; @bottom-center { content: none; } }
* { box-sizing: border-box; }
body { margin: 0; font: 10.5pt/1.6 "Be Vietnam Pro"; color: #221b18; }
p { margin: 0 0 2mm; orphans: 3; widows: 3; }
a { color: inherit; text-decoration: none; }
h2, h3, .motto, .slip { font-family: Phudu; }
.cover { page: cover; position: relative; height: 297mm; background: #8e1b14; color: #f3dfae; break-after: page; }
.cover::after { content: ""; position: absolute; inset: 0 auto 0 17mm; border-left: .5mm solid #e3bd68;
  background: repeating-linear-gradient(#e3bd68 0 .5mm, transparent 0 59.3mm) -17mm 29mm / 17mm 100% no-repeat; }
.slip { position: absolute; top: 24mm; right: 26mm; width: 46mm; min-height: 150mm; padding: 9mm 5mm; background: #f6efdc; color: #221b18;
  outline: .4mm solid #221b18; outline-offset: -2.5mm; text-align: center; font-size: 25pt; font-weight: 700; line-height: 1.32; }
.slip b { display: block; font-size: 15pt; font-weight: 600; color: #8e1b14; margin-bottom: 4mm; }
.slip span { display: block; }
.foot { position: absolute; left: 32mm; bottom: 26mm; font-size: 12pt; }
.chapter { break-before: page; }
h2 { font-size: 21pt; line-height: 1.2; font-weight: 700; color: #8e1b14; margin: 0 0 6mm; padding-bottom: 2.5mm; border-bottom: .6mm solid #221b18; break-after: avoid; }
.motto { font-size: 28pt; font-weight: 700; text-align: center; color: #8e1b14; margin: 4mm 0 1mm; }
.couplet { text-align: center; font-weight: 500; margin-bottom: 12mm; }
article { padding: 0 0 5mm; margin-bottom: 5mm; border-bottom: .2mm solid #c9c4bc; break-inside: avoid; }
article::after, .mate::after { content: ""; display: block; clear: both; }
article:last-child { border: 0; padding: 0; margin: 0; }
h3 { font-size: 14pt; line-height: 1.3; font-weight: 600; margin: 0 0 1mm; break-after: avoid; }
h3 span { color: #8e1b14; margin-right: 1.5mm; }
h4 { font-size: 10.5pt; margin: 0 0 1mm; break-after: avoid; }
.line { color: #4a423d; }
.mate { margin: 2.5mm 0 2mm; padding-left: 5mm; border-left: .8mm solid #e3bd68; }
img { float: right; width: 26mm; height: 34mm; object-fit: cover; object-position: top; margin: 0 0 3mm 5mm; border-radius: 13mm 13mm 1mm 1mm / 9mm 9mm 1mm 1mm; }
.mate img { width: 20mm; height: 26mm; }
dl { margin: 0 0 2mm; }
dl div { display: flex; gap: 3mm; break-inside: avoid; }
dt { flex: 0 0 40mm; color: #6b625c; }
dd { margin: 0; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
th { text-align: left; font-weight: 600; border-bottom: .4mm solid #221b18; }
td, th { padding: 1.4mm 3mm 1.4mm 0; vertical-align: top; }
td { border-bottom: .2mm solid #dcd8d1; }
tr { break-inside: avoid; }
.index { columns: 2; column-gap: 10mm; margin-top: 4mm; }
.index p { display: flex; justify-content: space-between; gap: 3mm; margin: 0; break-inside: avoid; }
.index i { font-style: normal; color: #6b625c; white-space: nowrap; }
`;
