import { useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  Beaker,
  Cable,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  FlaskConical,
  Gauge,
  History,
  LayoutDashboard,
  Pause,
  Play,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  Unplug,
  Usb,
  Waves,
  Weight,
  X,
} from "lucide-react";
import { Calibration } from "./components/Calibration";
import { ConnectionHelp } from "./components/ConnectionHelp";
import { formatNumber, TimeChart } from "./components/TimeChart";
import { downloadText, eventsCsv, recordsCsv } from "./domain/csv";
import { STATUS_LABELS, type LogEvent, type RecordPoint } from "./domain/types";
import { useMonitor } from "./hooks/useMonitor";

type Tab = "monitor" | "calibration" | "events";
const tabNames: Record<Tab, string> = {
  monitor: "Visão geral",
  calibration: "Calibração",
  events: "Registro de eventos",
};

function duration(milliseconds: number) {
  const total = Math.floor(milliseconds / 1000);
  return `${String(Math.floor(total / 3600)).padStart(2, "0")}:${String(Math.floor(total / 60) % 60).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function EventRows({ events }: { events: LogEvent[] }) {
  return (
    <div className="event-list">
      {events.length ? (
        events.map((event) => (
          <div key={event.id} className={`event-row ${event.level}`}>
            <time dateTime={event.time}>
              {new Date(event.time).toLocaleTimeString("pt-BR")}
            </time>
            <span className="event-marker" />
            <span>{event.message}</span>
          </div>
        ))
      ) : (
        <p className="muted event-empty">
          Os eventos de conexão e leitura aparecerão aqui.
        </p>
      )}
    </div>
  );
}

export default function App() {
  const monitor = useMonitor();
  const [tab, setTab] = useState<Tab>("monitor");
  const [seconds, setSeconds] = useState(30);
  const [fixedScale, setFixedScale] = useState(false);
  const [frequencyZoom, setFrequencyZoom] = useState(false);
  const [frozen, setFrozen] = useState<{
    records: RecordPoint[];
    elapsed: number;
  } | null>(null);
  const [help, setHelp] = useState(false);
  const [area, setArea] = useState("");
  const [notice, setNotice] = useState("");
  const demo = monitor.source === "demo";
  const connected = monitor.connection === "connected";
  const closing = monitor.connection === "disconnecting";
  const busy = monitor.connection === "connecting" || closing;
  const latest = monitor.latest;
  const noSensor = latest?.status === "SEM_SINAL";
  const force = noSensor ? null : latest?.force_n;
  const mass = noSensor ? null : latest?.mass_g;
  const outsideRange =
    latest?.status === "ACIMA_DA_FAIXA" || latest?.status === "ABAIXO_DA_FAIXA";
  const aboveRange = latest?.status === "ACIMA_DA_FAIXA";
  const forceOutsideRange = outsideRange && force == null;
  const massOutsideRange = outsideRange && mass == null;
  const sensorWarning =
    latest && latest.status !== "NORMAL" && latest.status !== "REPOUSO";
  const status = latest
    ? STATUS_LABELS[latest.status]
    : monitor.stale
      ? "Aguardando sinal"
      : "Sem leitura";
  const streamLabel = demo
    ? "Demonstração"
    : connected
      ? monitor.stale
        ? "Sem pacotes"
        : "Conectado"
      : busy
        ? closing
          ? "Encerrando"
          : "Conectando"
        : "Desconectado";
  const records = frozen?.records ?? monitor.records;
  const elapsed = frozen?.elapsed ?? monitor.elapsed;
  const areaNumber = Number(area.replace(",", "."));
  const validArea =
    area.trim() !== "" && Number.isFinite(areaNumber) && areaNumber > 0;
  const pressure =
    validArea && force !== null && force !== undefined
      ? force / (areaNumber * 0.0001) / 1000
      : null;

  const changeSource = async () => {
    setFrozen(null);
    await monitor.switchSource(demo ? "serial" : "demo");
  };
  const exportData = () => {
    downloadText(
      recordsCsv(monitor.records),
      `force-monitor-${monitor.source}-${new Date().toISOString().replaceAll(":", "-")}.csv`,
    );
    setNotice(
      `CSV exportado · ${demo ? "dados simulados" : "dados seriais"} · ${monitor.records.length} registros.`,
    );
  };
  const clear = () => {
    if (
      !window.confirm(
        "Limpar o histórico e as estatísticas desta sessão? Exporte o CSV antes se quiser guardar os dados.",
      )
    )
      return;
    setFrozen(null);
    monitor.clear();
    setNotice("Histórico e estatísticas limpos.");
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault();
            setTab("monitor");
          }}
          aria-label="Force Monitor, início"
        >
          <span className="brand-symbol">
            <Activity size={24} strokeWidth={2.4} />
          </span>
          <span>
            force<span className="brand-light">monitor</span>
            <small>INSTRUMENTAÇÃO ELETRÔNICA</small>
          </span>
        </a>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Navegação principal">
          <button
            className={tab === "monitor" ? "nav-item active" : "nav-item"}
            onClick={() => setTab("monitor")}
            aria-current={tab === "monitor" ? "page" : undefined}
          >
            <LayoutDashboard size={19} />
            Visão geral
          </button>
          <button
            className={tab === "calibration" ? "nav-item active" : "nav-item"}
            onClick={() => setTab("calibration")}
            aria-current={tab === "calibration" ? "page" : undefined}
          >
            <FlaskConical size={19} />
            Calibração
          </button>
          <button
            className={tab === "events" ? "nav-item active" : "nav-item"}
            onClick={() => setTab("events")}
            aria-current={tab === "events" ? "page" : undefined}
          >
            <History size={19} />
            Eventos{" "}
            {monitor.events.some((event) => event.level === "error") && (
              <span className="nav-alert" aria-label="Há erros no registro" />
            )}
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="hardware-card">
            <span className="hardware-icon">
              <Cable size={23} />
            </span>
            <strong>ESP32 + FSR402</strong>
            <p>GPIO27 · 115200 baud</p>
            <span className="hardware-meta">JSON serial / 500 ms</span>
          </div>
          <div className="local-note">
            <span className="small-dot" />
            Processamento local<p>Seus dados ficam neste navegador.</p>
          </div>
          <button className="help-button" onClick={() => setHelp(true)}>
            <CircleHelp size={17} />
            Como conectar
          </button>
          <span className="version">FORCE MONITOR / v1.0</span>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{tabNames[tab]}</strong>
          </div>
          <div className="topbar-right">
            <span className="local-label">SESSÃO LOCAL</span>
            <span
              className={`badge ${demo ? "demo" : connected ? "success" : ""}`}
            >
              <span className="status-dot" />
              {streamLabel}
            </span>
            <button
              className="icon-button"
              aria-label="Ajuda de conexão"
              onClick={() => setHelp(true)}
            >
              <CircleHelp size={18} />
            </button>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                ESP32 + FSR402 / AQUISIÇÃO EM TEMPO REAL
              </span>
              <h1>
                {tab === "monitor" ? "Monitor de força" : tabNames[tab]}
                <span className="title-dot">.</span>
              </h1>
              <p>
                {tab === "monitor"
                  ? "Observe o sinal. Entenda cada variação."
                  : tab === "calibration"
                    ? "Conheça a resposta e os limites do seu sensor."
                    : "Acompanhe o que aconteceu durante a sessão."}
              </p>
            </div>
            <div className="heading-actions">
              <button
                className={`button ${demo ? "demo-button" : "secondary"}`}
                onClick={() => void changeSource()}
                disabled={busy}
              >
                {demo ? <X size={16} /> : <Beaker size={17} />}
                {demo ? "Sair da demo" : "Experimentar demo"}
              </button>
              <button
                className="button secondary"
                onClick={exportData}
                disabled={!monitor.records.length}
              >
                <ArrowDownToLine size={17} />
                Exportar CSV
              </button>
            </div>
          </div>

          {demo && (
            <div className="notice demo-notice" role="status">
              <Beaker size={19} />
              <div>
                <strong>Modo demonstração · dados simulados</strong>
                <p>
                  Este sinal é gerado no navegador. A conexão com o ESP32 está
                  encerrada durante a demo.
                </p>
              </div>
            </div>
          )}
          {!monitor.serialSupported && !demo && (
            <div className="notice warning">
              <TriangleAlert size={19} />
              <div>
                <strong>Web Serial indisponível aqui</strong>
                <p>
                  Para USB, abra no Chrome ou Edge compatível em localhost no
                  PC. Em celulares, o suporte depende do navegador e da
                  plataforma. Você pode explorar o painel pela demo.
                </p>
              </div>
            </div>
          )}

          <section className="connection-panel" aria-label="Conexão serial">
            <div
              className={`connection-icon ${connected || demo ? "ready" : ""}`}
            >
              {demo ? <Waves size={23} /> : <Usb size={23} />}
            </div>
            <div className="connection-copy">
              <strong>
                {demo
                  ? "Sinal simulado ativo"
                  : connected
                    ? "ESP32 conectado à porta serial"
                    : busy
                      ? closing
                        ? "Encerrando a conexão…"
                        : "Abrindo conexão serial…"
                      : "Vamos conectar seu dispositivo"}
              </strong>
              <span>
                {demo
                  ? "Atualização a cada 500 ms · sessão separada"
                  : connected
                    ? `115200 baud · ${monitor.lastAge === null ? "aguardando primeiro pacote válido" : `último pacote há ${formatNumber(monitor.lastAge / 1000, 1)} s`}`
                    : closing
                      ? "Aguarde a liberação da porta. Se o seletor do navegador estiver aberto, cancele nele."
                      : "Conecte o ESP32 por USB e feche o Monitor Serial do Arduino."}
              </span>
            </div>
            <div className="connection-actions">
              {!demo && (
                <>
                  {!connected && !busy && (
                    <button
                      className="text-button reconnect-button"
                      onClick={() => void monitor.reconnect()}
                      disabled={!monitor.serialSupported}
                    >
                      <RotateCcw size={15} />
                      Porta autorizada
                    </button>
                  )}
                  <button
                    className={`button ${connected || busy ? "secondary" : "primary"}`}
                    onClick={() =>
                      void (connected || busy
                        ? monitor.disconnect()
                        : monitor.connect())
                    }
                    disabled={!monitor.serialSupported || closing}
                  >
                    {connected || busy ? (
                      <Unplug size={17} />
                    ) : (
                      <Usb size={17} />
                    )}
                    {connected
                      ? "Desconectar"
                      : closing
                        ? "Encerrando…"
                        : busy
                          ? "Cancelar conexão"
                          : "Conectar ESP32"}
                  </button>
                </>
              )}
              {demo && (
                <span className="badge demo">
                  <Beaker size={14} />
                  SIMULADO
                </span>
              )}
            </div>
            {!demo && (
              <label className="reconnect-option">
                <input
                  type="checkbox"
                  checked={monitor.autoReconnect}
                  onChange={(event) =>
                    monitor.setAutoReconnect(event.target.checked)
                  }
                />
                Reconectar automaticamente uma porta já autorizada, quando
                disponível. Isso não identifica o FSR.
              </label>
            )}
          </section>

          {tab === "monitor" && (
            <>
              <div className="metrics-grid">
                <section className="metric-card force-card">
                  <div className="metric-label">
                    <span>Força estimada</span>
                    <Gauge size={19} />
                  </div>
                  <div
                    className={`metric-value${forceOutsideRange ? " metric-range-value" : ""}`}
                  >
                    {forceOutsideRange ? (
                      "Fora da faixa"
                    ) : (
                      <>
                        {formatNumber(force)}
                        <span>N</span>
                      </>
                    )}
                  </div>
                  <div className="metric-bottom">
                    <span
                      className={`mini-indicator ${latest && !sensorWarning ? "ok" : ""}`}
                    />
                    <span>
                      {status}
                      {forceOutsideRange &&
                        ` · limite calibrado: ${aboveRange ? "9,81" : "0,981"} N`}
                    </span>
                  </div>
                </section>
                <section className="metric-card">
                  <div className="metric-label">
                    <span>Frequência</span>
                    <Radio size={19} />
                  </div>
                  <div className="metric-value frequency-value">
                    {formatNumber(latest?.frequency_hz, 4)}
                    <span>Hz</span>
                  </div>
                  <div className="metric-bottom">
                    4 casas exibidas · saída do firmware
                  </div>
                </section>
                <section className="metric-card">
                  <div className="metric-label">
                    <span>Massa equivalente</span>
                    <Weight size={19} />
                  </div>
                  <div
                    className={`metric-value${massOutsideRange ? " metric-range-value" : ""}`}
                  >
                    {massOutsideRange ? (
                      "Fora da faixa"
                    ) : (
                      <>
                        {formatNumber(mass, 0)}
                        <span>g</span>
                      </>
                    )}
                  </div>
                  <div className="metric-bottom">
                    {massOutsideRange
                      ? `${aboveRange ? "Acima" : "Abaixo"} da faixa calibrada · limite: ${aboveRange ? "1000" : "100"} g`
                      : "Referência gravitacional: 9,81 m/s²"}
                  </div>
                </section>
                <section className="metric-card samples-card">
                  <div className="metric-label">
                    <span>Amostras do pacote</span>
                    <Activity size={19} />
                  </div>
                  <div className="metric-value">
                    {formatNumber(latest?.samples, 0)}
                    <span>am.</span>
                  </div>
                  <div className="metric-bottom">
                    Contagem informada pelo ESP32
                  </div>
                </section>
              </div>

              {sensorWarning && (
                <div className="inline-warning">
                  <TriangleAlert size={16} />
                  <span>
                    {latest.status === "BAIXA_SENSIBILIDADE"
                      ? "Baixa sensibilidade física: o zoom amplia o gráfico, mas não aumenta a precisão da estimativa."
                      : latest.status === "SEM_SINAL"
                        ? "O firmware informou ausência de sinal. Força e massa estão indisponíveis."
                        : "Frequência fora da faixa calibrada. Não extrapole força ou massa a partir deste valor."}
                  </span>
                </div>
              )}
              {monitor.stale && (
                <div className="inline-warning" role="status">
                  <TriangleAlert size={16} />
                  <span>
                    {monitor.lastAge === null
                      ? "Aguardando o primeiro pacote JSON válido."
                      : "Sem pacotes válidos há pelo menos 2 s. As leituras atuais foram ocultadas e o gráfico mantém uma lacuna."}
                  </span>
                </div>
              )}

              <div className="charts-toolbar">
                <div className="live-label">
                  <span
                    className={`small-dot ${connected || demo ? "live" : ""}`}
                  />
                  {frozen
                    ? "Visualização pausada"
                    : connected || demo
                      ? "Acompanhamento ao vivo"
                      : "Pronto para aquisição"}
                  {demo && <span className="demo-word">SIMULADO</span>}
                </div>
                <div className="toolbar-actions">
                  <label className="window-select">
                    <Clock3 size={15} />
                    <span className="sr-only">Janela temporal</span>
                    <select
                      value={seconds}
                      onChange={(event) =>
                        setSeconds(Number(event.target.value))
                      }
                    >
                      <option value={10}>10 segundos</option>
                      <option value={30}>30 segundos</option>
                      <option value={60}>60 segundos</option>
                      <option value={120}>120 segundos</option>
                    </select>
                  </label>
                  <button
                    className="text-button"
                    onClick={() =>
                      setFrozen(
                        frozen
                          ? null
                          : {
                              records: monitor.records.slice(),
                              elapsed: monitor.elapsed,
                            },
                      )
                    }
                  >
                    {frozen ? <Play size={15} /> : <Pause size={15} />}
                    {frozen ? "Retomar" : "Pausar gráficos"}
                  </button>
                  <button className="text-button" onClick={clear}>
                    <Trash2 size={15} />
                    Limpar
                  </button>
                </div>
              </div>

              <section className="panel chart-panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      Força ao longo do tempo{" "}
                      <span className="unit-tag">N</span>
                    </h2>
                    <p>Estimativa recebida do firmware</p>
                  </div>
                  <div
                    className="segmented"
                    role="group"
                    aria-label="Escala da força"
                  >
                    <button
                      aria-pressed={!fixedScale}
                      className={!fixedScale ? "selected" : ""}
                      onClick={() => setFixedScale(false)}
                    >
                      Automática
                    </button>
                    <button
                      aria-pressed={fixedScale}
                      className={fixedScale ? "selected" : ""}
                      onClick={() => setFixedScale(true)}
                    >
                      0–9,81 N
                    </button>
                  </div>
                </div>
                <TimeChart
                  records={records}
                  elapsed={elapsed}
                  seconds={seconds}
                  field="force_n"
                  color="#b7ef6b"
                  unit="N"
                  label="Força estimada ao longo do tempo"
                  domain={fixedScale ? [0, 9.81] : undefined}
                />
                <div className="chart-footer">
                  <span>
                    <i className="legend-dot lime" />
                    {demo ? "Força simulada" : "Força estimada"}
                  </span>
                  <span>
                    {fixedScale
                      ? "Escala fixa · pontos externos são sinalizados"
                      : "Autoescala · margem de 12% · amplitude mínima de 1 N"}
                  </span>
                </div>
              </section>

              <section className="panel chart-panel frequency-panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      Frequência do sinal <span className="unit-tag">Hz</span>
                    </h2>
                    <p>
                      Observe a resposta do sensor independentemente da força
                      estimada
                    </p>
                  </div>
                  <button
                    className={`button small ${frequencyZoom ? "zoom-active" : "secondary"}`}
                    onClick={() => setFrequencyZoom(!frequencyZoom)}
                    aria-pressed={frequencyZoom}
                  >
                    <SlidersHorizontal size={15} />
                    Zoom de alta força
                  </button>
                </div>
                <TimeChart
                  records={records}
                  elapsed={elapsed}
                  seconds={seconds}
                  field="frequency_hz"
                  color="#7aafff"
                  unit="Hz"
                  label="Frequência ao longo do tempo"
                  domain={frequencyZoom ? [23.6, 24.5] : undefined}
                />
                <div className="chart-footer">
                  <span>
                    <i className="legend-dot blue" />
                    {demo ? "Frequência simulada" : "Frequência recebida"}
                  </span>
                  <span>
                    {frequencyZoom
                      ? "Enquadramento: 23,6–24,5 Hz · zoom visual, sem ganho de precisão"
                      : "Autoescala · amplitude mínima de 0,1 Hz"}
                  </span>
                </div>
              </section>
              {frozen && (
                <p className="pause-note">
                  <Pause size={14} />
                  Apenas os gráficos estão pausados. A aquisição, os cartões, as
                  estatísticas e o CSV continuam atualizando.
                </p>
              )}

              <div className="bottom-grid">
                <section className="panel session-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Resumo da sessão</h3>
                      <p>
                        {demo
                          ? "Somente dados simulados"
                          : "Somente dados seriais"}{" "}
                        · inclui repouso; ignora força null e SEM_SINAL
                      </p>
                    </div>
                    <Clock3 size={18} />
                  </div>
                  <div className="session-stats">
                    <div>
                      <span>Mínima</span>
                      <strong>
                        {formatNumber(monitor.stats.minForce)}
                        <small>N</small>
                      </strong>
                    </div>
                    <div>
                      <span>Média</span>
                      <strong>
                        {formatNumber(monitor.stats.meanForce)}
                        <small>N</small>
                      </strong>
                    </div>
                    <div>
                      <span>Máxima</span>
                      <strong>
                        {formatNumber(monitor.stats.maxForce)}
                        <small>N</small>
                      </strong>
                    </div>
                    <div>
                      <span>Pacotes válidos</span>
                      <strong>
                        {monitor.stats.packets.toLocaleString("pt-BR")}
                      </strong>
                    </div>
                    <div>
                      <span>Tempo de sessão</span>
                      <strong className="duration-value">
                        {duration(monitor.elapsed)}
                      </strong>
                    </div>
                    <div>
                      <span>Reinícios ESP32</span>
                      <strong>{monitor.stats.restarts}</strong>
                    </div>
                  </div>
                  <div className="session-footnote">
                    {monitor.records.length.toLocaleString("pt-BR")} registros
                    no histórico · {monitor.ignored} linha(s) ignorada(s) ·
                    retenção de até 7.200 registros
                  </div>
                </section>
                <section className="panel interpretation-panel">
                  <span className="section-icon">
                    <FlaskConical size={20} />
                  </span>
                  <h3>Uma estimativa com contexto.</h3>
                  <p>
                    Faixa nominal de <strong>0,981 a 9,81 N</strong>. A resposta
                    do FSR perde sensibilidade nas cargas altas e apresenta
                    baixa repetibilidade.
                  </p>
                  <button
                    className="text-button accent-text"
                    onClick={() => setTab("calibration")}
                  >
                    Explorar calibração
                    <ChevronRight size={16} />
                  </button>
                </section>
              </div>

              <details className="panel pressure-panel">
                <summary>
                  Pressão estimada (opcional)
                  <span>Requer área efetiva conhecida</span>
                </summary>
                <div className="pressure-content">
                  <p>
                    Informe a área efetiva de contato medida por você. Não
                    presuma que toda a superfície do sensor está em contato. A
                    pressão herda as limitações da força estimada.
                  </p>
                  <label>
                    Área efetiva (cm²)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={area}
                      onChange={(event) => setArea(event.target.value)}
                      placeholder="Ex.: 1,20"
                    />
                  </label>
                  {area && !validArea && (
                    <span className="form-error">
                      Informe uma área positiva e finita.
                    </span>
                  )}
                  {validArea && (
                    <div className="pressure-result">
                      Pressão estimada:{" "}
                      <strong>{formatNumber(pressure)} kPa</strong>
                      <span>
                        P = F / A ·{" "}
                        {demo ? "simulada" : "derivada da força recebida"}
                      </span>
                    </div>
                  )}
                </div>
              </details>

              <section className="panel recent-events">
                <div className="panel-heading">
                  <h3>Últimos eventos</h3>
                  <button
                    className="text-button"
                    onClick={() => setTab("events")}
                  >
                    Ver todos
                    <ChevronRight size={15} />
                  </button>
                </div>
                <EventRows events={monitor.events.slice(0, 4)} />
              </section>
            </>
          )}

          {tab === "calibration" && <Calibration />}
          {tab === "events" && (
            <section className="panel full-events">
              <div className="panel-heading">
                <div>
                  <h2>Registro da sessão</h2>
                  <p>
                    Até 200 eventos recentes · horários locais · exportação com
                    timestamps UTC
                  </p>
                </div>
                <button
                  className="button secondary small"
                  disabled={!monitor.events.length}
                  onClick={() =>
                    downloadText(
                      eventsCsv(monitor.events.slice().reverse()),
                      "force-monitor-eventos.csv",
                    )
                  }
                >
                  <ArrowDownToLine size={16} />
                  Exportar eventos
                </button>
              </div>
              <EventRows events={monitor.events} />
            </section>
          )}

          <footer className="page-footer">
            <span>
              <Activity size={14} />
              Force Monitor
            </span>
            <span>
              Instrumentação eletrônica · aquisição local ·{" "}
              {demo ? "DEMONSTRAÇÃO" : "USB SERIAL"}
            </span>
          </footer>
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{notice}</span>
          <button
            className="icon-button"
            aria-label="Fechar aviso"
            onClick={() => setNotice("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {help && <ConnectionHelp onClose={() => setHelp(false)} />}
    </div>
  );
}
