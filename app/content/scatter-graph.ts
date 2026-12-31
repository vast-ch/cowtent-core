import { formatNumber, type NumberFormat } from '../../lib/table-format.mjs';
import { resolvedScaleColours } from './scale-colour.ts';
import { tickOf } from './table-graph.ts';

interface Axis {
  title: string;
  format: NumberFormat;
  /** The highest first: at the bottom, or on the left (y: -pace) */
  reverse?: boolean;
}

/** A dot: a post, at its x and y, as big as its size, its colour's */
export interface Dot {
  post: string;
  label: string;
  x: number;
  y: number;
  size?: number | null;
  /** Its place on its colour: field's scale, 0 to 1 */
  scale?: number;
  /** Its colour: value's place among groups, -1 without one */
  group?: number;
}

/** A list as: scatter-graph, from the build (scatterOf, lib/views.mjs) */
export interface ScatterData {
  x: Axis;
  y: Axis;
  size?: Axis;
  points: Dot[];
  /** The values of a colour: field without a scale:, a theme colour each */
  groups?: string[];
  /** What it says to a screen reader: its axes and every dot */
  label: string;
}

export interface ScatterOnCanvas {
  /** Only these posts' dots: those its Filter leaves */
  show: (posts: string[]) => void;
  remove: () => void;
}

// A dot's radius in px: the smallest size 4, the biggest 16
const SMALLEST = 4;
const BIGGEST = 16;

/**
 * A scatter graph drawn by Chart.js on `canvas`: a dot a post; coloured
 * on its colour: scale, or a theme colour a group (colour-1, colour-2...,
 * named in the legend, a click there hiding them), else colour-1; its
 * name and values on hover, its post opened on a click (`open`)
 */
export async function scatterGraph(
  canvas: HTMLCanvasElement,
  { x, y, size, points, groups }: ScatterData,
  locale: string,
  open: (post: string) => void,
): Promise<ScatterOnCanvas> {
  const {
    Chart,
    ScatterController,
    PointElement,
    LinearScale,
    Tooltip,
    Legend,
  } = await import('chart.js');

  Chart.register(ScatterController, PointElement, LinearScale, Tooltip, Legend);

  // A canvas takes no CSS: the colours as the browser works them out
  const style = getComputedStyle(canvas);
  const grid = style.color;
  const text = getComputedStyle(canvas.parentElement!).color;
  const theme = (index: number) =>
    style.getPropertyValue(`--color-colour-${(index % 7) + 1}-500`).trim() ||
    text;
  // On a scale, the table's colour at its place, read as the page has it
  const scaled = resolvedScaleColours(
    canvas.parentElement!,
    points.map((point) => point.scale ?? 0),
  );
  const colourOf = new Map(
    points.map((point, index) => [
      point,
      point.scale !== undefined
        ? scaled[index]!
        : theme(Math.max(0, point.group ?? 0)),
    ]),
  );
  const sizes = points
    .map((point) => point.size)
    .filter((one): one is number => typeof one === 'number');
  const [low, high] = [Math.min(...sizes), Math.max(...sizes)];
  const radius = (point: Dot) =>
    typeof point.size === 'number' && high > low
      ? SMALLEST + ((point.size - low) / (high - low)) * (BIGGEST - SMALLEST)
      : 6;
  // A dataset a group, in the legend; one, unnamed, without
  const named = groups ?? [];
  const sets = [...named.map((_, index) => index), -1];
  let shown = points;
  const inSet = (set: number) =>
    shown.filter((point) =>
      groups ? (point.group ?? -1) === set : set === -1,
    );
  const dataOf = () => ({
    datasets: sets.map((set) => {
      const dots = inSet(set);

      return {
        label: named[set] ?? '',
        data: dots.map((point) => ({ x: point.x, y: point.y })),
        pointRadius: dots.map(radius),
        pointHoverRadius: dots.map((point) => radius(point) + 2),
        pointBackgroundColor: dots.map((point) => colourOf.get(point)!),
        backgroundColor: set === -1 ? theme(0) : theme(set),
        pointBorderColor: text,
        pointBorderWidth: 1,
      };
    }),
  });
  const dotOf = (set: number, index: number) => inSet(sets[set]!)[index]!;
  const value = (axis: Axis, n: number) => formatNumber(n, axis.format, locale);
  const scale = (axis: Axis) => ({
    reverse: axis.reverse ?? false,
    title: { display: true, text: axis.title, color: text },
    grid: { color: grid },
    border: { display: false },
    ticks: {
      color: text,
      maxTicksLimit: 6,
      callback: (n: string | number) => tickOf(axis.format, locale)(Number(n)),
    },
  });

  const chart = new Chart(canvas, {
    type: 'scatter',
    data: dataOf(),
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      onClick: (_event, [hit]) => {
        if (hit) open(dotOf(hit.datasetIndex, hit.index).post);
      },
      onHover: (event, [hit]) => {
        (event.native?.target as HTMLElement | undefined)?.style.setProperty(
          'cursor',
          hit ? 'pointer' : '',
        );
      },
      plugins: {
        legend: {
          display: groups !== undefined,
          position: 'bottom',
          labels: {
            color: text,
            usePointStyle: true,
            filter: (item) => item.text !== '',
          },
        },
        tooltip: {
          callbacks: {
            title: ([item]) => dotOf(item!.datasetIndex, item!.dataIndex).label,
            label: (item) => {
              const point = dotOf(item.datasetIndex, item.dataIndex);

              return [
                `${x.title}: ${value(x, point.x)}`,
                `${y.title}: ${value(y, point.y)}`,
                ...(size && typeof point.size === 'number'
                  ? [`${size.title}: ${value(size, point.size)}`]
                  : []),
              ];
            },
          },
        },
      },
      scales: { x: scale(x), y: scale(y) },
    },
  });

  return {
    show: (posts) => {
      const wanted = new Set(posts);

      shown = points.filter((point) => wanted.has(point.post));
      chart.data = dataOf();
      chart.update('none');
    },
    remove: () => chart.destroy(),
  };
}
