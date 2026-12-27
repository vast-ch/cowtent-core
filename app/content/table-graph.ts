import { formatNumber, type NumberFormat } from '../../lib/table-format.mjs';

interface GraphData {
  labels: string[];
  charts: {
    title: string;
    /** What it says to a screen reader: its title and values */
    label: string;
    values: (number | null)[];
    format: NumberFormat;
  }[];
}

/**
 * Draws a table of posts with as: graph, a bar chart a column, from what
 * the build wrote in data-graph (lib/data-table.mjs)
 */
export async function tableGraph(element: HTMLElement) {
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

  const { labels, charts } = JSON.parse(element.dataset.graph!) as GraphData;
  const locale = element.dataset.locale;
  const style = getComputedStyle(element);
  // A chart a theme colour in turn: colour-1, colour-2... colour-7, again
  const colour = (index: number) =>
    style.getPropertyValue(`--color-colour-${(index % 7) + 1}-500`).trim() ||
    'currentColor';
  const text = style.color;
  // The text's colour, faint: the browser mixes it (a theme's colours are
  // oklch, a canvas doesn't read color-mix() itself)
  const probe = document.createElement('span');

  probe.style.color = 'color-mix(in srgb, currentColor 15%, transparent)';
  element.append(probe);

  const grid = getComputedStyle(probe).color;

  probe.remove();

  // The prerendered page has the figures without their bars (a canvas is
  // saved empty): drawn again, in their place, not below them
  element.replaceChildren();

  const drawn = charts.map(({ title, label, values, format }, index) => {
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    const frame = document.createElement('div');
    const canvas = document.createElement('canvas');
    // A bar's own value, as a table has it: 27.1 km, 6:45:49
    const formatted = (value: number) => formatNumber(value, format, locale);
    // The axis in whole numbers, its unit in the title: hours for times
    const tick = (value: number) =>
      format.format === 'pace' || format.format === 'stars'
        ? formatted(value)
        : formatNumber(
            format.format === 'duration' ? value / 60 : value,
            { decimals: 0 },
            locale,
          );

    figure.className = 'm-0';
    caption.className = 'mb-1 text-sm font-semibold';
    caption.textContent = title;
    frame.className = 'relative h-64';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    frame.append(canvas);
    figure.append(caption, frame);
    element.append(figure);

    return new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { data: values, backgroundColor: colour(index), borderRadius: 4 },
        ],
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
  });

  return () => {
    for (const chart of drawn) chart.destroy();
    element.replaceChildren();
  };
}
