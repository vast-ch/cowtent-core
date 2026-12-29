/**
 * The little language of a table template's computed columns
 * (lib/views.mjs):
 *
 *   ascent / (distance * 10)          the gradient, in %
 *   distance + ascent / 100           effort km
 *   duration / distance               the pace, min/km
 *   year(date)
 *   year(today())                     this year, where it's read
 *   count()                           one a row, added up: the rows
 *   files("^route.*\.gpx$")           the post's files whose names match
 *                                     (a detail view's map:)
 *
 * Numbers, "words in quotes", the ids of the other columns, + - * /,
 * parentheses and the functions below. Nothing in it runs as code: it's parsed here. A column
 * without a value, or a division by zero, leaves the result without one
 * (undefined), so the cell is empty.
 */

const FUNCTIONS = {
  // A date's year: year(date)
  year: (date) => (typeof date === 'string' ? Number(date.slice(0, 4)) : date),
  // The day it's worked out, YYYY-MM-DD: in a table's tab: (year(today())),
  // that's the reader's day, in the browser
  today: () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');

    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  },
  // One a row: a column computed count(), with total: sum, counts the
  // rows, a group's in a grouped view (races a year) and the footer's
  count: () => 1,
  min: (...values) => Math.min(...values),
  max: (...values) => Math.max(...values),
  round: (value) => Math.round(value),
  // The post's files whose names match a regular expression (flags like
  // i), with its named groups, in order (lib/route.mjs): where it's worked
  // out for a post (the build, lib/vite-plugin-blog.mjs)
  files(pattern, flags) {
    return this.files?.(pattern, flags) ?? [];
  },
};

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|"([^"]*)"|([A-Za-z_][\w-]*)|(.))/gy;

function tokenize(source) {
  const tokens = [];
  let match;

  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length && (match = TOKEN.exec(source))) {
    const [, number, text, name, symbol] = match;

    if (number !== undefined) tokens.push({ number: Number(number) });
    else if (text !== undefined) tokens.push({ text });
    else if (name !== undefined) tokens.push({ name });
    else if (symbol !== undefined && symbol.trim()) {
      if (!'+-*/(),'.includes(symbol)) {
        throw new Error(`"${symbol}" is not something an expression can have`);
      }
      tokens.push({ symbol });
    }
  }

  return tokens;
}

/**
 * The expression as a tree, or an error that says what's wrong with it.
 * `names` are the ids it may use.
 */
export function parse(source, names = []) {
  const tokens = tokenize(String(source));
  let at = 0;

  const peek = () => tokens[at];
  const take = (symbol) => {
    if (peek()?.symbol !== symbol) {
      throw new Error(`expected "${symbol}" in "${source}"`);
    }
    at++;
  };

  // sum: product (('+' | '-') product)*
  function sum() {
    let node = product();

    while (peek()?.symbol === '+' || peek()?.symbol === '-') {
      node = { op: tokens[at++].symbol, left: node, right: product() };
    }

    return node;
  }

  function product() {
    let node = unary();

    while (peek()?.symbol === '*' || peek()?.symbol === '/') {
      node = { op: tokens[at++].symbol, left: node, right: unary() };
    }

    return node;
  }

  function unary() {
    if (peek()?.symbol === '-') {
      at++;

      return { op: 'neg', value: unary() };
    }

    return primary();
  }

  function primary() {
    const token = tokens[at++];

    if (!token) throw new Error(`"${source}" ends too soon`);
    if (token.number !== undefined) return { number: token.number };
    if (token.text !== undefined) return { text: token.text };
    if (token.symbol === '(') {
      const node = sum();

      take(')');

      return node;
    }
    if (token.name !== undefined) {
      if (peek()?.symbol === '(') {
        if (!(token.name in FUNCTIONS)) {
          throw new Error(
            `there is no function ${token.name}(), only ${Object.keys(FUNCTIONS).join('(), ')}()`,
          );
        }
        at++;
        const args = [];

        if (peek()?.symbol !== ')') {
          args.push(sum());
          while (peek()?.symbol === ',') {
            at++;
            args.push(sum());
          }
        }
        take(')');

        return { call: token.name, args };
      }
      if (!names.includes(token.name)) {
        throw new Error(
          `there is no field ${token.name} for "${source}", only ${names.join(', ')}`,
        );
      }

      return { name: token.name };
    }

    throw new Error(`"${token.symbol}" can't be there in "${source}"`);
  }

  const tree = sum();

  if (at < tokens.length) {
    throw new Error(`"${source}" has more after it should end`);
  }

  return tree;
}

/**
 * The value of a tree from parse(), with `values` the row's (by column
 * id), or undefined when one it needs has none. `context` is where it's
 * worked out: `files(pattern)` the post's files, for files().
 */
export function evaluate(tree, values, context = {}) {
  if (tree.number !== undefined) return tree.number;
  if (tree.text !== undefined) return tree.text;
  if (tree.name !== undefined) return values[tree.name] ?? undefined;
  if (tree.call !== undefined) {
    const args = tree.args.map((arg) => evaluate(arg, values, context));

    if (args.some((arg) => arg === undefined)) return undefined;

    return finite(FUNCTIONS[tree.call].apply(context, args));
  }
  if (tree.op === 'neg') {
    const value = evaluate(tree.value, values, context);

    return value === undefined ? undefined : -value;
  }

  const left = evaluate(tree.left, values, context);
  const right = evaluate(tree.right, values, context);

  if (typeof left !== 'number' || typeof right !== 'number') return undefined;

  switch (tree.op) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '*':
      return left * right;
    default:
      return right === 0 ? undefined : finite(left / right);
  }
}

/** The ids a tree uses, to work them out first */
export function namesOf(tree) {
  if (tree.name !== undefined) return [tree.name];
  if (tree.call !== undefined) return tree.args.flatMap(namesOf);
  if (tree.op === 'neg') return namesOf(tree.value);
  if (tree.op) return [...namesOf(tree.left), ...namesOf(tree.right)];

  return [];
}

function finite(value) {
  return typeof value === 'number' && !Number.isFinite(value)
    ? undefined
    : value;
}

/**
 * The tab a table of posts opens on (`tab:` in a view or block): its name
 * as written (2025, Ultra, all), or worked out when it's an expression,
 * a function call in it (year(today()) is this year's). Thrown: what's
 * wrong with the expression.
 */
export function tabOf(source) {
  const text = String(source);

  if (!text.includes('(')) return text;

  const value = evaluate(parse(text, []), {});

  if (value === undefined) throw new Error(`"${text}" has no value`);

  return String(value);
}
