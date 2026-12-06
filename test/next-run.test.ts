import assert from "node:assert/strict";
import { test } from "node:test";
import { formatWithOffset } from "../src/format.ts";
import { nextRun, nextRuns } from "../src/next-run.ts";
import { parseCron } from "../src/parser.ts";

const next = (expr: string, after: string, offset = 0) => nextRun(parseCron(expr), new Date(after), offset)?.toISOString() ?? null;

test("a cada minuto e a cada 15 minutos", () => {
  assert.equal(next("* * * * *", "2026-12-06T10:07:30Z"), "2026-12-06T10:08:00.000Z");
  assert.equal(next("*/15 * * * *", "2026-12-06T10:07:30Z"), "2026-12-06T10:15:00.000Z");
});

test("e estritamente depois do instante informado", () => {
  assert.equal(next("30 2 * * *", "2026-12-06T02:30:00Z"), "2026-12-07T02:30:00.000Z");
  assert.equal(next("30 2 * * *", "2026-12-06T02:29:59.999Z"), "2026-12-06T02:30:00.000Z");
});

test("virada de mes e de ano", () => {
  assert.equal(next("0 0 1 * *", "2026-12-06T00:00:00Z"), "2027-01-01T00:00:00.000Z");
  assert.equal(next("0 0 1 1 *", "2026-12-06T00:00:00Z"), "2027-01-01T00:00:00.000Z");
  assert.equal(next("0 0 31 * *", "2026-04-15T00:00:00Z"), "2026-05-31T00:00:00.000Z"); // abril nao tem dia 31
});

test("dias da semana por nome", () => {
  // 2026-12-11 e sexta-feira: a proxima segunda e 14.
  assert.equal(next("0 9 * * mon-fri", "2026-12-11T09:00:00Z"), "2026-12-14T09:00:00.000Z");
  assert.equal(next("0 9 * * 0", "2026-12-06T09:00:00Z"), "2026-12-13T09:00:00.000Z"); // domingo
});

test("dia do mes e dia da semana restritos juntos valem como OU", () => {
  const expr = "0 0 13 * 5"; // dia 13 OU sexta
  assert.equal(next(expr, "2026-12-06T00:00:00Z"), "2026-12-11T00:00:00.000Z"); // sexta
  assert.equal(next(expr, "2026-12-11T00:00:00Z"), "2026-12-13T00:00:00.000Z"); // dia 13 (domingo)
  assert.equal(next(expr, "2026-12-13T00:00:00Z"), "2026-12-18T00:00:00.000Z"); // sexta
});

test("curinga em um dos campos de dia exige que os dois batam (E)", () => {
  // Dia 13 E sexta (curinga no dia da semana nao e o caso aqui): "*/1" conta como curinga.
  assert.equal(next("0 0 13 * */1", "2026-12-06T00:00:00Z"), "2026-12-13T00:00:00.000Z");
});

test("29 de fevereiro espera o proximo ano bissexto; datas impossiveis dao null", () => {
  assert.equal(next("0 0 29 2 *", "2026-03-01T00:00:00Z"), "2028-02-29T00:00:00.000Z");
  assert.equal(next("0 0 30 2 *", "2026-01-01T00:00:00Z"), null);
  assert.equal(next("0 0 31 4,6,9,11 *", "2026-01-01T00:00:00Z"), null);
});

test("29 de fevereiro atravessando um seculo nao bissexto (2096 -> 2104)", () => {
  assert.equal(next("0 0 29 2 *", "2096-03-01T00:00:00Z"), "2104-02-29T00:00:00.000Z");
});

test("deslocamento de fuso (UTC-3)", () => {
  // 08:00 locais -> proximo 09:00 local = 12:00Z
  assert.equal(next("0 9 * * *", "2026-12-06T11:00:00Z", -180), "2026-12-06T12:00:00.000Z");
  assert.equal(next("0 9 * * *", "2026-12-06T12:00:00Z", -180), "2026-12-07T12:00:00.000Z");
  // 22:00 do dia 6 no UTC ja e 19:00 locais: meia-noite local do dia 7 = 03:00Z
  assert.equal(next("0 0 * * *", "2026-12-06T22:00:00Z", -180), "2026-12-07T03:00:00.000Z");
  // fuso positivo (UTC+5:30)
  assert.equal(next("0 9 * * *", "2026-12-06T00:00:00Z", 330), "2026-12-06T03:30:00.000Z");
});

test("nextRuns devolve varias ocorrencias em ordem", () => {
  const runs = nextRuns(parseCron("0 */6 * * *"), new Date("2026-12-06T00:00:00Z"), 4);
  assert.deepEqual(runs.map((d) => d.toISOString()), [
    "2026-12-06T06:00:00.000Z",
    "2026-12-06T12:00:00.000Z",
    "2026-12-06T18:00:00.000Z",
    "2026-12-07T00:00:00.000Z",
  ]);
  assert.deepEqual(nextRuns(parseCron("0 0 30 2 *"), new Date("2026-01-01T00:00:00Z"), 3), []);
});

test("formatWithOffset", () => {
  const d = new Date("2026-12-07T12:00:00Z");
  assert.equal(formatWithOffset(d, -180), "2026-12-07T09:00:00-03:00");
  assert.equal(formatWithOffset(d, 330), "2026-12-07T17:30:00+05:30");
  assert.equal(formatWithOffset(d), "2026-12-07T12:00:00+00:00");
});
