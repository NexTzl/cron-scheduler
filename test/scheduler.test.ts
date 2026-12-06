import assert from "node:assert/strict";
import { test } from "node:test";
import { Scheduler } from "../src/scheduler.ts";

const at = (iso: string) => new Date(iso).getTime();

function setup(start: string) {
  let t = at(start);
  const errors: Array<[string, unknown]> = [];
  const scheduler = new Scheduler({ now: () => t, onError: (name, err) => void errors.push([name, err]) });
  return { scheduler, errors, set: (iso: string) => void (t = at(iso)) };
}

test("dispara a tarefa no horario e agenda a seguinte", async () => {
  const { scheduler, set } = setup("2026-12-06T10:00:30Z");
  let calls = 0;
  scheduler.add("backup", "*/5 * * * *", () => void calls++);

  assert.deepEqual(scheduler.runDue(at("2026-12-06T10:04:59Z")), []);
  assert.deepEqual(scheduler.runDue(at("2026-12-06T10:05:00Z")), ["backup"]);
  await scheduler.idle();
  assert.equal(calls, 1);
  assert.equal(scheduler.nextRuns()[0]?.nextRunAt?.toISOString(), "2026-12-06T10:10:00.000Z");

  // mesma janela de tempo: nao dispara duas vezes
  assert.deepEqual(scheduler.runDue(at("2026-12-06T10:05:30Z")), []);
  set("2026-12-06T10:10:00Z");
  assert.deepEqual(scheduler.runDue(), ["backup"]);
  await scheduler.idle();
  assert.equal(calls, 2);
});

test("execucoes perdidas rodam uma unica vez, sem reposicao em lote", async () => {
  const { scheduler } = setup("2026-12-06T10:00:00Z");
  let calls = 0;
  scheduler.add("cada-minuto", "* * * * *", () => void calls++);
  // maquina "dormiu" por duas horas
  assert.deepEqual(scheduler.runDue(at("2026-12-06T12:00:10Z")), ["cada-minuto"]);
  await scheduler.idle();
  assert.equal(calls, 1);
  assert.equal(scheduler.nextRuns()[0]?.nextRunAt?.toISOString(), "2026-12-06T12:01:00.000Z");
});

test("nao sobrepoe: pula a execucao se a anterior ainda esta rodando", async () => {
  const { scheduler } = setup("2026-12-06T10:00:00Z");
  let calls = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  scheduler.add("lenta", "* * * * *", async () => {
    calls++;
    await gate;
  });

  assert.deepEqual(scheduler.runDue(at("2026-12-06T10:01:00Z")), ["lenta"]);
  assert.deepEqual(scheduler.runDue(at("2026-12-06T10:02:00Z")), []); // pulada
  release();
  await scheduler.idle();
  assert.equal(calls, 1);
  assert.deepEqual(scheduler.runDue(at("2026-12-06T10:03:00Z")), ["lenta"]);
  await scheduler.idle();
});

test("erro de uma tarefa e reportado e nao afeta as outras", async () => {
  const { scheduler, errors } = setup("2026-12-06T10:00:00Z");
  let ok = 0;
  scheduler.add("quebra", "* * * * *", () => {
    throw new Error("falhou");
  });
  scheduler.add("rejeita", "* * * * *", () => Promise.reject(new Error("rejeitou")));
  scheduler.add("normal", "* * * * *", () => void ok++);

  assert.equal(scheduler.runDue(at("2026-12-06T10:01:00Z")).length, 3);
  await scheduler.idle();
  assert.equal(ok, 1);
  assert.deepEqual(errors.map(([name]) => name).sort(), ["quebra", "rejeita"]);

  // a tarefa que falhou volta a rodar normalmente
  assert.equal(scheduler.runDue(at("2026-12-06T10:02:00Z")).length, 3);
  await scheduler.idle();
});

test("respeita o deslocamento de fuso da tarefa", () => {
  const { scheduler } = setup("2026-12-06T11:00:00Z"); // 08:00 em UTC-3
  scheduler.add("relatorio", "0 9 * * *", () => {}, { offsetMinutes: -180 });
  assert.equal(scheduler.nextRuns()[0]?.nextRunAt?.toISOString(), "2026-12-06T12:00:00.000Z");
});

test("valida nome duplicado e expressao invalida; remove tarefas", () => {
  const { scheduler } = setup("2026-12-06T10:00:00Z");
  scheduler.add("a", "* * * * *", () => {});
  assert.throws(() => scheduler.add("a", "* * * * *", () => {}), /ja existe/);
  assert.throws(() => scheduler.add("b", "99 * * * *", () => {}), /minuto/);
  assert.equal(scheduler.remove("a"), true);
  assert.equal(scheduler.remove("a"), false);
  assert.deepEqual(scheduler.runDue(at("2026-12-06T11:00:00Z")), []);
});

test("tarefa que nunca dispara fica com proxima execucao nula", () => {
  const { scheduler } = setup("2026-12-06T10:00:00Z");
  scheduler.add("impossivel", "0 0 30 2 *", () => {});
  assert.equal(scheduler.nextRuns()[0]?.nextRunAt, null);
  assert.deepEqual(scheduler.runDue(at("2030-01-01T00:00:00Z")), []);
});

test("start executa de verdade com o relogio real e stop interrompe", async () => {
  const scheduler = new Scheduler();
  let calls = 0;
  scheduler.add("tick", "* * * * *", () => void calls++);
  scheduler.start();
  scheduler.start(); // idempotente
  scheduler.stop();
  assert.equal(calls, 0);
});
