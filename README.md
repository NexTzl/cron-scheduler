# cron-scheduler

Parser de expressões cron, cálculo do próximo horário de execução e agendador de tarefas em TypeScript, sem dependências.

## O que faz

- **Parser de 5 campos** (`minuto hora dia-do-mês mês dia-da-semana`) com `*`, valores, intervalos (`9-17`), listas (`1,15`), passos (`*/15`, `10-30/10`, `50/5`), nomes (`jan`, `mon-fri`), `7` como domingo e apelidos (`@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly`). Expressões inválidas lançam erro dizendo qual campo está errado.
- **Próximo horário exato**, estritamente depois de um instante dado, com virada de mês e de ano, anos bissextos (inclusive 29/02 atravessando um século não bissexto, como 2096 → 2104) e `null` para datas impossíveis como 30 de fevereiro.
- **Regra clássica de dia.** Se dia do mês **e** dia da semana são restritos, vale qualquer um deles (OU): `0 0 13 * 5` dispara no dia 13 **ou** em toda sexta. Se um deles é `*`, os dois precisam bater.
- **Fuso por deslocamento fixo** (`offsetMinutes`, por exemplo `-180` para UTC-3). Fusos com horário de verão não são suportados: use o deslocamento vigente.
- **Agendador** com relógio injetável:
  - uma tarefa que lança erro ou rejeita é reportada em `onError` e não afeta as outras;
  - uma execução perdida (máquina suspensa, atraso) roda **uma vez só**, sem reposição em lote;
  - se a execução anterior ainda não terminou, a nova é **pulada** (sem sobreposição).
- **CLI** para conferir uma expressão.

## Uso

```ts
import { Scheduler } from "./src/index.ts";

const scheduler = new Scheduler({ onError: (nome, err) => console.error(nome, err) });
scheduler.add("relatorio", "0 9 * * mon-fri", gerarRelatorio, { offsetMinutes: -180 });
scheduler.add("limpeza", "@hourly", limparTemporarios);
scheduler.start();
```

Só o cálculo, sem agendador:

```ts
import { parseCron, nextRuns, formatWithOffset } from "./src/index.ts";

const proximas = nextRuns(parseCron("*/15 9-17 * * mon-fri"), new Date(), 3, -180);
proximas.map((d) => formatWithOffset(d, -180));
```

### CLI

```bash
node src/cli.ts "*/15 9-17 * * mon-fri" -n 4 --offset -180
# 2026-12-07T09:00:00-03:00
# 2026-12-07T09:15:00-03:00
# ...
```

Opções: `-n` (quantidade, padrão 5), `--offset` (minutos, padrão 0), `--from` (data ISO inicial, padrão agora).

## Como rodar

Requer Node.js 24 ou mais novo (executa TypeScript diretamente).

```bash
npm install   # só para typecheck
npm test      # 26 testes com o runner nativo do Node
npm run demo  # exemplos de horários e 24 horas simuladas em milissegundos
```

## Detalhes de projeto

- **Testes sem espera.** O agendador recebe `now` e expõe `runDue(now)` e `idle()`, então os testes simulam dias inteiros sem `sleep`.
- **Cálculo por saltos.** Em vez de testar minuto a minuto, `nextRun` pula direto para o próximo mês, dia ou hora candidato, e só avança de minuto em minuto dentro de uma hora que já bate.
- **Fuso sem Date local.** O deslocamento é aplicado em cima de UTC, o que evita as ambiguidades de horário de verão do `Date` local.

## Limites conhecidos

Sem suporte a segundos, a fusos com horário de verão, nem a extensões não padronizadas como `L`, `W` e `#`. As tarefas rodam no processo do agendador. Não há persistência: se o processo cair, as execuções do período são perdidas.

## Licença

MIT
