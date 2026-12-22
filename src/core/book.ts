// Sách gia phả: một trang HTML tĩnh, khổ A4 để in ra PDF hoặc khổ màn hình điện thoại.
import {
  ageText,
  formatDate,
  isDeceased,
  lifeText,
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
    /** Tranh bìa, địa chỉ data:. */
    cover: string;
    /** Bức hoành phi ghi `motto`, mã SVG vẽ sẵn. */
    sign: string;
    /** Trả về địa chỉ ảnh, hoặc undefined nếu không in ảnh. */
    photo: (file: string) => string | undefined;
    contacts: boolean;
    /** Số trang theo mã thẻ, để ghi vào mục lục. */
    pages?: ReadonlyMap<string, number>;
    /** Bản xem trên điện thoại: chữ vừa màn hình, có thêm phả đồ bấm mở từng nhánh. */
    phone?: boolean;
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

  /** Người đã có chỗ trong sách để các nơi khác trỏ tới: người trong họ và dâu, rể. */
  const placed = new Set(code.keys());
  const anchor = (p: Person) =>
    placed.has(p.id)
      ? html`<a href="#${p.id}">${p.name}</a>`
      : html`${p.name}`;
  const link = (p: Person) =>
    html`${anchor(p)}${code.has(p.id) && ` (${code.get(p.id)})`}`;
  const hanNom = (p: Person) =>
    p.hanNom && html` <i lang="vi-Hani">${p.hanNom}</i>`;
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
      isDeceased(p) &&
        line("Phần mộ", picture(p.grave, html` class="grave"`)),
      ...EXTRA.filter((f) => f !== "address" || options.contacts).map((f) =>
        line(FIELD_LABELS[f], p[f]),
      ),
      options.contacts && line(FIELD_LABELS.phone, p.phone),
      options.contacts && line(FIELD_LABELS.email, p.email),
    ];
  };
  const picture = (file: string | undefined, more?: Html) => {
    const url = file && options.photo(file);
    return url && html`<img src="${url}" alt=""${more} />`;
  };
  const portrait = (p: Person) => picture(p.photos?.[0]?.file);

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
      <h3><span>${code.get(p.id)}</span> ${p.name}${hanNom(p)}</h3>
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
        const first = !placed.has(mate.id);
        placed.add(mate.id);
        return html`<section class="mate"${first && html` id="${mate.id}"`}>
          ${portrait(mate)}
          <h4>
            ${word}${mates.length > 1 && ` thứ ${i + 1}`}:
            ${code.has(mate.id) ? link(mate) : mate.name}${hanNom(mate)}${note && `, ${note}`}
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
  const buried = memorials.some(({ p }) => p.burial);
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

  // Tên phả xếp dọc trong khung giấy ngà của bìa, rộng 48 mm, cao 126 mm.
  const words = tree.name.trim().split(/\s+/);
  const title = /phả/i.test(tree.name) ? words : ["Gia", "phả", ...words];
  const size = Math.min(
    42,
    136 / (0.66 * Math.max(...title.map((w) => w.length))),
    357 / (1.2 * title.length),
  );

  /** Các mục đã viết, theo thứ tự trong sách. Mã có "_" đứng đầu để không trùng mã người. */
  const contents: { id: string; title: string }[] = [];
  const heading = (name: string, title: string) => {
    const id = `_${name}`;
    contents.push({ id, title });
    return html`<h2 id="${id}">${title}</h2>`;
  };

  /** Một người và con cháu, bấm để mở hay gập, không cần mã chạy. */
  const drawn = new Set<string>();
  const limb = (p: Person, depth: number): Html => {
    const kids = drawn.has(p.id) ? [] : children(p.id);
    drawn.add(p.id);
    const mates = spouses(p.id).map((s) => s.person.name);
    const note = [
      lifeText(p),
      mates.length &&
        `${p.gender === "M" ? "vợ" : "chồng"} ${mates.join(", ")}`,
    ].filter(Boolean);
    const who = html`${anchor(p)} <small>${note.join(", ")}</small>`;
    return html`<li>
      ${
        kids.length
          ? html`<details${depth < OPEN && " open"}>
              <summary>${who}</summary>
              <ul>
                ${kids.map((kid) => limb(kid, depth + 1))}
              </ul>
            </details>`
          : html`<div>${who}</div>`
      }
    </li>`;
  };

  const cover = html`
    <section class="cover" style="background-image:url(${options.cover})">
      <div class="slip">
        <div style="--size:${size.toFixed(1)}">
          ${title.map((w) => html`<span>${w}</span>`)}
        </div>
        <p>
          ${tree.hometown && html`${tree.hometown}<br />`}Lập năm
          ${canChi(toLunar(now)!.y)}, ${now.y}
        </p>
      </div>
    </section>
  `;
  const chapters = html`
    ${
      options.phone &&
      root &&
      html`<section class="chapter">
        ${heading("pha-do", "Phả đồ")}
        <p class="line">Bấm mũi tên để mở nhánh con, bấm tên để xem hồ sơ.</p>
        <ul class="tree">
          ${limb(root, 0)}
        </ul>
      </section>`
    }
    ${
      (tree.motto || tree.hall || tree.history) &&
      html`<section class="chapter">
        ${tree.motto && html`<div class="sign">${{ html: options.sign }}</div>`}
        ${
          tree.coupletRight &&
          tree.coupletLeft &&
          html`<p class="couplet">
            ${tree.coupletRight}<br />${tree.coupletLeft}
          </p>`
        }
        ${heading("lich-su", "Lịch sử dòng họ")}
        ${tree.hall && html`<p class="line">Từ đường: ${tree.hall}</p>`}
        ${paragraphs(tree.history)}
      </section>`
    }
    ${
      tree.rules &&
      html`<section
        class="chapter rules${(tree.motto || tree.hall || tree.history) && " on"}"
      >
        ${heading("toc-uoc", "Tộc ước, gia huấn")}
        ${paragraphs(tree.rules)}
      </section>`
    }
    ${[...generations].map(
      ([g, people], i) =>
        html`<section class="chapter${i > 0 && " on"}">
          ${heading(`doi-${g}`, `Đời thứ ${g}`)}
          ${people.map(entry)}
        </section>`,
    )}
    ${
      memorials.length > 0 &&
      html`<section class="chapter on">
        ${heading("ngay-gio", "Ngày giỗ trong năm")}
        <table>
          <thead>
            <tr>
              <th>Ngày âm lịch</th>
              <th>Họ tên</th>
              <th>Mã số</th>
              ${buried && html`<th>Nơi an táng</th>`}
            </tr>
          </thead>
          <tbody>
            ${memorials.map(
              ({ p, d, m }) =>
                html`<tr>
                  <td>${lunarText({ d, m })}</td>
                  <td>${anchor(p)}</td>
                  <td>${ofMate(p)}</td>
                  ${buried && html`<td>${p.burial}</td>`}
                </tr>`,
            )}
          </tbody>
        </table>
      </section>`
    }
    <section class="chapter">
      ${heading("tra-ten", "Bảng tra tên")}
      <p class="line">
        Số đứng trước dấu chấm là đời, số đứng sau là thứ tự trong đời đó.
      </p>
      <div class="index">
        ${index.map(({ p }) => html`<p><span>${anchor(p)}</span><b>${ofMate(p)}</b></p>`)}
      </div>
    </section>
    ${options.phone && html`<a class="up" href="#_muc-luc">Mục lục</a>`}
  `;
  const nav = html`<nav class="chapter contents">
    <h2 id="_muc-luc">Mục lục</h2>
    ${contents.map(
      ({ id, title }) =>
        html`<p><a href="#${id}">${title}</a><b>${options.pages?.get(id)}</b></p>`,
    )}
  </nav>`;

  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${render(tree.name)}</title><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>${options.fonts}${options.phone ? PHONE : PRINT}</style></head><body>${cover.html}${nav.html}${chapters.html}</body></html>`;
}

/** Phả đồ trên điện thoại mở sẵn chừng này đời. */
const OPEN = 3;

/** Phông chữ Hán có nét chân: Windows, máy Apple, Android. */
const HAN = `font: 400 1em SimSun, "Songti TC", "Noto Serif CJK TC", serif;`;
const DIVIDER = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 3"><path d="M4 1.5H35M45 1.5H76" stroke="#b48a3e" stroke-width=".3"/><path d="M40 0l3 1.5-3 1.5-3-1.5z" fill="#8e1b14"/><path d="M3 .9l1.2.6-1.2.6-1.2-.6zM77 .9l1.2.6-1.2.6-1.2-.6z" fill="#b48a3e"/></svg>',
)}")`;
/** Khung trang: ô son đè lên bốn góc viền, số trang đè lên cạnh dưới.
 * Chỉ dùng viền và màu, vì Chromium bỏ mất ảnh nền của @page khi sách dài quá 3 trang. */
const CORNERS = [
  ["top-left", "auto -2.95mm -2.95mm auto"],
  ["top-right", "auto auto -2.95mm -2.95mm"],
  ["bottom-left", "-2.95mm -2.95mm auto auto"],
  ["bottom-right", "-2.95mm auto auto -2.95mm"],
];

const PRINT = `
@page { size: A4; margin: 11mm 11mm 13mm; border: 1.3mm double #b48a3e; padding: 9mm 10mm;
  @bottom-center { content: counter(page); width: 16mm; height: 6mm; margin: -3.7mm auto auto; background: #fff; font: 600 9.5pt "Be Vietnam Pro"; color: #7d1110; }
  ${CORNERS.map(([at, margin]) => `@${at}-corner { content: ""; width: 4mm; height: 4mm; margin: ${margin}; background: #8e1b14; border: .3mm solid #b48a3e; }`).join("\n  ")} }
@page cover { margin: 0; border: 0; padding: 0; ${["bottom-center", ...CORNERS.map(([at]) => `${at}-corner`)].map((at) => `@${at} { content: none; }`).join(" ")} }
* { box-sizing: border-box; }
body { margin: 0; font: 10.5pt/1.6 "Be Vietnam Pro"; color: #221b18; }
p { margin: 0 0 2mm; orphans: 3; widows: 3; }
a { color: inherit; text-decoration: none; }
h2, h3, .slip div { font-family: Phudu; }
.cover { page: cover; position: relative; height: 297mm; background: #7d1110 center / cover; break-after: page; }
.slip { position: absolute; left: 75mm; top: 61.7mm; width: 56.5mm; height: 173.5mm; padding: 11mm 4mm 7mm;
  display: flex; flex-direction: column; justify-content: space-between; text-align: center; color: #7d1110; }
.slip div { flex: 1; display: grid; align-content: center; font-weight: 700; font-size: calc(var(--size) * 1pt); line-height: 1.2; }
.slip p { margin: 4mm 0 0; font-size: 9.5pt; font-weight: 500; line-height: 1.5; color: #3a2519; }
.chapter { break-before: page; }
.chapter.on { break-before: auto; margin-top: 11mm; }
h2 { font-size: 21pt; line-height: 1.2; font-weight: 700; color: #8e1b14; margin: 0 0 6mm; text-align: center; break-inside: avoid; break-after: avoid; }
h2::after { content: ""; display: block; height: 3mm; margin-top: 2mm; background: ${DIVIDER} center / 80mm no-repeat; }
.contents p { display: flex; align-items: baseline; gap: 2mm; margin: 0 12mm 3.5mm; font-size: 12pt; font-weight: 500; }
.contents a { flex: 1; display: flex; align-items: baseline; gap: 2mm; }
.contents a::after { content: ""; flex: 1; border-bottom: .35mm dotted #b48a3e; }
.contents b { width: 9mm; text-align: right; font-weight: 600; color: #7d1110; }
.sign { width: 116mm; margin: 0 auto 5mm; }
.couplet { text-align: center; font-size: 12pt; font-weight: 600; color: #7d1110; margin-bottom: 9mm; }
.rules { break-inside: avoid; }
article { margin-bottom: 8mm; break-inside: avoid; }
article::after, .mate::after { content: ""; display: block; clear: both; }
article:last-child { margin: 0; }
h3 { font-size: 14pt; line-height: 1.3; font-weight: 600; margin: 0 0 1mm; break-after: avoid; }
h3 span { color: #8e1b14; margin-right: 1.5mm; }
i { ${HAN} color: #6b4a2e; }
h4 { font-size: 10.5pt; margin: 0 0 1mm; break-after: avoid; }
.line { color: #4a423d; }
.mate { margin: 2.5mm 0 2mm; padding-left: 5mm; border-left: .8mm solid #e3bd68; }
img { float: right; width: 26mm; height: 34mm; object-fit: cover; object-position: top; margin: 0 0 3mm 5mm; border-radius: 13mm 13mm 1mm 1mm / 9mm 9mm 1mm 1mm; }
.mate img { width: 20mm; height: 26mm; }
img.grave { float: none; display: block; width: auto; max-width: 64mm; height: 36mm; margin: 1mm 0; border-radius: 1mm; object-fit: contain; }
dl { margin: 0 0 2mm; }
dl div { display: flex; gap: 3mm; break-inside: avoid; }
dt { flex: 0 0 40mm; color: #6b625c; }
dd { margin: 0; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
th { text-align: left; font-weight: 600; color: #7d1110; border-bottom: .4mm solid #b48a3e; }
td, th { padding: 1.4mm 3mm 1.4mm 0; vertical-align: top; }
td { border-bottom: .2mm solid #dcd8d1; }
tr { break-inside: avoid; }
.index { columns: 2; column-gap: 10mm; margin-top: 4mm; }
.index p { display: flex; justify-content: space-between; gap: 3mm; margin: 0; break-inside: avoid; }
.index b { font-weight: 400; color: #6b625c; white-space: nowrap; }
`;

/** Cùng bìa, khung vàng góc son như bản in, chữ theo cỡ màn hình. */
const PHONE = `
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { margin: 0; padding-bottom: 72px; background: #2a211e; color: #221b18; font: 16px/1.6 "Be Vietnam Pro", sans-serif; overflow-wrap: break-word; }
p { margin: 0 0 8px; }
a { color: #7d1110; text-decoration-color: #d9b878; text-underline-offset: 3px; }
h2, h3, .slip div { font-family: Phudu, sans-serif; }
.cover { --u: min(1vw, 6.4px); position: relative; width: calc(100 * var(--u)); height: calc(141.43 * var(--u)); margin: 0 auto; background: center / cover; }
.slip { position: absolute; left: 35.7%; top: 20.8%; width: 26.9%; height: 58.4%; padding: calc(4 * var(--u)) calc(1.5 * var(--u)) calc(2 * var(--u));
  display: flex; flex-direction: column; justify-content: space-between; text-align: center; color: #7d1110; }
.slip div { flex: 1; display: grid; align-content: center; font-weight: 700; font-size: calc(var(--size) * .168 * var(--u)); line-height: 1.2; }
.slip p { margin: 0; font-size: max(9px, calc(1.6 * var(--u))); font-weight: 500; line-height: 1.4; color: #3a2519; }
.chapter { max-width: 700px; margin: 26px auto; padding: 26px 16px 20px; border: 4px double #b48a3e; box-shadow: 0 0 0 8px #fff;
  background: ${["left top", "right top", "left bottom", "right bottom"].map((at) => `linear-gradient(#8e1b14 0 0) ${at} / 11px 11px no-repeat border-box`).join(", ")}, #fff; }
h2 { margin: 0 0 16px; text-align: center; font-size: 27px; line-height: 1.2; color: #8e1b14; scroll-margin-top: 24px; }
h2::after { content: ""; display: block; height: 9px; margin-top: 8px; background: ${DIVIDER} center / 220px no-repeat; }
.contents p { margin: 0; border-bottom: 1px solid #eadfc6; }
.contents a { display: block; padding: 9px 4px; font-weight: 500; text-decoration: none; }
.contents b { display: none; }
ul { list-style: none; margin: 0; padding: 0; }
.tree ul { margin-left: 6px; padding-left: 13px; border-left: 1px solid #d9b878; }
.tree li { padding: 3px 0; }
.tree div { padding-left: 18px; }
.tree a { font-weight: 600; }
.tree small { font-size: 13.5px; color: #6b625c; }
summary { cursor: pointer; padding-left: 18px; text-indent: -18px; }
summary::marker { color: #b48a3e; }
.sign { max-width: 440px; margin: 0 auto 10px; }
.sign svg { display: block; }
.couplet { text-align: center; font-weight: 600; color: #7d1110; margin-bottom: 22px; }
article { margin: 0 -8px 10px; padding: 8px 8px 12px; border-bottom: 1px solid #eadfc6; scroll-margin-top: 12px; }
article:last-child { margin-bottom: 0; border: 0; }
article::after, .mate::after { content: ""; display: block; clear: both; }
article:target, .mate:target { background: #fbf0d5; }
h3 { margin: 0 0 2px; font-size: 20px; line-height: 1.3; font-weight: 600; }
h3 span { margin-right: 4px; color: #8e1b14; }
h4 { margin: 0 0 4px; font-size: 16px; }
i { ${HAN} color: #6b4a2e; }
.line { color: #4a423d; }
.mate { margin: 10px 0; padding-left: 12px; border-left: 3px solid #e3bd68; scroll-margin-top: 12px; }
img { float: right; width: 92px; height: 120px; margin: 0 0 8px 12px; object-fit: cover; object-position: top; border-radius: 46px 46px 4px 4px / 32px 32px 4px 4px; }
img.grave { float: none; display: block; width: auto; max-width: 100%; height: 200px; margin: 4px 0; border-radius: 4px; object-fit: contain; object-position: left; }
dl { margin: 0 0 8px; }
dl div { display: flex; gap: 10px; }
dt { flex: 0 0 92px; font-size: 14px; line-height: 25.6px; color: #6b625c; }
dd { flex: 1; min-width: 0; margin: 0; }
table { width: 100%; border-collapse: collapse; font-size: 15px; }
th { text-align: left; font-weight: 600; color: #7d1110; border-bottom: 1px solid #b48a3e; }
th, td { padding: 6px 8px 6px 0; vertical-align: top; }
td { border-bottom: 1px solid #eadfc6; }
td:nth-child(3) { white-space: nowrap; }
.index p { display: flex; justify-content: space-between; gap: 10px; margin: 0; padding: 5px 0; border-bottom: 1px solid #eadfc6; }
.index b { font-weight: 400; font-size: 14px; color: #6b625c; white-space: nowrap; }
.up { position: fixed; right: 14px; bottom: 14px; padding: 9px 17px; border: 1px solid #e3bd68; border-radius: 99px; background: #8e1b14; color: #ffeab5; font-weight: 600; text-decoration: none; }
`;
