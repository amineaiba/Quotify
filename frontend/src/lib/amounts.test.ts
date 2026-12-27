import assert from "node:assert/strict";
import { test } from "node:test";
import { hasTotal, updateAmounts } from "./amounts.ts";

const cases: [string, string, number[], number[], string][] = [
  [
    "updates the line and the total, keeps sizes",
    "2 banderoles 3x1 m, 6 m² : 9 000 DA. Pose : 2 000 DA. Total : 11 000 DA",
    [9000, 2000],
    [8000, 2000],
    "2 banderoles 3x1 m, 6 m² : 8 000 DA. Pose : 2 000 DA. Total : 10 000 DA",
  ],
  [
    "keeps each thousands separator",
    "9\u00a0000 DA, 9.000, 9,000 DA, 9000DA",
    [9000],
    [12500],
    "12\u00a0500 DA, 12.500, 12,500 DA, 12500DA",
  ],
  ["one line equal to the total", "Lavage 9 000 DA, total 9 000 DA", [9000], [500], "Lavage 500 DA, total 500 DA"],
  ["line equal to the total with a free line", "Pose 9 000, livraison 0. Total 9 000 DA", [9000, 0], [8000, 500], "Pose 8 000, livraison 500. Total 8 500 DA"],
  ["two equal lines", "A : 2 000 DA, B : 2 000 DA, total 4 000 DA", [2000, 2000], [2000, 1500], "A : 2 000 DA, B : 1 500 DA, total 3 500 DA"],
  ["only the total is written", "Le total est 9 000 DA", [9000, 0], [8000, 500], "Le total est 8 500 DA"],
  ["new line equal to the old total", "A 1 000, B 2 000, total 3 000", [1000, 2000], [3000, 2000], "A 3 000, B 2 000, total 5 000"],
  ["never part of a longer number", "19 000 DA, 9 000 123 DA, 90001", [9000], [8000], "19 000 DA, 9 000 123 DA, 90001"],
  ["sizes, decimals and codes", "9000x2000 mm, 9000 mm, 9000.5, A9000, 9 000 DA", [9000], [1], "9000x2000 mm, 9000 mm, 9000.5, A9000, 1 DA"],
  ["a quantity equal to the price", "2000 flyers : 2 000 DA", [2000], [1800], "2000 flyers : 1 800 DA"],
  ["arabic", "لافتة 3×1 بـ9 000 دج، المجموع 9 000 دج", [9000], [8500], "لافتة 3×1 بـ8 500 دج، المجموع 8 500 دج"],
];

for (const [name, message, before, after, expected] of cases) {
  test(name, () => assert.equal(updateAmounts(message, before, after), expected));
}

test("hasTotal reads whole amounts only", () => {
  assert.ok(hasTotal("Total : 11\u202f000 DA", 11000));
  assert.ok(!hasTotal("Total : 111 000 DA", 11000));
  assert.ok(!hasTotal("6 m² pour vous", 6));
  assert.ok(!hasTotal("Cartes : 1 600 DA. Total : 11 100 DA", 1600));
  assert.ok(hasTotal("Total 500 flyers : 9 500 DA", 9500));
});
