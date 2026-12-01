import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as dates from '../src/dates.ts';
test("mês bissexto inclui 29 de fevereiro e semanas completas", () => {
  const days = dates.monthGrid("2024-02-12");
  assert.ok(days.includes("2024-02-29"));
  assert.equal(days.length % 7, 0);
  assert.equal(days[0], "2024-01-28");
});
test("navegação entre anos", () =>
  assert.equal(dates.shiftMonth("2026-12-31", 1), "2027-01-01"));

test("a semana começa no domingo e cruza meses e anos", () => {
  const days = dates.weekGrid("2027-01-01");
  assert.deepEqual(days, [
    "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30",
    "2026-12-31", "2027-01-01", "2027-01-02",
  ]);
  assert.equal(dates.shiftDay(days[0], 7), "2027-01-03");
  assert.match(dates.weekLabel(days[0], days[6]), /2026.*2027/);
});

