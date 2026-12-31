import { formatNumber, type NumberFormat } from '../../lib/table-format.mjs';

export interface GraphData {
  labels: string[];
  charts: Chart[];
}

export interface Chart {
  title: string;
  /** What it says to a screen reader: its title and values */
  label: string;
  values: (number | null)[];
  format: NumberFormat;
}

/**
 * An axis's numbers in their format, whole (100 km); times in hours, the
 * axis's title saying so (Time [h])
 */
export const tickOf =
  (format: NumberFormat, locale: string) => (value: number) =>
    format.format === 'pace' || format.format === 'stars'
      ? formatNumber(value, format, locale)
      : format.format === 'duration'
        ? formatNumber(value / 60, {}, locale)
        : formatNumber(value, { pattern: format.pattern }, locale);

/**
 * One chart of a table of posts with as: bar-graph (lib/views.mjs), a bar a
 * label, drawn by Chart.js on `canvas` (app/components/view-block.gts):
 * the `index`th theme colour, its grid the canvas's own colour, its
 * words its frame's
 */
export async function barChart(
  canvas: HTMLCanvasElement,
  labels: string[],
  { values, format }: Chart,
  index: number,
  locale: string,
) {
  const {
    Chart,
    BarController,
    BarElement,
    CategoryScale,
    LinearScale,
    Tooltip,
  } = await import('chart.js');

  Chart.register(
    BarController,
    BarElement,
    CategoryScale,
    LinearScale,
    Tooltip,
  );

  // A canvas takes no CSS: the colours as the browser works them out
  const style = getComputedStyle(canvas);
  const grid = style.color;
  const text = getComputedStyle(canvas.parentElement!).color;
  // A chart a theme colour in turn: colour-1, colour-2... colour-7, again
  const colour =
    style.getPropertyValue(`--color-colour-${(index % 7) + 1}-500`).trim() ||
    text;
  // A bar's own value, as a table has it: 27.1 km, 6:45:49
  const formatted = (value: number) => formatNumber(value, format, locale);
  const tick = tickOf(format, locale);

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ data: values, backgroundColor: colour, borderRadius: 4 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: (item) => formatted(Number(item.raw)) },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: text } },
        y: {
          beginAtZero: true,
          grid: { color: grid },
          border: { display: false },
          ticks: {
            color: text,
            maxTicksLimit: 5,
            callback: (value) => tick(Number(value)),
          },
        },
      },
    },
  });

  return () => chart.destroy();
}
