import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import {
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openLibrary } from "../main/library.ts";
import { pack, unpack } from "./pack.ts";
import { sampleTree } from "./sample.ts";

const jpeg = () =>
  Uint8Array.from([0xff, 0xd8, 0xff, 0x0a, 0x0a, ...randomBytes(200)]);
const nameOf = (bytes: Uint8Array) =>
  `${createHash("sha256").update(bytes).digest("hex")}.jpg`;

test(".giapha giữ nguyên phả và ảnh, từ chối tệp hỏng", () => {
  const photos = [jpeg(), jpeg()].map((bytes) => ({
    file: nameOf(bytes),
    bytes,
  }));
  const tree = sampleTree();
  const bytes = pack({ tree, photos });
  const back = unpack(bytes);
  assert.equal(
    Object.keys(back.tree.people).length,
    Object.keys(tree.people).length,
  );
  assert.deepEqual(
    back.photos.map((p) => [p.file, [...p.bytes]]),
    photos.map((p) => [p.file, [...p.bytes]]),
  );
  assert.throws(() => unpack(bytes.subarray(0, bytes.length - 1)), /chưa đủ/);
  assert.throws(
    () => unpack(new TextEncoder().encode("PK\x03\x04 xlsx\n")),
    /không phải/,
  );
});

test("kho phả: lưu, sao lưu, cứu tệp hỏng, xuất và nhập lại", async () => {
  const root = await mkdtemp(join(tmpdir(), "giapha-test-"));
  try {
    const library = openLibrary(root);
    const tree = sampleTree();
    const file = await library.addPhoto(tree.id, jpeg());
    const grave = await library.addPhoto(tree.id, jpeg());
    const [first] = Object.keys(tree.people);
    Object.assign(tree.people[first], { photos: [{ file }], grave });
    await library.save(tree);
    await library.save({ ...tree, name: "Tên mới" });

    const [summary] = await library.list();
    assert.equal(summary.name, "Tên mới");
    assert.equal(summary.generations, 7);
    const [backup] = await library.backups(tree.id);
    assert.equal(
      (await library.loadBackup(tree.id, backup.name)).name,
      tree.name,
    );

    // Nhập lại: giữ cả hai thì thành phả mới, thay thế thì vẫn một mã và có thêm bản sao lưu.
    const packed = await library.readPack(tree.id);
    const copy = await library.importPack(packed, false);
    assert.notEqual(copy, tree.id);
    const person = (await library.load(copy)).tree.people[first];
    assert.deepEqual([person.photos?.[0].file, person.grave], [file, grave]);
    assert.deepEqual(
      await readdir(join(root, copy, "photos")),
      [file, grave].sort(),
    );
    assert.equal(await library.importPack(packed, true), tree.id);
    assert.equal((await library.backups(tree.id)).length, 2);

    await writeFile(join(root, tree.id, "tree.json"), "{hỏng");
    const rescued = await library.load(tree.id);
    assert.ok(rescued.restoredFrom);
    assert.equal(rescued.tree.people[first].name, tree.people[first].name);

    for (const bad of ["../x", "", "__proto__"])
      assert.throws(() => library.photoPath(bad, file));
    assert.throws(() => library.photoPath(tree.id, "../../a.jpg"));
    await assert.rejects(
      library.addPhoto(tree.id, randomBytes(50)),
      /không hợp lệ/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("thư mục sao lưu: chép phả còn thiếu hoặc vừa sửa, giữ bản tốt", async () => {
  const root = await mkdtemp(join(tmpdir(), "giapha-test-"));
  try {
    const library = openLibrary(join(root, "library"));
    const usb = join(root, "usb");
    const [edited, broken] = [sampleTree(), sampleTree()];
    for (const tree of [edited, broken]) await library.save(tree);
    await library.copyTo(usb);
    const files = await readdir(usb);
    assert.equal(files.length, 2);

    const written = () =>
      Promise.all(files.map(async (f) => (await stat(join(usb, f))).ctimeMs));
    const before = await written();
    await library.copyTo(usb);
    assert.deepEqual(await written(), before, "chưa sửa thì không chép lại");

    await library.save({ ...edited, motto: "Mới sửa" });
    await writeFile(join(root, "library", broken.id, "tree.json"), "{hỏng");
    await library.copyTo(usb);
    const copies = await Promise.all(
      files.map(async (f) => unpack(await readFile(join(usb, f))).tree),
    );
    const copyOf = (id: string) => copies.find((tree) => tree.id === id)!;
    assert.equal(copyOf(edited.id).motto, "Mới sửa");
    assert.equal(copyOf(broken.id).name, broken.name);

    await rm(usb, { recursive: true });
    await library.copyTo(usb);
    const left = await readdir(usb);
    assert.equal(left.length, 1);
    await assert.rejects(library.copyTo(join(usb, left[0], "x")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
