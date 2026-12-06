import { describe, expect, it } from "vitest";
import { recordsCsv } from "../src/domain/csv";
import { autoDomain, Session } from "../src/domain/session";
import type { Measurement } from "../src/domain/types";

const data: Measurement = {
  timestamp_ms: 35533,
  frequency_hz: 24.0958,
  force_n: 5.29,
  mass_g: 539,
  status: "BAIXA_SENSIBILIDADE",
  samples: 48,
};

describe("sessão e histórico", () => {
  it("separa reinício do ESP32 do relógio local e interrompe a curva", () => {
    const session = new Session("serial", 1000);
    session.ingest(data, 1000);
    expect(session.ingest({ ...data, timestamp_ms: 10 }, 1500).restarted).toBe(
      true,
    );
    expect(session.records.map((record) => record.kind)).toEqual([
      "measurement",
      "gap",
      "measurement",
    ]);
    expect(session.records.map((record) => record.epoch)).toEqual([0, 1, 1]);
    expect(session.records.at(-1)?.elapsed_ms).toBe(500);
    expect(session.stats.restarts).toBe(1);
  });
  it("inclui lacuna quando os dados chegam tarde, mesmo sem watchdog intermediário", () => {
    const session = new Session("serial", 0);
    session.ingest(data, 0);
    session.ingest({ ...data, timestamp_ms: 40000 }, 4000);
    expect(session.records[1]).toMatchObject({
      kind: "gap",
      elapsed_ms: 501,
      data: null,
    });
  });
  it("um pacote nulo não vira força zero nem participa da média", () => {
    const session = new Session("demo", 0);
    session.ingest({ ...data, force_n: 0, status: "REPOUSO" }, 0);
    session.ingest({ ...data, force_n: null }, 500);
    session.ingest({ ...data, force_n: 4 }, 1000);
    session.ingest({ ...data, force_n: 123, status: "SEM_SINAL" }, 1500);
    expect(session.stats).toMatchObject({
      packets: 4,
      forceCount: 2,
      minForce: 0,
      maxForce: 4,
      meanForce: 2,
    });
  });
  it("mantém estatísticas cumulativas com histórico limitado e fontes identificadas", () => {
    const session = new Session("demo", 0, 2);
    for (let index = 0; index < 5; index++)
      session.ingest({ ...data, timestamp_ms: index }, index * 500);
    expect(session.records).toHaveLength(2);
    expect(session.records.every((record) => record.source === "demo")).toBe(
      true,
    );
    expect(session.stats.packets).toBe(5);
  });
  it("interrompe a curva uma única vez por perda e invalida leituras após desconexão", () => {
    const session = new Session("serial", 0);
    session.ingest(data, 0);
    expect(session.isStale(1999)).toBe(false);
    expect(session.isStale(2000)).toBe(true);
    session.gap(500, "Desconectado");
    session.gap(501, "Desconectado");
    expect(
      session.records.filter((record) => record.kind === "gap"),
    ).toHaveLength(1);
    expect(session.isStale(501)).toBe(true);
    session.ingest({ ...data, timestamp_ms: 36033 }, 1000);
    expect(session.isStale(1001)).toBe(false);
  });
  it("mantém registros ordenados quando múltiplos pacotes chegam no mesmo chunk", () => {
    const session = new Session("serial", 0);
    session.ingest(data, 1000);
    session.ingest({ ...data, timestamp_ms: 36033 }, 1000);
    expect(session.records[1].elapsed_ms).toBeGreaterThan(
      session.records[0].elapsed_ms,
    );
  });
});

describe("autoescala", () => {
  it("mantém um domínio finito e não nulo mesmo para números extremos", () => {
    const [minimum, maximum] = autoDomain([Number.MAX_VALUE]);
    expect(Number.isFinite(minimum)).toBe(true);
    expect(Number.isFinite(maximum)).toBe(true);
    expect(maximum).toBeGreaterThan(minimum);
  });
  it("usa amplitude mínima com sinais constantes e mantém margem", () => {
    const [minimum, maximum] = autoDomain([5.29, 5.29, null]);
    expect(maximum - minimum).toBeGreaterThanOrEqual(1);
    expect(minimum).toBeLessThan(5.29);
    expect(maximum).toBeGreaterThan(5.29);
  });
  it("inclui extremos reais sem cortá-los como outliers", () => {
    const [minimum, maximum] = autoDomain([1, 2, 9.81]);
    expect(minimum).toBeLessThan(1);
    expect(maximum).toBeGreaterThan(9.81);
  });
  it("lida com repouso, vazio e números não finitos", () => {
    expect(autoDomain([null, NaN, Infinity])).toEqual([0, 9.81]);
    expect(autoDomain([0])[0]).toBe(0);
    expect(autoDomain([0])[1]).toBeGreaterThanOrEqual(1);
  });
});

describe("exportação sem alteração dos dados brutos", () => {
  it("identifica fonte e época, preserva zero, null e lacunas", () => {
    const session = new Session("demo", 0);
    session.ingest({ ...data, force_n: 0, mass_g: null, samples: 0 }, 0, 0);
    session.gap(2000, 'Sem "pacotes"; novamente', 2000);
    const csv = recordsCsv(session.records);
    expect(csv).toContain('"demo";"measurement"');
    expect(csv).toContain('"24.0958";"0";;"BAIXA_SENSIBILIDADE";"0"');
    expect(csv).toContain('"demo";"gap"');
    expect(csv).toContain('"Sem ""pacotes""; novamente"');
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });
});
