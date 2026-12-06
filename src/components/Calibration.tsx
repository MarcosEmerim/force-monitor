import { FlaskConical, TriangleAlert } from "lucide-react";
import {
  CALIBRATION,
  EXPERIMENTS,
  REST_REFERENCE,
} from "../domain/calibration";
import { formatNumber } from "./TimeChart";

export function Calibration() {
  const horizontal = (grams: number) => 55 + (grams / 1000) * 840;
  const vertical = (hz: number) => 225 - (hz / 25) * 200;
  return (
    <div className="calibration-page">
      <div className="section-heading">
        <div>
          <span className="eyebrow">CARACTERIZAÇÃO DO SENSOR</span>
          <h2>Da frequência à força estimada.</h2>
          <p>
            Resultados experimentais e ajuste usado pelo firmware, apresentados
            separadamente.
          </p>
        </div>
        <FlaskConical size={32} />
      </div>
      <div className="notice warning">
        <TriangleAlert size={19} />
        <div>
          <strong>Calibração provisória · baixa repetibilidade</strong>
          <p>
            Especialmente em 100 g e nas cargas altas. Quatro casas decimais na
            frequência representam a saída recebida; não comprovam exatidão,
            resolução física ou precisão de força.
          </p>
        </div>
      </div>
      <div className="calibration-facts">
        <div>
          <span>Faixa nominal</span>
          <strong>
            100–1000 <small>g</small>
          </strong>
          <p>0,981–9,81 N</p>
        </div>
        <div>
          <span>Referência sem carga</span>
          <strong>
            {formatNumber(REST_REFERENCE, 4)} <small>Hz</small>
          </strong>
          <p>Repouso provisório: 0,73–0,77 Hz</p>
        </div>
        <div>
          <span>Baixa sensibilidade</span>
          <strong>
            ≥ 23,6379 <small>Hz</small>
          </strong>
          <p>Pequenas variações de Hz, grandes variações de carga.</p>
        </div>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Resposta experimental</h3>
            <p>Frequência por massa aplicada · pontos brutos, sem suavização</p>
          </div>
          <div className="legend">
            <span>
              <i className="legend-dot blue" />
              1ª rodada
            </span>
            <span>
              <i className="legend-dot lime" />
              2ª rodada
            </span>
          </div>
        </div>
        <div className="calibration-plot">
          <svg
            viewBox="0 0 930 265"
            role="img"
            aria-label="Pontos experimentais das duas rodadas. A frequência tende a se estabilizar nas cargas altas."
          >
            {[0, 5, 10, 15, 20, 25].map((hz) => (
              <g key={hz}>
                <line
                  className="grid-line"
                  x1="55"
                  x2="895"
                  y1={vertical(hz)}
                  y2={vertical(hz)}
                />
                <text
                  className="axis-text"
                  x="43"
                  y={vertical(hz) + 4}
                  textAnchor="end"
                >
                  {hz}
                </text>
              </g>
            ))}
            {[0, 200, 400, 600, 800, 1000].map((grams) => (
              <text
                key={grams}
                className="axis-text"
                x={horizontal(grams)}
                y="251"
                textAnchor="middle"
              >
                {grams} g
              </text>
            ))}
            {EXPERIMENTS.map((point) => (
              <g key={point.grams}>
                <circle
                  cx={horizontal(point.grams)}
                  cy={vertical(point.first)}
                  r="4"
                  fill="#7aafff"
                />
                {point.second !== null && (
                  <circle
                    cx={horizontal(point.grams)}
                    cy={vertical(point.second)}
                    r="4"
                    fill="#b7ef6b"
                  />
                )}
              </g>
            ))}
            <text className="axis-text" x="15" y="15">
              Hz
            </text>
          </svg>
        </div>
      </section>
      <div className="calibration-tables">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Dados experimentais</h3>
              <p>Medições originais · primeira rodada com janela de 5 s</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Massa</th>
                  <th>1ª rodada · Hz</th>
                  <th>2ª rodada · Hz</th>
                </tr>
              </thead>
              <tbody>
                {EXPERIMENTS.map((point) => (
                  <tr key={point.grams}>
                    <td>{point.grams} g</td>
                    <td>{formatNumber(point.first, 4)}</td>
                    <td>
                      {point.second === null
                        ? "Excluído"
                        : formatNumber(point.second, 4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="table-note">
            100 g: a segunda rodada usa 17,7627 Hz, com reteste instável; houve
            uma leitura anterior de 7,4927 Hz. O ponto de 50 g foi excluído do
            ajuste.
          </p>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Ajuste por trechos do firmware</h3>
              <p>Hz → g · interpolação linear entre pontos adjacentes</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Frequência · Hz</th>
                  <th>Massa</th>
                  <th>Origem</th>
                </tr>
              </thead>
              <tbody>
                {CALIBRATION.map((point) => (
                  <tr key={point.grams}>
                    <td>
                      {formatNumber(point.hz, point.grams === 550 ? 5 : 4)}
                    </td>
                    <td>{point.grams} g</td>
                    <td>
                      <span
                        className={`table-tag ${point.grouped ? "grouped" : ""}`}
                      >
                        {point.grouped ? "Agrupado" : "Experimental"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="table-note">
            550 g e 850 g são agrupamentos matemáticos para tornar a curva
            monotônica, não medições realizadas nessas massas. A inversão de
            500/600 g e a proximidade de 800/900 g evidenciam limitações do
            sensor.
          </p>
        </section>
      </div>
      <section className="panel notes-panel">
        <h3>Como interpretar os resultados</h3>
        <div className="notes-grid">
          <p>
            <strong>Limites de leitura.</strong> Abaixo de 17,7627 Hz ou acima
            de 24,4787 Hz, a leitura fica fora da faixa calibrada, exceto o
            intervalo provisório de repouso. O painel respeita os números e o
            status enviados pelo firmware.
          </p>
          <p>
            <strong>Força e massa equivalente.</strong> A conversão de
            referência usa F = m × 9,81 m/s². Para dados reais, o navegador não
            refaz a interpolação nem substitui os valores recebidos.
          </p>
          <p>
            <strong>Zoom de alta força.</strong> O enquadramento 23,6–24,5 Hz
            amplia visualmente as variações. Ele não recupera sensibilidade
            física nem separa cargas que o sensor não distingue de forma
            repetível.
          </p>
          <p>
            <strong>Pressão.</strong> Só pode ser estimada com uma área efetiva
            de contato conhecida e informada por você. A área externa do FSR não
            deve ser presumida como área efetiva.
          </p>
        </div>
      </section>
    </div>
  );
}
