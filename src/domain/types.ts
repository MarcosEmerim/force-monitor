export const STATUSES = [
  "REPOUSO",
  "SEM_SINAL",
  "ABAIXO_DA_FAIXA",
  "ACIMA_DA_FAIXA",
  "BAIXA_SENSIBILIDADE",
  "NORMAL",
] as const;
export type SensorStatus = (typeof STATUSES)[number];
export type Source = "serial" | "demo";
export type ConnectionState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "disconnecting";

export interface Measurement {
  timestamp_ms: number;
  frequency_hz: number | null;
  force_n: number | null;
  mass_g: number | null;
  status: SensorStatus;
  samples: number;
}

export interface RecordPoint {
  kind: "measurement" | "gap";
  elapsed_ms: number;
  received_at: string;
  source: Source;
  epoch: number;
  data: Measurement | null;
  reason: string | null;
}

export interface SessionStats {
  packets: number;
  forceCount: number;
  minForce: number | null;
  maxForce: number | null;
  meanForce: number | null;
  restarts: number;
}

export interface LogEvent {
  id: number;
  time: string;
  level: "info" | "warning" | "error";
  message: string;
}

export const STATUS_LABELS: Record<SensorStatus, string> = {
  REPOUSO: "Repouso",
  SEM_SINAL: "Sem sinal do sensor",
  ABAIXO_DA_FAIXA: "Abaixo da faixa",
  ACIMA_DA_FAIXA: "Acima da faixa",
  BAIXA_SENSIBILIDADE: "Região de alta carga",
  NORMAL: "Faixa nominal",
};
