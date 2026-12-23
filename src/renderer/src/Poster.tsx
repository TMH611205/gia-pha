// Tờ phả in kiểu cổ truyền: giấy sắc, viền hoa sen, hoành phi, câu đối, làng quê dưới chân.
import { lunarText, solarText, toLunar } from "../../core/dates.ts";
import { ROW_GAP } from "../../core/layout.ts";
import { canChi, today } from "../../core/lunar.ts";
import { compose, CORNER, EDGE } from "../../core/poster.ts";
import type { Box, Poster } from "../../core/poster.ts";
import { relations } from "../../core/relations.ts";
import type { Tree } from "../../core/types.ts";
import { ART } from "./art.ts";
import {
  ANTIQUE,
  Bands,
  BOARD,
  branchNames,
  coupletWords,
  Drawing,
  mix,
  Plates,
  Sign,
} from "./Drawing.tsx";
import type { Palette } from "./Drawing.tsx";
import { DISPLAY_FONT, TEXT_FONT, textWidth } from "./fonts.ts";
import type { TreePlan } from "./TreeScreen.tsx";

interface Line {
  text: string;
  size: number;
  step: number;
  font: string;
  weight: number;
  fill: string;
}

const LARGE = {
  size: 40,
  step: 54,
  font: DISPLAY_FONT,
  weight: 700,
  fill: ANTIQUE.son,
};
const SMALL = {
  size: 18,
  step: 27,
  font: TEXT_FONT,
  weight: 500,
  fill: ANTIQUE.ink,
};

/** Đầu một tờ nhánh: nhánh của ai, tờ số mấy, tiếp từ tờ nào. */
export function pageLines({ tree, rootId, genOf, page }: TreePlan): Line[] {
  const { no, of, from } = page!;
  return [
    {
      ...LARGE,
      text: `Nhánh ${tree.people[rootId].name}, đời thứ ${genOf(0)}`,
    },
    {
      ...SMALL,
      text: `${tree.name}. Tờ ${no}/${of}${from ? `, tiếp từ tờ ${from}` : ""}.`,
    },
  ];
}
export const linesHeight = (lines: Line[]) =>
  lines.reduce((sum, l) => sum + l.step, 8);

/** Các dòng chữ canh giữa `cx`, dòng nào rộng quá `room` thì nhỏ lại. */
export function Lines(props: {
  lines: Line[];
  cx: number;
  y: number;
  room: number;
  scale: number;
}) {
  const { lines, cx, room, scale } = props;
  let y = props.y + 8 * scale;
  return lines.map(({ text, size, step, font, weight, fill }) => {
    const wide = textWidth(text, `${weight} ${size}px "${font}"`);
    y += step * scale;
    return (
      <text
        key={text}
        x={cx}
        y={y - step * scale * 0.26}
        textAnchor="middle"
        fontFamily={`"${font}", sans-serif`}
        fontSize={size * Math.min(scale, room / wide)}
        fontWeight={weight}
        fill={fill}
      >
        {text}
      </text>
    );
  });
}

/** Tên phả, nhánh đang xem và quê gốc, treo dưới hoành phi. */
function titleLines(view: TreePlan): Line[] {
  const { tree, rootId, ancestors, page } = view;
  if (page?.from) return pageLines(view);
  const who = tree.people[rootId].name;
  const lines: Line[] = [];
  if (tree.motto) lines.push({ ...LARGE, text: tree.name });
  if (ancestors) lines.push({ ...SMALL, text: `Tổ tiên của ${who}` });
  else if (rootId !== relations(tree).root?.id)
    lines.push({ ...SMALL, text: `Nhánh ${who}` });
  if (tree.hometown)
    lines.push({ ...SMALL, text: `Quê gốc: ${tree.hometown}` });
  return lines;
}
const couplets = (tree: Tree) =>
  [tree.coupletLeft, tree.coupletRight].map(coupletWords);

const place = (view: TreePlan, aspect?: number, size?: Box) => {
  const { plan, horizontal, tree, page } = view;
  const { box, nodes, rows } = plan;
  const first = nodes.filter((n) => n.depth === 0).map((n) => n.x);
  const bare = !!page?.from;
  return compose(
    {
      tree: box,
      size,
      root: horizontal
        ? box.x + box.w / 2
        : (Math.min(...first) + Math.max(...first)) / 2,
      bare,
      words: bare ? 0 : Math.max(...couplets(tree).map((w) => w.length)),
      title: linesHeight(titleLines(view)),
      tags: rows.length < 2 ? "none" : horizontal ? "top" : "side",
    },
    aspect,
  );
};

/** Bày tờ phả. Có tỉ lệ giấy thì giãn cây ra trước, chỗ còn dư mới chia cho phần trang trí. */
export function posterFor(
  view: TreePlan,
  aspect?: number,
): { view: TreePlan; poster: Poster } {
  const gaps = view.plan.rows.length - 1;
  let size: Box | undefined;
  if (aspect && gaps) {
    /** Chỗ giấy còn dư theo hướng các đời nối nhau; âm là dư theo bề ngang của đời. */
    const spare = (v: TreePlan) => {
      const { box } = place(v, undefined, size);
      return v.horizontal ? box.h * aspect - box.w : box.w / aspect - box.h;
    };
    const along = spare(view);
    if (along > 0)
      view = view.respace(1 + Math.min(1.4, (along * 0.6) / gaps / ROW_GAP));
    else {
      size = view.plan.box;
      // Giấy rộng hơn cây: giãn anh em ra, kéo các đời lại gần để chữ to thêm.
      for (let air = 1; air <= 4; air += 0.25) {
        const wider = view.respace(0.8, air);
        if (spare(wider) > 0) break;
        view = wider;
      }
    }
  }
  return { view, poster: place(view, aspect, size) };
}

const TILE = { w: 503, h: 157 };

function Frame({ box, u }: { box: Box; u: number }) {
  const { x, y, w, h } = box;
  const [corner, edge] = [CORNER * u, EDGE * u];
  const inset = (corner - edge) / 2;
  const run = (length: number, at: (from: number) => string) => {
    const n = Math.max(1, Math.round((length * TILE.h) / (TILE.w * edge)));
    // Mỗi mảnh dài thêm một chút để hai mảnh kề nhau không hở khe.
    const scale = `scale(${(length / n + 0.5 * u) / TILE.w} ${edge / TILE.h})`;
    return Array.from({ length: n }, (_, i) => (
      <use
        key={at(i)}
        href="#edge"
        transform={`${at((i * length) / n)} ${scale}`}
      />
    ));
  };
  const [across, down] = [w - corner * 2, h - corner * 2];
  return (
    <>
      <defs>
        <image id="edge" href={ART.edge} width={TILE.w} height={TILE.h} />
        <image id="corner" href={ART.corner} width={1} height={1} />
      </defs>
      {run(across, (at) => `translate(${x + corner + at} ${y + inset})`)}
      {run(
        across,
        (at) => `translate(${x + corner + at} ${y + h - inset - edge})`,
      )}
      {run(
        down,
        (at) => `translate(${x + inset} ${y + h - corner - at}) rotate(-90)`,
      )}
      {run(
        down,
        (at) => `translate(${x + w - inset} ${y + corner + at}) rotate(90)`,
      )}
      {[x, x + w - corner].flatMap((cx) =>
        [y, y + h - corner].map((cy) => (
          <use
            key={`${cx} ${cy}`}
            href="#corner"
            transform={`translate(${cx} ${cy}) scale(${corner})`}
          />
        )),
      )}
    </>
  );
}

/** Cây đa mái đình bên trái, cầu ao núi non bên phải, mực nhạt chìm dưới phả đồ. */
function Village({ box, u }: { box: Box; u: number }) {
  const [left, right] = [1300 / 653, 1156 / 653];
  const h = Math.min(box.h * 0.4, (box.w * 0.54) / left);
  const rim = ((CORNER + EDGE) / 2) * u;
  const y = box.y + box.h - rim - h;
  return (
    <g opacity={0.42}>
      <image
        href={ART.left}
        x={box.x + rim}
        y={y}
        width={h * left}
        height={h}
      />
      <image
        href={ART.right}
        x={box.x + box.w - rim - h * right}
        y={y}
        width={h * right}
        height={h}
      />
    </g>
  );
}

function Tags({ view, poster }: { view: TreePlan; poster: Poster }) {
  const { plan, horizontal, genOf } = view;
  const { box, v, u } = poster;
  if (plan.rows.length < 2) return null;
  const [w, h] = [64 * v, 24 * v];
  const rim = CORNER * u + 14 * v + w / 2;
  const { y, h: tall } = plan.box;
  return plan.rows.flatMap(({ depth, at }) =>
    (horizontal
      ? [y - 22 * v, y + tall + 22 * v].map((side) => [at, side])
      : [box.x + rim, box.x + box.w - rim].map((side) => [side, at])
    ).map(([cx, cy]) => (
      <g key={`${cx} ${cy}`} transform={`translate(${cx} ${cy})`}>
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx={3 * v}
          fill={BOARD.red}
          stroke={BOARD.gold}
          strokeWidth={1.2 * v}
        />
        <text
          y={4.7 * v}
          textAnchor="middle"
          fontSize={13 * v}
          fontWeight={700}
          fill="#ffeab5"
        >
          Đời {genOf(depth)}
        </text>
      </g>
    )),
  );
}

/** Chú giải và ngày in, một cỡ chữ, canh giữa `cx`, nhỏ lại nếu rộng quá `room`. */
export function Foot(props: {
  view: TreePlan;
  palette: Palette;
  cx: number;
  y: number;
  room: number;
  scale: number;
}) {
  const { view, palette, cx, y, room, scale } = props;
  const { tree, plan, colorBy, page } = view;
  const people = [...new Set(plan.nodes.map((n) => n.id))].map(
    (id) => tree.people[id],
  );
  const { M, F, surface, muted, edge, branches } = palette;
  const swatch = (hue: string) => (
    <rect x={2} y={-9} width={12} height={12} rx={3} fill={hue} />
  );
  const frame = (fill: string, d: string) => (
    <path d={d} fill={fill} stroke={muted} strokeWidth={1.3} />
  );
  const plain = "M1 -10H15V4H1Z";
  const items = [
    ...(colorBy === "gender"
      ? ([
          ["Nam", swatch(M)],
          ["Nữ", swatch(F)],
        ] as const)
      : branchNames(tree)
          .slice(0, branches.length)
          .map((name, i) => [name, swatch(branches[i])] as const)),
    ["Người trong họ", frame(mix(muted, surface, 0.3), plain)] as const,
    ["Dâu, rể", frame(surface, plain)] as const,
    [
      "Đã mất",
      frame(surface, "M2 4V-5C2 -9 5 -9 8 -12C11 -9 14 -9 14 -5V4Z"),
    ] as const,
    ...(people.some((p) => p.adopted)
      ? [
          [
            "Con nuôi",
            <path
              d="M1 -3H17"
              stroke={edge}
              strokeWidth={1.8}
              strokeDasharray="5 4"
            />,
          ] as const,
        ]
      : []),
  ];
  const now = today();
  const lunar = toLunar(now)!;
  const sheet = page ? `Tờ ${page.no}/${page.of}. ` : "";
  const note = `${sheet}${plan.rows.length} đời, ${people.length} người. In ngày ${solarText(now)}, nhằm ${lunarText(lunar)} năm ${canChi(lunar.y)}.`;
  const width = (text: string) => textWidth(text, `500 13px "${TEXT_FONT}"`);
  const widths = items.map(([text]) => 21 + width(text) + 22);
  const total = widths.reduce((a, b) => a + b, -22);
  const k = Math.min(scale, room / total, room / width(note));
  let x = -total / 2;
  return (
    <g
      transform={`translate(${cx} ${y}) scale(${k})`}
      fontFamily={`"${TEXT_FONT}", sans-serif`}
      fontSize={13}
      fontWeight={500}
      fill={palette.ink}
    >
      {items.map(([text, icon], i) => {
        const at = x;
        x += widths[i];
        return (
          <g key={text} transform={`translate(${at} 22)`}>
            {icon}
            <text x={21}>{text}</text>
          </g>
        );
      })}
      <text y={47} textAnchor="middle">
        {note}
      </text>
    </g>
  );
}

export function PosterDrawing(props: {
  view: TreePlan;
  poster: Poster;
  photos: { get(file: string): string | undefined };
}) {
  const { view, poster, photos } = props;
  const { tree, plan, horizontal } = view;
  const { box, cx, sign, u } = poster;
  const room = box.w - 2 * (CORNER + 24) * u;
  return (
    <g fontFamily={`"${TEXT_FONT}", sans-serif`}>
      <image
        href={ART.paper}
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        preserveAspectRatio="none"
      />
      <Village box={box} u={u} />
      <Bands
        plan={plan}
        horizontal={horizontal}
        palette={ANTIQUE}
        from={horizontal ? plan.box.y - 40 : box.x + CORNER * u}
        to={
          horizontal ? plan.box.y + plan.box.h + 40 : box.x + box.w - CORNER * u
        }
      />
      <Frame box={box} u={u} />
      {sign.w > 0 && (
        <Sign cx={cx} y={sign.y} w={sign.w} text={tree.motto ?? tree.name} />
      )}
      <Lines
        lines={titleLines(view)}
        cx={cx}
        y={poster.title}
        room={sign.w || room}
        scale={u}
      />
      <Plates
        plates={poster.plates.flatMap((plate, i) => {
          const words = couplets(tree)[i];
          return words.length ? [{ ...plate, words }] : [];
        })}
      />
      <Tags view={view} poster={poster} />
      <Drawing
        {...view}
        palette={ANTIQUE}
        photoUrl={(file) => photos.get(file) ?? ""}
        still
      />
      <Foot
        view={view}
        palette={ANTIQUE}
        cx={cx}
        y={poster.foot}
        room={room}
        scale={poster.v}
      />
      <title>{tree.name}</title>
    </g>
  );
}
