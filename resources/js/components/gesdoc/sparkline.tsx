/** Small inline line chart (no chart library in the MVP). */
export function Sparkline({
    points,
    unit,
    label,
    warnAbove,
}: {
    points: { date: string; value: number | null }[];
    unit?: string;
    label: string;
    warnAbove?: number;
}) {
    const data = points.filter(
        (p): p is { date: string; value: number } =>
            p.value !== null && p.value !== undefined,
    );
    if (data.length === 0) {
        return null;
    }
    const w = 220;
    const h = 56;
    const values = data.map((d) => Number(d.value));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const x = (i: number) =>
        data.length === 1 ? w / 2 : 6 + (i * (w - 12)) / (data.length - 1);
    const y = (v: number) => h - 8 - ((v - min) * (h - 16)) / span;
    const last = data[data.length - 1];
    const alert = warnAbove !== undefined && Number(last.value) > warnAbove;

    return (
        <div className="rounded-lg border p-3">
            <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span
                    className={`font-semibold tabular-nums ${alert ? 'text-red-600' : ''}`}
                >
                    {last.value} {unit}
                </span>
            </div>
            <svg
                viewBox={`0 0 ${w} ${h}`}
                className="mt-1 h-14 w-full text-primary"
                role="img"
                aria-label={label}
            >
                <polyline
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    points={data
                        .map((d, i) => `${x(i)},${y(Number(d.value))}`)
                        .join(' ')}
                />
                {data.map((d, i) => (
                    <circle
                        key={i}
                        cx={x(i)}
                        cy={y(Number(d.value))}
                        r={2.5}
                        fill="currentColor"
                    >
                        <title>{`${d.date} : ${d.value} ${unit ?? ''}`}</title>
                    </circle>
                ))}
            </svg>
            <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
                <span>{data[0].date}</span>
                <span>{last.date}</span>
            </div>
        </div>
    );
}
