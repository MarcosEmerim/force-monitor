import type { LogEvent, RecordPoint } from "./types";

function cell(value: string | number | null) {
  if (value === null) return "";
  const text = String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export function recordsCsv(records: RecordPoint[]): string {
  const header = [
    "origem",
    "tipo",
    "recebido_em_utc",
    "tempo_sessao_ms",
    "epoca_esp32",
    "timestamp_ms",
    "frequency_hz",
    "force_n",
    "mass_g",
    "status",
    "samples",
    "motivo_lacuna",
  ];
  const rows = records.map((record) =>
    [
      record.source,
      record.kind,
      record.received_at,
      Number(record.elapsed_ms.toFixed(3)),
      record.epoch,
      record.data?.timestamp_ms ?? null,
      record.data?.frequency_hz ?? null,
      record.data?.force_n ?? null,
      record.data?.mass_g ?? null,
      record.data?.status ?? null,
      record.data?.samples ?? null,
      record.reason,
    ]
      .map(cell)
      .join(";"),
  );
  return "\uFEFF" + [header.join(";"), ...rows].join("\r\n");
}

export function eventsCsv(events: LogEvent[]): string {
  return (
    "\uFEFF" +
    [
      "data_utc;nivel;evento",
      ...events.map((event) =>
        [event.time, event.level, event.message].map(cell).join(";"),
      ),
    ].join("\r\n")
  );
}

export function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
