import { STATUSES, type Measurement } from "./types";

const nonnegative = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const nullableNumber = (value: unknown): value is number | null =>
  value === null || nonnegative(value);

export function parseMeasurement(line: string): Measurement | null {
  try {
    const data: unknown = JSON.parse(line);
    if (typeof data !== "object" || data === null || Array.isArray(data))
      return null;
    const fields = data as Record<string, unknown>;
    if (
      !nonnegative(fields.timestamp_ms) ||
      !Number.isSafeInteger(fields.timestamp_ms) ||
      !nonnegative(fields.samples) ||
      !Number.isSafeInteger(fields.samples) ||
      !nullableNumber(fields.frequency_hz) ||
      !nullableNumber(fields.force_n) ||
      !nullableNumber(fields.mass_g) ||
      typeof fields.status !== "string" ||
      !STATUSES.includes(fields.status as Measurement["status"])
    )
      return null;
    return {
      timestamp_ms: fields.timestamp_ms,
      frequency_hz: fields.frequency_hz,
      force_n: fields.force_n,
      mass_g: fields.mass_g,
      status: fields.status as Measurement["status"],
      samples: fields.samples,
    };
  } catch {
    return null;
  }
}

export class JsonLineParser {
  private buffer = "";
  private dropping = false;
  readonly maxLineLength = 4096;

  push(chunk: string): { measurements: Measurement[]; ignored: number } {
    const measurements: Measurement[] = [];
    let ignored = 0;
    for (const character of chunk) {
      if (character === "\n") {
        if (!this.dropping && this.buffer.trim()) {
          const parsed = parseMeasurement(this.buffer.trim());
          if (parsed) measurements.push(parsed);
          else ignored++;
        }
        this.buffer = "";
        this.dropping = false;
      } else if (!this.dropping) {
        this.buffer += character;
        if (this.buffer.length > this.maxLineLength) {
          this.buffer = "";
          this.dropping = true;
          ignored++;
        }
      }
    }
    return { measurements, ignored };
  }

  reset() {
    this.buffer = "";
    this.dropping = false;
  }
}
