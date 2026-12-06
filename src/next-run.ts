import type { CronSchedule } from "./parser.ts";

const MINUTE = 60_000;
/** Maior intervalo legitimo entre duas datas validas e 8 anos (29/02 atravessando um seculo nao bissexto). */
const SEARCH_YEARS = 9;

function dayMatches(s: CronSchedule, dayOfMonth: number, weekday: number): boolean {
  const dom = s.daysOfMonth.has(dayOfMonth);
  const dow = s.daysOfWeek.has(weekday);
  // Regra classica do cron: se os DOIS campos de dia sao restritos, vale qualquer um deles (OU);
  // se algum e "*", os dois precisam bater (o "*" bate sempre).
  return !s.domIsWildcard && !s.dowIsWildcard ? dom || dow : dom && dow;
}

/**
 * Proximo instante estritamente depois de `after` que satisfaz a expressao,
 * ou null se nunca ocorre (ex.: 30 de fevereiro).
 *
 * `offsetMinutes` e o deslocamento fixo do fuso em relacao ao UTC (ex.: -180 para
 * UTC-3). Fusos com horario de verao nao sao suportados: use o deslocamento vigente.
 */
export function nextRun(schedule: CronSchedule, after: Date, offsetMinutes = 0): Date | null {
  const offset = offsetMinutes * MINUTE;
  // Trabalha em "hora local como se fosse UTC": assim os getters UTC leem a hora do fuso.
  let t = Math.floor((after.getTime() + offset) / MINUTE) * MINUTE + MINUTE;
  const lastYear = new Date(t).getUTCFullYear() + SEARCH_YEARS;

  for (;;) {
    const d = new Date(t);
    const y = d.getUTCFullYear();
    if (y > lastYear) return null;
    const mo = d.getUTCMonth();
    const day = d.getUTCDate();
    const h = d.getUTCHours();

    if (!schedule.months.has(mo + 1)) {
      t = Date.UTC(y, mo + 1, 1);
    } else if (!dayMatches(schedule, day, d.getUTCDay())) {
      t = Date.UTC(y, mo, day + 1);
    } else if (!schedule.hours.has(h)) {
      t = Date.UTC(y, mo, day, h + 1);
    } else if (!schedule.minutes.has(d.getUTCMinutes())) {
      t += MINUTE;
    } else {
      return new Date(t - offset);
    }
  }
}

/** Os proximos `count` instantes a partir de `after`. */
export function nextRuns(schedule: CronSchedule, after: Date, count: number, offsetMinutes = 0): Date[] {
  const out: Date[] = [];
  let cursor = after;
  while (out.length < count) {
    const next = nextRun(schedule, cursor, offsetMinutes);
    if (!next) break;
    out.push(next);
    cursor = next;
  }
  return out;
}
