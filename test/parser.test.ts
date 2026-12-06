import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCron } from "../src/parser.ts";

const sorted = (s: ReadonlySet<number>) => [...s].sort((a, b) => a - b);

test("curinga, valor, intervalo, lista e passo", () => {
  const s = parseCron("*/20 8-10 1,15 * *");
  assert.deepEqual(sorted(s.minutes), [0, 20, 40]);
  assert.deepEqual(sorted(s.hours), [8, 9, 10]);
  assert.deepEqual(sorted(s.daysOfMonth), [1, 15]);
  assert.equal(s.months.size, 12);
  assert.equal(s.daysOfWeek.size, 7);
});

test("intervalo com passo e valor com passo (vai ate o maximo)", () => {
  assert.deepEqual(sorted(parseCron("10-30/10 * * * *").minutes), [10, 20, 30]);
  assert.deepEqual(sorted(parseCron("50/5 * * * *").minutes), [50, 55]);
});

test("nomes de meses e dias da semana, sem diferenciar maiusculas", () => {
  const s = parseCron("0 9 * JAN,mar-may mon-FRI");
  assert.deepEqual(sorted(s.months), [1, 3, 4, 5]);
  assert.deepEqual(sorted(s.daysOfWeek), [1, 2, 3, 4, 5]);
});

test("7 tambem e domingo", () => {
  assert.deepEqual(sorted(parseCron("0 0 * * 7").daysOfWeek), [0]);
  assert.deepEqual(sorted(parseCron("0 0 * * 5-7").daysOfWeek), [0, 5, 6]);
});

test("apelidos", () => {
  assert.deepEqual(sorted(parseCron("@hourly").minutes), [0]);
  assert.equal(parseCron("@hourly").hours.size, 24);
  const daily = parseCron("@DAILY");
  assert.deepEqual([sorted(daily.minutes), sorted(daily.hours)], [[0], [0]]);
  assert.deepEqual(sorted(parseCron("@weekly").daysOfWeek), [0]);
  assert.deepEqual(sorted(parseCron("@yearly").months), [1]);
});

test("espacos extras sao tolerados e curinga e detectado", () => {
  const s = parseCron("  0   0   13   *   5  ");
  assert.equal(s.domIsWildcard, false);
  assert.equal(s.dowIsWildcard, false);
  const t = parseCron("0 0 */2 * *");
  assert.equal(t.domIsWildcard, true);
});

test("rejeita expressoes invalidas com mensagem clara", () => {
  assert.throws(() => parseCron("* * * *"), /5 campos/);
  assert.throws(() => parseCron("* * * * * *"), /5 campos/);
  assert.throws(() => parseCron("60 * * * *"), /minuto: 60 fora/);
  assert.throws(() => parseCron("* 24 * * *"), /hora: 24 fora/);
  assert.throws(() => parseCron("* * 0 * *"), /dia do mes: 0 fora/);
  assert.throws(() => parseCron("* * * 13 *"), /mes: 13 fora/);
  assert.throws(() => parseCron("* * * * 8"), /dia da semana: 8 fora/);
  assert.throws(() => parseCron("*/0 * * * *"), /passo invalido/);
  assert.throws(() => parseCron("*/x * * * *"), /passo invalido/);
  assert.throws(() => parseCron("5-1 * * * *"), /invertido/);
  assert.throws(() => parseCron("1,,2 * * * *"), /item vazio/);
  assert.throws(() => parseCron("abc * * * *"), /valor invalido/);
  assert.throws(() => parseCron("1-2-3 * * * *"), /intervalo invalido/);
  assert.throws(() => parseCron("1/2/3 * * * *"), /passo invalido/);
  assert.throws(() => parseCron("@sometimes"), /apelido desconhecido/);
  assert.throws(() => parseCron(""), /5 campos/);
});
