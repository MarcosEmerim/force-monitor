import type { Measurement } from "./types";

export const GRAVITY = 9.81;
export const NOMINAL_FORCE: [number, number] = [0.981, 9.81];
export const REST_REFERENCE = 0.7489;
export const LOW_SENSITIVITY_HZ = 23.6379;
export const CALIBRATION = [
  { hz: 17.7627, grams: 100, grouped: false },
  { hz: 21.7156, grams: 200, grouped: false },
  { hz: 23.6379, grams: 300, grouped: false },
  { hz: 23.8478, grams: 400, grouped: false },
  { hz: 24.11505, grams: 550, grouped: true },
  { hz: 24.2332, grams: 700, grouped: false },
  { hz: 24.3916, grams: 850, grouped: true },
  { hz: 24.4787, grams: 1000, grouped: false },
] as const;

export const EXPERIMENTS = [
  { grams: 50, first: 4.1485, second: null },
  { grams: 100, first: 17.2476, second: 17.7627 },
  { grams: 200, first: 22.3138, second: 21.7156 },
  { grams: 300, first: 23.4142, second: 23.6379 },
  { grams: 400, first: 23.7318, second: 23.8478 },
  { grams: 500, first: 23.8328, second: 24.1335 },
  { grams: 600, first: 24.0883, second: 24.0966 },
  { grams: 700, first: 24.1231, second: 24.2332 },
  { grams: 800, first: 24.223, second: 24.3905 },
  { grams: 900, first: 24.2817, second: 24.3927 },
  { grams: 1000, first: 24.3903, second: 24.4787 },
] as const;

export function simulateMeasurement(
  hz: number | null,
  timestamp: number,
): Measurement {
  const base: Measurement = {
    timestamp_ms: timestamp,
    frequency_hz: hz,
    force_n: null,
    mass_g: null,
    status: "SEM_SINAL",
    samples: hz === null ? 0 : 48,
  };
  if (hz === null || !Number.isFinite(hz) || hz < 0)
    return { ...base, frequency_hz: null };
  if (hz >= 0.73 && hz <= 0.77)
    return { ...base, mass_g: 0, force_n: 0, status: "REPOUSO" };
  if (hz < CALIBRATION[0].hz) return { ...base, status: "ABAIXO_DA_FAIXA" };
  if (hz > CALIBRATION.at(-1)!.hz) return { ...base, status: "ACIMA_DA_FAIXA" };
  for (let index = 1; index < CALIBRATION.length; index++) {
    const lower = CALIBRATION[index - 1];
    const upper = CALIBRATION[index];
    if (hz <= upper.hz) {
      const grams =
        lower.grams +
        ((hz - lower.hz) / (upper.hz - lower.hz)) * (upper.grams - lower.grams);
      return {
        ...base,
        mass_g: Math.round(grams),
        force_n: Number(((grams * GRAVITY) / 1000).toFixed(2)),
        status: hz >= LOW_SENSITIVITY_HZ ? "BAIXA_SENSIBILIDADE" : "NORMAL",
      };
    }
  }
  return base;
}

export function demoAt(elapsedMs: number): Measurement {
  const seconds = elapsedMs / 1000;
  const phase = seconds % 48;
  let hz: number | null;
  if (phase < 4) hz = REST_REFERENCE + Math.sin(seconds * 2) * 0.002;
  else if (phase < 8) hz = 10 + (phase - 4) * 1.7;
  else if (phase < 18) hz = 17.8 + (phase - 8) * 0.57;
  else if (phase < 40)
    hz =
      24.08 + Math.sin(seconds * 0.65) * 0.16 + Math.sin(seconds * 2) * 0.008;
  else if (phase < 43) hz = 24.55;
  else if (phase < 45) hz = null;
  else hz = 24.1 - (phase - 45) * 2;
  return simulateMeasurement(hz, Math.round(elapsedMs));
}
