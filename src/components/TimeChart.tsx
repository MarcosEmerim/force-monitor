import { useEffect, useId, useRef, useState } from "react";
import { autoDomain } from "../domain/session";
import type { RecordPoint } from "../domain/types";

interface Props {
  records: RecordPoint[];
  elapsed: number;
  seconds: number;
  field: "force_n" | "frequency_hz";
  domain?: [number, number];
  color: string;
  unit: string;
  label: string;
}

export const formatNumber = (value: number | null | undefined, digits = 2) =>
  value === null || value === undefined
    ? "—"
    : value.toLocaleString("pt-BR", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });

export function TimeChart({
  records,
  elapsed,
  seconds,
  field,
  domain,
  color,
  unit,
  label,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<RecordPoint | null>(null);
  const id = useId().replaceAll(":", "");
  useEffect(() => {
    const observer = new ResizeObserver((entries) =>
      setWidth(Math.max(280, entries[0].contentRect.width)),
    );
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const height = 260;
  const left = 56;
  const right = width - 18;
  const top = 16;
  const bottom = height - 32;
  const end = Math.max(seconds * 1000, elapsed);
  const start = end - seconds * 1000;
  const visible = records.filter(
    (record) => record.elapsed_ms >= start && record.elapsed_ms <= end,
  );
  const valueOf = (record: RecordPoint) =>
    record.data?.status === "SEM_SINAL" ? null : (record.data?.[field] ?? null);
  const [minimum, maximum] =
    domain ??
    autoDomain(
      visible.map(valueOf),
      field === "force_n" ? 1 : 0.1,
      field === "force_n" ? [0, 9.81] : [0, 25],
    );
  const horizontal = (time: number) =>
    left + ((time - start) / (end - start)) * (right - left);
  const vertical = (value: number) =>
    bottom - ((value - minimum) / (maximum - minimum)) * (bottom - top);
  const segments: { x: number; y: number }[][] = [];
  let segment: { x: number; y: number }[] = [];
  for (const record of visible) {
    const value = valueOf(record);
    if (value === null) {
      if (segment.length) segments.push(segment);
      segment = [];
    } else {
      segment.push({ x: horizontal(record.elapsed_ms), y: vertical(value) });
    }
  }
  if (segment.length) segments.push(segment);
  const outside = visible.filter((record) => {
    const value = valueOf(record);
    return value !== null && (value < minimum || value > maximum);
  }).length;
  const pointCount = visible.filter(
    (record) => valueOf(record) !== null,
  ).length;
  const ticks = width < 500 ? 4 : 7;
  const hovered = hover && visible.includes(hover) ? hover : null;
  const tooltipValue = hovered ? valueOf(hovered) : null;

  return (
    <div
      className="chart-wrap"
      ref={container}
      onPointerLeave={() => setHover(null)}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${label}. Janela de ${seconds} segundos, eixo Y entre ${formatNumber(minimum)} e ${formatNumber(maximum)} ${unit}. ${pointCount} pontos. Lacunas não são interpoladas.`}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const mouse = ((event.clientX - rect.left) / rect.width) * width;
          const time =
            start + ((mouse - left) / (right - left)) * (end - start);
          setHover(
            visible.reduce<RecordPoint | null>(
              (nearest, record) =>
                !nearest ||
                Math.abs(record.elapsed_ms - time) <
                  Math.abs(nearest.elapsed_ms - time)
                  ? record
                  : nearest,
              null,
            ),
          );
        }}
      >
        <defs>
          <clipPath id={`clip-${id}`}>
            <rect x={left} y={top} width={right - left} height={bottom - top} />
          </clipPath>
          <linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.16" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {Array.from({ length: 5 }, (_, index) => {
          const value = minimum + ((maximum - minimum) * index) / 4;
          const position = vertical(value);
          return (
            <g key={index}>
              <line
                x1={left}
                x2={right}
                y1={position}
                y2={position}
                className="grid-line"
              />
              <text
                x={left - 12}
                y={position + 4}
                textAnchor="end"
                className="axis-text"
              >
                {formatNumber(
                  value,
                  field === "frequency_hz" && maximum - minimum < 2 ? 2 : 1,
                )}
              </text>
            </g>
          );
        })}
        {Array.from({ length: ticks }, (_, index) => {
          const time = start + (index / (ticks - 1)) * (end - start);
          return (
            <text
              key={index}
              x={horizontal(time)}
              y={height - 7}
              textAnchor={
                index === 0 ? "start" : index === ticks - 1 ? "end" : "middle"
              }
              className="axis-text"
            >
              {formatNumber(time / 1000, 0)} s
            </text>
          );
        })}
        <g clipPath={`url(#clip-${id})`}>
          {segments.map((points, index) => {
            const path = points
              .map(
                (point, pointIndex) =>
                  `${pointIndex === 0 ? "M" : "L"}${point.x},${point.y}`,
              )
              .join(" ");
            return (
              <g key={index}>
                {field === "force_n" && points.length > 1 && (
                  <path
                    d={`${path} L${points.at(-1)!.x},${bottom} L${points[0].x},${bottom} Z`}
                    fill={`url(#fill-${id})`}
                  />
                )}
                <path
                  d={path}
                  fill="none"
                  stroke={color}
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {points.map((point, pointIndex) => (
                  <circle
                    key={pointIndex}
                    cx={point.x}
                    cy={point.y}
                    r={points.length === 1 ? 3 : 1.8}
                    fill={color}
                  />
                ))}
              </g>
            );
          })}
          {hovered && (
            <line
              x1={horizontal(hovered.elapsed_ms)}
              x2={horizontal(hovered.elapsed_ms)}
              y1={top}
              y2={bottom}
              stroke="#9098a7"
              strokeDasharray="3 5"
            />
          )}
        </g>
      </svg>
      {pointCount === 0 && (
        <div className="chart-empty">
          <span className="empty-wave">∿</span>
          <strong>Aguardando dados</strong>
          <span>Conecte o ESP32 ou experimente a demonstração.</span>
        </div>
      )}
      {hovered && (
        <div className="chart-tooltip">
          {formatNumber(hovered.elapsed_ms / 1000, 1)} s ·{" "}
          {formatNumber(tooltipValue, field === "frequency_hz" ? 4 : 2)}{" "}
          {tooltipValue !== null && unit}
          {hovered.kind === "gap" && " · Lacuna"}
        </div>
      )}
      {outside > 0 && (
        <div className="chart-outside">
          {outside} ponto(s) fora do enquadramento
        </div>
      )}
    </div>
  );
}
