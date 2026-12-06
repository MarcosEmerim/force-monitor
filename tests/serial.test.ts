import { describe, expect, it, vi } from "vitest";
import {
  SerialConnection,
  type SerialApi,
  type SerialPortHandle,
} from "../src/serial/SerialConnection";

const packet = {
  timestamp_ms: 35533,
  frequency_hz: 24.0958,
  force_n: 5.29,
  mass_g: 539,
  status: "BAIXA_SENSIBILIDADE",
  samples: 48,
};

class FakePort extends EventTarget implements SerialPortHandle {
  streamController!: ReadableStreamDefaultController<Uint8Array>;
  readable: ReadableStream<Uint8Array> | null = null;
  open = vi.fn(async (_options: { baudRate: number }) => {
    this.readable = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.streamController = controller;
      },
    });
  });
  close = vi.fn(async () => {
    expect(Boolean(this.readable?.locked)).toBe(false);
    this.readable = null;
  });
  getInfo = () => ({ usbVendorId: 0x1234 });
  send(text: string) {
    this.streamController.enqueue(new TextEncoder().encode(text));
  }
}

class FakeSerial extends EventTarget implements SerialApi {
  port = new FakePort();
  requestPort = vi.fn(async (): Promise<SerialPortHandle> => this.port);
  getPorts = vi.fn(async (): Promise<SerialPortHandle[]> => [this.port]);
}

function setup(reconnect = false) {
  const api = new FakeSerial();
  const callbacks = {
    onPacket: vi.fn(),
    onIgnored: vi.fn(),
    onState: vi.fn(),
    onLog: vi.fn(),
    allowReconnect: () => reconnect,
  };
  const connection = new SerialConnection(api, callbacks);
  return { api, callbacks, connection };
}

describe("gestão da porta serial e dos locks", () => {
  it("chama requestPort diretamente no gesto, abre a 115200 e remonta chunks", async () => {
    const { api, callbacks, connection } = setup();
    const opening = connection.connectFromGesture();
    expect(api.requestPort).toHaveBeenCalledOnce();
    await opening;
    expect(api.port.open).toHaveBeenCalledWith({ baudRate: 115200 });
    const text = JSON.stringify(packet) + "\n";
    api.port.send("boot\n" + text.slice(0, 30));
    api.port.send(text.slice(30));
    await vi.waitFor(() =>
      expect(callbacks.onPacket).toHaveBeenCalledWith(packet),
    );
    expect(callbacks.onIgnored).toHaveBeenCalledWith(1);
    await connection.disconnect();
    expect(api.port.close).toHaveBeenCalledOnce();
    expect(callbacks.onState).toHaveBeenLastCalledWith("disconnected");
  });
  it("reconecta uma porta autorizada sem abrir o seletor de permissão", async () => {
    const { api, callbacks, connection } = setup();
    await connection.reconnectAuthorized();
    expect(api.getPorts).toHaveBeenCalledOnce();
    expect(api.requestPort).not.toHaveBeenCalled();
    expect(callbacks.onState).toHaveBeenCalledWith("connected");
    await connection.dispose();
  });
  it("não escolhe arbitrariamente entre várias portas autorizadas", async () => {
    const { api, callbacks, connection } = setup();
    api.getPorts.mockResolvedValue([api.port, new FakePort()]);
    await connection.reconnectAuthorized();
    expect(api.port.open).not.toHaveBeenCalled();
    expect(callbacks.onLog).toHaveBeenCalledWith(
      expect.stringContaining("várias portas"),
    );
  });
  it("trata cancelamento do seletor e permite nova tentativa", async () => {
    const { api, callbacks, connection } = setup();
    api.requestPort.mockRejectedValueOnce(
      new DOMException("Cancelado", "NotFoundError"),
    );
    await connection.connectFromGesture();
    expect(callbacks.onLog).toHaveBeenCalledWith(
      "Seleção de porta cancelada.",
      "info",
    );
    await connection.connectFromGesture();
    expect(api.port.open).toHaveBeenCalledOnce();
    await connection.dispose();
  });
  it("mostra orientação útil quando a porta está ocupada", async () => {
    const { api, callbacks, connection } = setup();
    api.port.open.mockRejectedValueOnce(new Error("Port in use"));
    await connection.connectFromGesture();
    expect(callbacks.onLog).toHaveBeenCalledWith(
      expect.stringContaining("Feche o Monitor Serial"),
      "error",
    );
    expect(callbacks.onState).toHaveBeenLastCalledWith("disconnected");
  });
  it("limpa o leitor ao ocorrer erro físico e permite reconectar", async () => {
    const { api, callbacks, connection } = setup();
    await connection.connectFromGesture();
    api.port.streamController.error(new Error("USB removido"));
    await vi.waitFor(() => expect(api.port.close).toHaveBeenCalledOnce());
    expect(callbacks.onState).toHaveBeenLastCalledWith("disconnected");
    await connection.reconnectAuthorized();
    expect(api.port.open).toHaveBeenCalledTimes(2);
    await connection.dispose();
  });
  it("não entrega pacotes antigos depois de um cancelamento durante abertura", async () => {
    const { api, callbacks, connection } = setup();
    let resolveOpen!: () => void;
    api.port.open.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveOpen = resolve;
        }),
    );
    const opening = connection.connectFromGesture();
    await vi.waitFor(() => expect(api.port.open).toHaveBeenCalledOnce());
    await connection.disconnect();
    expect(callbacks.onState).toHaveBeenLastCalledWith("disconnecting");
    await connection.connectFromGesture();
    expect(api.requestPort).toHaveBeenCalledOnce();
    resolveOpen();
    await opening;
    expect(callbacks.onState).toHaveBeenLastCalledWith("disconnected");
    expect(api.port.close).toHaveBeenCalledOnce();
    expect(callbacks.onState).not.toHaveBeenCalledWith("connected");
    await connection.connectFromGesture();
    expect(api.requestPort).toHaveBeenCalledTimes(2);
    await connection.dispose();
  });
  it("responde a connect/disconnect e remove listeners ao descartar", async () => {
    const { api, callbacks, connection } = setup(true);
    connection.start();
    await vi.waitFor(() =>
      expect(callbacks.onState).toHaveBeenCalledWith("connected"),
    );
    const removed = new Event("disconnect");
    Object.defineProperty(removed, "port", { value: api.port });
    api.dispatchEvent(removed);
    await vi.waitFor(() => expect(api.port.close).toHaveBeenCalledOnce());
    api.dispatchEvent(new Event("connect"));
    await vi.waitFor(() => expect(api.port.open).toHaveBeenCalledTimes(2));
    await connection.dispose();
    api.dispatchEvent(new Event("connect"));
    expect(api.port.open).toHaveBeenCalledTimes(2);
  });
  it("retoma reconexão USB recebida durante fechamento assíncrono", async () => {
    const { api, callbacks, connection } = setup(true);
    connection.start();
    await vi.waitFor(() =>
      expect(callbacks.onState).toHaveBeenCalledWith("connected"),
    );
    let resolveClose!: () => void;
    api.port.close.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveClose = () => {
            api.port.readable = null;
            resolve();
          };
        }),
    );
    const stopping = connection.disconnect();
    await vi.waitFor(() => expect(api.port.close).toHaveBeenCalledOnce());
    api.dispatchEvent(new Event("connect"));
    expect(api.port.open).toHaveBeenCalledOnce();
    resolveClose();
    await stopping;
    await vi.waitFor(() => expect(api.port.open).toHaveBeenCalledTimes(2));
    await connection.dispose();
  });
  it("descarta pacote incompleto ao reconectar", async () => {
    const { api, callbacks, connection } = setup();
    await connection.connectFromGesture();
    api.port.send('{"timestamp_ms":');
    await connection.disconnect();
    await connection.connectFromGesture();
    api.port.send(JSON.stringify(packet) + "\n");
    await vi.waitFor(() =>
      expect(callbacks.onPacket).toHaveBeenCalledExactlyOnceWith(packet),
    );
    await connection.dispose();
  });
});
