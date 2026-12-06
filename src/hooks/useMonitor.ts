import { useCallback, useEffect, useRef, useState } from "react";
import { demoAt } from "../domain/calibration";
import { Session, SIGNAL_TIMEOUT_MS } from "../domain/session";
import {
  STATUS_LABELS,
  type ConnectionState,
  type LogEvent,
  type Measurement,
  type Source,
} from "../domain/types";
import { browserSerial, SerialConnection } from "../serial/SerialConnection";

export function useMonitor() {
  const [source, setSource] = useState<Source>("serial");
  const [connection, setConnection] = useState<ConnectionState>("disconnected");
  const [now, setNow] = useState(() => performance.now());
  const [events, setEvents] = useState<LogEvent[]>([]);
  const [ignored, setIgnored] = useState(0);
  const [autoReconnect, setAutoReconnect] = useState(true);
  const [serialSupported] = useState(
    () => Boolean(browserSerial()) && window.isSecureContext,
  );
  const session = useRef(new Session("serial", performance.now()));
  const controller = useRef<SerialConnection | null>(null);
  const sourceRef = useRef<Source>("serial");
  const reconnectRef = useRef(true);
  const connectionRef = useRef<ConnectionState>("disconnected");
  const waitingSince = useRef<number | null>(null);
  const lossReported = useRef(false);
  const previousStatus = useRef<Measurement["status"] | null>(null);
  const ignoredCount = useRef(0);
  const eventId = useRef(0);

  const log = useCallback(
    (message: string, level: LogEvent["level"] = "info") => {
      const event: LogEvent = {
        id: ++eventId.current,
        time: new Date().toISOString(),
        level,
        message,
      };
      setEvents((previous) => [event, ...previous].slice(0, 200));
    },
    [],
  );

  const ingest = useCallback(
    (data: Measurement, incomingSource: Source) => {
      if (
        sourceRef.current !== incomingSource ||
        session.current.source !== incomingSource
      )
        return;
      const result = session.current.ingest(data, performance.now());
      if (result.restarted)
        log(
          "O relógio do ESP32 reiniciou. Uma nova época foi criada e o gráfico recebeu uma lacuna.",
          "warning",
        );
      if (lossReported.current) log("Recebimento de dados retomado.");
      lossReported.current = false;
      if (previousStatus.current !== data.status) {
        log(
          `Sensor: ${STATUS_LABELS[data.status]}.`,
          data.status === "NORMAL" ||
            data.status === "REPOUSO" ||
            data.status === "BAIXA_SENSIBILIDADE"
            ? "info"
            : "warning",
        );
        previousStatus.current = data.status;
      }
      setNow(performance.now());
    },
    [log],
  );

  useEffect(() => {
    if (!serialSupported) {
      log(
        "Web Serial indisponível neste navegador/contexto. A demonstração continua disponível.",
        "warning",
      );
      return;
    }
    const serial = browserSerial()!;
    const instance = new SerialConnection(serial, {
      onPacket: (data) => {
        ingest(data, "serial");
      },
      onIgnored: (count) => {
        ignoredCount.current += count;
        setIgnored(ignoredCount.current);
        if (
          ignoredCount.current === count ||
          Math.floor(ignoredCount.current / 50) !==
            Math.floor((ignoredCount.current - count) / 50)
        )
          log(
            `${ignoredCount.current} linha(s) inválida(s) ou de boot ignorada(s).`,
            "warning",
          );
      },
      onState: (state) => {
        const previous = connectionRef.current;
        connectionRef.current = state;
        setConnection(state);
        if (state === "connected") {
          waitingSince.current = performance.now();
          lossReported.current = false;
        }
        if (state !== "connected" && previous === "connected")
          session.current.gap(performance.now(), "Conexão serial encerrada");
      },
      onLog: log,
      allowReconnect: () =>
        reconnectRef.current && sourceRef.current === "serial",
    });
    controller.current = instance;
    instance.start();
    return () => {
      controller.current = null;
      void instance.dispose();
    };
  }, [serialSupported, ingest, log]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const time = performance.now();
      setNow(time);
      const active =
        sourceRef.current === "demo" || connectionRef.current === "connected";
      const last =
        sourceRef.current === "demo"
          ? session.current.lastArrival
          : Math.max(
              session.current.lastArrival ?? 0,
              waitingSince.current ?? 0,
            );
      if (
        active &&
        last !== null &&
        time - last >= SIGNAL_TIMEOUT_MS &&
        !lossReported.current
      ) {
        session.current.gap(
          last + SIGNAL_TIMEOUT_MS,
          "Sem pacotes válidos por 2 segundos",
        );
        lossReported.current = true;
        log(
          "Sem pacotes válidos há pelo menos 2 segundos. Leituras atuais indisponíveis.",
          "warning",
        );
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [log]);

  useEffect(() => {
    if (source !== "demo") return;
    const origin = performance.now();
    const tick = () =>
      ingest(demoAt(performance.now() - origin + 18000), "demo");
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [source, ingest]);

  const reset = useCallback((nextSource: Source) => {
    session.current = new Session(nextSource, performance.now());
    previousStatus.current = null;
    lossReported.current = false;
    ignoredCount.current = 0;
    setIgnored(0);
    if (connectionRef.current === "connected")
      waitingSince.current = performance.now();
    setNow(performance.now());
  }, []);

  const switchSource = async (nextSource: Source) => {
    sourceRef.current = nextSource;
    await controller.current?.disconnect();
    reset(nextSource);
    setSource(nextSource);
    log(
      nextSource === "demo"
        ? "Demonstração iniciada. Todos os dados desta sessão são simulados."
        : "Demonstração encerrada. Pronto para conexão serial.",
    );
  };

  const stale = session.current.isStale(now);
  const active = source === "demo" || connection === "connected";
  return {
    source,
    connection,
    now,
    events,
    ignored,
    autoReconnect,
    serialSupported,
    records: session.current.records,
    stats: session.current.stats,
    elapsed: Math.max(0, now - session.current.origin),
    latest: active && !stale ? session.current.latest : null,
    lastAge:
      session.current.lastArrival === null
        ? null
        : Math.max(0, now - session.current.lastArrival),
    stale: active && stale,
    connect: () => controller.current?.connectFromGesture(),
    reconnect: () => controller.current?.reconnectAuthorized(),
    disconnect: () => controller.current?.disconnect(),
    switchSource,
    clear: () => {
      reset(sourceRef.current);
      log("Histórico e estatísticas da sessão limpos.");
    },
    setAutoReconnect: (enabled: boolean) => {
      reconnectRef.current = enabled;
      setAutoReconnect(enabled);
    },
  };
}
