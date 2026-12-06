import { describe, expect, it } from "vitest";
import {
  CALIBRATION,
  EXPERIMENTS,
  GRAVITY,
  simulateMeasurement,
} from "../src/domain/calibration";

describe("calibração usada apenas pela demonstração", () => {
  it("mantém os pontos experimentais separados dos agrupamentos matemáticos", () => {
    expect(
      CALIBRATION.filter((point) => point.grouped).map((point) => point.grams),
    ).toEqual([550, 850]);
    expect(EXPERIMENTS.find((point) => point.grams === 500)?.second).toBe(
      24.1335,
    );
    expect(EXPERIMENTS.find((point) => point.grams === 600)?.second).toBe(
      24.0966,
    );
    expect(EXPERIMENTS.some((point) => Number(point.grams) === 550)).toBe(
      false,
    );
    expect(CALIBRATION.some((point) => Number(point.grams) === 50)).toBe(false);
  });
  it.each(CALIBRATION)("reproduz o ponto $grams g sem extrapolar", (point) => {
    const data = simulateMeasurement(point.hz, 0);
    expect(data.mass_g).toBe(point.grams);
    expect(data.force_n).toBe(
      Number(((point.grams / 1000) * GRAVITY).toFixed(2)),
    );
  });
  it("interpola linearmente dentro de um trecho", () => {
    expect(simulateMeasurement((17.7627 + 21.7156) / 2, 100).mass_g).toBe(150);
  });
  it("respeita os limites de repouso, faixa nominal e sensibilidade", () => {
    expect(simulateMeasurement(0.73, 0)).toMatchObject({
      force_n: 0,
      status: "REPOUSO",
    });
    expect(simulateMeasurement(0.77, 0).status).toBe("REPOUSO");
    expect(simulateMeasurement(0, 0)).toMatchObject({
      frequency_hz: 0,
      force_n: null,
      status: "ABAIXO_DA_FAIXA",
    });
    expect(simulateMeasurement(17.7626, 0).force_n).toBeNull();
    expect(simulateMeasurement(23.6378, 0).status).toBe("NORMAL");
    expect(simulateMeasurement(23.6379, 0).status).toBe("BAIXA_SENSIBILIDADE");
    expect(simulateMeasurement(24.4787, 0).mass_g).toBe(1000);
    expect(simulateMeasurement(24.4788, 0)).toMatchObject({
      force_n: null,
      mass_g: null,
      status: "ACIMA_DA_FAIXA",
    });
    expect(simulateMeasurement(null, 0)).toMatchObject({
      force_n: null,
      frequency_hz: null,
      status: "SEM_SINAL",
    });
  });
});
