import type { Measurement, RecordPoint, SessionStats, Source } from "./types";

export const SIGNAL_TIMEOUT_MS = 2000;
export const GAP_THRESHOLD_MS = 1500;
export const HISTORY_LIMIT = 7200;
const emptyStats = (): SessionStats => ({
  packets: 0,
  forceCount: 0,
  minForce: null,
  maxForce: null,
  meanForce: null,
  restarts: 0,
});

export class Session {
  records: RecordPoint[] = [];
  stats = emptyStats();
  latest: Measurement | null = null;
  lastArrival: number | null = null;
  private lastDeviceTime: number | null = null;
  private epoch = 0;
  private hasGap = false;

  constructor(
    readonly source: Source,
    readonly origin: number,
    private limit = HISTORY_LIMIT,
  ) {}

  private append(record: RecordPoint) {
    const previous = this.records.at(-1)?.elapsed_ms ?? -1;
    record.elapsed_ms = Math.max(record.elapsed_ms, previous + 0.001);
    this.records.push(record);
    if (this.records.length > this.limit)
      this.records.splice(0, this.records.length - this.limit);
  }

  gap(now: number, reason: string, wallTime = Date.now()) {
    if (this.hasGap) return;
    this.append({
      kind: "gap",
      elapsed_ms: now - this.origin,
      received_at: new Date(wallTime).toISOString(),
      source: this.source,
      epoch: this.epoch,
      data: null,
      reason,
    });
    this.hasGap = true;
  }

  ingest(
    data: Measurement,
    now: number,
    wallTime = Date.now(),
  ): { restarted: boolean; resumed: boolean } {
    const restarted =
      this.lastDeviceTime !== null && data.timestamp_ms < this.lastDeviceTime;
    const resumed = this.hasGap;
    if (this.lastArrival !== null && now - this.lastArrival > GAP_THRESHOLD_MS)
      this.gap(this.lastArrival + 501, "Intervalo entre pacotes", wallTime);
    if (restarted) {
      this.epoch++;
      this.stats.restarts++;
      this.gap(now - 0.01, "Reinício do relógio do ESP32", wallTime);
    }
    this.append({
      kind: "measurement",
      elapsed_ms: now - this.origin,
      received_at: new Date(wallTime).toISOString(),
      source: this.source,
      epoch: this.epoch,
      data,
      reason: null,
    });
    this.hasGap = false;
    this.latest = data;
    this.lastArrival = now;
    this.lastDeviceTime = data.timestamp_ms;
    this.stats.packets++;
    if (data.force_n !== null && data.status !== "SEM_SINAL") {
      this.stats.forceCount++;
      this.stats.minForce = Math.min(
        this.stats.minForce ?? data.force_n,
        data.force_n,
      );
      this.stats.maxForce = Math.max(
        this.stats.maxForce ?? data.force_n,
        data.force_n,
      );
      this.stats.meanForce =
        (this.stats.meanForce ?? 0) +
        (data.force_n - (this.stats.meanForce ?? 0)) / this.stats.forceCount;
    }
    return { restarted, resumed };
  }

  isStale(now: number) {
    return (
      this.hasGap ||
      this.lastArrival === null ||
      now - this.lastArrival >= SIGNAL_TIMEOUT_MS
    );
  }
}

export function autoDomain(
  values: (number | null)[],
  minimumSpan = 1,
  fallback: [number, number] = [0, 9.81],
): [number, number] {
  let minimum = Infinity;
  let maximum = -Infinity;
  for (const value of values) {
    if (value !== null && Number.isFinite(value)) {
      minimum = Math.min(minimum, value);
      maximum = Math.max(maximum, value);
    }
  }
  if (!Number.isFinite(minimum)) return fallback;
  const span = Math.max(
    maximum - minimum,
    minimumSpan,
    maximum * Number.EPSILON * 8,
  );
  const middle = minimum / 2 + maximum / 2;
  const lower = Math.max(0, middle - span * 0.62);
  return [
    lower,
    Math.min(
      Number.MAX_VALUE,
      Math.max(middle + span * 0.62, lower + minimumSpan),
    ),
  ];
}
