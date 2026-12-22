// Âm lịch Việt Nam, tính từ thời điểm sóc và kinh độ Mặt Trời (công thức của Jean Meeus).
// Quy tắc lịch: tháng 11 chứa đông chí; năm có 13 tháng thì tháng đầu tiên không có trung khí là tháng nhuận.

export interface Solar {
  d: number;
  m: number;
  y: number;
}
export interface Lunar extends Solar {
  leap: boolean;
}

const VN = 7;
const MONTH = 29.530588853;
const EPOCH = 2415021.076998695;
const sin = (deg: number) => Math.sin((deg * Math.PI) / 180);
const { floor } = Math;

/** Số ngày Julius. Trước 15/10/1582 dùng lịch Julius. */
export function toJd({ d, m, y }: Solar): number {
  const a = floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const days =
    d + floor((153 * (m + 12 * a - 3) + 2) / 5) + 365 * yy + floor(yy / 4);
  const gregorian = days - floor(yy / 100) + floor(yy / 400) - 32045;
  return gregorian < 2299161 ? days - 32083 : gregorian;
}

export function fromJd(jd: number): Solar {
  let century = 0;
  let c = jd + 32082;
  if (jd >= 2299161) {
    const a = jd + 32044;
    century = floor((4 * a + 3) / 146097);
    c = a - floor((century * 146097) / 4);
  }
  const y = floor((4 * c + 3) / 1461);
  const e = c - floor((1461 * y) / 4);
  const m = floor((5 * e + 2) / 153);
  return {
    d: e - floor((153 * m + 2) / 5) + 1,
    m: m + 3 - 12 * floor(m / 10),
    y: century * 100 + y - 4800 + floor(m / 10),
  };
}

/** Ngày (giờ địa phương) chứa kỳ sóc thứ k tính từ đầu năm 1900. */
function newMoonDay(k: number, tz: number): number {
  const t = k / 1236.85;
  const t2 = t * t;
  const t3 = t2 * t;
  const sun = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3;
  const moon = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3;
  const node = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3;
  const mean =
    2415020.75933 +
    29.53058868 * k +
    0.0001178 * t2 -
    0.000000155 * t3 +
    0.00033 * sin(166.56 + 132.87 * t - 0.009173 * t2);
  const correction =
    (0.1734 - 0.000393 * t) * sin(sun) +
    0.0021 * sin(2 * sun) -
    0.4068 * sin(moon) +
    0.0161 * sin(2 * moon) -
    0.0004 * sin(3 * moon) +
    0.0104 * sin(2 * node) -
    0.0051 * sin(sun + moon) -
    0.0074 * sin(sun - moon) +
    0.0004 * sin(2 * node + sun) -
    0.0004 * sin(2 * node - sun) -
    0.0006 * sin(2 * node + moon) +
    0.001 * sin(2 * node - moon) +
    0.0005 * sin(sun + 2 * moon);
  const deltaT =
    t < -11
      ? 0.001 +
        0.000839 * t +
        0.0002261 * t2 -
        0.00000845 * t3 -
        0.000000081 * t * t3
      : -0.000278 + 0.000265 * t + 0.000262 * t2;
  return floor(mean + correction - deltaT + 0.5 + tz / 24);
}

/** Cung trung khí (0-11) của Mặt Trời lúc đầu ngày. */
function sunSector(jd: number, tz: number): number {
  const t = (jd - 2451545.5 - tz / 24) / 36525;
  const t2 = t * t;
  const anomaly =
    357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2;
  const longitude =
    280.46645 +
    36000.76983 * t +
    0.0003032 * t2 +
    (1.9146 - 0.004817 * t - 0.000014 * t2) * sin(anomaly) +
    (0.019993 - 0.000101 * t) * sin(2 * anomaly) +
    0.00029 * sin(3 * anomaly);
  return floor((((longitude % 360) + 360) % 360) / 30);
}

/** Ngày mồng một tháng 11 âm của năm dương lịch y. */
function month11(y: number, tz: number): number {
  const k = floor((toJd({ d: 31, m: 12, y }) - 2415021) / MONTH);
  const start = newMoonDay(k, tz);
  return sunSector(start, tz) >= 9 ? newMoonDay(k - 1, tz) : start;
}

const moonIndex = (jd: number) => floor((jd - EPOCH) / MONTH + 0.5);

/** Tháng nhuận là tháng thứ mấy tính từ tháng 11. */
function leapOffset(a11: number, tz: number): number {
  const k = moonIndex(a11);
  let i = 1;
  let previous: number;
  let sector = sunSector(newMoonDay(k + i, tz), tz);
  do {
    previous = sector;
    i++;
    sector = sunSector(newMoonDay(k + i, tz), tz);
  } while (sector !== previous && i < 14);
  return i - 1;
}

export function solarToLunar(date: Solar, tz = VN): Lunar {
  const day = toJd(date);
  let k = floor((day - EPOCH) / MONTH) + 1;
  while (newMoonDay(k, tz) > day) k--;
  const start = newMoonDay(k, tz);
  let y = date.y;
  let a11 = month11(y, tz);
  let b11 = a11;
  if (a11 >= start) a11 = month11(y - 1, tz);
  else b11 = month11(++y, tz);
  const passed = floor((start - a11) / 29);
  let m = passed + 11;
  let leap = false;
  if (b11 - a11 > 365) {
    const offset = leapOffset(a11, tz);
    if (passed >= offset) m--;
    leap = passed === offset;
  }
  if (m > 12) m -= 12;
  if (m >= 11 && passed < 4) y--;
  return { d: day - start + 1, m, y, leap };
}

/** Ngày đầu tháng âm và số ngày của tháng, hoặc null nếu tháng nhuận đó không tồn tại. */
export function lunarMonth(
  m: number,
  y: number,
  leap = false,
  tz = VN,
): { start: number; length: number } | null {
  const a11 = month11(m < 11 ? y - 1 : y, tz);
  const b11 = month11(m < 11 ? y : y + 1, tz);
  let offset = (m + 1) % 12;
  if (b11 - a11 > 365) {
    const at = leapOffset(a11, tz);
    if (leap && (at + 10) % 12 !== m % 12) return null;
    if (leap || offset >= at) offset++;
  } else if (leap) return null;
  const k = moonIndex(a11) + offset;
  const start = newMoonDay(k, tz);
  return { start, length: newMoonDay(k + 1, tz) - start };
}

export function lunarToSolar({ d, m, y, leap }: Lunar, tz = VN): Solar | null {
  const month = lunarMonth(m, y, leap, tz);
  return month && d >= 1 && d <= month.length
    ? fromJd(month.start + d - 1)
    : null;
}

/** Ngày giỗ d/m âm của năm âm y. Tháng thiếu mà giỗ 30 thì cúng 29. */
export function anniversary(d: number, m: number, y: number): Solar {
  const month = lunarMonth(m, y)!;
  return fromJd(month.start + Math.min(d, month.length) - 1);
}

const CAN = [
  "Giáp",
  "Ất",
  "Bính",
  "Đinh",
  "Mậu",
  "Kỷ",
  "Canh",
  "Tân",
  "Nhâm",
  "Quý",
];
const CHI = [
  "Tý",
  "Sửu",
  "Dần",
  "Mão",
  "Thìn",
  "Tỵ",
  "Ngọ",
  "Mùi",
  "Thân",
  "Dậu",
  "Tuất",
  "Hợi",
];
const mod = (a: number, n: number) => ((a % n) + n) % n;
export const canChi = (year: number) =>
  `${CAN[mod(year + 6, 10)]} ${CHI[mod(year + 8, 12)]}`;

export function today(): Solar {
  const now = new Date();
  return { d: now.getDate(), m: now.getMonth() + 1, y: now.getFullYear() };
}
