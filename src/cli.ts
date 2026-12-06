import { formatWithOffset } from "./format.ts";
import { nextRuns } from "./next-run.ts";
import { parseCron } from "./parser.ts";

const USAGE = `Uso: node src/cli.ts "<expressao cron>" [-n quantidade] [--offset minutos] [--from AAAA-MM-DDTHH:MM:SSZ]

Mostra os proximos horarios de execucao de uma expressao cron.
  -n, --count    quantos horarios mostrar (padrao 5)
  --offset       deslocamento do fuso em minutos, ex.: -180 para UTC-3 (padrao 0)
  --from         a partir de quando contar (padrao: agora)

Exemplo: node src/cli.ts "*/15 9-17 * * mon-fri" -n 4 --offset -180`;

function fail(message: string): never {
  console.error(`Erro: ${message}\n\n${USAGE}`);
  process.exit(1);
}

const args = process.argv.slice(2);
let expression: string | undefined;
let count = 5;
let offset = 0;
let from = new Date();

for (let i = 0; i < args.length; i++) {
  const arg = args[i]!;
  if (arg === "-h" || arg === "--help") {
    console.log(USAGE);
    process.exit(0);
  } else if (arg === "-n" || arg === "--count") {
    count = Number(args[++i]);
    if (!Number.isInteger(count) || count < 1 || count > 1000) fail("--count deve ser um inteiro de 1 a 1000");
  } else if (arg === "--offset") {
    offset = Number(args[++i]);
    if (!Number.isInteger(offset) || Math.abs(offset) > 14 * 60) fail("--offset deve ser um inteiro de minutos entre -840 e 840");
  } else if (arg === "--from") {
    from = new Date(args[++i] ?? "");
    if (Number.isNaN(from.getTime())) fail("--from deve ser uma data ISO valida");
  } else if (expression === undefined) {
    expression = arg;
  } else {
    fail(`argumento inesperado: ${arg}`);
  }
}
if (expression === undefined) fail("informe a expressao cron");

try {
  const schedule = parseCron(expression);
  const runs = nextRuns(schedule, from, count, offset);
  if (runs.length === 0) console.log("Essa expressao nunca dispara (ex.: 30 de fevereiro).");
  for (const run of runs) console.log(formatWithOffset(run, offset));
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}
