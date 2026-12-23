import assert from "node:assert/strict";
import { test } from "node:test";
import { compose, CORNER } from "./poster.ts";
import type { Box, PosterOptions } from "./poster.ts";

const inside = (a: Box, b: Box, rim = 0) =>
  a.x >= b.x + rim - 0.01 &&
  a.y >= b.y + rim - 0.01 &&
  a.x + a.w <= b.x + b.w - rim + 0.01 &&
  a.y + a.h <= b.y + b.h - rim + 0.01;
const apart = (a: Box, b: Box) =>
  a.x + a.w <= b.x + 0.01 ||
  b.x + b.w <= a.x + 0.01 ||
  a.y + a.h <= b.y + 0.01 ||
  b.y + b.h <= a.y + 0.01;

test("tờ phả: đúng tỉ lệ giấy, mọi thứ nằm trong viền và không đè nhau", () => {
  for (const tree of [
    { x: -40, y: -64, w: 78, h: 128 },
    { x: -900, y: -64, w: 2200, h: 1320 },
    { x: -9000, y: -64, w: 30_000, h: 1500 },
    { x: 0, y: -1500, w: 1700, h: 3000 },
  ])
    for (const hung of [
      { words: 0, bare: true },
      { words: 0 },
      { words: 7 },
      { words: 14 },
    ])
      for (const tags of ["side", "top", "none"] as const)
        for (const aspect of [undefined, 1.44, 0.69, 2.6]) {
          const o: PosterOptions = { tree, root: 0, ...hung, title: 86, tags };
          const p = compose(o, aspect);
          const where = JSON.stringify({ tree, ...hung, tags, aspect });
          if (aspect)
            assert.ok(Math.abs(p.box.w / p.box.h - aspect) < 1e-6, where);
          const title = { ...p.sign, y: p.title, h: 86 * p.u };
          const parts = [tree, p.sign, title, ...p.plates];
          for (const a of parts) {
            assert.ok(inside(a, p.box, CORNER * p.u), where);
            assert.ok(a.y + a.h <= p.foot, where);
            for (const b of parts) assert.ok(a === b || apart(a, b), where);
          }
        }
});

test("tờ phả: hoành phi treo ngay trên cụ khởi tổ khi còn chỗ", () => {
  const tree = { x: -300, y: 0, w: 800, h: 700 };
  const o = { tree, words: 7, title: 86, tags: "side" as const };
  assert.equal(compose({ ...o, root: 60 }, 1.44).cx, 60);
  const p = compose({ ...o, root: -300 });
  assert.ok(p.cx > -300 && p.cx <= 100);
});
