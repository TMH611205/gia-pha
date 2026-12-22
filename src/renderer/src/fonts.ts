// Phông nhúng thẳng vào mã để dùng chung cho giao diện và cho tệp SVG, PNG, PDF xuất ra.
import phuduLatin from "@fontsource-variable/phudu/files/phudu-latin-wght-normal.woff2?inline";
import phuduViet from "@fontsource-variable/phudu/files/phudu-vietnamese-wght-normal.woff2?inline";
import latin400 from "@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-400-normal.woff2?inline";
import latin500 from "@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-500-normal.woff2?inline";
import latin600 from "@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-600-normal.woff2?inline";
import latin700 from "@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-700-normal.woff2?inline";
import viet400 from "@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-400-normal.woff2?inline";
import viet500 from "@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-500-normal.woff2?inline";
import viet600 from "@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-600-normal.woff2?inline";
import viet700 from "@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-700-normal.woff2?inline";

export const TEXT_FONT = "Be Vietnam Pro";
export const DISPLAY_FONT = "Phudu";

const LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215";
const VIET =
  "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB";

const face = (family: string, weight: string, url: string, range: string) =>
  `@font-face{font-family:"${family}";font-weight:${weight};src:url(${url}) format("woff2");unicode-range:${range}}`;

export const FONT_CSS = [
  face(DISPLAY_FONT, "300 900", phuduLatin, LATIN),
  face(DISPLAY_FONT, "300 900", phuduViet, VIET),
  ...[
    ["400", latin400, viet400],
    ["500", latin500, viet500],
    ["600", latin600, viet600],
    ["700", latin700, viet700],
  ].flatMap(([weight, latin, viet]) => [
    face(TEXT_FONT, weight, latin, LATIN),
    face(TEXT_FONT, weight, viet, VIET),
  ]),
].join("\n");

/** Nạp phông trước khi vẽ, vì phả đồ đo bề rộng chữ để xuống dòng. */
export async function loadFonts() {
  const style = document.createElement("style");
  style.textContent = FONT_CSS;
  document.head.append(style);
  const sample = "Họ Nguyễn Đức Ước 1921";
  await Promise.all(
    [400, 500, 600, 700]
      .map((w) => `${w} 16px "${TEXT_FONT}"`)
      .concat(`700 16px "${DISPLAY_FONT}"`)
      .map((font) => document.fonts.load(font, sample)),
  );
}

let pen: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
export function textWidth(text: string, font: string): number {
  const key = `${font}|${text}`;
  let width = widths.get(key);
  if (width === undefined) {
    pen ??= document.createElement("canvas").getContext("2d")!;
    pen.font = font;
    width = pen.measureText(text).width;
    widths.set(key, width);
  }
  return width;
}
