export interface CronSchedule {
  minutes: ReadonlySet<number>;
  hours: ReadonlySet<number>;
  /** Dias do mes (1-31). */
  daysOfMonth: ReadonlySet<number>;
  /** Meses (1-12). */
  months: ReadonlySet<number>;
  /** Dias da semana (0-6, domingo = 0). */
  daysOfWeek: ReadonlySet<number>;
  /** O campo comecava com "*" (muda a regra de combinacao dia-do-mes/dia-da-semana). */
  domIsWildcard: boolean;
  dowIsWildcard: boolean;
}

interface FieldSpec {
  label: string;
  min: number;
  max: number;
  names?: Record<string, number>;
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const WEEKDAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

const SPECS: FieldSpec[] = [
  { label: "minuto", min: 0, max: 59 },
  { label: "hora", min: 0, max: 23 },
  { label: "dia do mes", min: 1, max: 31 },
  { label: "mes", min: 1, max: 12, names: MONTHS },
  { label: "dia da semana", min: 0, max: 7, names: WEEKDAYS }, // 7 tambem e domingo
];

const ALIASES: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

function parseValue(token: string, spec: FieldSpec): number {
  const named = spec.names?.[token.toLowerCase()];
  if (named !== undefined) return named;
  if (!/^\d+$/.test(token)) throw new Error(`${spec.label}: valor invalido "${token}"`);
  const n = Number(token);
  if (n < spec.min || n > spec.max) {
    throw new Error(`${spec.label}: ${n} fora do intervalo ${spec.min}-${spec.max}`);
  }
  return n;
}

function parseField(text: string, spec: FieldSpec): { values: Set<number>; wildcard: boolean } {
  const values = new Set<number>();
  for (const item of text.split(",")) {
    if (item === "") throw new Error(`${spec.label}: item vazio em "${text}"`);
    const [rangePart = "", stepPart, ...extra] = item.split("/");
    if (extra.length > 0) throw new Error(`${spec.label}: passo invalido em "${item}"`);

    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) < 1) {
        throw new Error(`${spec.label}: passo invalido "${stepPart}"`);
      }
      step = Number(stepPart);
    }

    let from: number;
    let to: number;
    if (rangePart === "*") {
      from = spec.min;
      to = spec.max;
    } else if (rangePart.includes("-")) {
      const [a = "", b = "", ...rest] = rangePart.split("-");
      if (rest.length > 0) throw new Error(`${spec.label}: intervalo invalido "${rangePart}"`);
      from = parseValue(a, spec);
      to = parseValue(b, spec);
      if (from > to) throw new Error(`${spec.label}: intervalo invertido "${rangePart}"`);
    } else {
      from = parseValue(rangePart, spec);
      to = stepPart !== undefined ? spec.max : from; // "5/10" vai de 5 ate o maximo
    }

    for (let v = from; v <= to; v += step) values.add(v);
  }
  return { values, wildcard: text.startsWith("*") };
}

/** Interpreta uma expressao cron de 5 campos (ou um apelido como @daily). Lanca Error se invalida. */
export function parseCron(expression: string): CronSchedule {
  const trimmed = expression.trim();
  const expanded = ALIASES[trimmed.toLowerCase()] ?? trimmed;
  if (expanded.startsWith("@")) throw new Error(`apelido desconhecido: ${expanded}`);

  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`esperava 5 campos (minuto hora dia mes dia-da-semana), recebi ${parts.length}`);
  }

  const [min, hour, dom, month, dow] = parts.map((part, i) => parseField(part, SPECS[i]!)) as [
    ReturnType<typeof parseField>, ReturnType<typeof parseField>, ReturnType<typeof parseField>,
    ReturnType<typeof parseField>, ReturnType<typeof parseField>,
  ];

  // 7 e domingo, como 0.
  const daysOfWeek = new Set([...dow.values].map((d) => d % 7));

  return {
    minutes: min.values,
    hours: hour.values,
    daysOfMonth: dom.values,
    months: month.values,
    daysOfWeek,
    domIsWildcard: dom.wildcard,
    dowIsWildcard: dow.wildcard,
  };
}
