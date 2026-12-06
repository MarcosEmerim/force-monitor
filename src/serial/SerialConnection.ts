import { JsonLineParser } from "../domain/parser";
import type { ConnectionState, Measurement } from "../domain/types";

export interface SerialPortHandle extends EventTarget {
  readable: ReadableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  getInfo(): { usbVendorId?: number; usbProductId?: number };
}

export interface SerialApi extends EventTarget {
  requestPort(): Promise<SerialPortHandle>;
  getPorts(): Promise<SerialPortHandle[]>;
}

interface Callbacks {
  onPacket(data: Measurement): void;
  onIgnored(count: number): void;
  onState(state: ConnectionState): void;
  onLog(message: string, level?: "info" | "warning" | "error"): void;
  allowReconnect(): boolean;
}

interface ActiveSession {
  port: SerialPortHandle;
  reader: ReadableStreamDefaultReader<Uint8Array> | null;
  stopping: boolean;
  task: Promise<void>;
}

export function browserSerial(): SerialApi | null {
  return (navigator as Navigator & { serial?: SerialApi }).serial ?? null;
}

export class SerialConnection {
  private active: ActiveSession | null = null;
  private pending = false;
  private disposed = false;
  private generation = 0;
  private reconnectQueued = false;
  private previousPort: SerialPortHandle | null = null;

  constructor(
    private api: SerialApi,
    private callbacks: Callbacks,
  ) {}

  private onConnect = () => {
    this.callbacks.onLog("Uma porta autorizada foi conectada ao computador.");
    if (!this.callbacks.allowReconnect()) return;
    if (this.pending || this.active?.stopping) this.reconnectQueued = true;
    else void this.reconnectAuthorized();
  };

  private onDisconnect = (event: Event) => {
    const port =
      (event as Event & { port?: SerialPortHandle }).port ?? event.target;
    if (port === this.active?.port) {
      this.callbacks.onLog("Dispositivo USB removido.", "warning");
      void this.disconnect();
    }
  };

  start() {
    this.api.addEventListener("connect", this.onConnect);
    this.api.addEventListener("disconnect", this.onDisconnect);
    if (this.callbacks.allowReconnect()) void this.reconnectAuthorized();
  }

  async connectFromGesture() {
    if (this.active || this.pending || this.disposed) return;
    this.pending = true;
    const generation = ++this.generation;
    this.callbacks.onState("connecting");
    try {
      const port = await this.api.requestPort();
      if (generation === this.generation && !this.disposed)
        await this.open(port, generation);
    } catch (error) {
      if (generation === this.generation && !this.disposed) {
        const cancelled =
          error instanceof DOMException && error.name === "NotFoundError";
        this.callbacks.onLog(
          cancelled ? "Seleção de porta cancelada." : this.errorMessage(error),
          cancelled ? "info" : "error",
        );
        this.callbacks.onState("disconnected");
      }
    } finally {
      this.finishOperation(generation);
    }
  }

  async reconnectAuthorized() {
    if (this.active || this.pending || this.disposed) return;
    this.pending = true;
    const generation = ++this.generation;
    try {
      const ports = await this.api.getPorts();
      if (generation !== this.generation || this.disposed) return;
      const port =
        ports.find((candidate) => candidate === this.previousPort) ??
        (ports.length === 1 ? ports[0] : null);
      if (!port) {
        this.callbacks.onLog(
          ports.length > 1
            ? "Há várias portas autorizadas. Use Conectar ESP32 para escolher."
            : "Nenhuma porta autorizada disponível. Use Conectar ESP32.",
        );
        return;
      }
      this.callbacks.onState("connecting");
      await this.open(port, generation);
    } catch (error) {
      if (generation === this.generation && !this.disposed) {
        this.callbacks.onLog(this.errorMessage(error), "error");
        this.callbacks.onState("disconnected");
      }
    } finally {
      this.finishOperation(generation);
    }
  }

  private finishOperation(generation: number) {
    this.pending = false;
    if (generation !== this.generation && !this.active && !this.disposed)
      this.callbacks.onState("disconnected");
    this.flushReconnect();
  }

  private flushReconnect() {
    if (
      this.disposed ||
      !this.reconnectQueued ||
      this.pending ||
      this.active?.stopping
    )
      return;
    this.reconnectQueued = false;
    if (!this.active && this.callbacks.allowReconnect())
      void this.reconnectAuthorized();
  }

  private errorMessage(error: unknown) {
    const details = error instanceof Error ? error.message : String(error);
    return `Não foi possível usar a porta. Feche o Monitor Serial e o Plotter Serial do Arduino, confira o cabo e tente novamente. (${details})`;
  }

  private async open(port: SerialPortHandle, generation: number) {
    await port.open({ baudRate: 115200 });
    if (generation !== this.generation || this.disposed) {
      await port.close();
      return;
    }
    this.previousPort = port;
    const session: ActiveSession = {
      port,
      reader: null,
      stopping: false,
      task: Promise.resolve(),
    };
    this.active = session;
    this.callbacks.onState("connected");
    this.callbacks.onLog(
      "Porta aberta a 115200 baud. Aguardando pacotes JSON do firmware.",
    );
    session.task = this.read(session);
  }

  private async read(session: ActiveSession) {
    const decoder = new TextDecoder();
    const parser = new JsonLineParser();
    try {
      if (!session.port.readable)
        throw new Error("A porta não disponibilizou um fluxo de leitura.");
      session.reader = session.port.readable.getReader();
      while (!session.stopping) {
        const { value, done } = await session.reader.read();
        if (done) break;
        if (value && !session.stopping) {
          const result = parser.push(decoder.decode(value, { stream: true }));
          if (result.ignored) this.callbacks.onIgnored(result.ignored);
          for (const packet of result.measurements)
            this.callbacks.onPacket(packet);
        }
      }
    } catch (error) {
      if (!session.stopping && !this.disposed)
        this.callbacks.onLog(this.errorMessage(error), "error");
    } finally {
      session.stopping = true;
      if (!this.disposed) this.callbacks.onState("disconnecting");
      parser.reset();
      session.reader?.releaseLock();
      session.reader = null;
      try {
        await session.port.close();
      } catch (error) {
        if (!this.disposed)
          this.callbacks.onLog(
            `A porta foi encerrada pelo sistema: ${error instanceof Error ? error.message : String(error)}`,
            "warning",
          );
      }
      if (this.active === session) {
        this.active = null;
        if (!this.disposed) {
          this.callbacks.onState("disconnected");
          this.callbacks.onLog("Conexão serial encerrada.");
        }
      }
      this.flushReconnect();
    }
  }

  async disconnect() {
    ++this.generation;
    this.reconnectQueued = false;
    const session = this.active;
    if ((session || this.pending) && !this.disposed)
      this.callbacks.onState("disconnecting");
    if (session) {
      session.stopping = true;
      try {
        await session.reader?.cancel();
      } catch {}
      await session.task;
    } else if (!this.pending && !this.disposed) {
      this.callbacks.onState("disconnected");
    }
  }

  async dispose() {
    this.disposed = true;
    this.api.removeEventListener("connect", this.onConnect);
    this.api.removeEventListener("disconnect", this.onDisconnect);
    await this.disconnect();
  }
}
