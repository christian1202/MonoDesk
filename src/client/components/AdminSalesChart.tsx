import type { SalesDay } from "../../shared/dto";
import { formatCentavos, pluralise } from "../lib/format";

const COUNT = new Intl.NumberFormat("en-PH");
const DAY_FORMAT = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  timeZone: "Asia/Manila",
});

const CHART_WIDTH = 720;
const CHART_HEIGHT = 220;
const CHART_TOP = 12;
const CHART_BOTTOM = 8;
const BASELINE = CHART_HEIGHT - CHART_BOTTOM;
const CHART_INNER_HEIGHT = BASELINE - CHART_TOP;

function parseDay(date: string): Date {
  return new Date(date + "T00:00:00+08:00");
}

function formatShortDay(date: string): string {
  const parsed = parseDay(date);
  return Number.isNaN(parsed.getTime()) ? date : DAY_FORMAT.format(parsed);
}

function buildPath(points: { x: number; y: number }[]): string {
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)},${point.y.toFixed(2)}`)
    .join(" ");
}

/**
 * Inline SVG sales chart for the admin overview. Revenue is drawn as bars and
 * order count as a soft ink line; the exact numbers stay available in the
 * details table below so the chart is never the only way to read the data.
 */
export function AdminSalesChart({ series }: { series: SalesDay[] }) {
  if (series.length === 0) {
    return (
      <div className="rounded-surface border border-dashed border-line-strong bg-paper-deep/60 px-5 py-10 text-center text-sm text-muted">
        No sales data is available for the last 14 days yet.
      </div>
    );
  }

  const totalRevenue = series.reduce((sum, day) => sum + day.revenueCentavos, 0);
  const totalOrders = series.reduce((sum, day) => sum + day.orderCount, 0);
  const maxRevenue = Math.max(...series.map((day) => day.revenueCentavos), 0);
  const maxOrders = Math.max(...series.map((day) => day.orderCount), 0);
  const peak = series.reduce<SalesDay | null>(
    (best, day) => (day.revenueCentavos > (best?.revenueCentavos ?? -1) ? day : best),
    null,
  );
  const peakRevenue = peak?.revenueCentavos ?? 0;
  const averageRevenue = Math.round(totalRevenue / series.length);
  const slot = CHART_WIDTH / series.length;
  const barWidth = Math.max(slot * 0.56, 4);
  const points = series.map((day, index) => {
    const x = (index + 0.5) * slot;
    const ratio = maxOrders > 0 ? day.orderCount / maxOrders : 0;
    return { x, y: BASELINE - ratio * CHART_INNER_HEIGHT };
  });
  const linePath = buildPath(points);
  const firstX = points[0]?.x ?? 0;
  const lastX = points[points.length - 1]?.x ?? CHART_WIDTH;
  const areaPath = `${linePath} L${lastX.toFixed(2)},${BASELINE} L${firstX.toFixed(2)},${BASELINE} Z`;
  const xLabelIndices = Array.from(
    new Set([0, Math.round((series.length - 1) / 3), Math.round(((series.length - 1) * 2) / 3), series.length - 1]),
  );

  const ariaLabel =
    `Daily sales for the last ${series.length} days: ${formatCentavos(totalRevenue)} in ${pluralise(totalOrders, "order")}. ` +
    (peakRevenue > 0 && peak
      ? `Peak day ${formatShortDay(peak.date)} at ${formatCentavos(peak.revenueCentavos)}.`
      : "No revenue was booked in this period.");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">14-day revenue</p>
          <p className="mt-1 font-display text-2xl tabular-nums sm:text-3xl">{formatCentavos(totalRevenue)}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {pluralise(totalOrders, "booked order")} · {formatCentavos(averageRevenue)} average per day
            {peakRevenue > 0 && peak ? ` · best day ${formatShortDay(peak.date)}` : ""}
          </p>
        </div>
        <ul className="flex items-center gap-4 text-xs text-muted" aria-hidden="true">
          <li className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-[2px] bg-accent" />
            Revenue
          </li>
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 rounded-pill bg-ink" />
            Orders
          </li>
        </ul>
      </div>

      <div>
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          className="block h-52 w-full sm:h-64"
          role="img"
          aria-label={ariaLabel}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = BASELINE - ratio * CHART_INNER_HEIGHT;
            return (
              <line
                key={ratio}
                x1={0}
                x2={CHART_WIDTH}
                y1={y}
                y2={y}
                stroke={ratio === 0 ? "var(--color-line-strong)" : "var(--color-line)"}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}

          <path d={areaPath} fill="var(--color-ink)" fillOpacity={0.05} />
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={maxOrders > 0 ? 0.7 : 0}
            vectorEffect="non-scaling-stroke"
          />

          {series.map((day, index) => {
            const height = maxRevenue > 0 ? (day.revenueCentavos / maxRevenue) * CHART_INNER_HEIGHT : 0;
            const x = index * slot + (slot - barWidth) / 2;
            const y = BASELINE - height;
            const isPeak = maxRevenue > 0 && day.revenueCentavos === maxRevenue;
            return (
              <rect
                key={day.date}
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(height, 0)}
                rx={2.5}
                fill={isPeak ? "var(--color-ink)" : "var(--color-accent)"}
                fillOpacity={day.revenueCentavos === 0 ? 0 : isPeak ? 0.92 : 0.55}
              >
                <title>
                  {`${formatShortDay(day.date)}: ${formatCentavos(day.revenueCentavos)} · ${pluralise(day.orderCount, "order")}`}
                </title>
              </rect>
            );
          })}
        </svg>

        <div
          className="mt-2 flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-muted"
          aria-hidden="true"
        >
          {xLabelIndices.map((index) => (
            <span key={series[index]?.date ?? index}>{formatShortDay(series[index]?.date ?? "")}</span>
          ))}
        </div>
      </div>

      <details className="group border-t border-line pt-3">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-ink-soft transition-colors hover:text-ink sm:min-h-0 [&::-webkit-details-marker]:hidden">
          View daily data
          <span aria-hidden="true" className="transition-transform group-open:rotate-180">
            <svg
              viewBox="0 0 12 8"
              className="size-2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M1 1.5 6 6.5l5-5" />
            </svg>
          </span>
        </summary>
        <div className="mt-3 overflow-x-auto rounded-surface border border-line">
          <table className="w-full min-w-[340px] border-collapse text-left text-sm">
            <caption className="sr-only">Daily sales for the last {series.length} days</caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="border-b border-line bg-paper-deep px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.16em] text-muted"
                >
                  Date
                </th>
                <th
                  scope="col"
                  className="border-b border-line bg-paper-deep px-4 py-2.5 text-right text-[10px] font-medium uppercase tracking-[0.16em] text-muted"
                >
                  Orders
                </th>
                <th
                  scope="col"
                  className="border-b border-line bg-paper-deep px-4 py-2.5 text-right text-[10px] font-medium uppercase tracking-[0.16em] text-muted"
                >
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody>
              {series.map((day, index) => (
                <tr key={day.date} className="transition-colors hover:bg-paper-deep/50">
                  <td
                    className={`border-b border-line px-4 py-2.5 text-ink-soft ${index === series.length - 1 ? "border-b-0" : ""}`}
                  >
                    <time dateTime={day.date}>{formatShortDay(day.date)}</time>
                  </td>
                  <td
                    className={`border-b border-line px-4 py-2.5 text-right tabular-nums text-ink-soft ${index === series.length - 1 ? "border-b-0" : ""}`}
                  >
                    {COUNT.format(day.orderCount)}
                  </td>
                  <td
                    className={`border-b border-line px-4 py-2.5 text-right tabular-nums text-ink-soft ${index === series.length - 1 ? "border-b-0" : ""}`}
                  >
                    {formatCentavos(day.revenueCentavos)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
