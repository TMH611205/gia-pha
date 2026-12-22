import assert from "node:assert/strict";
import { test } from "node:test";
import { bookHtml } from "./book.ts";
import { isDeceased } from "./dates.ts";
import { relations } from "./relations.ts";
import { sampleTree } from "./sample.ts";

const options = {
  fonts: "",
  cover: "",
  sign: "",
  photo: (): string | undefined => undefined,
  contacts: false,
};
const all = (page: string, pattern: RegExp) =>
  [...page.matchAll(pattern)].map((m) => m[1]);

test("sách gia phả: đủ người trong họ, chữ nhập vào không thành mã HTML", () => {
  const tree = sampleTree();
  const [id] = Object.keys(tree.people);
  tree.people[id].bio = `<img src=x onerror=alert(1)> & "dấu nháy"`;
  tree.people[id].phone = "0900000000";
  const page = bookHtml(tree, options);
  for (const blood of relations(tree).blood)
    assert.ok(page.includes(`<article id="${blood}">`), blood);
  assert.ok(!page.includes("<img"));
  assert.ok(
    page.includes(
      "&#60;img src=x onerror=alert(1)&#62; &#38; &#34;dấu nháy&#34;",
    ),
  );
  assert.ok(!page.includes("undefined") && !page.includes("[object"));
  assert.ok(!page.includes("0900000000"));
  assert.ok(
    bookHtml(tree, { ...options, contacts: true }).includes("0900000000"),
  );
});

test("sách gia phả: mục lục đủ mục, đúng số trang, mọi chỗ bấm đều có đích", () => {
  const tree = sampleTree();
  const first = bookHtml(tree, options);
  const chapters = all(first, /<h2 id="([^"]+)"/g);
  assert.equal(chapters[0], "_muc-luc");
  const pages = new Map(chapters.map((id, i) => [id, i + 40]));

  for (const page of [
    bookHtml(tree, { ...options, pages }),
    bookHtml(tree, { ...options, phone: true }),
  ]) {
    const [nav] = all(page, /<nav[^>]*>([^]*?)<\/nav>/g);
    assert.deepEqual(
      all(nav, /href="#([^"]+)"/g),
      all(page, /<h2 id="([^"]+)"/g).slice(1),
    );
    const ids = all(page, / id="([^"]+)"/g);
    assert.equal(new Set(ids).size, ids.length);
    for (const target of all(page, /href="#([^"]+)"/g))
      assert.ok(ids.includes(target), target);
  }
  assert.deepEqual(
    all(bookHtml(tree, { ...options, pages }), /<\/a><b>(\d+)<\/b>/g),
    chapters.slice(1).map((id) => String(pages.get(id))),
  );
});

test("sách gia phả: tên chữ Hán, ảnh mộ của người đã mất", () => {
  const tree = sampleTree();
  const people = Object.values(tree.people);
  const dead = people.find((p) => p.hanNom && isDeceased(p))!;
  const alive = people.find((p) => !isDeceased(p))!;
  dead.grave = "mo.jpg";
  alive.grave = "nham.jpg";
  const page = bookHtml(tree, { ...options, photo: (file) => `data:${file}` });
  assert.match(page, new RegExp(`${dead.name} <i lang="vi-Hani">${dead.hanNom}`));
  assert.match(page, /<img src="data:mo\.jpg" alt="" class="grave"/);
  assert.ok(!page.includes("nham.jpg"));
});

test("bản xem trên điện thoại: đủ người, không có mã chạy", () => {
  const tree = sampleTree();
  const { blood } = relations(tree);
  tree.people[[...blood][0]].phone = "0900000000";
  const page = bookHtml(tree, { ...options, phone: true });
  assert.match(page, /<meta name="viewport" content="width=device-width/);
  assert.ok(!/<script|javascript:|https?:/.test(page));
  assert.ok(!page.includes("0900000000"));

  // Phả đồ ghi mỗi người trong họ đúng một lần, mở sẵn mấy đời đầu.
  const [chart] = all(page, /<ul class="tree">([^]*?)<\/section>/g);
  assert.deepEqual(
    all(chart, /<a href="#([^"]+)"/g).sort(),
    [...blood].sort(),
  );
  assert.match(chart, /<details open>/);
  assert.match(chart, /<details>/);
});
