const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  ts = require("typescript");
const result = ts.transpileModule(fs.readFileSync("src/dates.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});
const dates = {};
new Function("exports", result.outputText)(dates);
test("mês bissexto inclui 29 de fevereiro e semanas completas", () => {
  const days = dates.monthGrid("2024-02-12");
  assert.ok(days.includes("2024-02-29"));
  assert.equal(days.length % 7, 0);
  assert.equal(days[0], "2024-01-28");
});
test("navegação entre anos", () =>
  assert.equal(dates.shiftMonth("2026-12-31", 1), "2027-01-01"));
