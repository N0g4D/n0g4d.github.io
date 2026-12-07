/*
 * powerfx.js: a small interpreter for a subset of Power Fx, the formula
 * language of Power Apps. Written for the Studio mode of alessiomalerba.it.
 * No dependencies; runs in the browser and in Node (for the tests).
 *
 * Supported: numbers, text, true/false, Blank(), [tables] and {records};
 * the operators + - * / ^ & = <> < > <= >= in exactin And Or Not && || !
 * with Power Fx precedence; ; to chain behaviour formulas; member access
 * (Control.Property, Record.Field, SortOrder.Descending); and the
 * functions in FUNCTIONS below. Errors read like the ones in Power Apps.
 */
(function (global) {
  'use strict';

  class FxError extends Error {
    constructor(message, at) {
      super(message);
      this.name = 'FxError';
      this.at = at;
    }
  }

  // Values that are not plain data.
  class ControlRef { constructor(name) { this.name = name; } }
  class ScreenRef { constructor(name) { this.name = name; } }
  class EnumType { constructor(name) { this.name = name; } }
  class EnumValue { constructor(type, name) { this.type = type; this.name = name; } }
  class Connector { constructor(name, methods) { this.name = name; this.methods = methods; } }

  const ENUMS = {
    SortOrder: ['Ascending', 'Descending'],
    NotificationType: ['Information', 'Success', 'Warning', 'Error'],
  };

  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
    && !(v instanceof Date) && Object.getPrototypeOf(v) === Object.prototype;

  /* ── Lexer ─────────────────────────────────────────────────────────── */

  function lex(src) {
    const tokens = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i += 1; continue; }
      const at = i;

      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        let j = i;
        while (/[0-9]/.test(src[j] || '')) j += 1;
        if (src[j] === '.' && /[0-9]/.test(src[j + 1] || '')) {
          j += 1;
          while (/[0-9]/.test(src[j] || '')) j += 1;
        }
        tokens.push({ type: 'num', value: Number(src.slice(i, j)), at });
        i = j;
        continue;
      }

      if (c === '"') {
        let j = i + 1;
        let text = '';
        for (;;) {
          if (j >= src.length) throw new FxError('This text is missing its closing quote (").', at);
          if (src[j] === '"') {
            if (src[j + 1] === '"') { text += '"'; j += 2; continue; }
            j += 1;
            break;
          }
          text += src[j];
          j += 1;
        }
        tokens.push({ type: 'str', value: text, at });
        i = j;
        continue;
      }

      if (/[A-Za-z_]/.test(c)) {
        let j = i + 1;
        while (/[A-Za-z0-9_]/.test(src[j] || '')) j += 1;
        tokens.push({ type: 'id', value: src.slice(i, j), at });
        i = j;
        continue;
      }

      if (c === "'") {
        const j = src.indexOf("'", i + 1);
        if (j < 0) throw new FxError("This name is missing its closing quote (').", at);
        tokens.push({ type: 'id', value: src.slice(i + 1, j), at });
        i = j + 1;
        continue;
      }

      const two = src.slice(i, i + 2);
      if (['<>', '<=', '>=', '&&', '||'].includes(two)) {
        tokens.push({ type: 'op', value: two, at });
        i += 2;
        continue;
      }
      if ('+-*/^&=<>!(),.;[]{}:'.includes(c)) {
        tokens.push({ type: 'op', value: c, at });
        i += 1;
        continue;
      }
      throw new FxError(`Unexpected character '${c}'.`, at);
    }
    tokens.push({ type: 'eof', value: null, at: src.length });
    return tokens;
  }

  const describeToken = (t) => (t.type === 'str' ? `"${t.value}"` : String(t.value));

  /* ── Parser ────────────────────────────────────────────────────────── */

  // Precedence, loosest first: ; then Or/|| then And/&& then comparisons and
  // in/exactin, then &, then + -, then * /, then ^, then unary - ! Not, then
  // member access and calls.
  function parse(source) {
    const src = String(source).replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
    const tokens = lex(src);
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];
    const isOp = (v) => peek().type === 'op' && peek().value === v;
    const isWord = (w) => peek().type === 'id' && peek().value.toLowerCase() === w;

    function expect(v, what) {
      if (isOp(v)) return next();
      const t = peek();
      throw new FxError(t.type === 'eof'
        ? `The formula ends too early: ${what} is missing.`
        : `Expected ${what} here, not '${describeToken(t)}'.`, t.at);
    }

    function chain() {
      const items = [expr()];
      while (isOp(';')) {
        next();
        if (peek().type === 'eof' || isOp(')')) break;
        items.push(expr());
      }
      return items.length === 1 ? items[0] : { t: 'chain', items, at: items[0].at };
    }

    const expr = () => or();

    function or() {
      let left = and();
      while (isOp('||') || isWord('or')) {
        const op = next();
        left = { t: 'or', l: left, r: and(), at: op.at };
      }
      return left;
    }

    function and() {
      let left = cmp();
      while (isOp('&&') || isWord('and')) {
        const op = next();
        left = { t: 'and', l: left, r: cmp(), at: op.at };
      }
      return left;
    }

    function cmp() {
      let left = concat();
      for (;;) {
        if (peek().type === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(peek().value)) {
          const op = next();
          left = { t: 'bin', op: op.value, l: left, r: concat(), at: op.at };
        } else if (isWord('in') || isWord('exactin')) {
          const op = next();
          left = { t: 'bin', op: op.value.toLowerCase(), l: left, r: concat(), at: op.at };
        } else {
          return left;
        }
      }
    }

    function binaryLevel(ops, nextLevel) {
      return function level() {
        let left = nextLevel();
        while (peek().type === 'op' && ops.includes(peek().value)) {
          const op = next();
          left = { t: 'bin', op: op.value, l: left, r: nextLevel(), at: op.at };
        }
        return left;
      };
    }

    function unary() {
      if (isOp('-')) { const op = next(); return { t: 'neg', arg: unary(), at: op.at }; }
      if (isOp('!') || isWord('not')) { const op = next(); return { t: 'not', arg: unary(), at: op.at }; }
      return postfix();
    }

    const pow = binaryLevel(['^'], unary);
    const mul = binaryLevel(['*', '/'], pow);
    const add = binaryLevel(['+', '-'], mul);
    const concat = binaryLevel(['&'], add);

    function list(close, item) {
      const items = [];
      if (!isOp(close)) {
        do { items.push(item()); } while (isOp(',') && next());
      }
      expect(close, close === ')' ? 'a closing parenthesis' : `a closing '${close}'`);
      return items;
    }

    function postfix() {
      let node = primary();
      for (;;) {
        if (isOp('.')) {
          next();
          const t = next();
          if (t.type !== 'id') {
            throw new FxError(t.type === 'eof'
              ? 'The formula ends after a dot: a name is missing.'
              : `Expected a name after the dot, not '${describeToken(t)}'.`, t.at);
          }
          node = { t: 'member', obj: node, name: t.value, at: t.at };
        } else if (isOp('(') && (node.t === 'name' || node.t === 'member')) {
          next();
          node = { t: 'call', callee: node, args: list(')', chain), at: node.at };
        } else {
          return node;
        }
      }
    }

    function primary() {
      const t = next();
      if (t.type === 'num') return { t: 'lit', v: t.value, at: t.at };
      if (t.type === 'str') return { t: 'lit', v: t.value, at: t.at };
      if (t.type === 'id') {
        const low = t.value.toLowerCase();
        if (low === 'true' || low === 'false') return { t: 'lit', v: low === 'true', at: t.at };
        return { t: 'name', name: t.value, at: t.at };
      }
      if (t.type === 'op' && t.value === '(') {
        const inner = chain();
        expect(')', 'a closing parenthesis');
        return inner;
      }
      if (t.type === 'op' && t.value === '[') return { t: 'table', items: list(']', expr), at: t.at };
      if (t.type === 'op' && t.value === '{') {
        const fields = list('}', () => {
          const key = next();
          if (key.type !== 'id') throw new FxError(`Expected a column name in the record, not '${describeToken(key)}'.`, key.at);
          expect(':', 'a colon after the column name');
          return [key.value, expr()];
        });
        return { t: 'record', fields, at: t.at };
      }
      if (t.type === 'eof') throw new FxError('The formula is empty or ends too early.', t.at);
      throw new FxError(`Unexpected '${describeToken(t)}'.`, t.at);
    }

    const ast = chain();
    if (peek().type !== 'eof') {
      const t = peek();
      throw new FxError(`Unexpected '${describeToken(t)}' after the end of the formula.`, t.at);
    }
    return ast;
  }

  /* ── Values ────────────────────────────────────────────────────────── */

  function typeName(v) {
    if (v === null || v === undefined) return 'Blank';
    if (typeof v === 'string') return 'Text';
    if (typeof v === 'number') return 'Number';
    if (typeof v === 'boolean') return 'Boolean';
    if (v instanceof Date) return 'DateTime';
    if (Array.isArray(v)) return 'Table';
    if (v instanceof ControlRef) return 'Control';
    if (v instanceof ScreenRef) return 'Screen';
    if (v instanceof EnumValue) return v.type;
    if (isRecord(v)) return 'Record';
    return 'value';
  }

  const aValue = (v) => {
    const type = typeName(v);
    if (type === 'Text') return `the text "${v.length > 24 ? `${v.slice(0, 24)}…` : v}"`;
    if (type === 'Number' || type === 'Boolean') return `${type === 'Number' ? 'the number' : ''} ${formatNumberOrBool(v)}`.trim();
    if (type === 'Blank') return 'Blank';
    return /^[AEIOU]/.test(type) ? `an ${type}` : `a ${type}`;
  };

  const formatNumberOrBool = (v) => (typeof v === 'boolean' ? String(v) : formatNumber(v));

  function formatNumber(n) {
    if (Number.isInteger(n)) return String(n);
    return String(Math.round(n * 1e10) / 1e10);
  }

  const pad = (n, size = 2) => String(n).padStart(size, '0');

  function formatDate(d, format) {
    if (!format) return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return format
      .replace(/dddd/g, '\u0001')
      .replace(/yyyy/g, String(d.getFullYear()))
      .replace(/hh/g, pad(d.getHours()))
      .replace(/(:)mm|mm(?=:)/g, (m, colon) => (colon ? `:${pad(d.getMinutes())}` : pad(d.getMinutes())))
      .replace(/mm/g, pad(d.getMonth() + 1))
      .replace(/ss/g, pad(d.getSeconds()))
      .replace(/dd/g, pad(d.getDate()))
      .replace(/\u0001/g, days[d.getDay()]);
  }

  function toNumber(v, at) {
    if (typeof v === 'number') return v;
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
    throw new FxError(`Expected a Number value, but this is ${aValue(v)}.`, at);
  }

  function toText(v, at) {
    if (typeof v === 'string') return v;
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return formatNumber(v);
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (v instanceof Date) return formatDate(v);
    if (v instanceof EnumValue) return v.name;
    throw new FxError(`Expected a Text value, but this is ${aValue(v)}.`, at);
  }

  function toBool(v, at) {
    if (typeof v === 'boolean') return v;
    if (v === null || v === undefined || v === '') return false;
    if (typeof v === 'number') return v !== 0;
    if (typeof v === 'string' && /^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
    throw new FxError(`Expected a Boolean value (true or false), but this is ${aValue(v)}.`, at);
  }

  function toTable(v, at) {
    if (Array.isArray(v)) return v;
    throw new FxError(`Expected a table, but this is ${aValue(v)}.`, at);
  }

  const isBlank = (v) => v === null || v === undefined || v === '';

  function equal(a, b) {
    if (isBlank(a) && isBlank(b)) return true;
    if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
    if (a instanceof EnumValue && b instanceof EnumValue) return a.type === b.type && a.name === b.name;
    if (typeof a === 'number' && typeof b === 'string' && b.trim() !== '' && !Number.isNaN(Number(b))) return a === Number(b);
    if (typeof b === 'number' && typeof a === 'string' && a.trim() !== '' && !Number.isNaN(Number(a))) return b === Number(a);
    return a === b;
  }

  function compareForSort(a, b) {
    if (isBlank(a) && isBlank(b)) return 0;
    if (isBlank(a)) return -1;
    if (isBlank(b)) return 1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (a instanceof Date && b instanceof Date) return a - b;
    if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
    return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true });
  }

  function firstColumn(row) {
    if (!isRecord(row)) return row;
    const keys = Object.keys(row);
    return keys.length ? row[keys[0]] : null;
  }

  // Edit distance, for "did you mean" hints.
  function distance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
    for (let i = 1; i <= a.length; i += 1) {
      for (let j = 1; j <= b.length; j += 1) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return d[a.length][b.length];
  }

  function suggest(name, candidates) {
    const low = name.toLowerCase();
    const exact = candidates.find((c) => c.toLowerCase() === low);
    if (exact) return exact;
    let best = null;
    let bestScore = 3;
    candidates.forEach((c) => {
      const score = distance(low, c.toLowerCase());
      if (score < bestScore) { best = c; bestScore = score; }
    });
    return best;
  }

  /* ── Functions ─────────────────────────────────────────────────────── */

  const FUNCTIONS = {};

  // lazy: receives the argument nodes and evaluates them itself.
  // behavior: only allowed in behaviour properties such as OnSelect.
  function define(name, min, max, fn, options = {}) {
    FUNCTIONS[name] = { name, min, max, fn, ...options };
  }

  const columnName = (node, ctx) => {
    if (node.t === 'name') return node.name;
    return toText(ctx.ev(node), node.at);
  };

  function sortOrder(v, at) {
    if (v instanceof EnumValue && v.type === 'SortOrder') return v.name;
    if (typeof v === 'string' && /^(ascending|descending)$/i.test(v)) return v[0].toUpperCase() + v.slice(1).toLowerCase();
    throw new FxError('The sort order must be SortOrder.Ascending or SortOrder.Descending.', at);
  }

  // Logic
  define('If', 2, undefined, (args, ctx) => {
    for (let i = 0; i + 1 < args.length; i += 2) {
      if (toBool(ctx.ev(args[i]), args[i].at)) return ctx.ev(args[i + 1]);
    }
    return args.length % 2 ? ctx.ev(args[args.length - 1]) : null;
  }, { lazy: true });
  define('Switch', 3, undefined, (args, ctx) => {
    const value = ctx.ev(args[0]);
    for (let i = 1; i + 1 < args.length; i += 2) {
      if (equal(value, ctx.ev(args[i]))) return ctx.ev(args[i + 1]);
    }
    return args.length % 2 === 0 ? ctx.ev(args[args.length - 1]) : null;
  }, { lazy: true });
  define('And', 1, undefined, (args, ctx) => args.every((a) => toBool(ctx.ev(a), a.at)), { lazy: true });
  define('Or', 1, undefined, (args, ctx) => args.some((a) => toBool(ctx.ev(a), a.at)), { lazy: true });
  define('Not', 1, 1, ([v], ctx) => !toBool(v, ctx.at));
  define('IsBlank', 1, 1, ([v]) => isBlank(v));
  define('IsEmpty', 1, 1, ([v], ctx) => toTable(v, ctx.at).length === 0);
  define('Blank', 0, 0, () => null);
  define('Coalesce', 1, undefined, (args, ctx) => {
    for (const a of args) {
      const v = ctx.ev(a);
      if (!isBlank(v)) return v;
    }
    return null;
  }, { lazy: true });

  // Text
  define('Upper', 1, 1, ([v], ctx) => toText(v, ctx.at).toUpperCase());
  define('Lower', 1, 1, ([v], ctx) => toText(v, ctx.at).toLowerCase());
  define('Proper', 1, 1, ([v], ctx) => toText(v, ctx.at).toLowerCase().replace(/(^|[^\p{L}\p{N}'])(\p{L})/gu, (m, before, letter) => before + letter.toUpperCase()));
  define('Len', 1, 1, ([v], ctx) => toText(v, ctx.at).length);
  define('Left', 2, 2, ([v, n], ctx) => toText(v, ctx.at).slice(0, Math.max(0, toNumber(n, ctx.at))));
  define('Right', 2, 2, ([v, n], ctx) => {
    const text = toText(v, ctx.at);
    const count = Math.max(0, toNumber(n, ctx.at));
    return count ? text.slice(-count) : '';
  });
  define('Mid', 2, 3, ([v, start, count], ctx) => {
    const text = toText(v, ctx.at);
    const from = toNumber(start, ctx.at);
    if (from < 1) throw new FxError('Mid starts counting at 1.', ctx.at);
    return count === undefined ? text.slice(from - 1) : text.substr(from - 1, Math.max(0, toNumber(count, ctx.at)));
  });
  define('Trim', 1, 1, ([v], ctx) => toText(v, ctx.at).trim().replace(/ {2,}/g, ' '));
  define('Substitute', 3, 3, ([v, oldText, newText], ctx) => {
    const text = toText(v, ctx.at);
    const find = toText(oldText, ctx.at);
    return find ? text.split(find).join(toText(newText, ctx.at)) : text;
  });
  define('Concatenate', 1, undefined, (values, ctx) => values.map((v) => toText(v, ctx.at)).join(''));
  define('StartsWith', 2, 2, ([v, start], ctx) => toText(v, ctx.at).toLowerCase().startsWith(toText(start, ctx.at).toLowerCase()));
  define('EndsWith', 2, 2, ([v, end], ctx) => toText(v, ctx.at).toLowerCase().endsWith(toText(end, ctx.at).toLowerCase()));
  define('Find', 2, 3, ([find, within, start], ctx) => {
    const index = toText(within, ctx.at).indexOf(toText(find, ctx.at), start === undefined ? 0 : toNumber(start, ctx.at) - 1);
    return index < 0 ? null : index + 1;
  });
  define('Text', 1, 2, ([v, format], ctx) => {
    if (format === undefined) return toText(v, ctx.at);
    const f = toText(format, ctx.at);
    if (v instanceof Date) return formatDate(v, f);
    const n = toNumber(v, ctx.at);
    const decimals = (f.split('.')[1] || '').replace(/[^0#]/g, '').length;
    const fixed = n.toFixed(decimals);
    return f.includes(',') ? Number(fixed).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : fixed;
  });
  define('Value', 1, 1, ([v], ctx) => {
    const text = toText(v, ctx.at).trim();
    if (text === '' || Number.isNaN(Number(text))) throw new FxError(`Value can't read a number from "${text}".`, ctx.at);
    return Number(text);
  });

  // Math
  define('Abs', 1, 1, ([v], ctx) => Math.abs(toNumber(v, ctx.at)));
  define('Round', 2, 2, ([v, d], ctx) => {
    const f = 10 ** toNumber(d, ctx.at);
    const n = toNumber(v, ctx.at);
    return Math.sign(n) * Math.round(Math.abs(n) * f) / f;
  });
  define('RoundUp', 2, 2, ([v, d], ctx) => { const f = 10 ** toNumber(d, ctx.at); const n = toNumber(v, ctx.at); return Math.sign(n) * Math.ceil(Math.abs(n) * f) / f; });
  define('RoundDown', 2, 2, ([v, d], ctx) => { const f = 10 ** toNumber(d, ctx.at); const n = toNumber(v, ctx.at); return Math.sign(n) * Math.floor(Math.abs(n) * f) / f; });
  define('Mod', 2, 2, ([a, b], ctx) => {
    const d = toNumber(b, ctx.at);
    if (d === 0) throw new FxError('Mod can\'t divide by zero.', ctx.at);
    const n = toNumber(a, ctx.at);
    return n - d * Math.floor(n / d);
  });
  define('Sqrt', 1, 1, ([v], ctx) => {
    const n = toNumber(v, ctx.at);
    if (n < 0) throw new FxError('Sqrt needs a number of zero or more.', ctx.at);
    return Math.sqrt(n);
  });
  define('Power', 2, 2, ([a, b], ctx) => toNumber(a, ctx.at) ** toNumber(b, ctx.at));
  define('Max', 1, undefined, (values, ctx) => Math.max(...values.map((v) => toNumber(v, ctx.at))));
  define('Min', 1, undefined, (values, ctx) => Math.min(...values.map((v) => toNumber(v, ctx.at))));
  define('Rand', 0, 0, () => Math.random());
  define('RandBetween', 2, 2, ([a, b], ctx) => {
    const low = Math.ceil(toNumber(a, ctx.at));
    const high = Math.floor(toNumber(b, ctx.at));
    return low + Math.floor(Math.random() * (high - low + 1));
  });

  // Dates
  const date = (v, ctx) => {
    if (v instanceof Date) return v;
    throw new FxError(`Expected a date and time, but this is ${aValue(v)}. Try Now().`, ctx.at);
  };
  define('Now', 0, 0, () => new Date());
  define('Today', 0, 0, () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  define('Year', 1, 1, ([v], ctx) => date(v, ctx).getFullYear());
  define('Month', 1, 1, ([v], ctx) => date(v, ctx).getMonth() + 1);
  define('Day', 1, 1, ([v], ctx) => date(v, ctx).getDate());
  define('Hour', 1, 1, ([v], ctx) => date(v, ctx).getHours());
  define('Minute', 1, 1, ([v], ctx) => date(v, ctx).getMinutes());
  define('Second', 1, 1, ([v], ctx) => date(v, ctx).getSeconds());
  define('Weekday', 1, 1, ([v], ctx) => date(v, ctx).getDay() + 1);

  // Tables
  define('CountRows', 1, 1, ([v], ctx) => toTable(v, ctx.at).length);
  define('First', 1, 1, ([v], ctx) => toTable(v, ctx.at)[0] || null);
  define('Last', 1, 1, ([v], ctx) => { const t = toTable(v, ctx.at); return t[t.length - 1] || null; });
  define('FirstN', 1, 2, ([v, n], ctx) => toTable(v, ctx.at).slice(0, Math.max(0, n === undefined ? 1 : toNumber(n, ctx.at))));
  define('LastN', 1, 2, ([v, n], ctx) => {
    const t = toTable(v, ctx.at);
    const count = Math.max(0, n === undefined ? 1 : toNumber(n, ctx.at));
    return count ? t.slice(-count) : [];
  });
  define('Filter', 2, undefined, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    return table.filter((row) => args.slice(1).every((cond) => toBool(ctx.inRow(row, cond), cond.at)));
  }, { lazy: true });
  define('CountIf', 2, undefined, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    return table.filter((row) => args.slice(1).every((cond) => toBool(ctx.inRow(row, cond), cond.at))).length;
  }, { lazy: true });
  define('LookUp', 2, 3, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    const row = table.find((r) => toBool(ctx.inRow(r, args[1]), args[1].at));
    if (!row) return null;
    return args[2] ? ctx.inRow(row, args[2]) : row;
  }, { lazy: true });
  define('Search', 3, undefined, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    const needle = toText(ctx.ev(args[1]), args[1].at).toLowerCase();
    const columns = args.slice(2).map((node) => columnName(node, ctx));
    if (!needle) return table.slice();
    return table.filter((row) => columns.some((col) => {
      if (!isRecord(row) || !hasOwn(row, col)) throw new FxError(`The table has no column named '${col}'.`, ctx.at);
      return toText(row[col]).toLowerCase().includes(needle);
    }));
  }, { lazy: true });
  define('Sort', 2, 3, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    const order = args[2] ? sortOrder(ctx.ev(args[2]), args[2].at) : 'Ascending';
    const keyed = table.map((row, index) => ({ row, index, key: ctx.inRow(row, args[1]) }));
    keyed.sort((a, b) => compareForSort(a.key, b.key) * (order === 'Descending' ? -1 : 1) || a.index - b.index);
    return keyed.map((k) => k.row);
  }, { lazy: true });
  define('SortByColumns', 2, 3, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    const col = columnName(args[1], ctx);
    const order = args[2] ? sortOrder(ctx.ev(args[2]), args[2].at) : 'Ascending';
    const keyed = table.map((row, index) => {
      if (!isRecord(row) || !hasOwn(row, col)) throw new FxError(`The table has no column named '${col}'.`, args[1].at);
      return { row, index, key: row[col] };
    });
    keyed.sort((a, b) => compareForSort(a.key, b.key) * (order === 'Descending' ? -1 : 1) || a.index - b.index);
    return keyed.map((k) => k.row);
  }, { lazy: true });
  define('Concat', 2, 3, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    const separator = args[2] ? toText(ctx.ev(args[2]), args[2].at) : '';
    return table.map((row) => toText(ctx.inRow(row, args[1]), args[1].at)).join(separator);
  }, { lazy: true });
  define('Sum', 2, 2, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    return table.reduce((total, row) => total + toNumber(ctx.inRow(row, args[1]), args[1].at), 0);
  }, { lazy: true });
  define('Average', 2, 2, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    if (!table.length) return null;
    return table.reduce((total, row) => total + toNumber(ctx.inRow(row, args[1]), args[1].at), 0) / table.length;
  }, { lazy: true });
  define('Distinct', 2, 2, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    const seen = [];
    table.forEach((row) => {
      const v = ctx.inRow(row, args[1]);
      if (!seen.some((s) => equal(s, v))) seen.push(v);
    });
    return seen.map((Value) => ({ Value }));
  }, { lazy: true });
  define('ShowColumns', 2, undefined, (args, ctx) => {
    const table = toTable(ctx.ev(args[0]), args[0].at);
    const columns = args.slice(1).map((node) => columnName(node, ctx));
    return table.map((row) => {
      const out = {};
      columns.forEach((col) => {
        if (!isRecord(row) || !hasOwn(row, col)) throw new FxError(`The table has no column named '${col}'.`, ctx.at);
        out[col] = row[col];
      });
      return out;
    });
  }, { lazy: true });

  // Behaviour: they change something, so they only run from OnSelect and the like.
  define('Set', 2, 2, (args, ctx) => {
    const target = args[0];
    if (target.t !== 'name') throw new FxError('Set needs a variable name first, like Set(varName, value).', target.at);
    if (hasOwn(FUNCTIONS, target.name) || hasOwn(ENUMS, target.name)) throw new FxError(`'${target.name}' is a function or a built-in name, so it can't be a variable.`, target.at);
    const value = ctx.ev(args[1]);
    ctx.env.setVar(target.name, value, target.at);
    return true;
  }, { lazy: true, behavior: true });
  define('Navigate', 1, 2, ([screen], ctx) => {
    if (!(screen instanceof ScreenRef)) throw new FxError(`Navigate needs a screen, like Navigate(scrContact), but this is ${aValue(screen)}.`, ctx.at);
    ctx.env.navigate(screen.name);
    return true;
  }, { behavior: true });
  define('Launch', 1, 1, ([url], ctx) => { ctx.env.launch(toText(url, ctx.at), ctx.at); return true; }, { behavior: true });
  define('Notify', 1, 3, ([message, type], ctx) => {
    let kind = 'Information';
    if (type !== undefined) {
      if (!(type instanceof EnumValue) || type.type !== 'NotificationType') throw new FxError('The second argument of Notify must be a NotificationType, like NotificationType.Success.', ctx.at);
      kind = type.name;
    }
    ctx.env.notify(toText(message, ctx.at), kind);
    return true;
  }, { behavior: true });
  define('Copy', 1, 1, ([text], ctx) => { ctx.env.copy(toText(text, ctx.at)); return true; }, { behavior: true });
  define('Reset', 1, 1, ([control], ctx) => {
    if (!(control instanceof ControlRef)) throw new FxError(`Reset needs a control, like Reset(lblMotto), but this is ${aValue(control)}.`, ctx.at);
    ctx.env.reset(control.name);
    return true;
  }, { behavior: true });

  const FUNCTION_NAMES = Object.keys(FUNCTIONS).sort();
  const lookupFunction = (name) => FUNCTIONS[name] || FUNCTIONS[FUNCTION_NAMES.find((f) => f.toLowerCase() === name.toLowerCase())];

  /* ── Evaluator ─────────────────────────────────────────────────────── */

  // env: { behavior, resolve(name), names(), getProp(control, prop, at),
  //        setVar, navigate, launch, notify, copy, reset }
  function evaluate(ast, env) {
    const rows = [];

    function inRow(row, node) {
      rows.push(row);
      try { return ev(node); } finally { rows.pop(); }
    }

    function resolveName(n) {
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (n.name === 'ThisRecord') return rows[i];
        if (isRecord(rows[i]) && hasOwn(rows[i], n.name)) return rows[i][n.name];
      }
      const v = env.resolve ? env.resolve(n.name) : undefined;
      if (v !== undefined) return v;
      if (hasOwn(ENUMS, n.name)) return new EnumType(n.name);
      if (lookupFunction(n.name)) throw new FxError(`${lookupFunction(n.name).name} is a function: add parentheses, like ${lookupFunction(n.name).name}().`, n.at);
      const columns = rows.length && isRecord(rows[rows.length - 1]) ? Object.keys(rows[rows.length - 1]) : [];
      const hint = suggest(n.name, [...columns, ...(env.names ? env.names() : []), ...Object.keys(ENUMS)]);
      throw new FxError(`Name isn't valid. '${n.name}' isn't recognized.${hint ? ` Did you mean ${hint}?` : ''}`, n.at);
    }

    function member(obj, n) {
      if (obj instanceof ControlRef) return env.getProp(obj.name, n.name, n.at);
      if (obj instanceof EnumType) {
        const name = ENUMS[obj.name].find((v) => v.toLowerCase() === n.name.toLowerCase());
        if (name) return new EnumValue(obj.name, name);
        throw new FxError(`'${n.name}' isn't a value of ${obj.name}. Use one of: ${ENUMS[obj.name].join(', ')}.`, n.at);
      }
      if (obj instanceof Connector) throw new FxError(`${obj.name}.${n.name} is a function: add parentheses, like ${obj.name}.${n.name}().`, n.at);
      if (obj === null || obj === undefined) return null;
      if (isRecord(obj)) {
        if (hasOwn(obj, n.name)) return obj[n.name];
        const hint = suggest(n.name, Object.keys(obj));
        throw new FxError(`The record has no column named '${n.name}'.${hint ? ` Did you mean ${hint}?` : ''}`, n.at);
      }
      if (Array.isArray(obj)) throw new FxError(`'${n.name}' can't be read from a whole table. Pick a row first, like First(...).${n.name}.`, n.at);
      throw new FxError(`'${n.name}' can't be read from ${aValue(obj)}.`, n.at);
    }

    function call(n) {
      if (n.callee.t === 'member') {
        const obj = ev(n.callee.obj);
        if (obj instanceof Connector) {
          const method = obj.methods[n.callee.name];
          if (!method) throw new FxError(`${obj.name} has no function named ${n.callee.name}. It has: ${Object.keys(obj.methods).join(', ')}.`, n.callee.at);
          return method(n.args.map(ev), env, n.at);
        }
        throw new FxError(`'${n.callee.name}' isn't a function.`, n.callee.at);
      }
      const spec = lookupFunction(n.callee.name);
      if (!spec) {
        const hint = suggest(n.callee.name, FUNCTION_NAMES);
        throw new FxError(`'${n.callee.name}' is an unknown or unsupported function.${hint ? ` Did you mean ${hint}?` : ''}`, n.at);
      }
      const count = n.args.length;
      if (count < spec.min || (spec.max !== undefined && count > spec.max)) {
        const expected = spec.max === undefined ? `at least ${spec.min}` : (spec.min === spec.max ? String(spec.min) : `${spec.min} to ${spec.max}`);
        throw new FxError(`Invalid number of arguments for ${spec.name}: received ${count}, expected ${expected}.`, n.at);
      }
      if (spec.behavior && !env.behavior) {
        throw new FxError(`Behavior function in a non-behavior property. ${spec.name} can only run from a property like OnSelect.`, n.at);
      }
      const ctx = { env, at: n.at, ev, inRow };
      return spec.lazy ? spec.fn(n.args, ctx) : spec.fn(n.args.map(ev), ctx);
    }

    function contains(haystack, needle, exact, at) {
      const norm = (v) => (exact ? toText(v, at) : toText(v, at).toLowerCase());
      if (Array.isArray(haystack)) return haystack.some((row) => norm(firstColumn(row)) === norm(needle));
      return norm(haystack).includes(norm(needle));
    }

    function binary(n) {
      const l = ev(n.l);
      const r = ev(n.r);
      switch (n.op) {
        case '+': return toNumber(l, n.l.at) + toNumber(r, n.r.at);
        case '-': return toNumber(l, n.l.at) - toNumber(r, n.r.at);
        case '*': return toNumber(l, n.l.at) * toNumber(r, n.r.at);
        case '/': {
          const d = toNumber(r, n.r.at);
          if (d === 0) throw new FxError('Division by zero.', n.at);
          return toNumber(l, n.l.at) / d;
        }
        case '^': return toNumber(l, n.l.at) ** toNumber(r, n.r.at);
        case '&': return toText(l, n.l.at) + toText(r, n.r.at);
        case '=': return equal(l, r);
        case '<>': return !equal(l, r);
        case 'in': return contains(r, l, false, n.at);
        case 'exactin': return contains(r, l, true, n.at);
        default: {
          const a = l instanceof Date ? l.getTime() : toNumber(l, n.l.at);
          const b = r instanceof Date ? r.getTime() : toNumber(r, n.r.at);
          if (n.op === '<') return a < b;
          if (n.op === '>') return a > b;
          if (n.op === '<=') return a <= b;
          return a >= b;
        }
      }
    }

    function ev(n) {
      switch (n.t) {
        case 'lit': return n.v;
        case 'name': return resolveName(n);
        case 'member': return member(ev(n.obj), n);
        case 'call': return call(n);
        case 'neg': return -toNumber(ev(n.arg), n.arg.at);
        case 'not': return !toBool(ev(n.arg), n.arg.at);
        case 'and': return toBool(ev(n.l), n.l.at) && toBool(ev(n.r), n.r.at);
        case 'or': return toBool(ev(n.l), n.l.at) || toBool(ev(n.r), n.r.at);
        case 'bin': return binary(n);
        case 'chain': {
          let v = null;
          n.items.forEach((item) => { v = ev(item); });
          return v;
        }
        case 'table': return n.items.map((item) => {
          const v = ev(item);
          return isRecord(v) ? v : { Value: v };
        });
        case 'record': {
          const record = {};
          n.fields.forEach(([key, node]) => { record[key] = ev(node); });
          return record;
        }
        default: throw new FxError('This part of the formula isn\'t supported.', n.at);
      }
    }

    return ev(ast);
  }

  /* ── Showing values ────────────────────────────────────────────────── */

  function display(v) {
    const type = typeName(v);
    if (type === 'Blank') return 'Blank()';
    if (type === 'Text') return `"${(v.length > 140 ? `${v.slice(0, 140)}…` : v).replace(/"/g, '""')}"`;
    if (type === 'Number' || type === 'Boolean') return formatNumberOrBool(v);
    if (type === 'DateTime') return formatDate(v);
    if (v instanceof EnumValue) return `${v.type}.${v.name}`;
    if (v instanceof ControlRef || v instanceof ScreenRef) return v.name;
    if (Array.isArray(v)) {
      const names = v.slice(0, 6).map((row) => (isRecord(row) ? (row.Name ?? firstColumn(row)) : row)).map((x) => toText(x));
      const more = v.length > 6 ? ', …' : '';
      return `Table, ${v.length} ${v.length === 1 ? 'row' : 'rows'}${v.length ? `: ${names.join(', ')}${more}` : ''}`;
    }
    if (isRecord(v)) {
      const fields = Object.entries(v).slice(0, 4).map(([k, x]) => `${k}: ${display(x)}`);
      return `{ ${fields.join(', ')}${Object.keys(v).length > 4 ? ', …' : ''} }`;
    }
    return String(v);
  }

  /** Text literal for a string, with quotes doubled the Power Fx way. */
  const quote = (text) => `"${String(text).replace(/"/g, '""')}"`;

  const api = {
    parse, evaluate, display, quote, typeName, toText, toNumber, toBool,
    FxError, ControlRef, ScreenRef, Connector, EnumValue,
    functions: FUNCTION_NAMES,
  };
  global.PowerFx = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
