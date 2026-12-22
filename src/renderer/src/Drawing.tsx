// Hình vẽ phả đồ. Màu và phông ghi thẳng vào từng phần tử để tệp SVG xuất ra đứng một mình được.
import { memo } from "react";
import { isDeceased, lifeText } from "../../core/dates.ts";
import type { Layout, LayoutNode } from "../../core/layout.ts";
import { relations } from "../../core/relations.ts";
import type { Person, Tree } from "../../core/types.ts";
import type { ViewOptions } from "../../shared/api.ts";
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

const BOARD = { red: "#8e1b14", black: "#261c19", gold: "#e3bd68" };

const mix = (a: string, b: string, t: number) =>
  `#${[1, 3, 5]
    .map((i) => {
      const [x, y] = [a, b].map((c) => parseInt(c.slice(i, i + 2), 16));
      return Math.round(x * t + y * (1 - t))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;

export const cardSize = (horizontal: boolean, photos: boolean) =>
  horizontal
    ? { w: photos ? 212 : 178, h: 58 }
    : photos
      ? { w: 124, h: 148 }
      : { w: 140, h: 64 };
export type Card = ReturnType<typeof cardSize>;

const NAME = `600 13px "${TEXT_FONT}"`;

/** Chia họ tên thành tối đa hai dòng, dài bằng nhau nhất có thể. */
function nameLines(name: string, max: number): string[] {
  const words = name.trim().split(/\s+/);
  const width = (text: string) => textWidth(text, NAME);
  if (width(name) <= max || words.length === 1) return [clip(name, max)];
  let best: string[] = [];
  let least = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const widest = Math.max(...lines.map(width));
    if (widest < least) [best, least] = [lines, widest];
  }
  return best.map((line) => clip(line, max));
}
function clip(text: string, max: number): string {
  if (textWidth(text, NAME) <= max) return text;
  let end = text.length;
  while (end > 1 && textWidth(`${text.slice(0, end)}…`, NAME) > max) end--;
  return `${text.slice(0, end)}…`;
}

/** Người đã mất có khung vòm như bài vị; người còn sống có khung bo góc. */
export function cardPath({ w, h }: Card, gone: boolean, grow = 0): string {
  const [x, y] = [w / 2 + grow, h / 2 + grow];
  if (!gone) {
    const r = 9 + grow;
    return `M${-x + r} ${-y}H${x - r}Q${x} ${-y} ${x} ${-y + r}V${y - r}Q${x} ${y} ${x - r} ${y}H${-x + r}Q${-x} ${y} ${-x} ${y - r}V${-y + r}Q${-x} ${-y} ${-x + r} ${-y}Z`;
  }
  const rise = h > 100 ? 30 : 15;
  const r = 3 + grow;
  return `M${-x} ${y - r}Q${-x} ${y} ${-x + r} ${y}H${x - r}Q${x} ${y} ${x} ${y - r}V${-y + rise}C${x} ${-y + rise * 0.3} ${x * 0.55} ${-y} 0 ${-y}C${-x * 0.55} ${-y} ${-x} ${-y + rise * 0.3} ${-x} ${-y + rise}Z`;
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
  horizontal: boolean;
  photos: boolean;
  colorBy: ViewOptions["colorBy"];
  palette: Palette;
  photoUrl: (file: string) => string;
  /** Phần cây cần vẽ; bỏ trống là vẽ hết. */
  view?: { x0: number; y0: number; x1: number; y1: number };
  /** Bản in: không có nút thu gọn. */
  still?: boolean;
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
      <g fill="none" stroke={palette.edge} strokeWidth={1.4}>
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
        <circle r={props.horizontal ? 20 : 31} />
      </clipPath>
      <g fontFamily={`"${TEXT_FONT}", sans-serif`}>
        {plan.nodes.filter(near).map((n) => (
          <Node key={n.key} node={n} {...props} />
        ))}
      </g>
    </>
  );
});

function Node({
  node,
  tree,
  card,
  horizontal,
  photos,
  colorBy,
  palette,
  photoUrl,
  still,
}: DrawingProps & { node: LayoutNode }) {
  const person = tree.people[node.id];
  const { blood, gen } = relations(tree);
  const gone = isDeceased(person);
  const kin = blood.has(node.id);
  const hue = hueOf(tree, person, colorBy, palette);
  const tint = mix(hue, palette.surface, 0.15);
  const label = mateLabel(tree, node.id);
  const life = lifeText(person);
  const foot = [label, life].filter(Boolean).join(", ");

  const face = photos ? (horizontal ? 20 : 31) : 0;
  const side = horizontal && photos;
  const room = card.w - (side ? 72 : 20);
  const lines = nameLines(person.name, room);
  const [anchor, tx] = horizontal
    ? (["start", -card.w / 2 + (side ? 58 : 14)] as const)
    : (["middle", 0] as const);
  const height = lines.length * 17 + (foot ? 15 : 0);
  const top =
    !horizontal && photos
      ? -card.h / 2 + 84 + (card.h - 88 - height) / 2
      : -height / 2 + (gone && !horizontal ? 3 : 0);
  const file = person.photos?.[0]?.file;
  const g = gen.get(node.id);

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
        fill={kin ? tint : palette.surface}
        stroke={mix(hue, palette.surface, kin ? 0.75 : 0.5)}
        strokeWidth={1.4}
      />
      {photos && (
        <g
          transform={`translate(${side ? -card.w / 2 + 31 : 0} ${side ? 0 : -card.h / 2 + 14 + face})`}
        >
          <circle
            r={face}
            fill={mix(hue, palette.surface, kin ? 0.32 : 0.16)}
          />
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
              fill={mix(hue, palette.ink, 0.6)}
            >
              {givenName(person.name).charAt(0)}
            </text>
          )}
        </g>
      )}
      {lines.map((line, i) => (
        <text
          key={i}
          x={tx}
          y={top + 13 + i * 17}
          textAnchor={anchor}
          fontSize={13}
          fontWeight={600}
          fill={palette.ink}
        >
          {line}
        </text>
      ))}
      {foot && (
        <text
          x={tx}
          y={top + 11.5 + lines.length * 17}
          textAnchor={anchor}
          fontSize={11}
          fill={palette.muted}
        >
          {foot}
        </text>
      )}
      {node.hidden > 0 ? (
        <Fold
          at={horizontal ? [card.w / 2, 0] : [0, card.h / 2]}
          text={`+${node.hidden}`}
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
  title?: { text: string; y: number };
  plates: { x: number; y: number; h: number; words: string[] }[];
  box: Layout["box"];
}

const PLATE = { w: 60, step: 27, size: 21 };
const PLATE_FONT = `600 ${PLATE.size}px "${DISPLAY_FONT}"`;

/** Bức hoành phi và đôi câu đối treo quanh cụ khởi tổ; null khi không xem từ cụ khởi tổ. */
export function altarFor(
  tree: Tree,
  plan: Layout,
  card: Card,
  horizontal: boolean,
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
  const board = { w: wide * size + 92, h: 82, y: 0, text, size };
  const title = tree.motto ? { text: tree.name, y: 0 } : undefined;
  const base = (horizontal ? plan.box.y : -card.h / 2) - (title ? 62 : 34);
  board.y = base - board.h;
  if (title) title.y = base + 34;

  const couplets = horizontal ? [] : [tree.coupletLeft, tree.coupletRight];
  const reach =
    Math.max(board.w, Math.max(...group) - Math.min(...group) + card.w) / 2 +
    26;
  const plates = couplets.flatMap((line, i) => {
    const words = line
      ?.replace(/[.,;!?]/g, "")
      .split(/\s+/)
      .filter(Boolean);
    if (!words?.length) return [];
    const h = words.length * PLATE.step + 34;
    return {
      words,
      h,
      x: cx + (i === 0 ? -reach - PLATE.w : reach),
      y: Math.min(board.y, card.h / 2 - h),
    };
  });

  const left = Math.min(cx - board.w / 2, ...plates.map((p) => p.x));
  const top = Math.min(board.y, ...plates.map((p) => p.y)) - 6;
  const right = Math.max(cx + board.w / 2, ...plates.map((p) => p.x + PLATE.w));
  const { x, y, w, h } = plan.box;
  const box = { x: Math.min(x, left), y: Math.min(y, top), w: 0, h: 0 };
  box.w = Math.max(x + w, right) - box.x;
  box.h = Math.max(y + h, ...plates.map((p) => p.y + p.h)) - box.y;
  return { cx, board, title, plates, box };
}

/** Khung bốn góc khuyết như biển gỗ. */
function plaque(x: number, y: number, w: number, h: number, c: number): string {
  return `M${x + c} ${y}H${x + w - c}Q${x + w - c} ${y + c} ${x + w} ${y + c}V${y + h - c}Q${x + w - c} ${y + h - c} ${x + w - c} ${y + h}H${x + c}Q${x + c} ${y + h - c} ${x} ${y + h - c}V${y + c}Q${x + c} ${y + c} ${x + c} ${y}Z`;
}

export function Board(props: { cx: number; board: Altar["board"] }) {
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
  const { cx, board, title, plates } = altar;
  // Mọi chữ trên đôi câu đối cùng một cỡ, theo chữ rộng nhất.
  const widest = Math.max(
    1,
    ...plates.flatMap((p) => p.words.map((w) => textWidth(w, PLATE_FONT))),
  );
  const size = Math.min(PLATE.size, (PLATE.size * (PLATE.w - 14)) / widest);
  return (
    <g fontFamily={`"${DISPLAY_FONT}", sans-serif`} textAnchor="middle">
      <Board cx={cx} board={board} />
      {title && (
        <text
          x={cx}
          y={title.y}
          fontSize={21}
          fontWeight={600}
          fill={palette.ink}
        >
          {title.text}
        </text>
      )}
      {plates.map((p) => (
        <g key={p.x}>
          <path d={plaque(p.x, p.y, PLATE.w, p.h, 8)} fill={BOARD.black} />
          <path
            d={plaque(p.x + 4, p.y + 4, PLATE.w - 8, p.h - 8, 6)}
            fill="none"
            stroke={BOARD.gold}
            strokeWidth={1}
          />
          {p.words.map((word, i) => (
            <text
              key={i}
              x={p.x + PLATE.w / 2}
              y={p.y + 17 + (i + 0.5) * PLATE.step + size * 0.36}
              fontSize={size}
              fontWeight={600}
              fill={BOARD.gold}
            >
              {word}
            </text>
          ))}
        </g>
      ))}
    </g>
  );
}
