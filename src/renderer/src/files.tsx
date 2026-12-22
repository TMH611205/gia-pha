// Nhập Excel và xuất các loại tệp. Chỉ nạp khi dùng tới.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { readSheet } from "read-excel-file/universal";
import writeExcelFile from "write-excel-file/universal";
import { bookHtml } from "../../core/book.ts";
import { solarText } from "../../core/dates.ts";
import { createTree } from "../../core/edit.ts";
import { fileName, toGedcom } from "../../core/gedcom.ts";
import { toIcs } from "../../core/ics.ts";
import { today } from "../../core/lunar.ts";
import { photoFiles } from "../../core/pack.ts";
import { OVERLAP, sheets, tiles } from "../../core/paper.ts";
import type { Paper } from "../../core/paper.ts";
import { fromRows, HEADERS, toRows } from "../../core/sheet.ts";
import type { Tree } from "../../core/types.ts";
import { AltarDrawing, Bands, Drawing, PAPER } from "./Drawing.tsx";
import { DISPLAY_FONT, FONT_CSS, TEXT_FONT, textWidth } from "./fonts.ts";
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
import type { useTreePlan } from "./TreeScreen.tsx";
import { photoUrl } from "./ui.tsx";

export type TreePlan = ReturnType<typeof useTreePlan>;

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

const WIDTHS = [8, 26, 10, 9, 9, 13, 9, 16, 16, 9];

async function writeSheet(path: string, rows: string[][]) {
  const [head, ...body] = rows;
  const cells = [
    head.map((value) => ({
      value,
      fontWeight: "bold" as const,
      backgroundColor: "#f0e6cf",
    })),
    ...body.map((row) => row.map((value) => value || null)),
  ];
  const blob = await writeExcelFile(cells, {
    columns: HEADERS.map((_, i) => ({ width: WIDTHS[i] ?? 20 })),
    stickyRowsCount: 1,
    sheet: "Gia phả",
  }).toBlob();
  await api.write(path, new Uint8Array(await blob.arrayBuffer()));
}
export const exportSheet = (tree: Tree) =>
  saveFile(`${fileName(tree.name)}.xlsx`, (path) =>
    writeSheet(path, toRows(tree)),
  );
export const exportTemplate = () =>
  saveFile("mau-nhap-gia-pha.xlsx", (path) =>
    writeSheet(
      path,
      [
        HEADERS,
        [
          "P1",
          "Nguyễn Văn Tổ",
          "Nam",
          "",
          "",
          "P2",
          "",
          "1880",
          "10/2/1945 ÂL",
          "x",
        ],
        ["P2", "Trần Thị Lành", "Nữ", "", "", "P1", "", "1885", "", "x"],
        ["P3", "Nguyễn Văn Trưởng", "Nam", "P1", "P2", "", "1", "3/1910"],
      ].map((row) => HEADERS.map((_, i) => row[i] ?? "")),
    ),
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

const PAD = 40;
const LANE = 74;

/** Khung bản in: phần cây đang xem, chừa chỗ cho nhãn đời và dòng chú giải. */
export function printBox({ box, plan, horizontal }: TreePlan) {
  const labels = plan.rows.length > 1;
  const left = labels && !horizontal ? LANE : 0;
  return {
    x: box.x - PAD - left,
    y: box.y - PAD - (horizontal ? 28 : 0),
    w: box.w + PAD * 2 + left,
    h: box.h + PAD * 2 + 44 + (horizontal ? 28 : 0),
  };
}

export function PrintDrawing({
  view,
  photos,
}: {
  view: TreePlan;
  photos: { get(file: string): string | undefined };
}) {
  const { tree, plan, altar, horizontal, genOf } = view;
  const frame = printBox(view);
  const text = {
    fontFamily: `"${TEXT_FONT}", sans-serif`,
    fill: PAPER.muted,
  };
  const note = `Khung vòm: đã mất. Nền màu: người trong họ. Nền trắng: dâu, rể. Nét đứt: con nuôi. In ngày ${solarText(today())}.`;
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
      <Drawing
        {...view}
        palette={PAPER}
        photoUrl={(file) => photos.get(file) ?? ""}
        still
      />
      <text
        {...text}
        x={frame.x + frame.w - 20}
        y={frame.y + frame.h - 20}
        textAnchor="end"
        fontSize={Math.min(
          12,
          (12 * (frame.w - 40)) / textWidth(note, `400 12px "${TEXT_FONT}"`),
        )}
      >
        {note}
      </text>
      <title>{tree.name}</title>
    </>
  );
}

/** Nội dung bên trong thẻ <svg>, đã nhúng ảnh. */
async function drawingMarkup(view: TreePlan): Promise<string> {
  const { tree, plan } = view;
  const files = view.photos
    ? plan.nodes.flatMap((n) => tree.people[n.id].photos?.[0]?.file ?? [])
    : [];
  const photos = await inlinePhotos(tree, [...new Set(files)], 260);
  const host = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const root = createRoot(host);
  flushSync(() => root.render(<PrintDrawing view={view} photos={photos} />));
  const markup = new XMLSerializer().serializeToString(host);
  root.unmount();
  return markup.replace(/^<svg[^>]*>|<\/svg>$/g, "");
}

function svgFile(markup: string, view: TreePlan, below = 0): string {
  const { x, y, w, h: frame } = printBox(view);
  const h = frame + below;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${Math.ceil(w)}" height="${Math.ceil(h)}" viewBox="${x} ${y} ${w} ${h}"><style>${FONT_CSS}</style>${markup}</svg>`;
}

export const exportSvg = (view: TreePlan) =>
  saveFile(`pha-do-${fileName(view.tree.name)}.svg`, async (path) =>
    api.write(path, svgFile(await drawingMarkup(view), view)),
  );

/** Trình duyệt giới hạn ảnh vẽ ra 16384 px mỗi cạnh. */
const MAX_SIDE = 16_000;
const MAX_AREA = 180_000_000;
export function pngScale({ w, h }: { w: number; h: number }) {
  return Math.min(3, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_AREA / (w * h)));
}

/** Mỗi tệp phông một ô mẫu: chữ không dấu và chữ có dấu nằm ở hai tệp riêng. */
const PROBES = [
  `700 20px "${DISPLAY_FONT}"`,
  ...[400, 500, 600, 700].map((w) => `${w} 20px "${TEXT_FONT}"`),
].flatMap((font) => ["M", "Ệ"].map((char) => ({ font, char })));
const CELL = 30;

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
      pen.getImageData(i * CELL, 0, CELL, CELL).data.some((v) => v > 0),
    );
    if (drawn) return;
    await new Promise((done) => setTimeout(done, 30));
  }
  throw new Error("Chưa vẽ được chữ lên ảnh. Hãy thử lại hoặc xuất PDF.");
}

export const exportPng = (view: TreePlan) =>
  saveFile(`pha-do-${fileName(view.tree.name)}.png`, async (path) => {
    const frame = printBox(view);
    const scale = pngScale(frame);
    const probes = PROBES.map(
      ({ font, char }, i) =>
        `<text x="${frame.x + i * CELL + 5}" y="${frame.y + frame.h + 24}" style='font:${font}'>${char}</text>`,
    ).join("");
    const svg = svgFile((await drawingMarkup(view)) + probes, view, CELL);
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
        canvas.toBlob(done, "image/png"),
      );
      if (!blob) throw new Error("Phả đồ quá lớn để xuất ảnh. Hãy xuất PDF.");
      await api.write(path, new Uint8Array(await blob.arrayBuffer()));
    } finally {
      URL.revokeObjectURL(url);
    }
  });

const page = (css: string, body: string) =>
  `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>${FONT_CSS}${css}</style></head><body>${body}</body></html>`;

export const exportTreePdf = (view: TreePlan, paper: Paper, across: number) =>
  saveFile(`pha-do-${fileName(view.tree.name)}.pdf`, async (path) => {
    const frame = printBox(view);
    const s = sheets(frame, paper, across);
    const [iw, ih] = [s.w - s.margin * 2, s.h - s.margin * 2];
    const markup = await drawingMarkup(view);
    const css = `@page{size:${s.w}mm ${s.h}mm;margin:0}body{margin:0}
.sheet{position:relative;width:${s.w}mm;height:${s.h}mm;padding:${s.margin}mm;box-sizing:border-box;break-after:page;overflow:hidden}
.sheet:last-child{break-after:auto}.sheet>svg{display:block;width:${iw}mm;height:${ih}mm}
.sheet>p{position:absolute;left:${s.margin}mm;bottom:1.5mm;margin:0;font:7pt "${TEXT_FONT}";color:#6b625c}`;
    const parts = tiles(frame, s);
    const body = parts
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
            : `<p>Hàng ${t.row + 1}, cột ${t.col + 1}. Mép chung với tờ bên chồng lên nhau ${OVERLAP} mm.</p>`;
        return `<div class="sheet"><svg viewBox="${area}" preserveAspectRatio="xMidYMid meet">${inner}</svg>${label}</div>`;
      })
      .join("");
    await api.writePdf(path, page(css, body));
  });

export const exportBook = (tree: Tree, photos: boolean, contacts: boolean) =>
  saveFile(`sach-gia-pha-${fileName(tree.name)}.pdf`, async (path) => {
    const urls = photos
      ? await inlinePhotos(tree, photoFiles(tree), 420)
      : new Map<string, string>();
    await api.writePdf(
      path,
      bookHtml(tree, {
        fonts: FONT_CSS,
        photo: (file) => urls.get(file),
        contacts,
      }),
    );
  });
