/**
 * Lightweight SVG charts for the dashboard (no chart library).
 * Colors come from the --viz-* custom properties in app.css (validated palette, light and dark).
 * Every chart has a hover tooltip, an accessible name, and a data table behind a disclosure.
 */
import {
    useLayoutEffect,
    useRef,
    useState,
    type MouseEvent,
    type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';

export type Point = { key: string; label: string; value: number };

const nf = (opts: Intl.NumberFormatOptions = {}) =>
    new Intl.NumberFormat('fr-MA', opts);

/** Axis-friendly compact number: 950 · 1 200 · 12,5 k · 1,2 M. */
export function compact(v: number): string {
    const abs = Math.abs(v);
    if (abs >= 1_000_000) {
        return `${nf({ maximumFractionDigits: 1 }).format(v / 1_000_000)} M`;
    }
    if (abs >= 10_000) {
        return `${nf({ maximumFractionDigits: 1 }).format(v / 1000)} k`;
    }

    return nf({ maximumFractionDigits: 0 }).format(v);
}

/** Round axis ticks: 0 and 3–5 clean steps up to at least max. */
function niceTicks(max: number): number[] {
    if (max <= 0) {
        return [0, 1];
    }
    const raw = max / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step =
        [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
    const ticks = [];
    for (let v = 0; v < max + step; v += step) {
        ticks.push(Math.round(v * 100) / 100);
    }

    return ticks;
}

function useWidth<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) {
            return;
        }
        const ro = new ResizeObserver(([entry]) =>
            setWidth(Math.floor(entry.contentRect.width)),
        );
        ro.observe(el);
        setWidth(Math.floor(el.getBoundingClientRect().width));

        return () => ro.disconnect();
    }, []);

    return [ref, width] as const;
}

function Tooltip({
    x,
    y,
    width,
    children,
}: {
    x: number;
    y: number;
    width: number;
    children: ReactNode;
}) {
    const left = Math.min(Math.max(x, 70), Math.max(70, width - 70));

    return (
        <div
            role="presentation"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md"
            style={{ left, top: y - 8 }}
        >
            {children}
        </div>
    );
}

/** Rect path with 4px rounded top corners and a square base on the baseline. */
function columnPath(x: number, y: number, w: number, h: number): string {
    const r = Math.min(4, w / 2, h);

    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

type SeriesChartProps = {
    data: Point[];
    format: (v: number) => string;
    label: string;
    height?: number;
    color?: string;
    /** Value name in the tooltip, e.g. "Recettes". */
    valueName: string;
};

const PAD = { top: 12, right: 8, bottom: 24, left: 44 };

/** Date labels near either edge are anchored inwards so they are never clipped. */
const edgeAnchor = (x: number, width: number) =>
    x > width - 28 ? 'end' : x < PAD.left + 12 ? 'start' : 'middle';

/** Single-series columns (counts per day). */
export function ColumnChart({
    data,
    format,
    label,
    height = 220,
    color = 'var(--viz-1)',
    valueName,
}: SeriesChartProps) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [hover, setHover] = useState<number | null>(null);
    const max = Math.max(0, ...data.map((d) => d.value));
    const ticks = niceTicks(max);
    const top = ticks[ticks.length - 1];
    const plotW = Math.max(0, width - PAD.left - PAD.right);
    const plotH = height - PAD.top - PAD.bottom;
    const band = data.length ? plotW / data.length : 0;
    const barW = Math.max(1, Math.min(24, band - 2));
    const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
    const every = Math.max(
        1,
        Math.ceil(data.length / Math.max(1, Math.floor(plotW / 72))),
    );

    return (
        <div ref={ref} className="relative w-full" dir="ltr">
            {width > 0 && (
                <svg
                    width={width}
                    height={height}
                    role="img"
                    aria-label={label}
                    onMouseLeave={() => setHover(null)}
                >
                    {ticks.map((t) => (
                        <g key={t}>
                            <line
                                x1={PAD.left}
                                x2={width - PAD.right}
                                y1={y(t)}
                                y2={y(t)}
                                stroke={
                                    t === 0
                                        ? 'var(--viz-axis)'
                                        : 'var(--viz-grid)'
                                }
                                strokeWidth={1}
                            />
                            <text
                                x={PAD.left - 8}
                                y={y(t)}
                                dy="0.32em"
                                textAnchor="end"
                                className="fill-muted-foreground text-[11px] tabular-nums"
                            >
                                {compact(t)}
                            </text>
                        </g>
                    ))}
                    {data.map((d, i) => {
                        const x = PAD.left + i * band + (band - barW) / 2;
                        const h = y(0) - y(d.value);

                        return (
                            <g key={d.key}>
                                {d.value > 0 && (
                                    <path
                                        d={columnPath(x, y(d.value), barW, h)}
                                        fill={color}
                                        opacity={
                                            hover === null || hover === i
                                                ? 1
                                                : 0.45
                                        }
                                    />
                                )}
                                {i % every === 0 && (
                                    <text
                                        x={PAD.left + i * band + band / 2}
                                        y={height - 6}
                                        textAnchor={edgeAnchor(
                                            PAD.left + i * band + band / 2,
                                            width,
                                        )}
                                        className="fill-muted-foreground text-[11px]"
                                    >
                                        {d.label}
                                    </text>
                                )}
                                <rect
                                    x={PAD.left + i * band}
                                    y={PAD.top}
                                    width={band}
                                    height={plotH}
                                    fill="transparent"
                                    onMouseEnter={() => setHover(i)}
                                />
                            </g>
                        );
                    })}
                </svg>
            )}
            {hover !== null && data[hover] && (
                <Tooltip
                    x={PAD.left + hover * band + band / 2}
                    y={y(data[hover].value)}
                    width={width}
                >
                    <div className="font-medium">{data[hover].label}</div>
                    <div className="flex items-center gap-1.5">
                        <span
                            className="size-2 rounded-full"
                            style={{ background: color }}
                        />
                        {valueName} :{' '}
                        <span className="font-semibold">
                            {format(data[hover].value)}
                        </span>
                    </div>
                </Tooltip>
            )}
        </div>
    );
}

/** Single-series line with a 10% area wash and a crosshair (amounts over time). */
export function AreaChart({
    data,
    format,
    label,
    height = 220,
    color = 'var(--viz-1)',
    valueName,
}: SeriesChartProps) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [hover, setHover] = useState<number | null>(null);
    const max = Math.max(0, ...data.map((d) => d.value));
    const ticks = niceTicks(max);
    const top = ticks[ticks.length - 1];
    const plotW = Math.max(0, width - PAD.left - PAD.right - 8);
    const plotH = height - PAD.top - PAD.bottom;
    const x = (i: number) =>
        PAD.left +
        4 +
        (data.length > 1 ? (i / (data.length - 1)) * plotW : plotW / 2);
    const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
    const line = data
        .map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.value)}`)
        .join('');
    const area = data.length
        ? `${line}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z`
        : '';
    const every = Math.max(
        1,
        Math.ceil(data.length / Math.max(1, Math.floor(plotW / 72))),
    );
    const last = data.length - 1;

    const onMove = (e: MouseEvent<SVGSVGElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        const rel = (e.clientX - box.left - PAD.left - 4) / Math.max(1, plotW);
        setHover(Math.min(last, Math.max(0, Math.round(rel * last))));
    };

    return (
        <div ref={ref} className="relative w-full" dir="ltr">
            {width > 0 && (
                <svg
                    width={width}
                    height={height}
                    role="img"
                    aria-label={label}
                    onMouseMove={onMove}
                    onMouseLeave={() => setHover(null)}
                >
                    {ticks.map((t) => (
                        <g key={t}>
                            <line
                                x1={PAD.left}
                                x2={width - PAD.right}
                                y1={y(t)}
                                y2={y(t)}
                                stroke={
                                    t === 0
                                        ? 'var(--viz-axis)'
                                        : 'var(--viz-grid)'
                                }
                                strokeWidth={1}
                            />
                            <text
                                x={PAD.left - 8}
                                y={y(t)}
                                dy="0.32em"
                                textAnchor="end"
                                className="fill-muted-foreground text-[11px] tabular-nums"
                            >
                                {compact(t)}
                            </text>
                        </g>
                    ))}
                    {data.map((d, i) =>
                        i % every === 0 ? (
                            <text
                                key={d.key}
                                x={x(i)}
                                y={height - 6}
                                textAnchor={edgeAnchor(x(i), width)}
                                className="fill-muted-foreground text-[11px]"
                            >
                                {d.label}
                            </text>
                        ) : null,
                    )}
                    <path d={area} fill={color} fillOpacity={0.1} />
                    <path
                        d={line}
                        fill="none"
                        stroke={color}
                        strokeWidth={2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                    />
                    {hover !== null && (
                        <g>
                            <line
                                x1={x(hover)}
                                x2={x(hover)}
                                y1={PAD.top}
                                y2={y(0)}
                                stroke="var(--viz-axis)"
                                strokeWidth={1}
                            />
                            <circle
                                cx={x(hover)}
                                cy={y(data[hover].value)}
                                r={5}
                                fill={color}
                                stroke="var(--card)"
                                strokeWidth={2}
                            />
                        </g>
                    )}
                    {hover === null && last >= 0 && (
                        <circle
                            cx={x(last)}
                            cy={y(data[last].value)}
                            r={4}
                            fill={color}
                            stroke="var(--card)"
                            strokeWidth={2}
                        />
                    )}
                </svg>
            )}
            {hover !== null && data[hover] && (
                <Tooltip x={x(hover)} y={y(data[hover].value)} width={width}>
                    <div className="font-medium">{data[hover].label}</div>
                    <div className="flex items-center gap-1.5">
                        <span
                            className="h-0.5 w-3 rounded"
                            style={{ background: color }}
                        />
                        {valueName} :{' '}
                        <span className="font-semibold">
                            {format(data[hover].value)}
                        </span>
                    </div>
                </Tooltip>
            )}
        </div>
    );
}

export type Part = {
    key: string;
    name: string;
    value: number;
    color: string;
    ink: string;
};

/** One whole split into parts: tall 28px segmented bar + legend. */
export function SegmentedBar({
    parts,
    format,
    label,
}: {
    parts: Part[];
    format: (v: number) => string;
    label: string;
}) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [hover, setHover] = useState<string | null>(null);
    const total = parts.reduce((s, p) => s + p.value, 0);
    const visible = parts.filter((p) => p.value > 0);
    const gaps = Math.max(0, visible.length - 1) * 2;
    const pct = (v: number) => (total ? Math.round((100 * v) / total) : 0);
    let offset = 0;

    return (
        <div className="space-y-3">
            <div
                ref={ref}
                className="relative h-7 w-full"
                dir="ltr"
                role="img"
                aria-label={`${label} : ${parts.map((p) => `${p.name} ${format(p.value)} (${pct(p.value)} %)`).join(', ')}`}
            >
                {total === 0 && <div className="h-7 rounded bg-muted" />}
                {width > 0 &&
                    visible.map((p) => {
                        const w = ((width - gaps) * p.value) / total;
                        const left = offset;
                        offset += w + 2;
                        const text = `${pct(p.value)} %`;
                        const fits = w >= text.length * 7 + 12;

                        return (
                            <div
                                key={p.key}
                                className="absolute top-0 flex h-7 items-center rounded px-1.5 text-xs font-semibold transition-opacity"
                                style={{
                                    left,
                                    width: w,
                                    background: p.color,
                                    color: p.ink,
                                    opacity:
                                        hover === null || hover === p.key
                                            ? 1
                                            : 0.45,
                                }}
                                onMouseEnter={() => setHover(p.key)}
                                onMouseLeave={() => setHover(null)}
                                title={`${p.name} : ${format(p.value)} (${pct(p.value)} %)`}
                            >
                                {fits ? text : null}
                            </div>
                        );
                    })}
            </div>
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
                {parts.map((p) => (
                    <li
                        key={p.key}
                        className={cn(
                            'flex items-center gap-2',
                            hover && hover !== p.key && 'opacity-60',
                        )}
                    >
                        <span
                            className="size-2.5 shrink-0 rounded-sm"
                            style={{ background: p.color }}
                        />
                        <span className="min-w-0 flex-1 truncate">
                            {p.name}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                            {format(p.value)}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** Ranked horizontal bars, value at the tip. */
export function BarList({
    items,
    format,
    color = 'var(--viz-1)',
}: {
    items: { key: string; name: string; value: number }[];
    format: (v: number) => string;
    color?: string;
}) {
    const max = Math.max(1, ...items.map((i) => i.value));

    return (
        <ul className="space-y-3">
            {items.map((i) => (
                <li key={i.key} className="group">
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                        <span className="truncate">{i.name}</span>
                        <span className="font-semibold tabular-nums">
                            {format(i.value)}
                        </span>
                    </div>
                    <div
                        className="h-2.5 w-full"
                        dir="ltr"
                        title={`${i.name} : ${format(i.value)}`}
                    >
                        <div
                            className="h-2.5 rounded-e-[4px] transition-opacity group-hover:opacity-80"
                            style={{
                                width: `${(100 * i.value) / max}%`,
                                background: color,
                            }}
                        />
                    </div>
                </li>
            ))}
        </ul>
    );
}

/** Tiny trend line for a stat tile: de-emphasised, last point in the accent. */
export function Sparkline({
    values,
    className,
}: {
    values: number[];
    className?: string;
}) {
    const w = 96;
    const h = 28;
    if (values.length < 2) {
        return null;
    }
    const max = Math.max(1, ...values);
    const x = (i: number) => 2 + (i / (values.length - 1)) * (w - 4);
    const y = (v: number) => h - 3 - (v / max) * (h - 6);
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('');
    const last = values.length - 1;

    return (
        <svg width={w} height={h} className={className} aria-hidden>
            <path
                d={d}
                fill="none"
                stroke="var(--viz-muted)"
                strokeWidth={1.5}
                strokeLinejoin="round"
            />
            <circle
                cx={x(last)}
                cy={y(values[last])}
                r={3}
                fill="var(--viz-1)"
                stroke="var(--card)"
                strokeWidth={1.5}
            />
        </svg>
    );
}

/** Values behind a chart, for screen readers and anyone who prefers a table. */
export function DataTable({
    summary,
    columns,
    rows,
}: {
    summary: string;
    columns: string[];
    rows: (string | number)[][];
}) {
    return (
        <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                {summary}
            </summary>
            <div className="mt-2 max-h-64 overflow-auto rounded-md border">
                <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-muted">
                        <tr>
                            {columns.map((c, i) => (
                                <th
                                    key={c}
                                    className={cn(
                                        'px-2 py-1.5 font-medium',
                                        i ? 'text-end' : 'text-start',
                                    )}
                                >
                                    {c}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {rows.map((r, ri) => (
                            <tr key={ri}>
                                {r.map((cell, ci) => (
                                    <td
                                        key={ci}
                                        className={cn(
                                            'px-2 py-1',
                                            ci ? 'text-end tabular-nums' : '',
                                        )}
                                    >
                                        {cell}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </details>
    );
}
