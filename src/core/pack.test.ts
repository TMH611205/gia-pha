import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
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
    const [first] = Object.keys(tree.people);
    tree.people[first].photos = [{ file }];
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
    assert.equal(
      (await library.load(copy)).tree.people[first].photos?.[0].file,
      file,
    );
    assert.deepEqual(await readdir(join(root, copy, "photos")), [file]);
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
