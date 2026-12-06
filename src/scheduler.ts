import { nextRun } from "./next-run.ts";
import { parseCron, type CronSchedule } from "./parser.ts";

export interface SchedulerOptions {
  now?: () => number;
  /** Chamado quando uma tarefa lanca erro ou rejeita. Nunca derruba o agendador. */
  onError?: (jobName: string, error: unknown) => void;
}

export interface JobOptions {
  /** Deslocamento fixo do fuso em minutos (ex.: -180 para UTC-3). */
  offsetMinutes?: number;
}

interface Job {
  name: string;
  schedule: CronSchedule;
  offsetMinutes: number;
  fn: () => void | Promise<void>;
  nextRunAt: number | null;
  running: boolean;
}

/** Espera maxima entre verificacoes: tolera relogio ajustado e suspensao da maquina. */
const MAX_WAIT_MS = 60_000;

export class Scheduler {
  private jobs = new Map<string, Job>();
  private inFlight = new Set<Promise<void>>();
  private now: () => number;
  private onError: (jobName: string, error: unknown) => void;
  private timer: NodeJS.Timeout | null = null;

  constructor(options: SchedulerOptions = {}) {
    this.now = options.now ?? Date.now;
    this.onError = options.onError ?? ((name, err) => console.error(`tarefa "${name}" falhou:`, err));
  }

  /** Registra uma tarefa. Lanca Error se a expressao for invalida ou o nome ja existir. */
  add(name: string, expression: string, fn: () => void | Promise<void>, options: JobOptions = {}): void {
    if (this.jobs.has(name)) throw new Error(`ja existe uma tarefa chamada "${name}"`);
    const schedule = parseCron(expression);
    const offsetMinutes = options.offsetMinutes ?? 0;
    const next = nextRun(schedule, new Date(this.now()), offsetMinutes);
    this.jobs.set(name, { name, schedule, offsetMinutes, fn, nextRunAt: next?.getTime() ?? null, running: false });
    if (this.timer) this.arm();
  }

  remove(name: string): boolean {
    return this.jobs.delete(name);
  }

  /** Proxima execucao de cada tarefa (null se nunca mais ocorre). */
  nextRuns(): Array<{ name: string; nextRunAt: Date | null }> {
    return [...this.jobs.values()].map((j) => ({ name: j.name, nextRunAt: j.nextRunAt === null ? null : new Date(j.nextRunAt) }));
  }

  /**
   * Dispara as tarefas vencidas em `now` e devolve os nomes das disparadas.
   * - Execucao perdida (maquina suspensa, atraso) roda uma vez so, sem reposicao em lote.
   * - Se a execucao anterior ainda nao terminou, a nova e pulada (sem sobreposicao).
   */
  runDue(now: number = this.now()): string[] {
    const started: string[] = [];
    for (const job of this.jobs.values()) {
      if (job.nextRunAt === null || job.nextRunAt > now) continue;
      job.nextRunAt = nextRun(job.schedule, new Date(now), job.offsetMinutes)?.getTime() ?? null;
      if (job.running) continue;

      job.running = true;
      started.push(job.name);
      const run = Promise.resolve()
        .then(job.fn)
        .catch((err: unknown) => this.onError(job.name, err))
        .finally(() => {
          job.running = false;
          this.inFlight.delete(run);
        });
      this.inFlight.add(run);
    }
    return started;
  }

  /** Resolve quando nenhuma tarefa esta em execucao. */
  async idle(): Promise<void> {
    while (this.inFlight.size > 0) await Promise.all([...this.inFlight]);
  }

  start(): void {
    if (this.timer) return;
    this.arm();
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private arm(): void {
    if (this.timer) clearTimeout(this.timer);
    const now = this.now();
    const upcoming = [...this.jobs.values()].flatMap((j) => (j.nextRunAt === null ? [] : [j.nextRunAt]));
    const wait = upcoming.length === 0 ? MAX_WAIT_MS : Math.min(Math.max(Math.min(...upcoming) - now, 0), MAX_WAIT_MS);
    this.timer = setTimeout(() => {
      this.runDue();
      this.arm();
    }, wait);
    this.timer.unref();
  }
}
