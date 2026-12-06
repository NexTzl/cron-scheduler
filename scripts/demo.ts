// Demonstracao: proximos horarios de expressoes comuns (fuso UTC-3) e um scheduler
// rodando um dia inteiro em segundos, com relogio simulado.
import { formatWithOffset, nextRuns, parseCron, Scheduler } from "../src/index.ts";

const OFFSET = -180;
const inicio = new Date("2026-12-07T00:00:00-03:00"); // segunda-feira

const exemplos: Array<[string, string]> = [
  ["*/15 9-17 * * mon-fri", "a cada 15 min no horario comercial, de seg a sex"],
  ["0 8 1 * *", "dia 1 de cada mes as 08:00"],
  ["30 22 * * 0", "domingos as 22:30"],
  ["0 0 13 * 5", "dia 13 OU sexta-feira (regra classica do cron)"],
];

for (const [expr, descricao] of exemplos) {
  console.log(`\n${expr}   # ${descricao}`);
  for (const d of nextRuns(parseCron(expr), inicio, 3, OFFSET)) console.log(`  ${formatWithOffset(d, OFFSET)}`);
}

// Scheduler com relogio simulado: avanca de minuto em minuto por um dia.
let agora = inicio.getTime();
const scheduler = new Scheduler({ now: () => agora });
const execucoes: Record<string, number> = { "relatorio-diario": 0, "limpeza-horaria": 0, "checagem-5min": 0 };
scheduler.add("relatorio-diario", "0 9 * * *", () => void execucoes["relatorio-diario"]!++, { offsetMinutes: OFFSET });
scheduler.add("limpeza-horaria", "@hourly", () => void execucoes["limpeza-horaria"]!++, { offsetMinutes: OFFSET });
scheduler.add("checagem-5min", "*/5 * * * *", () => void execucoes["checagem-5min"]!++, { offsetMinutes: OFFSET });

for (let minuto = 1; minuto <= 24 * 60; minuto++) {
  agora = inicio.getTime() + minuto * 60_000;
  scheduler.runDue();
  await scheduler.idle(); // espera as tarefas terminarem antes do proximo minuto (senao seriam puladas por sobreposicao)
}
console.log("\nExecucoes em 24h simuladas:");
for (const [nome, vezes] of Object.entries(execucoes)) console.log(`  ${nome}: ${vezes}`);
