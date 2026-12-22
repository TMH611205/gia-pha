import assert from "node:assert/strict";
import { test } from "node:test";
import {
  anniversary,
  canChi,
  fromJd,
  lunarToSolar,
  solarToLunar,
  toJd,
} from "./lunar.ts";

const s = (text: string) => {
  const [d, m, y] = text.split("/").map(Number);
  return { d, m, y };
};

test("mồng một Tết đúng lịch Việt Nam", () => {
  const tet: Record<number, string> = {
    1930: "30/1/1930",
    1945: "13/2/1945",
    1954: "3/2/1954",
    1968: "29/1/1968",
    1975: "11/2/1975",
    1985: "21/1/1985",
    2000: "5/2/2000",
    2007: "17/2/2007",
    2012: "23/1/2012",
    2015: "19/2/2015",
    2020: "25/1/2020",
    2023: "22/1/2023",
    2024: "10/2/2024",
    2025: "29/1/2025",
    2026: "17/2/2026",
    2027: "6/2/2027",
    2030: "2/2/2030",
  };
  for (const [year, date] of Object.entries(tet)) {
    assert.deepEqual(
      lunarToSolar({ d: 1, m: 1, y: +year, leap: false }),
      s(date),
      `Tết ${year}`,
    );
    assert.deepEqual(solarToLunar(s(date)), {
      d: 1,
      m: 1,
      y: +year,
      leap: false,
    });
  }
});

test("ngày lịch sử và giỗ Tổ", () => {
  assert.deepEqual(solarToLunar(s("2/9/1969")), {
    d: 21,
    m: 7,
    y: 1969,
    leap: false,
  });
  assert.deepEqual(anniversary(10, 3, 2023), s("29/4/2023"));
  assert.deepEqual(anniversary(10, 3, 2024), s("18/4/2024"));
  assert.deepEqual(anniversary(10, 3, 2025), s("7/4/2025"));
  assert.deepEqual(anniversary(10, 3, 2026), s("26/4/2026"));
});

test("tháng nhuận", () => {
  const leapMonths: Record<number, number> = {
    2004: 2,
    2006: 7,
    2009: 5,
    2012: 4,
    2014: 9,
    2017: 6,
    2020: 4,
    2023: 2,
    2025: 6,
    2028: 5,
    2033: 11,
  };
  for (const [year, month] of Object.entries(leapMonths)) {
    for (let m = 1; m <= 12; m++) {
      assert.equal(
        lunarToSolar({ d: 1, m, y: +year, leap: true }) !== null,
        m === month,
        `nhuận ${m}/${year}`,
      );
    }
  }
});

test("đổi xuôi ngược khớp nhau từ 1600 đến 2199", () => {
  let previous = solarToLunar(s("31/12/1599"));
  for (
    let jd = toJd(s("1/1/1600")), end = toJd(s("31/12/2199"));
    jd <= end;
    jd++
  ) {
    const solar = fromJd(jd);
    const lunar = solarToLunar(solar);
    assert.deepEqual(lunarToSolar(lunar), solar);
    assert.ok(
      lunar.d === previous.d + 1 || (lunar.d === 1 && previous.d >= 29),
      JSON.stringify([solar, lunar]),
    );
    previous = lunar;
  }
});

test("cùng thuật toán ở múi giờ UTC+8 khớp lịch Trung Quốc của ICU", () => {
  const icu = new Intl.DateTimeFormat("en-u-ca-chinese", {
    timeZone: "UTC",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  let wrong = 0;
  let total = 0;
  for (
    let jd = toJd(s("1/1/1950")), end = toJd(s("31/12/2050"));
    jd <= end;
    jd++, total++
  ) {
    const solar = fromJd(jd);
    const parts = Object.fromEntries(
      icu
        .formatToParts(Date.UTC(solar.y, solar.m - 1, solar.d))
        .map((p) => [p.type, p.value]),
    );
    const mine = solarToLunar(solar, 8);
    const month = `${mine.m}${mine.leap ? "bis" : ""}`;
    if (+parts.day !== mine.d || parts.month !== month) wrong++;
  }
  // ICU sai 8 tháng có kỳ sóc sát nửa đêm (ví dụ Tết 2027), nên chỉ đòi khớp trên 99%.
  assert.ok(wrong / total < 0.01, `${wrong}/${total} ngày lệch`);
});

test("giỗ 30 rơi vào tháng thiếu thì cúng 29", () => {
  for (let y = 2020; y < 2040; y++) {
    for (let m = 1; m <= 12; m++) {
      const lunar = solarToLunar(anniversary(30, m, y));
      assert.ok(lunar.m === m && lunar.y === y && !lunar.leap && lunar.d >= 29);
    }
  }
});

test("can chi", () => {
  assert.equal(canChi(1984), "Giáp Tý");
  assert.equal(canChi(2024), "Giáp Thìn");
  assert.equal(canChi(2026), "Bính Ngọ");
  assert.equal(canChi(1945), "Ất Dậu");
});
