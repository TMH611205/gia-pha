// Nhập Excel và xuất các loại tệp. Chỉ nạp khi dùng tới.
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { readSheet } from "read-excel-file/universal";
import writeExcelFile from "write-excel-file/universal";
import { bookHtml } from "../../core/book.ts";
import { createTree } from "../../core/edit.ts";
import { fileName, toGedcom } from "../../core/gedcom.ts";
import { toIcs } from "../../core/ics.ts";
import { photoFiles } from "../../core/pack.ts";
import {
  bothWays,
  CLEAR,
  namePoints,
  OVERLAP,
  printable,
  sheets,
  tiles,
  worth,
} from "../../core/paper.ts";
import type { Paper, Sheets } from "../../core/paper.ts";
import { SIGN } from "../../core/poster.ts";
import type { Box, Poster } from "../../core/poster.ts";
import { fromRows, HEADERS, toRows } from "../../core/sheet.ts";
import { split } from "../../core/split.ts";
import type { Page } from "../../core/split.ts";
import type { Tree } from "../../core/types.ts";
import { ART } from "./art.ts";
import { pageNumbers } from "./BookView.tsx";
import { AltarDrawing, Bands, Drawing, PAPER, Sign } from "./Drawing.tsx";
import { DISPLAY_FONT, FONT_CSS, TEXT_FONT } from "./fonts.ts";
import {
  Foot,
  Lines,
  linesHeight,
  pageLines,
  PosterDrawing,
  posterFor,
} from "./Poster.tsx";
import {
  api,
  ask,
  attempt,
  commit,
  getState,
  openTree,
  saveFile,
  toast,
} from "./store.ts";
import type { TreePlan } from "./TreeScreen.tsx";
import { photoUrl } from "./ui.tsx";

// ---------- Excel ----------

export async function importSheet(bytes: Uint8Array, title: string) {
  const rows = await attempt(() => readSheet(new Blob([bytes as BlobPart])));
  if (!rows) return;
  const { tree } = getState();
  const target = tree
    ? await ask("Nhập bảng Excel", `Đưa dữ liệu trong “${title}” vào đâu?`, [
        { label: "Tạo phả mới", value: "new" },
        { label: `Vào “${tree.name}”`, value: "merge", look: "primary" },
      ])
    : "new";
  if (!target) return;
  const base = target === "merge" ? tree! : createTree(title);
  await attempt(async () => {
    const { warnings, ...result } = fromRows(base, rows);
    const more = warnings.length - 12;
    const changes = [
      result.added && `thêm ${result.added} người`,
      result.updated && `cập nhật ${result.updated} người`,
    ].filter(Boolean);
    if (!changes.length && !warnings.length)
      return void toast("Bảng này không có gì khác với phả đang mở.");
    const answer = await ask(
      `Nhập bảng: ${changes.join(", ") || "không có gì thay đổi"}`,
      warnings.length
        ? `${warnings.length} chỗ cần để ý:\n${warnings.slice(0, 12).join("\n")}${more > 0 ? `\nvà ${more} chỗ khác.` : ""}`
        : "Dữ liệu đọc được đầy đủ.",
      changes.length ? [{ label: "Nhập", value: "yes", look: "primary" }] : [],
    );
    if (!answer) return;
    if (target === "merge") commit(result.tree);
    else {
      await api.save(result.tree);
      await openTree(result.tree.id);
    }
    toast("Đã nhập bảng Excel.");
  });
}

const WIDTHS = [8, 26, 10, 9, 9, 13, 16, 22, 9, 10, 16, 16, 9];
/** Số dòng trống được đặt sẵn kiểu chữ cho cột ngày, để gõ thêm người. */
const SPARE_ROWS = 300;

async function writeSheet(path: string, rows: string[][]) {
  const [head, ...body] = rows;
  // Cột ngày phải là kiểu chữ, không thì Excel tự đổi "3/1910" thành 1/3/1910.
  const cell = (value: string, i: number) =>
    HEADERS[i].startsWith("Ngày")
      ? { value: value || undefined, type: String, format: "@" }
      : value || null;
  const spare = Array.from({ length: SPARE_ROWS }, () => HEADERS.map(() => ""));
  const cells = [
    head.map((value) => ({
      value,
      fontWeight: "bold" as const,
      backgroundColor: "#f0e6cf",
    })),
    ...[...body, ...spare].map((row) => row.map(cell)),
  ];
  const blob = await writeExcelFile(cells, {
    columns: HEADERS.map((_, i) => ({ width: WIDTHS[i] ?? 20 })),
    stickyRowsCount: 1,
    sheet: "Gia phả",
  }).toBlob();
  await api.write(path, new Uint8Array(await blob.arrayBuffer()));
}

const EXAMPLES: Record<string, string>[] = [
  {
    Mã: "P1",
    "Họ và tên": "Nguyễn Văn Tổ",
    "Giới tính": "Nam",
    "Mã vợ/chồng": "P2",
    "Ngày sinh": "1880",
    "Ngày mất": "10/2/1945 ÂL",
    "Đã mất": "x",
  },
  {
    Mã: "P2",
    "Họ và tên": "Trần Thị Lành",
    "Giới tính": "Nữ",
    "Mã vợ/chồng": "P1",
    "Ngày sinh": "1885",
    "Đã mất": "x",
  },
  {
    Mã: "P3",
    "Họ và tên": "Nguyễn Văn Trưởng",
    "Giới tính": "Nam",
    "Mã cha": "P1",
    "Mã mẹ": "P2",
    "Con thứ": "1",
    "Ngày sinh": "3/1910",
  },
];

export const exportSheet = (tree: Tree) =>
  saveFile(`${fileName(tree.name)}.xlsx`, (path) =>
    writeSheet(path, toRows(tree)),
  );
export const exportTemplate = () =>
  saveFile("mau-nhap-gia-pha.xlsx", (path) =>
    writeSheet(path, [
      HEADERS,
      ...EXAMPLES.map((row) => HEADERS.map((label) => row[label] ?? "")),
    ]),
  );

// ---------- GEDCOM, lịch ----------

export const exportGedcom = (tree: Tree) =>
  saveFile(`${fileName(tree.name)}.ged`, (path) =>
    api.write(path, toGedcom(tree)),
  );
export const exportCalendar = (tree: Tree) =>
  saveFile(`lich-gio-${fileName(tree.name)}.ics`, (path) =>
    api.write(path, toIcs(tree, 10, getState().settings.remindDays)),
  );

// ---------- Phả đồ ----------

/** Đổi ảnh thành địa chỉ data: để tệp xuất ra không phụ thuộc kho ảnh. */
async function inlinePhotos(tree: Tree, files: string[], size: number) {
  const urls = new Map<string, string>();
  for (const file of files) {
    const response = await fetch(photoUrl(tree.id, file));
    if (!response.ok) continue;
    const image = await createImageBitmap(await response.blob());
    const scale = Math.min(1, size / Math.min(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    urls.set(file, canvas.toDataURL("image/jpeg", 0.88));
  }
  return urls;
}

/** Bản in đã dàn xong theo khổ giấy. */
export interface Print {
  view: TreePlan;
  box: Box;
  sheets: Sheets;
  /** Có khi in kiểu cổ truyền. */
  poster?: Poster;
}

export function layPrint(view: TreePlan, paper: Paper, across: number): Print {
  if (!view.antique) {
    const box = printBox(view);
    return { view, box, sheets: sheets(box, paper, across) };
  }
  const { poster } = posterFor(view);
  const ways = bothWays(poster.box, paper, across, Infinity);
  if (paper === "fit")
    return { view, box: poster.box, sheets: ways[0], poster };
  return ways
    .map((s): Print => {
      // Dàn lại cho viền chạm đúng mép in được của tờ giấy, hoặc của cả tấm ghép.
      const area = printable(s);
      const laid = posterFor(view, area.w / area.h);
      const { box } = laid.poster;
      return { ...laid, box, sheets: { ...s, scale: area.w / box.w } };
    })
    .reduce((a, b) => (worth(b.sheets) > worth(a.sheets) ? b : a));
}

/** Mỗi nhánh một tờ, tách tới khi tên trên tờ nào cũng đọc rõ. Cả cây vừa một tờ thì thôi. */
export function layBranches(view: TreePlan, paper: Paper): Print[] {
  const lay = (page: Page) => layPrint(view.only(page), paper, 1);
  const clear = (page: Page) => namePoints(lay(page).sheets.scale) >= CLEAR;
  const pages = split(view.plan, clear);
  return pages.length > 1 ? pages.map(lay) : [layPrint(view, paper, 1)];
}

const PAD = 40;
const LANE = 74;

/** Cây một hai người vẫn đủ rộng để đọc được chú giải. */
const LEAST = 520;

/** Tờ tách nhánh kiểu giản dị có tên nhánh ở đầu tờ, trừ tờ đã có hoành phi. */
const heading = (view: TreePlan) =>
  view.page && !view.altar ? pageLines(view) : [];

/** Khung bản in giản dị: phần cây đang xem, chừa chỗ cho tên nhánh, nhãn đời và chú giải. */
function printBox(view: TreePlan): Box {
  const { box, plan, horizontal } = view;
  const labels = plan.rows.length > 1;
  const lines = heading(view);
  const head = (lines.length && linesHeight(lines)) + (horizontal ? 28 : 0);
  const left = labels && !horizontal ? LANE : 0;
  const inner = box.w + PAD * 2 + left;
  const w = Math.max(inner, LEAST);
  return {
    x: box.x - PAD - left - (w - inner) / 2,
    y: box.y - PAD - head,
    w,
    h: box.h + PAD * 2 + 60 + head,
  };
}

export function PrintDrawing({
  print,
  photos,
}: {
  print: Print;
  photos: { get(file: string): string | undefined };
}) {
  const { view, box: frame, poster } = print;
  if (poster)
    return <PosterDrawing view={view} poster={poster} photos={photos} />;
  const { tree, plan, altar, horizontal, genOf } = view;
  const text = {
    fontFamily: `"${TEXT_FONT}", sans-serif`,
    fill: PAPER.muted,
  };
  return (
    <>
      <rect
        x={frame.x}
        y={frame.y}
        width={frame.w}
        height={frame.h}
        fill={PAPER.canvas}
      />
      <Bands
        plan={plan}
        horizontal={horizontal}
        palette={PAPER}
        from={horizontal ? plan.box.y - 40 : frame.x + 8}
        to={horizontal ? plan.box.y + plan.box.h + 12 : frame.x + frame.w - 8}
      />
      {plan.rows.length > 1 &&
        plan.rows.map(({ depth, at }) => (
          <text
            key={depth}
            {...text}
            x={horizontal ? at : frame.x + 20}
            y={horizontal ? plan.box.y - 18 : at + 5}
            textAnchor={horizontal ? "middle" : "start"}
            fontSize={15}
            fontWeight={700}
          >
            Đời {genOf(depth)}
          </text>
        ))}
      {altar && <AltarDrawing altar={altar} palette={PAPER} />}
      <Lines
        lines={heading(view)}
        cx={frame.x + frame.w / 2}
        y={frame.y}
        room={frame.w - 40}
        scale={1}
      />
      <Drawing
        {...view}
        palette={PAPER}
        photoUrl={(file) => photos.get(file) ?? ""}
        still
      />
      <Foot
        view={view}
        palette={PAPER}
        cx={frame.x + frame.w / 2}
        y={frame.y + frame.h - 66}
        room={frame.w - 40}
        scale={1}
      />
      <title>{tree.name}</title>
    </>
  );
}

/** Nội dung bên trong thẻ <svg>, đã nhúng ảnh. */
async function drawingMarkup(print: Print): Promise<string> {
  const { view } = print;
  const { tree, plan } = view;
  const files = view.photos
    ? plan.nodes.flatMap((n) => tree.people[n.id].photos?.[0]?.file ?? [])
    : [];
  const photos = await inlinePhotos(tree, [...new Set(files)], 260);
  return markupOf(<PrintDrawing print={print} photos={photos} />);
}

/** Vẽ hình ra chữ, bỏ thẻ <svg> bao ngoài. */
function markupOf(drawing: ReactNode): string {
  const host = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const root = createRoot(host);
  flushSync(() => root.render(drawing));
  const markup = new XMLSerializer().serializeToString(host);
  root.unmount();
  return markup.replace(/^<svg[^>]*>|<\/svg>$/g, "");
}

function svgFile(markup: string, { box }: Print, below = 0): string {
  const { x, y, w } = box;
  const h = box.h + below;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${Math.ceil(w)}" height="${Math.ceil(h)}" viewBox="${x} ${y} ${w} ${h}"><style>${FONT_CSS}</style>${markup}</svg>`;
}

/** Corel, Illustrator, Inkscape không đọc được ảnh WebP: đổi sang PNG. */
async function withoutWebp(markup: string) {
  for (const url of new Set(markup.match(/data:image\/webp;[^"]+/g))) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [image.width, image.height];
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    markup = markup.replaceAll(url, canvas.toDataURL("image/png"));
  }
  return markup;
}

/** Tên tệp của một hình, tách nhánh thì thêm số tờ. */
const drawingName = ({ view: { tree, page } }: Print) =>
  `pha-do-${fileName(tree.name)}${page ? `-to-${page.no}` : ""}`;

export const exportSvg = (print: Print) =>
  saveFile(`${drawingName(print)}.svg`, async (path) =>
    api.write(
      path,
      svgFile(await withoutWebp(await drawingMarkup(print)), print),
    ),
  );

/** Trình duyệt giới hạn ảnh vẽ ra 16384 px mỗi cạnh. */
const MAX_SIDE = 16_000;
const MAX_AREA = 180_000_000;
export function imageScale({ w, h }: { w: number; h: number }) {
  return Math.min(3, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_AREA / (w * h)));
}

/** Mỗi tệp phông một ô mẫu: chữ không dấu và chữ có dấu nằm ở hai tệp riêng. */
const PROBES = [
  `700 20px "${DISPLAY_FONT}"`,
  ...[400, 500, 600, 700].map((w) => `${w} 20px "${TEXT_FONT}"`),
].flatMap((font) => ["M", "Ệ"].map((char) => ({ font, char })));
const CELL = 30;
/** Mép tờ phả có thể lem xuống dải ô mẫu một hai điểm ảnh, đừng tính là mực. */
const SPILL = 4;

/**
 * Phông nhúng trong ảnh SVG còn nạp tiếp sau khi ảnh báo đã xong, vẽ ngay thì
 * mất chữ. Vẽ thử dải ô mẫu nằm dưới khung in tới khi ô nào cũng có mực.
 */
async function fontsReady(image: HTMLImageElement, top: number) {
  const { width } = image;
  const canvas = new OffscreenCanvas(PROBES.length * CELL, CELL);
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  for (let tries = 0; tries < 100; tries++) {
    pen.clearRect(0, 0, canvas.width, CELL);
    pen.drawImage(image, 0, -top, width, image.height);
    const drawn = PROBES.every((_, i) =>
      pen
        .getImageData(i * CELL, SPILL, CELL, CELL - SPILL)
        .data.some((v) => v > 0),
    );
    if (drawn) return;
    await new Promise((done) => setTimeout(done, 30));
  }
  throw new Error("Chưa vẽ được chữ lên ảnh. Hãy thử lại hoặc xuất PDF.");
}

/** Nền giấy cổ lưu PNG nặng hàng chục MB, khó gửi, nên kiểu cổ truyền dùng JPG. */
export const imageType = ({ poster }: Print) => (poster ? "jpg" : "png");

export const exportImage = (print: Print) => {
  const type = imageType(print);
  return saveFile(`${drawingName(print)}.${type}`, async (path) => {
    const frame = print.box;
    const scale = imageScale(frame);
    const probes = PROBES.map(
      ({ font, char }, i) =>
        `<text x="${frame.x + i * CELL + 5}" y="${frame.y + frame.h + 24}" style='font:${font}'>${char}</text>`,
    ).join("");
    const svg = svgFile((await drawingMarkup(print)) + probes, print, CELL);
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      await fontsReady(image, frame.h);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(frame.w * scale);
      canvas.height = Math.round(frame.h * scale);
      const pen = canvas.getContext("2d")!;
      pen.scale(scale, scale);
      pen.drawImage(image, 0, 0);
      const blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, type === "jpg" ? "image/jpeg" : "image/png", 0.92),
      );
      if (!blob) throw new Error("Phả đồ quá lớn để xuất ảnh. Hãy xuất PDF.");
      await api.write(path, new Uint8Array(await blob.arrayBuffer()));
    } finally {
      URL.revokeObjectURL(url);
    }
  });
};

const page = (css: string, body: string) =>
  `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>${FONT_CSS}${css}</style></head><body>${body}</body></html>`;

/** Một hình vẽ thành một hay nhiều tờ giấy. */
async function paperSheets(print: Print): Promise<string> {
  const { box: frame, sheets: s } = print;
  const markup = await drawingMarkup(print);
  const parts = tiles(frame, s);
  return parts
    .map((t, i) => {
      // Tờ đầu chứa hình thật, các tờ sau trỏ lại để tệp không phình to.
      const inner =
        i === 0 ? `<g id="tree">${markup}</g>` : '<use href="#tree"/>';
      const area =
        parts.length === 1
          ? `${frame.x} ${frame.y} ${frame.w} ${frame.h}`
          : `${t.x} ${t.y} ${t.w} ${t.h}`;
      const label =
        parts.length === 1
          ? ""
          : `<p style="left:${s.margin}mm">Hàng ${t.row + 1}, cột ${t.col + 1}. Mép chung với tờ bên chồng lên nhau ${OVERLAP} mm.</p>`;
      return `<div class="sheet" style="page:w${s.w};width:${s.w}mm;height:${s.h}mm;padding:${s.margin}mm"><svg viewBox="${area}" preserveAspectRatio="xMidYMid meet">${inner}</svg>${label}</div>`;
    })
    .join("");
}

/** Tách nhánh thì mỗi tờ một hình, tờ đứng tờ nằm tùy nhánh. */
export const exportTreePdf = (prints: Print[]) =>
  saveFile(`pha-do-${fileName(prints[0].view.tree.name)}.pdf`, async (path) => {
    const sizes = prints.map(
      ({ sheets: s }) => `@page w${s.w}{size:${s.w}mm ${s.h}mm;margin:0}`,
    );
    const css = `${[...new Set(sizes)].join("")}body{margin:0}
.sheet{position:relative;box-sizing:border-box;break-after:page;overflow:hidden}
.sheet:last-child{break-after:auto}.sheet>svg{display:block;width:100%;height:100%}
.sheet>p{position:absolute;bottom:4.5mm;margin:0;font:7pt "${TEXT_FONT}";color:#6b625c}`;
    let body = "";
    for (const print of prints) body += await paperSheets(print);
    await api.write(path, await api.pdf(page(css, body)));
  });

// ---------- Sách ----------

export interface BookChoice {
  photos: boolean;
  contacts: boolean;
}

async function bookParts(tree: Tree, { photos, contacts }: BookChoice) {
  const urls = photos
    ? await inlinePhotos(tree, photoFiles(tree), 420)
    : new Map<string, string>();
  const sign = markupOf(
    <Sign cx={SIGN.w / 2} y={0} w={SIGN.w} text={tree.motto ?? ""} />,
  );
  return {
    fonts: FONT_CSS,
    cover: ART.cover,
    sign: `<svg viewBox="0 0 ${SIGN.w} ${SIGN.h}">${sign}</svg>`,
    photo: (file: string) => urls.get(file),
    contacts,
  };
}

/** In hai lượt: lượt đầu để biết mỗi mục rơi vào trang nào mà ghi mục lục. */
export async function makeBook(tree: Tree, choice: BookChoice) {
  const parts = await bookParts(tree, choice);
  const pages = await pageNumbers(await api.pdf(bookHtml(tree, parts)));
  return api.pdf(bookHtml(tree, { ...parts, pages }));
}

export const saveBook = (tree: Tree, make: () => Promise<Uint8Array>) =>
  saveFile(`sach-gia-pha-${fileName(tree.name)}.pdf`, async (path) =>
    api.write(path, await make()),
  );

export const exportPhone = (tree: Tree, choice: BookChoice) =>
  saveFile(`${fileName(tree.name)}.html`, async (path) =>
    api.write(
      path,
      bookHtml(tree, { ...(await bookParts(tree, choice)), phone: true }),
    ),
  );
