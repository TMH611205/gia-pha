// Tính khổ giấy khi in phả đồ. Đơn vị milimét, trừ `box` là đơn vị của hình vẽ.

export const PAPERS = {
  fit: [0, 0],
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
} as const;
export type Paper = keyof typeof PAPERS;

export interface Sheets {
  /** Khổ một tờ. */
  w: number;
  h: number;
  margin: number;
  /** Milimét trên một đơn vị hình vẽ. */
  scale: number;
  cols: number;
  rows: number;
}

/** Cỡ chữ 13 của tên người in ra khoảng 9 pt. */
const FIT_SCALE = 0.25;
/** Khổ PDF lớn nhất mà trình duyệt in được là 200 inch. */
const MAX_SIDE = 5000;
/** Hai tờ kề nhau in trùng một dải để dán. */
export const OVERLAP = 8;

export function sheets(
  box: { w: number; h: number },
  paper: Paper,
  across = 1,
): Sheets {
  if (paper === "fit") {
    const margin = 15;
    const scale = Math.min(
      FIT_SCALE,
      (MAX_SIDE - margin * 2) / Math.max(box.w, box.h),
    );
    const side = (n: number) => Math.ceil(n * scale + margin * 2);
    return { w: side(box.w), h: side(box.h), margin, scale, cols: 1, rows: 1 };
  }
  const [short, long] = PAPERS[paper];
  const margin = across > 1 ? 8 : 10;
  const options = [
    [short, long],
    [long, short],
  ].map(([w, h]): Sheets => {
    const [iw, ih] = [w - margin * 2, h - margin * 2];
    const wide = iw + (across - 1) * (iw - OVERLAP);
    if (across === 1)
      return {
        w,
        h,
        margin,
        scale: Math.min(iw / box.w, ih / box.h, 0.6),
        cols: 1,
        rows: 1,
      };
    const scale = Math.min(wide / box.w, 0.6);
    const count = (size: number, inner: number) =>
      Math.max(
        1,
        Math.ceil((size * scale - OVERLAP) / (inner - OVERLAP) - 1e-6),
      );
    return {
      w,
      h,
      margin,
      scale,
      cols: count(box.w, iw),
      rows: count(box.h, ih),
    };
  });
  // Một tờ thì chọn chiều cho hình to hơn; ghép nhiều tờ thì chọn chiều đỡ tốn giấy.
  return across === 1
    ? options.reduce((a, b) => (b.scale > a.scale ? b : a))
    : options.reduce((a, b) =>
        b.scale / (b.cols * b.rows) > a.scale / (a.cols * a.rows) ? b : a,
      );
}

/** Cỡ chữ (pt) của tên người trên giấy. */
export const namePoints = (scale: number) => (13 * scale) / 0.3528;

/** Phần hình vẽ nằm trên từng tờ. */
export function tiles(box: { x: number; y: number }, s: Sheets) {
  const [iw, ih] = [s.w - s.margin * 2, s.h - s.margin * 2];
  return Array.from({ length: s.rows * s.cols }, (_, i) => {
    const [row, col] = [Math.floor(i / s.cols), i % s.cols];
    return {
      row,
      col,
      x: box.x + (col * (iw - OVERLAP)) / s.scale,
      y: box.y + (row * (ih - OVERLAP)) / s.scale,
      w: iw / s.scale,
      h: ih / s.scale,
    };
  });
}
