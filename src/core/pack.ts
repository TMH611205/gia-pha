// Tệp .giapha: dấu nhận dạng, một dòng JSON (phả và danh sách ảnh), rồi các ảnh nối liền nhau.
import type { Tree } from "./types.ts";
import { isPhotoFile, parseTree } from "./validate.ts";

const MAGIC = "GIAPHA1\n";

export interface Pack {
  tree: Tree;
  photos: { file: string; bytes: Uint8Array }[];
}

export function pack({ tree, photos }: Pack): Uint8Array {
  const list = photos.map((p) => ({ file: p.file, size: p.bytes.length }));
  const head = new TextEncoder().encode(
    `${MAGIC}${JSON.stringify({ tree, photos: list })}\n`,
  );
  const out = new Uint8Array(
    photos.reduce((size, p) => size + p.bytes.length, head.length),
  );
  out.set(head);
  let at = head.length;
  for (const { bytes } of photos) {
    out.set(bytes, at);
    at += bytes.length;
  }
  return out;
}

export function unpack(bytes: Uint8Array): Pack {
  const decode = (from: number, to: number) =>
    new TextDecoder().decode(bytes.subarray(from, to));
  const end = bytes.indexOf(10, MAGIC.length);
  if (decode(0, MAGIC.length) !== MAGIC || end < 0)
    throw new Error("Tệp này không phải tệp gia phả.");
  const broken = new Error("Tệp gia phả bị hỏng hoặc tải về chưa đủ.");
  let head: { tree?: unknown; photos?: unknown };
  try {
    head = JSON.parse(decode(MAGIC.length, end));
  } catch {
    throw broken;
  }
  let at = end + 1;
  const photos: Pack["photos"] = [];
  for (const p of Array.isArray(head.photos) ? head.photos : []) {
    const next = at + p?.size;
    if (!isPhotoFile(p?.file) || !(next >= at && next <= bytes.length))
      throw broken;
    photos.push({ file: p.file, bytes: bytes.subarray(at, next) });
    at = next;
  }
  return { tree: parseTree(head.tree), photos };
}

/** Các ảnh mà phả đang dùng. */
export const photoFiles = (tree: Tree) => [
  ...new Set(
    Object.values(tree.people).flatMap((p) => [
      ...(p.photos ?? []).map((x) => x.file),
      ...(p.grave ? [p.grave] : []),
    ]),
  ),
];
