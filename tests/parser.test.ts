import { describe, expect, it } from "vitest";
import { JsonLineParser, parseMeasurement } from "../src/domain/parser";
import { STATUSES } from "../src/domain/types";

export const packet = {
  timestamp_ms: 35533,
  frequency_hz: 24.0958,
  force_n: 5.29,
  mass_g: 539,
  status: "BAIXA_SENSIBILIDADE" as const,
  samples: 48,
};

describe("JSON recebido do firmware", () => {
  it("preserva os números recebidos, mesmo que o ajuste no cliente desse outro resultado", () => {
    expect(parseMeasurement(JSON.stringify(packet))).toEqual(packet);
  });
  it("preserva null e zero separadamente", () => {
    expect(
      parseMeasurement(
        JSON.stringify({
          ...packet,
          force_n: null,
          mass_g: 0,
          frequency_hz: 0,
          samples: 0,
        }),
      ),
    ).toMatchObject({ force_n: null, mass_g: 0, frequency_hz: 0, samples: 0 });
  });
  it.each(STATUSES)("aceita o status %s", (status) => {
    expect(
      parseMeasurement(JSON.stringify({ ...packet, status }))?.status,
    ).toBe(status);
  });
  it.each([
    "rst:0x1 (POWERON_RESET)",
    "",
    "null",
    "[]",
    "{",
    JSON.stringify({ ...packet, status: "UNKNOWN" }),
    JSON.stringify({ ...packet, samples: -1 }),
    JSON.stringify({ ...packet, samples: 1.5 }),
    JSON.stringify({ ...packet, timestamp_ms: 1.2 }),
    JSON.stringify({ ...packet, force_n: "5.29" }),
    JSON.stringify({ ...packet, mass_g: -1 }),
    JSON.stringify({ ...packet, frequency_hz: undefined }),
    JSON.stringify({ ...packet, timestamp_ms: Number.MAX_SAFE_INTEGER + 1 }),
    '{"timestamp_ms":1,"frequency_hz":1e999,"force_n":0,"mass_g":0,"status":"NORMAL","samples":1}',
  ])("ignora esquema ou linha inválida %#", (line) => {
    expect(parseMeasurement(line)).toBeNull();
  });
});

describe("fracionamento de chunks seriais", () => {
  it("remonta um JSON separado em qualquer posição e aceita CRLF", () => {
    const text = JSON.stringify(packet) + "\r\n";
    for (let position = 0; position < text.length; position++) {
      const parser = new JsonLineParser();
      const first = parser.push(text.slice(0, position));
      const second = parser.push(text.slice(position));
      expect([...first.measurements, ...second.measurements]).toEqual([packet]);
    }
  });
  it("mistura boot, múltiplas linhas, vazios e pedaços sem perder alinhamento", () => {
    const parser = new JsonLineParser();
    const output = parser.push(
      "boot\n\n" +
        JSON.stringify(packet) +
        "\n" +
        JSON.stringify(packet).slice(0, 10),
    );
    expect(output).toEqual({ measurements: [packet], ignored: 1 });
    expect(
      parser.push(JSON.stringify(packet).slice(10) + "\n").measurements,
    ).toEqual([packet]);
  });
  it("descarta linhas excessivas até o próximo newline e recupera o parser", () => {
    const parser = new JsonLineParser();
    expect(parser.push("x".repeat(8000)).ignored).toBe(1);
    expect(parser.push(JSON.stringify(packet) + "\n").measurements).toEqual([]);
    expect(parser.push(JSON.stringify(packet) + "\n").measurements).toEqual([
      packet,
    ]);
  });
  it("não aproveita um fragmento de uma conexão anterior", () => {
    const parser = new JsonLineParser();
    parser.push('{"timestamp_ms":');
    parser.reset();
    expect(parser.push(JSON.stringify(packet) + "\n").measurements).toEqual([
      packet,
    ]);
  });
});
