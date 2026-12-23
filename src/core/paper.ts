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

/** Hai cách đặt giấy, đứng và ngang. */
export function bothWays(
  box: { w: number; h: number },
  paper: Paper,
  across = 1,
  /** Cây nhỏ thì chữ chỉ phóng tới mức này. */
  most = 0.6,
): Sheets[] {
  if (paper === "fit") {
    const margin = 15;
    const scale = Math.min(
      FIT_SCALE,
      (MAX_SIDE - margin * 2) / Math.max(box.w, box.h),
    );
    const side = (n: number) => Math.ceil(n * scale + margin * 2);
    return [
      { w: side(box.w), h: side(box.h), margin, scale, cols: 1, rows: 1 },
    ];
  }
  const [short, long] = PAPERS[paper];
  const margin = across > 1 ? 8 : 10;
  return [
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
        scale: Math.min(iw / box.w, ih / box.h, most),
        cols: 1,
        rows: 1,
      };
    const scale = Math.min(wide / box.w, most);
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
}

/** Một tờ thì chiều nào hình to hơn là lợi hơn; ghép nhiều tờ thì tính cả số giấy tốn. */
export const worth = (s: Sheets) => s.scale / (s.cols * s.rows);

export const sheets = (...args: Parameters<typeof bothWays>): Sheets =>
  bothWays(...args).reduce((a, b) => (worth(b) > worth(a) ? b : a));

/** Phần in được của cả tấm sau khi ghép các tờ. */
export const printable = (s: Sheets) => {
  const side = (size: number, count: number) =>
    size - s.margin * 2 + (count - 1) * (size - s.margin * 2 - OVERLAP);
  return { w: side(s.w, s.cols), h: side(s.h, s.rows) };
};

/** Cỡ chữ (pt) của tên người trên giấy. */
export const namePoints = (scale: number) => (13 * scale) / 0.3528;
/** Từ cỡ này trở lên là đọc rõ. */
export const CLEAR = 7;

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
