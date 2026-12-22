import assert from "node:assert/strict";
import { test } from "node:test";
import { bookHtml } from "./book.ts";
import { relations } from "./relations.ts";
import { sampleTree } from "./sample.ts";

test("sách gia phả: đủ người trong họ, chữ nhập vào không thành mã HTML", () => {
  const tree = sampleTree();
  const [id] = Object.keys(tree.people);
  tree.people[id].bio = `<img src=x onerror=alert(1)> & "dấu nháy"`;
  tree.people[id].phone = "0900000000";
  const options = { fonts: "", photo: () => undefined, contacts: false };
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
