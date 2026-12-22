import assert from "node:assert/strict";
import { test } from "node:test";
import { namePoints, printable, sheets, tiles } from "./paper.ts";
import type { Paper } from "./paper.ts";

test("khổ giấy: hình nằm trọn trong các tờ, tờ kề nhau có dải chồng", () => {
  for (const box of [
    { x: -900, y: -300, w: 4200, h: 1100 },
    { x: 0, y: 0, w: 600, h: 2600 },
    { x: 10, y: 10, w: 300, h: 200 },
  ])
    for (const paper of ["fit", "A4", "A3", "A0"] as Paper[])
      for (const across of paper === "fit" ? [1] : [1, 2, 5]) {
        const s = sheets(box, paper, across);
        const parts = tiles(box, s);
        assert.equal(parts.length, s.cols * s.rows);
        assert.ok(s.cols <= across, `${paper} ${across}: ${s.cols} cột`);
        const last = parts.at(-1)!;
        assert.ok(last.x + last.w >= box.x + box.w - 0.5);
        assert.ok(last.y + last.h >= box.y + box.h - 0.5);
        if (s.cols > 1) assert.ok(parts[0].x + parts[0].w > parts[1].x);
        const area = printable(s);
        assert.ok(Math.abs(last.x + last.w - box.x - area.w / s.scale) < 0.01);
        assert.ok(Math.abs(last.y + last.h - box.y - area.h / s.scale) < 0.01);
      }
  assert.ok(namePoints(sheets({ w: 4000, h: 1000 }, "fit").scale) > 8);
  assert.ok(sheets({ w: 90_000, h: 1000 }, "fit").w <= 5000);
});
