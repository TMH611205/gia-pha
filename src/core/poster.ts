// Bố cục tờ phả in kiểu cổ truyền: viền hoa sen, hoành phi, câu đối, phả đồ, chú giải.
// Cây giữ nguyên tọa độ, tờ giấy bao quanh. Đồ trang trí có cỡ gốc như trên màn hình, nhân với `u`.
import type { Layout } from "./layout.ts";

export type Box = Layout["box"];

/** Bức hoành phi, đúng tỉ lệ tranh. */
export const SIGN = { w: 520, h: 241 };
/** Biển câu đối: phần đầu, phần đế và khoảng cho mỗi chữ. */
export const PLATE = { w: 84, head: 43, foot: 39, step: 34, gap: 34 };
export const plateHeight = (words: number) =>
  words && PLATE.head + PLATE.foot + 8 + Math.min(words, 9) * PLATE.step;
/** Bề dày viền và cạnh khối góc. */
export const EDGE = 40;
export const CORNER = 54;
const PAD = 24;
const TREE_GAP = 30;
/** Nhãn "Đời 1" và khoảng trống quanh nó. */
const TAG = { w: 80, h: 38 };
const FOOT = 60;

export interface PosterOptions {
  tree: Box;
  /** Cỡ cây dùng để định cỡ đồ trang trí, khi khác `tree`. */
  size?: Pick<Box, "w" | "h">;
  /** Hoành độ người gốc, để hoành phi treo ngay phía trên nếu còn chỗ. */
  root: number;
  /** Số chữ của vế đối dài hơn; 0 là không treo câu đối. */
  words: number;
  /** Tờ nhánh: không treo hoành phi. */
  bare?: boolean;
  /** Chiều cao các dòng chữ dưới hoành phi. */
  title: number;
  /** Nhãn đời nằm hai bên cây, trên và dưới cây, hoặc không có. */
  tags: "side" | "top" | "none";
}

export interface Poster {
  box: Box;
  /** Cỡ hoành phi, câu đối, viền. */
  u: number;
  /** Cỡ chữ của nhãn đời và chú giải, lớn chậm hơn `u`. */
  v: number;
  cx: number;
  sign: Box;
  /** Trái rồi phải. */
  plates: Box[];
  /** Mép trên phần chữ dưới hoành phi. */
  title: number;
  /** Mép trên phần chú giải. */
  foot: number;
}

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

/** Bề ngang của cây khi nới bên nhẹ cho người gốc đứng giữa, nới tới `most` lần thì thôi. */
const balanced = ({ tree, root }: PosterOptions, most: number) =>
  Math.min(tree.w * most, 2 * Math.max(root - tree.x, tree.x + tree.w - root));

function measure(o: PosterOptions, u: number, most: number) {
  const v = Math.sqrt(u);
  const rim = (CORNER + PAD) * u;
  const plate = plateHeight(o.words) * u;
  const sign = o.bare ? { w: 0, h: 0 } : { w: SIGN.w * u, h: SIGN.h * u };
  const head = Math.max(sign.h + o.title * u, plate);
  const lane = {
    x: o.tags === "side" ? TAG.w * v : 0,
    y: o.tags === "top" ? TAG.h * v : 0,
  };
  const top = sign.w + (o.words ? 2 * (PLATE.w + PLATE.gap) : 0) * u;
  return {
    v,
    rim,
    plate,
    sign,
    head,
    lane,
    w: 2 * rim + Math.max(balanced(o, most) + 2 * lane.x, top),
    h: 2 * rim + head + TREE_GAP * u + o.tree.h + 2 * lane.y + (FOOT + PAD) * v,
  };
}

/** `aspect` là tỉ lệ ngang trên dọc của tờ giấy; bỏ trống thì tờ giấy theo hình. */
export function compose(o: PosterOptions, aspect?: number): Poster {
  const { tree } = o;
  const size = o.size ?? tree;
  // Khổ giấy định sẵn thì tiếc bề ngang hơn, vì nới ra là chữ nhỏ lại.
  const most = aspect ? 1.08 : 1.3;
  let u = clamp(
    Math.min(0.46 * size.w, 0.4 * Math.sqrt(size.w * size.h), 0.8 * size.h) /
      SIGN.w,
    0.85,
    12,
  );
  let m = measure(o, u, most);
  if (aspect && m.w / m.h > aspect) {
    // Dư chiều cao: phóng đồ trang trí thêm tối đa rưỡi, còn lại chia vào khoảng trống.
    let [lo, hi] = [u, u * 1.5];
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      const t = measure(o, mid, most);
      if (t.w / t.h > aspect) lo = mid;
      else hi = mid;
    }
    u = lo;
    m = measure(o, u, most);
  }
  const w = aspect ? Math.max(m.w, m.h * aspect) : m.w;
  const h = aspect ? w / aspect : m.h;
  const spare = h - m.h;

  const middle = tree.x + tree.w / 2;
  const free = w / 2 - m.rim - m.lane.x - tree.w / 2;
  const cx = middle + clamp(o.root - middle, -free, free);
  const top = tree.y - m.lane.y - TREE_GAP * u - m.head - spare * 0.2;
  const box = { x: cx - w / 2, y: top - spare * 0.1 - m.rim, w, h };
  const sign = { x: cx - m.sign.w / 2, y: top, ...m.sign };
  const inner = w / 2 - m.rim;
  return {
    box,
    u,
    v: m.v,
    cx,
    sign,
    plates: o.words
      ? [cx - inner, cx + inner - PLATE.w * u].map((x) => ({
          x,
          y: top + m.head - m.plate,
          w: PLATE.w * u,
          h: m.plate,
        }))
      : [],
    title: sign.y + sign.h,
    foot: box.y + h - m.rim - FOOT * m.v,
  };
}
