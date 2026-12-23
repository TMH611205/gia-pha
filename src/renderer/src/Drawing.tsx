// Hình vẽ phả đồ. Màu và phông ghi thẳng vào từng phần tử để tệp SVG xuất ra đứng một mình được.
import { memo } from "react";
import { isDeceased, lifeText } from "../../core/dates.ts";
import type { Layout, LayoutNode } from "../../core/layout.ts";
import { PLATE, plateHeight, SIGN } from "../../core/poster.ts";
import { relations } from "../../core/relations.ts";
import type { Page } from "../../core/split.ts";
import type { Person, Tree } from "../../core/types.ts";
import type { ViewOptions } from "../../shared/api.ts";
import { ART } from "./art.ts";
import { DISPLAY_FONT, TEXT_FONT, textWidth } from "./fonts.ts";
import { givenName } from "./ui.tsx";

export interface Palette {
  canvas: string;
  band: string;
  surface: string;
  ink: string;
  muted: string;
  edge: string;
  knot: string;
  M: string;
  F: string;
  branches: string[];
  son: string;
}
export const LIGHT: Palette = {
  canvas: "#edefeb",
  band: "#e4e7e1",
  surface: "#fcfcfa",
  ink: "#221b18",
  muted: "#6b625c",
  edge: "#9c958d",
  knot: "#b08a3e",
  M: "#2f6db5",
  F: "#b8426f",
  branches: ["#2f6db5", "#c77f0a", "#1f8f7a", "#c23b2e", "#7d55b5", "#6f8f1f"],
  son: "#9c1f17",
};
export const DARK: Palette = {
  canvas: "#1e1716",
  band: "#241c1a",
  surface: "#2a2220",
  ink: "#efe9e1",
  muted: "#b3a69a",
  edge: "#7d7067",
  knot: "#c09a4e",
  M: "#5b95dd",
  F: "#dd6a97",
  branches: ["#5b95dd", "#c98a1e", "#2fa38c", "#e0675a", "#a184de", "#8aa63a"],
  son: "#e0675a",
};
/** Bản in: nền trắng, ít tốn mực. */
export const PAPER: Palette = {
  ...LIGHT,
  canvas: "#ffffff",
  band: "#f4f5f2",
  surface: "#ffffff",
};

/** Kiểu cổ truyền: nền giấy sắc, dải đời trong suốt để lộ vân giấy. */
export const ANTIQUE: Palette = {
  canvas: "#f3e1b7",
  band: "#c99a3a2b",
  surface: "#fffaeb",
  ink: "#2a1a12",
  muted: "#6a5340",
  edge: "#8a4a2c",
  knot: "#b07d1e",
  M: "#1f5a96",
  F: "#b8365f",
  branches: ["#1f5a96", "#b86a00", "#007d64", "#b32d28", "#6d47a3", "#5c7a10"],
  son: "#9c1f17",
};
export const paletteFor = (antique: boolean, dark: boolean) =>
  dark ? DARK : antique ? ANTIQUE : LIGHT;

export const BOARD = { red: "#8e1b14", black: "#261c19", gold: "#e3bd68" };

export const mix = (a: string, b: string, t: number) =>
  `#${[1, 3, 5]
    .map((i) => {
      const [x, y] = [a, b].map((c) => parseInt(c.slice(i, i + 2), 16));
      return Math.round(x * t + y * (1 - t))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;

export interface Card {
  w: number;
  h: number;
  /** Thẻ đứng kiểu bài vị, mỗi chữ một dòng. */
  tall?: boolean;
}
export function cardSize(
  horizontal: boolean,
  photos: boolean,
  antique = false,
): Card {
  if (horizontal) return { w: photos ? 212 : 178, h: 58 };
  if (antique) return { w: 78, h: photos ? 188 : 130, tall: true };
  return photos ? { w: 124, h: 148 } : { w: 140, h: 64 };
}

const NAME = `600 13px "${TEXT_FONT}"`;

/** Chia hai dòng dài bằng nhau nhất có thể. */
function halves(text: string, width: (text: string) => number): string[] {
  const words = text.trim().split(/\s+/);
  let best = [text];
  let least = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const widest = Math.max(...lines.map(width));
    if (widest < least) [best, least] = [lines, widest];
  }
  return best;
}
/** Họ tên trên thẻ ngang, tối đa hai dòng; tên vẫn dài hơn thẻ thì chữ nhỏ lại. */
function nameLines(name: string, max: number) {
  const width = (text: string) => textWidth(text, NAME);
  const names = width(name) <= max ? [name] : halves(name, width);
  return { names, size: 13 * Math.min(1, max / Math.max(...names.map(width))) };
}

/** Người đã mất có khung vòm như bài vị; người còn sống có khung bo góc. */
export function cardPath(card: Card, gone: boolean, grow = 0): string {
  if (card.tall) return tallPath(card, gone, grow);
  const [x, y] = [card.w / 2 + grow, card.h / 2 + grow];
  if (!gone) {
    const r = 9 + grow;
    return `M${-x + r} ${-y}H${x - r}Q${x} ${-y} ${x} ${-y + r}V${y - r}Q${x} ${y} ${x - r} ${y}H${-x + r}Q${-x} ${y} ${-x} ${y - r}V${-y + r}Q${-x} ${-y} ${-x + r} ${-y}Z`;
  }
  const rise = card.h > 100 ? 30 : 15;
  const r = 3 + grow;
  return `M${-x} ${y - r}Q${-x} ${y} ${-x + r} ${y}H${x - r}Q${x} ${y} ${x} ${y - r}V${-y + rise}C${x} ${-y + rise * 0.3} ${x * 0.55} ${-y} 0 ${-y}C${-x * 0.55} ${-y} ${-x} ${-y + rise * 0.3} ${-x} ${-y + rise}Z`;
}

/** Thẻ đứng: đã mất là bài vị đầu vòm có đế, còn sống là biển gỗ khuyết góc. */
function tallPath({ w, h }: Card, gone: boolean, grow: number): string {
  const [x, y] = [w / 2 + grow, h / 2 + grow];
  if (!gone)
    return plaque(-x + PLINTH, -y, (x - PLINTH) * 2, y * 2, 7 + grow / 2);
  const foot = y - 8;
  return `${arch(x - PLINTH, -y, foot, 26)}H${x}V${y}H${-x}V${foot}Z`;
}
/** Đế bài vị chìa ra mỗi bên chừng này. */
const PLINTH = 3;
const arch = (x: number, top: number, bottom: number, rise: number) =>
  `M${-x} ${bottom}V${top + rise}C${-x} ${top + rise * 0.35} ${-x * 0.5} ${top + rise * 0.22} 0 ${top}C${x * 0.5} ${top + rise * 0.22} ${x} ${top + rise * 0.35} ${x} ${top + rise}V${bottom}`;
/** Đường chỉ mảnh chạy bên trong khung thẻ đứng. */
const tallTrim = ({ w, h }: Card, gone: boolean) =>
  gone
    ? `${arch(w / 2 - PLINTH - 4, -h / 2 + 5, h / 2 - 12, 24)}Z`
    : plaque(-w / 2 + PLINTH + 4, -h / 2 + 4, w - PLINTH * 2 - 8, h - 8, 5);

/** Mỗi chữ một dòng, tối đa bốn dòng. Tên dài thì gộp hai chữ ngắn đứng cạnh nhau, tên gọi luôn đứng riêng ở cuối. */
function stack(name: string): string[] {
  const words = name.trim().split(/\s+/);
  const size = (i: number) => words[i].length + words[i + 1].length;
  while (words.length > 4) {
    let at = 0;
    for (let i = 1; i < words.length - 2; i++) if (size(i) < size(at)) at = i;
    words.splice(at, 2, `${words[at]} ${words[at + 1]}`);
  }
  return words;
}

const WIVES = ["vợ cả", "vợ hai", "vợ ba", "vợ tư", "vợ năm", "vợ sáu"];

function mateLabel(tree: Tree, id: string): string {
  const { blood, spouses } = relations(tree);
  const partner = spouses(id).find((s) => blood.has(s.person.id));
  if (!partner || blood.has(id)) return "";
  const mates = spouses(partner.person.id);
  if (partner.union.divorced)
    return tree.people[id].gender === "F" ? "vợ cũ" : "chồng cũ";
  if (mates.length < 2) return "";
  const i = mates.findIndex((s) => s.person.id === id);
  if (tree.people[id].gender === "F") return WIVES[i] ?? `vợ thứ ${i + 1}`;
  return i === 0 ? "chồng trước" : "chồng sau";
}

export function hueOf(
  tree: Tree,
  person: Person,
  colorBy: ViewOptions["colorBy"],
  palette: Palette,
): string {
  if (colorBy === "gender") return palette[person.gender];
  const name = relations(tree).branch.get(person.id);
  const i = name ? branchNames(tree).indexOf(name) : -1;
  return palette.branches[i] ?? palette.edge;
}
/** Các chi theo thứ tự xuất hiện trong phả; chi thứ bảy trở đi dùng màu trung tính. */
export const branchNames = (tree: Tree) => [
  ...new Set(
    Object.values(tree.people)
      .map((p) => p.branch)
      .filter((b) => b !== undefined),
  ),
];

export interface DrawingProps {
  tree: Tree;
  plan: Layout;
  card: Card;
  /** Kiểu cổ truyền: vợ chồng cụ khởi tổ sơn son thếp vàng. */
  antique?: boolean;
  horizontal: boolean;
  photos: boolean;
  colorBy: ViewOptions["colorBy"];
  palette: Palette;
  photoUrl: (file: string) => string;
  /** Phần cây cần vẽ; bỏ trống là vẽ hết. */
  view?: { x0: number; y0: number; x1: number; y1: number };
  /** Bản in: không có nút thu gọn. */
  still?: boolean;
  /** Có khi in mỗi nhánh một tờ. */
  page?: Page;
}

export const Drawing = memo(function Drawing(props: DrawingProps) {
  const { plan, palette, view, card } = props;
  const near = (n: LayoutNode) =>
    !view ||
    (n.x + card.w > view.x0 &&
      n.x - card.w < view.x1 &&
      n.y + card.h > view.y0 &&
      n.y - card.h < view.y1);
  return (
    <>
      <g
        fill="none"
        stroke={palette.edge}
        strokeWidth={props.antique ? 1.8 : 1.4}
      >
        {plan.edges.map((e) => (
          <path
            key={e.key}
            d={e.d}
            strokeDasharray={e.dashed ? "5 4" : undefined}
          />
        ))}
      </g>
      <g fill="none" stroke={palette.knot} strokeWidth={1.5}>
        {plan.marriages.map((m) => (
          <path
            key={m.key}
            d={m.d}
            strokeDasharray={m.dashed ? "3 3" : undefined}
          />
        ))}
      </g>
      <clipPath id="face">
        <circle r={faceSize(props)} />
      </clipPath>
      <g fontFamily={`"${TEXT_FONT}", sans-serif`}>
        {plan.nodes.filter(near).map((n) => (
          <Node key={n.key} node={n} {...props} />
        ))}
      </g>
    </>
  );
});

const faceSize = ({ horizontal, card }: { horizontal: boolean; card: Card }) =>
  horizontal ? 20 : card.tall ? 27 : 31;

function Node({
  node,
  tree,
  card,
  antique,
  horizontal,
  photos,
  colorBy,
  palette,
  photoUrl,
  still,
  page,
}: DrawingProps & { node: LayoutNode }) {
  const person = tree.people[node.id];
  const { blood, gen } = relations(tree);
  const gone = isDeceased(person);
  const kin = blood.has(node.id);
  const g = gen.get(node.id);
  const first = !!antique && g === tree.rootGen;
  const hue = first ? BOARD.gold : hueOf(tree, person, colorBy, palette);
  const base = first ? BOARD.red : palette.surface;
  const ink = first ? "#ffeab5" : palette.ink;
  const muted = first ? "#eccb8a" : palette.muted;
  const label = mateLabel(tree, node.id);
  const life = lifeText(person);

  const face = photos ? faceSize({ horizontal, card }) : 0;
  const side = horizontal && photos;
  const [anchor, tx] = horizontal
    ? (["start", -card.w / 2 + (side ? 58 : 14)] as const)
    : (["middle", 0] as const);
  const lines = card.tall
    ? tallLines(person.name, [label, life], card, gone, photos)
    : wideLines(person.name, [label, life], card, gone, photos, horizontal);
  const file = person.photos?.[0]?.file;
  const sheet = page?.home.get(node.id);
  const away = sheet !== page?.no && sheet;

  return (
    <g
      transform={`translate(${node.x} ${node.y})`}
      data-id={node.id}
      data-key={node.key}
      className="node"
      {...(still
        ? {}
        : {
            role: "treeitem",
            "aria-label": `${person.name}${g ? `, đời ${g}` : ""}${life ? `, ${life}` : ""}`,
          })}
    >
      <path
        d={cardPath(card, gone)}
        fill={kin && !first ? mix(hue, base, card.tall ? 0.2 : 0.15) : base}
        stroke={mix(hue, base, first ? 1 : kin ? 0.75 : 0.5)}
        strokeWidth={first ? 1.8 : 1.4}
      />
      {card.tall && (
        <path
          d={tallTrim(card, gone)}
          fill="none"
          stroke={mix(hue, base, first ? 0.8 : kin ? 0.45 : 0.3)}
          strokeWidth={0.8}
        />
      )}
      {photos && (
        <g
          transform={`translate(${side ? -card.w / 2 + 31 : 0} ${side ? 0 : -card.h / 2 + (card.tall ? 16 : 14) + face})`}
        >
          <circle r={face} fill={mix(hue, base, kin ? 0.32 : 0.16)} />
          {file ? (
            <image
              href={photoUrl(file)}
              x={-face}
              y={-face}
              width={face * 2}
              height={face * 2}
              preserveAspectRatio="xMidYMin slice"
              clipPath="url(#face)"
            />
          ) : (
            <text
              textAnchor="middle"
              y={face * 0.32}
              fontSize={face * 0.9}
              fontWeight={600}
              fill={mix(hue, ink, 0.6)}
            >
              {givenName(person.name).charAt(0)}
            </text>
          )}
        </g>
      )}
      {lines.map(({ text, y, size, weight }, i) => (
        <text
          key={i}
          x={tx}
          y={y}
          textAnchor={anchor}
          fontSize={size}
          fontWeight={weight}
          fill={weight ? ink : muted}
        >
          {text}
        </text>
      ))}
      {node.hidden > 0 ? (
        <Fold
          at={
            !horizontal
              ? [0, card.h / 2]
              : away
                ? [card.w / 2 - 44, card.h / 2]
                : [card.w / 2, 0]
          }
          text={away ? `xem tờ ${away}` : `+${node.hidden}`}
          fill={palette.son}
          ink={palette === DARK ? "#1e1716" : "#ffffff"}
        />
      ) : (
        node.hasChildren &&
        !still && (
          <Fold
            at={horizontal ? [card.w / 2, 0] : [0, card.h / 2]}
            text="−"
            fill={palette.surface}
            ink={palette.ink}
            stroke={palette.edge}
          />
        )
      )}
    </g>
  );
}

/** Dòng không có `weight` là dòng phụ, chữ nhạt. */
interface Line {
  text: string;
  y: number;
  size: number;
  weight?: number;
}

function wideLines(
  name: string,
  notes: string[],
  card: Card,
  gone: boolean,
  photos: boolean,
  horizontal: boolean,
): Line[] {
  const room = card.w - (horizontal && photos ? 72 : 20);
  const { names, size } = nameLines(name, room);
  const foot = notes.filter(Boolean).join(", ");
  const height = names.length * 17 + (foot ? 15 : 0);
  const top =
    !horizontal && photos
      ? -card.h / 2 + 84 + (card.h - 88 - height) / 2
      : -height / 2 + (gone && !horizontal ? 3 : 0);
  const lines: Line[] = names.map((text, i) => ({
    text,
    y: top + 13 + i * 17,
    size,
    weight: 600,
  }));
  if (foot)
    lines.push({
      text: foot,
      y: top + 11.5 + names.length * 17,
      size: 11 * Math.min(1, room / textWidth(foot, `400 11px "${TEXT_FONT}"`)),
    });
  return lines;
}

/** Họ và đệm chữ nhỏ, tên gọi chữ lớn, rồi tới năm sinh năm mất. */
function tallLines(
  name: string,
  notes: string[],
  card: Card,
  gone: boolean,
  photos: boolean,
): Line[] {
  const words = stack(name);
  const rows = [
    ...words.map((text, i) =>
      i === words.length - 1
        ? { text, size: 19, weight: 700, step: 23 }
        : { text, size: 14, weight: 600, step: 17.5 },
    ),
    ...notes.filter(Boolean).map((text) => ({ text, size: 10.5, step: 13 })),
  ];
  const height = rows.reduce((sum, r) => sum + r.step, 0);
  const top = -card.h / 2 + (photos ? 71 : gone ? 15 : 7);
  const bottom = card.h / 2 - (gone ? 13 : 7);
  let y = top + (bottom - top - height) / 2;
  return rows.map(({ step, ...row }) => {
    y += step;
    const width = textWidth(
      row.text,
      `${"weight" in row ? row.weight : 400} ${row.size}px "${TEXT_FONT}"`,
    );
    const size = row.size * Math.min(1, (card.w - 17) / width);
    return { ...row, size, y: y - step * 0.24 };
  });
}

function Fold(props: {
  at: number[];
  text: string;
  fill: string;
  ink: string;
  stroke?: string;
}) {
  const w = Math.max(18, props.text.length * 7 + 9);
  return (
    <g
      transform={`translate(${props.at.join(" ")})`}
      data-fold
      className={props.stroke ? "fold quiet" : "fold"}
    >
      <rect
        x={-w / 2}
        y={-9}
        width={w}
        height={18}
        rx={9}
        fill={props.fill}
        stroke={props.stroke ?? "none"}
      />
      <text
        textAnchor="middle"
        y={3.8}
        fontSize={11}
        fontWeight={600}
        fill={props.ink}
      >
        {props.text}
      </text>
    </g>
  );
}

/** Dải nền từng đời. */
export function Bands(props: {
  plan: Layout;
  horizontal: boolean;
  palette: Palette;
  from: number;
  to: number;
}) {
  const { plan, horizontal, palette, from, to } = props;
  const step = rowStep(plan);
  if (!step) return null;
  return plan.rows
    .filter((r) => r.depth % 2 === 1)
    .map(({ depth, at }) => {
      const across = { from, size: to - from };
      return (
        <rect
          key={depth}
          x={horizontal ? at - step / 2 : across.from}
          y={horizontal ? across.from : at - step / 2}
          width={horizontal ? step : across.size}
          height={horizontal ? across.size : step}
          fill={palette.band}
        />
      );
    });
}
export const rowStep = ({ rows }: Layout) =>
  rows.length > 1 ? Math.abs(rows[1].at - rows[0].at) : 0;

// ---------- Hoành phi, câu đối ----------

export interface Altar {
  cx: number;
  board: { y: number; w: number; h: number; text: string; size: number };
  title?: { text: string; y: number; size: number };
  plates: { x: number; y: number; w: number; h: number; words: string[] }[];
  box: Layout["box"];
  /** Tranh chạm rồng, câu đối sơn then thay cho nét vẽ phẳng. */
  carved: boolean;
}

/** Biển câu đối vẽ phẳng. */
const FLAT = { w: 60, step: 27, size: 21 };

export const coupletWords = (line?: string) =>
  (line ?? "")
    .replace(/[.,;!?]/g, "")
    .split(/\s+/)
    .filter(Boolean);

/** Bức hoành phi và đôi câu đối treo quanh cụ khởi tổ; null khi không xem từ cụ khởi tổ. */
export function altarFor(
  tree: Tree,
  plan: Layout,
  card: Card,
  horizontal: boolean,
  carved = false,
): Altar | null {
  const first = plan.nodes[0];
  if (!first || first.id !== relations(tree).root?.id) return null;
  if (plan.rows.length > 1 && !horizontal && plan.rows[1].at < 0) return null;

  const group = plan.nodes.filter((n) => n.depth === 0).map((n) => n.x);
  const cx = horizontal
    ? plan.box.x + plan.box.w / 2
    : (Math.min(...group) + Math.max(...group)) / 2;
  const text = tree.motto ?? tree.name;
  const wide = textWidth(text, `700 100px "${DISPLAY_FONT}"`) / 100;
  const size = Math.min(42, 640 / wide);
  const board = carved
    ? { ...SIGN, y: 0, text, size }
    : { w: wide * size + 92, h: 82, y: 0, text, size };
  const title = tree.motto
    ? { text: tree.name, y: 0, size: carved ? 32 : 21 }
    : undefined;
  // Bản in giản dị xếp ngang có hàng nhãn đời ngay trên cây.
  const edge = horizontal ? plan.box.y - (carved ? 0 : 24) : -card.h / 2;
  const base = edge - (title ? (carved ? 74 : 62) : 34);
  board.y = base - board.h;
  if (title) title.y = base + (carved ? 40 : 34);

  const couplets =
    horizontal && !carved ? [] : [tree.coupletLeft, tree.coupletRight];
  const width = carved ? PLATE.w : FLAT.w;
  const reach =
    Math.max(board.w, Math.max(...group) - Math.min(...group) + card.w) / 2 +
    26;
  if (title) {
    const wide = textWidth(title.text, `600 100px "${DISPLAY_FONT}"`) / 100;
    title.size = Math.min(title.size, (2 * (reach - 14)) / wide);
  }
  const plates = couplets.flatMap((line, i) => {
    const words = coupletWords(line);
    if (!words.length) return [];
    const h = carved
      ? plateHeight(words.length)
      : words.length * FLAT.step + 34;
    const bottom = horizontal ? plan.box.y - 20 : card.h / 2;
    return {
      words,
      w: width,
      h,
      x: cx + (i === 0 ? -reach - width : reach),
      y: carved ? bottom - h : Math.min(board.y, bottom - h),
    };
  });

  const left = Math.min(cx - board.w / 2, ...plates.map((p) => p.x));
  const top = Math.min(board.y, ...plates.map((p) => p.y)) - 6;
  const right = Math.max(cx + board.w / 2, ...plates.map((p) => p.x + p.w));
  const { x, y, w, h } = plan.box;
  const box = { x: Math.min(x, left), y: Math.min(y, top), w: 0, h: 0 };
  box.w = Math.max(x + w, right) - box.x;
  box.h = Math.max(y + h, ...plates.map((p) => p.y + p.h)) - box.y;
  return { cx, board, title, plates, box, carved };
}

/** Khung bốn góc khuyết như biển gỗ. */
function plaque(x: number, y: number, w: number, h: number, c: number): string {
  return `M${x + c} ${y}H${x + w - c}Q${x + w - c} ${y + c} ${x + w} ${y + c}V${y + h - c}Q${x + w - c} ${y + h - c} ${x + w - c} ${y + h}H${x + c}Q${x + c} ${y + h - c} ${x} ${y + h - c}V${y + c}Q${x + c} ${y + c} ${x + c} ${y}Z`;
}

function Board(props: { cx: number; board: Altar["board"] }) {
  const { cx, board } = props;
  const x = cx - board.w / 2;
  return (
    <>
      <path d={plaque(x, board.y, board.w, board.h, 12)} fill={BOARD.black} />
      <path
        d={plaque(x + 5, board.y + 5, board.w - 10, board.h - 10, 10)}
        fill={BOARD.red}
        stroke={BOARD.gold}
        strokeWidth={2}
      />
      <path
        d={plaque(x + 11, board.y + 11, board.w - 22, board.h - 22, 8)}
        fill="none"
        stroke={BOARD.gold}
        strokeWidth={0.8}
      />
      <text
        x={cx}
        y={board.y + board.h / 2 + board.size * 0.36}
        textAnchor="middle"
        fontFamily={`"${DISPLAY_FONT}", sans-serif`}
        fontWeight={700}
        fontSize={board.size}
        fill={BOARD.gold}
      >
        {board.text}
      </text>
    </>
  );
}

export function AltarDrawing({
  altar,
  palette,
}: {
  altar: Altar;
  palette: Palette;
}) {
  const { cx, board, title, plates, carved } = altar;
  return (
    <g fontFamily={`"${DISPLAY_FONT}", sans-serif`} textAnchor="middle">
      {carved ? (
        <Sign cx={cx} y={board.y} w={board.w} text={board.text} />
      ) : (
        <Board cx={cx} board={board} />
      )}
      {title && (
        <text
          x={cx}
          y={title.y}
          fontSize={title.size}
          fontWeight={600}
          fill={carved ? palette.son : palette.ink}
        >
          {title.text}
        </text>
      )}
      {carved ? <Plates plates={plates} /> : <FlatPlates plates={plates} />}
    </g>
  );
}

/** Mọi chữ trên đôi câu đối cùng một cỡ, theo chữ rộng nhất. */
function plateSize(plates: Altar["plates"], room: number, most: number) {
  const widest = Math.max(
    1,
    ...plates.flatMap((p) =>
      p.words.map((w) => textWidth(w, `600 100px "${DISPLAY_FONT}"`)),
    ),
  );
  return Math.min(most, (100 * room) / widest);
}

function FlatPlates({ plates }: { plates: Altar["plates"] }) {
  const size = plateSize(plates, FLAT.w - 14, FLAT.size);
  return plates.map((p) => (
    <g key={p.x}>
      <path d={plaque(p.x, p.y, p.w, p.h, 8)} fill={BOARD.black} />
      <path
        d={plaque(p.x + 4, p.y + 4, p.w - 8, p.h - 8, 6)}
        fill="none"
        stroke={BOARD.gold}
        strokeWidth={1}
      />
      {p.words.map((word, i) => (
        <text
          key={i}
          x={p.x + p.w / 2}
          y={p.y + 17 + (i + 0.5) * FLAT.step + size * 0.36}
          fontSize={size}
          fontWeight={600}
          fill={BOARD.gold}
        >
          {word}
        </text>
      ))}
    </g>
  ));
}

// ---------- Tranh sơn son thếp vàng ----------

/** Chữ thếp vàng nổi trên nền sơn. Không dùng màu chuyển sắc hay filter: trình xem PDF bỏ mất chữ hoặc biến chữ thành ảnh mờ. */
function Gilt(props: { x: number; y: number; size: number; text: string }) {
  const { x, y, size, text } = props;
  // Bóng đổ, gờ sáng, rồi mặt chữ; mỗi lớp lệch đi một chút theo cỡ chữ.
  return [
    [0.055, "#2a0705"],
    [-0.018, "#fff4cc"],
    [0, "#edc463"],
  ].map(([off, fill], i) => (
    <text
      key={i}
      aria-hidden={i < 2 || undefined}
      x={x + size * Number(off) * 0.5}
      y={y + size * Number(off)}
      fontSize={size}
      fill={String(fill)}
    >
      {text}
    </text>
  ));
}

/** Lòng biển tính theo tỉ lệ của bức tranh hoành phi. */
const PANEL = { y: 0.437, w: 0.915, h: 0.459 };

/** Hoành phi chạm rồng chầu mặt trời. Chữ dài thì xuống hai dòng cho lớn. */
export function Sign(props: {
  cx: number;
  y: number;
  w: number;
  text: string;
}) {
  const { cx, y, w, text } = props;
  const h = (w * SIGN.h) / SIGN.w;
  const [wide, high] = [w * PANEL.w * 0.9, h * PANEL.h];
  const measure = (line: string) =>
    textWidth(line, `700 100px "${DISPLAY_FONT}"`) / 100;
  const two = halves(text, measure);
  const one = Math.min(high * 0.62, wide / measure(text));
  const half = Math.min(high * 0.36, wide / Math.max(...two.map(measure)));
  const [lines, size] = half > one ? [two, half] : [[text], one];
  const step = high * 0.43;
  const middle = y + h * PANEL.y + high / 2;
  return (
    <g
      fontFamily={`"${DISPLAY_FONT}", sans-serif`}
      fontWeight={700}
      textAnchor="middle"
    >
      <image href={ART.sign} x={cx - w / 2} y={y} width={w} height={h} />
      {lines.map((line, i) => (
        <Gilt
          key={i}
          x={cx}
          y={middle + (i - (lines.length - 1) / 2) * step + size * 0.36}
          size={size}
          text={line}
        />
      ))}
    </g>
  );
}

/** Tranh biển câu đối rộng 268, cao 1678: giữ nguyên đầu và đế, chỉ kéo phần giữa. */
const SLICE = { w: 268, h: 1678, head: 150, foot: 133 };

export function Plates({ plates }: { plates: Altar["plates"] }) {
  if (!plates.length) return null;
  const k = plates[0].w / SLICE.w;
  const u = plates[0].w / PLATE.w;
  const zone = (p: Altar["plates"][0]) => p.h - (PLATE.head + PLATE.foot) * u;
  const size = plateSize(
    plates,
    54 * u,
    Math.min(28 * u, ...plates.map((p) => (0.84 * zone(p)) / p.words.length)),
  );
  const { w, h, head, foot } = SLICE;
  return plates.map((p) => (
    <g
      key={p.x}
      fontFamily={`"${DISPLAY_FONT}", sans-serif`}
      fontWeight={600}
      textAnchor="middle"
    >
      {[
        // Phần giữa vẽ trước, dài hơn một chút để không hở khe với đầu và đế.
        [head, h - head - foot, head * k - u, p.h - (head + foot) * k + 2 * u],
        [0, head, 0, head * k],
        [h - foot, foot, p.h - foot * k, foot * k],
      ].map(([from, part, top, height]) => (
        <svg
          key={from}
          x={p.x}
          y={p.y + top}
          width={p.w}
          height={height}
          viewBox={`0 ${from} ${w} ${part}`}
          preserveAspectRatio="none"
        >
          <image href={ART.plate} width={w} height={h} />
        </svg>
      ))}
      {p.words.map((word, i) => (
        <Gilt
          key={i}
          x={p.x + p.w / 2}
          y={
            p.y +
            PLATE.head * u +
            ((i + 0.5) * zone(p)) / p.words.length +
            size * 0.36
          }
          size={size}
          text={word}
        />
      ))}
    </g>
  ));
}
