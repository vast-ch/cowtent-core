import { formatNumber } from '../../lib/table-format.mjs';

import type { NumberFormat } from '../../lib/table-format.mjs';

/**
 * A grouped view of a table of posts drawn as graphs (`as: graph`,
 * lib/data-table.mjs): the table it's written as at build time becomes a
 * bar chart a column with Chart.js, the group's values along the bottom
 * (the years), the column's up the side, its unit in the title. The table
 * stays in the page, hidden, for screen readers and for the feed; each
 * chart's canvas says its values in its label too.
 *
 * Chart.js is loaded when a page has a graph, not with the app. The bars
 * are the theme's colour-1, the text the page's.
 */
export async function tableGraph(table: HTMLTableElement) {
  const [
    { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip },
  ] = await Promise.all([import('chart.js')]);

  Chart.register(
    BarController,
    BarElement,
    CategoryScale,
    LinearScale,
    Tooltip,
  );

  const locale = table.dataset.locale;
  const heads = [...table.tHead!.rows[0]!.cells];
  const rows = [...table.tBodies[0]!.rows];
  const groups = rows.map((row) => row.cells[0]!.textContent?.trim() ?? '');
  const style = getComputedStyle(table.parentElement ?? table);
  const bar =
    style.getPropertyValue('--color-colour-1-500').trim() || 'currentColor';
  const text = style.color;
  // The text's colour, faint: the browser mixes it (a theme's colours are
  // oklch, a canvas doesn't read color-mix() itself)
  const probe = document.createElement('span');

  probe.style.color = 'color-mix(in srgb, currentColor 15%, transparent)';
  (table.parentElement ?? document.body).append(probe);

  const grid = getComputedStyle(probe).color;

  probe.remove();

  const container = document.createElement('div');

  container.className = 'table-graph not-prose my-6 grid gap-8';
  table.before(container);
  table.classList.add('sr-only');

  const charts = heads.slice(1).map((head, index) => {
    const column = index + 1;
    const { format: kind, unit, decimals } = head.dataset;
    const format: NumberFormat = {
      format: kind as NumberFormat['format'],
      unit,
      decimals: decimals === undefined ? undefined : Number(decimals),
    };
    const values = rows.map((row) => {
      const value = row.cells[column]?.dataset.value;

      return value === undefined || value === '' ? null : Number(value);
    });
    // A bar's own value, as the table has it: 27.1 km, 6:45:49
    const formatted = (value: number) => formatNumber(value, format, locale);
    // The axis in whole numbers, its unit in the title: hours for times
    const hours = kind === 'duration';
    const tick = (value: number) =>
      kind === 'pace' || kind === 'stars'
        ? formatted(value)
        : formatNumber(hours ? value / 60 : value, { decimals: 0 }, locale);
    const axisUnit = hours ? 'h' : kind === 'pace' ? undefined : unit;
    const name = head.textContent?.trim() ?? '';
    const title = axisUnit ? `${name}, ${axisUnit}` : name;

    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    const frame = document.createElement('div');
    const canvas = document.createElement('canvas');

    figure.className = 'table-graph-chart m-0';
    caption.className = 'mb-1 text-sm font-semibold';
    caption.textContent = title;
    frame.className = 'relative h-64';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute(
      'aria-label',
      `${title}: ${groups
        .map((group, i) =>
          values[i] === null ? undefined : `${group} ${formatted(values[i]!)}`,
        )
        .filter(Boolean)
        .join(', ')}`,
    );
    frame.append(canvas);
    figure.append(caption, frame);
    container.append(figure);

    return new Chart(canvas, {
      type: 'bar',
      data: {
        labels: groups,
        datasets: [
          {
            label: title,
            data: values,
            backgroundColor: bar,
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (item) => formatted(Number(item.raw)),
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: text },
          },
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
    for (const chart of charts) chart.destroy();
    container.remove();
    table.classList.remove('sr-only');
  };
}
