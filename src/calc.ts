// The calculator: reads what the user typed (arithmetic, units, percentages, currencies,
// dates, number bases, a little English and Spanish) and works out its value. Pure: the
// current date and the exchange rates come from the caller.

import { BY_SYMBOL, DIMENSIONS, MONEY, alternatives, currencyCode, isDimensionless, lookup, sameDims, type Dims, type Rates, type Unit } from "./units.ts";

/** Why the input is not something the calculator answers. */
export class NotMath extends Error {}
/** The input names a currency, and the rates have not arrived. */
export class NeedsRates extends Error {}

/** A value: in SI base units, with the units it was written in for showing it. */
export interface Value {
  si: number;
  /** The exact integer, while every step was exact integer arithmetic. */
  exact?: bigint;
  units: readonly (readonly [Unit, number])[];
  /** Written as a percentage (`15%`): `x + 15%` adds 15 % of x. */
  percent?: boolean;
  /** A calendar date: `si` is its UTC midnight in seconds. */
  date?: boolean;
  /** A unit written without a number (`km`): `c 3` is not a product. */
  bare?: boolean;
}

/** What the caller supplies. */
export interface Context {
  rates: Rates;
  /** Today's date in the user's time zone, as UTC midnight in seconds. */
  today: number;
}

/** How the result should be shown, when the input asks for it (`in hex`, `to mph`). */
export type Target =
  | { kind: "units"; units: (readonly [Unit, number])[] }
  | { kind: "base"; base: 2 | 8 | 10 | 16 }
  | { kind: "scientific" }
  | { kind: "fraction" }
  | { kind: "roman" }
  | { kind: "percent" };

export interface Result {
  value: Value;
  target?: Target;
  /** Whether the input did any work: a lone number is not worth an answer. */
  computed: boolean;
}

const dimsOf = (units: Value["units"]): Dims =>
  DIMENSIONS.map((_, i) => units.reduce((sum, [unit, exp]) => sum + unit.dims[i] * exp, 0));

export const dimensions = (v: Value): Dims => dimsOf(v.units);

const plain = (si: number, exact?: bigint): Value => ({ si, exact, units: [] });

/** `units` with `[unit, exp]` added: a unit of the same dimension as one already there is shown as that one. */
function withUnit(units: Value["units"], unit: Unit, exp: number): (readonly [Unit, number])[] {
  const out = units.map(([u, e]) => [u, e] as [Unit, number]);
  const same = out.find(([u]) => u === unit) ?? out.find(([u]) => sameDims(u.dims, unit.dims) && !u.offset && !unit.offset);
  if (same) same[1] += exp;
  else out.push([unit, exp]);
  return out.filter(([, e]) => e !== 0);
}

const unitScale = (units: Value["units"]) => units.reduce((p, [u, e]) => p * u.factor ** e, 1);

/** The single offset unit (an absolute temperature) a value is written in, if any. */
const offsetUnit = (v: Value): Unit | undefined =>
  v.units.length === 1 && v.units[0][1] === 1 && v.units[0][0].offset !== undefined ? v.units[0][0] : undefined;

/** What `v` reads in its own units. */
export function shown(v: Value, units: Value["units"] = v.units): number {
  const off = units.length === 1 && units[0][1] === 1 ? units[0][0].offset : undefined;
  if (off !== undefined) return (v.si - off) / units[0][0].factor;
  return v.si / unitScale(units);
}

function quantity(n: Value, unit: Unit, exp = 1): Value {
  if (Number.isNaN(unit.factor)) throw new NeedsRates(unit.symbol);
  if (unit.offset !== undefined && exp === 1 && n.units.length === 0 && !n.percent) {
    return { si: n.si * unit.factor + unit.offset, units: [[unit, 1]] };
  }
  return { si: n.si * unit.factor ** exp, units: withUnit(n.units, unit, exp) };
}

// ---------------------------------------------------------------------------- lexer

type Token =
  | { k: "num"; v: number; exact?: bigint }
  | { k: "date"; v: number }
  | { k: "id"; v: string }
  | { k: "op"; v: string }
  | { k: "end" };

const IDENT_START = /[\p{L}_°º$€£¥₹₩₺Ωµμ℃℉′″]/u;
const IDENT_PART = /[\p{L}\p{M}\p{N}_°º$€£¥₹₩₺Ωµμ℃℉′″₀]/u;

/** Words and phrases rewritten to symbols before reading, in English and Spanish. */
const PHRASES: [RegExp, string][] = [
  [/^\s*(what\s+is|what's|how\s+much\s+is|cu[aá]nto\s+es|calcula|calculate)\s+/iu, ""],
  [/\?\s*$/u, ""],
  [/\s*=\s*\??\s*$/u, ""],
  [/(?<!\p{L})(divided\s+by|dividido\s+(entre|por)|over)(?!\p{L})/giu, " / "],
  [/(?<!\p{L})(multiplied\s+by|multiplicado\s+por|times)(?!\p{L})/giu, " * "],
  [/(?<!\p{L})(plus|m[aá]s)(?!\p{L})/giu, " + "],
  [/(?<!\p{L})(minus|menos)(?!\p{L})/giu, " - "],
  [/(?<!\p{L})(al\s+cuadrado|squared)(?!\p{L})/giu, "^2"],
  [/(?<!\p{L})(al\s+cubo|cubed)(?!\p{L})/giu, "^3"],
  [/(?<!\p{L})(por\s*ciento|percent|pct)(?!\p{L})/giu, "%"],
  [/(?<!\p{L})(square\s+root\s+of|sqrt\s+of|ra[ií]z\s+cuadrada\s+de|ra[ií]z\s+de)(?!\p{L})/giu, " sqrt "],
  [/(?<!\p{L})(cube\s+root\s+of|ra[ií]z\s+c[uú]bica\s+de)(?!\p{L})/giu, " cbrt "],
  [/(?<!\p{L})(half\s+of|(la\s+)?mitad\s+de)(?!\p{L})/giu, " 0.5 * "],
  [/(?<!\p{L})(double\s+of|double|(el\s+)?doble\s+de)(?!\p{L})/giu, " 2 * "],
  [/(?<!\p{L})(triple\s+of|(el\s+)?triple\s+de)(?!\p{L})/giu, " 3 * "],
  [/^\s*(.+?)\s+(from\s+(today|now)|desde\s+hoy|later)\s*$/iu, "today + ($1)"],
  [/^\s*(.+?)\s+ago\s*$/iu, "today - ($1)"],
  [/^\s*hace\s+(.+?)\s*$/iu, "today - ($1)"],
  [/^\s*(dentro\s+de|in)\s+(\d.*?(d[ií]as?|days?|weeks?|semanas?|months?|mes(es)?|years?|a[ñn]os?))\s*$/iu, "today + ($2)"],
  // "days until 2027-01-01", "días desde 2026-01-01": the difference from today.
  [/^\s*(days|weeks|months|years|hours|minutes|d[ií]as|semanas|meses|a[ñn]os|horas|minutos)\s+(until|till|to|hasta|para)\s+(.+)$/iu, "($3 - today) in $1"],
  [/^\s*(days|weeks|months|years|hours|minutes|d[ií]as|semanas|meses|a[ñn]os|horas|minutos)\s+(since|desde)\s+(.+)$/iu, "(today - ($3)) in $1"],
];

const SUPERSCRIPTS: Record<string, string> = { "²": "2", "³": "3", "¹": "1", "⁴": "4" };

function lex(input: string): Token[] {
  let text = input;
  for (const [re, to] of PHRASES) text = text.replace(re, to);
  const tokens: Token[] = [];
  // Whether each open parenthesis is a function call's, where a comma separates arguments.
  const parens: boolean[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/u.test(c)) {
      i++;
      continue;
    }
    const date = /^(\d{4})-(\d{2})-(\d{2})(?![\d])/.exec(text.slice(i));
    if (date) {
      const [y, m, d] = [Number(date[1]), Number(date[2]), Number(date[3])];
      const ms = Date.UTC(y, m - 1, d);
      const back = new Date(ms);
      if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) throw new NotMath("no such date");
      tokens.push({ k: "date", v: ms / 1000 });
      i += 10;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(text[i + 1] ?? ""))) {
      const { token, length } = number(text.slice(i), parens.at(-1) === true);
      tokens.push(token);
      i += length;
      continue;
    }
    if (IDENT_START.test(c)) {
      // A currency symbol is a word of its own: `$20`, `€3.50`.
      if ("$€£¥₹₩₺".includes(c)) {
        tokens.push({ k: "id", v: c });
        i++;
        continue;
      }
      let j = i + 1;
      while (j < text.length && IDENT_PART.test(text[j])) j++;
      tokens.push({ k: "id", v: text.slice(i, j) });
      i = j;
      continue;
    }
    if (c in SUPERSCRIPTS) {
      let j = i;
      let digits = "";
      while (j < text.length && text[j] in SUPERSCRIPTS) digits += SUPERSCRIPTS[text[j++]];
      tokens.push({ k: "op", v: "^" }, { k: "num", v: Number(digits), exact: BigInt(digits) });
      i = j;
      continue;
    }
    const two = text.slice(i, i + 2);
    if (two === "**" || two === "->" || two === "=>") {
      tokens.push({ k: "op", v: two === "**" ? "^" : "->" });
      i += 2;
      continue;
    }
    const op = ({ "−": "-", "×": "*", "·": "*", "÷": "/", "→": "->", ";": "," } as Record<string, string>)[c] ?? c;
    if (!"+-*/^%()!,√".includes(op)) throw new NotMath(`unexpected ${c}`);
    if (op === "(") {
      const prev = tokens.at(-1);
      parens.push(prev?.k === "id" && FUNCTIONS.has(prev.v.toLowerCase()));
    }
    if (op === ")") parens.pop();
    tokens.push({ k: "op", v: op });
    i++;
  }
  tokens.push({ k: "end" });
  return tokens;
}

/**
 * The number at the start of `text`: `0x`, `0b`, `0o`, `_` between digits, a decimal
 * point or (outside function arguments, and unless three digits follow as a thousands
 * group) a decimal comma, and an exponent.
 */
function number(text: string, inCall: boolean): { token: Token; length: number } {
  const radix = /^0([xbo])([0-9a-f_]+)/i.exec(text);
  if (radix) {
    const base = { x: 16, b: 2, o: 8 }[radix[1].toLowerCase() as "x" | "b" | "o"];
    const digits = radix[2].replaceAll("_", "");
    if (!digits.split("").every((d) => parseInt(d, base) < base)) throw new NotMath("bad digit");
    const exact = BigInt(`0${radix[1].toLowerCase()}${digits}`);
    return { token: { k: "num", v: Number(exact), exact }, length: radix[0].length };
  }
  let m = /^(\d(?:_?\d)*)/.exec(text);
  let int = m ? m[1].replaceAll("_", "") : "";
  let length = m ? m[1].length : 0;
  // Thousands groups with commas: 1,234,567.
  if (!inCall) {
    while (/^,\d{3}(?!\d)/.test(text.slice(length))) {
      int += text.slice(length + 1, length + 4);
      length += 4;
    }
  }
  let frac = "";
  const dot = /^([.,])(\d+)/.exec(text.slice(length));
  if (dot && (dot[1] === "." || !inCall)) {
    frac = dot[2];
    length += dot[0].length;
  }
  let exp = "";
  const e = /^[eE]([+-]?\d+)/.exec(text.slice(length));
  if (e) {
    exp = e[1];
    length += e[0].length;
  }
  const source = `${int || "0"}${frac ? `.${frac}` : ""}${exp ? `e${exp}` : ""}`;
  const v = Number(source);
  const exact = !frac && !exp && int.length < 400 ? BigInt(int) : undefined;
  return { token: { k: "num", v, exact }, length };
}

// --------------------------------------------------------------------------- parser

const CONVERSIONS = new Set(["in", "to", "into", "as", "en", "a", "->"]);

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  "π": Math.PI,
  tau: 2 * Math.PI,
  "τ": 2 * Math.PI,
  e: Math.E,
  phi: (1 + Math.sqrt(5)) / 2,
  "φ": (1 + Math.sqrt(5)) / 2,
};

type Fn = (args: Value[]) => Value;

const real = (f: (...x: number[]) => number, arity: number): Fn => (args) => {
  if (args.length !== arity) throw new NotMath("wrong number of arguments");
  return plain(f(...args.map(scalar)));
};

/** Trigonometry takes radians, or an angle in any unit (`sin 30°`). */
const trig = (f: (x: number) => number): Fn => (args) => {
  if (args.length !== 1) throw new NotMath("one argument");
  const d = dimensions(args[0]);
  if (!isDimensionless(d) && !sameDims(d, BY_SYMBOL.get("rad")!.dims)) throw new NotMath("not an angle");
  return plain(f(args[0].si));
};

/** Inverse trigonometry answers an angle, shown in degrees. */
const angle = (f: (x: number) => number): Fn => (args) => ({ si: f(scalar(args[0])), units: [[BY_SYMBOL.get("°")!, 1]] });

function bigGcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}

const integers = (args: Value[]) => {
  if (args.length < 2 || args.some((a) => a.exact === undefined)) throw new NotMath("whole numbers");
  return args.map((a) => a.exact!);
};

const FUNCTIONS = new Map<string, Fn>([
  ["sqrt", (args) => power(args[0], plain(0.5))],
  ["raiz", (args) => power(args[0], plain(0.5))],
  ["raíz", (args) => power(args[0], plain(0.5))],
  ["√", (args) => power(args[0], plain(0.5))],
  ["cbrt", (args) => power(args[0], plain(1 / 3))],
  ["abs", (args) => ({ ...args[0], si: Math.abs(args[0].si), exact: args[0].exact === undefined ? undefined : args[0].exact < 0n ? -args[0].exact : args[0].exact })],
  ["round", (args) => rounded(args, Math.round)],
  ["redondear", (args) => rounded(args, Math.round)],
  ["floor", (args) => rounded(args, Math.floor)],
  ["ceil", (args) => rounded(args, Math.ceil)],
  ["trunc", (args) => rounded(args, Math.trunc)],
  ["sign", real(Math.sign, 1)],
  ["exp", real(Math.exp, 1)],
  ["ln", real(Math.log, 1)],
  ["log", (args) => (args.length === 2 ? plain(Math.log(scalar(args[0])) / Math.log(scalar(args[1]))) : plain(Math.log10(scalar(args[0]))))],
  ["log10", real(Math.log10, 1)],
  ["log2", real(Math.log2, 1)],
  ["sin", trig(Math.sin)],
  ["sen", trig(Math.sin)],
  ["cos", trig(Math.cos)],
  ["tan", trig(Math.tan)],
  ["asin", angle(Math.asin)],
  ["acos", angle(Math.acos)],
  ["atan", angle(Math.atan)],
  ["sinh", real(Math.sinh, 1)],
  ["cosh", real(Math.cosh, 1)],
  ["tanh", real(Math.tanh, 1)],
  ["hypot", (args) => plain(Math.hypot(...args.map(scalar)))],
  ["min", (args) => extreme(args, (a, b) => a < b)],
  ["max", (args) => extreme(args, (a, b) => a > b)],
  ["gcd", (args) => { const g = integers(args).reduce(bigGcd); return plain(Number(g), g); }],
  ["mcd", (args) => { const g = integers(args).reduce(bigGcd); return plain(Number(g), g); }],
  ["lcm", (args) => { const l = integers(args).reduce((a, b) => (a * b < 0n ? -(a * b) : a * b) / bigGcd(a, b)); return plain(Number(l), l); }],
  ["mcm", (args) => { const l = integers(args).reduce((a, b) => (a * b < 0n ? -(a * b) : a * b) / bigGcd(a, b)); return plain(Number(l), l); }],
  ["fact", (args) => factorial(args[0])],
  ["factorial", (args) => factorial(args[0])],
  ["ncr", (args) => choose(args, false)],
  ["choose", (args) => choose(args, false)],
  ["npr", (args) => choose(args, true)],
  ["avg", (args) => plain(args.map(scalar).reduce((a, b) => a + b, 0) / args.length)],
  ["mean", (args) => plain(args.map(scalar).reduce((a, b) => a + b, 0) / args.length)],
  ["media", (args) => plain(args.map(scalar).reduce((a, b) => a + b, 0) / args.length)],
  ["sum", (args) => args.reduce((a, b) => add(a, b, 1))],
]);

function rounded(args: Value[], f: (x: number) => number): Value {
  const [v, places] = args;
  const p = places === undefined ? 0 : scalar(places);
  if (!Number.isInteger(p) || p < -15 || p > 15) throw new NotMath("decimal places");
  if (v.exact !== undefined && p >= 0) return v;
  const scale = 10 ** p;
  const r = f(shown(v) * scale) / scale;
  const off = offsetUnit(v);
  if (off) return quantity(plain(r), off);
  const exact = !v.units.length && p <= 0 && Number.isSafeInteger(r) ? BigInt(r) : undefined;
  return { ...v, si: r * unitScale(v.units), exact, percent: false };
}

function extreme(args: Value[], better: (a: number, b: number) => boolean): Value {
  if (args.length === 0) throw new NotMath("no arguments");
  const d = dimensions(args[0]);
  if (!args.every((a) => sameDims(dimensions(a), d))) throw new NotMath("mixed dimensions");
  return args.reduce((best, a) => (better(a.si, best.si) ? a : best));
}

function scalar(v: Value): number {
  if (!isDimensionless(dimensions(v)) || v.date) throw new NotMath("needs a plain number");
  return v.si;
}

function factorial(v: Value): Value {
  if (v.exact === undefined || v.exact < 0n || v.exact > 5000n) {
    const x = scalar(v);
    if (x < 0 || x > 170) throw new NotMath("factorial range");
    return plain(gamma(x + 1));
  }
  let r = 1n;
  for (let k = 2n; k <= v.exact; k++) r *= k;
  return plain(Number(r), r);
}

function choose(args: Value[], ordered: boolean): Value {
  const [n, k] = integers(args);
  if (k < 0n || n < 0n || k > n || n > 100000n) throw new NotMath("choose range");
  let r = 1n;
  for (let i = 0n; i < k; i++) r = ordered ? r * (n - i) : (r * (n - i)) / (i + 1n);
  return plain(Number(r), r);
}

/** Lanczos approximation, for factorials of fractions. */
function gamma(x: number): number {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * t ** (x + 0.5) * Math.exp(-t) * a;
}

function add(a: Value, b: Value, sign: 1 | -1): Value {
  if (a.date || b.date) return dateArithmetic(a, b, sign);
  if (b.percent && !a.percent) {
    const factor = 1 + sign * b.si;
    const off = offsetUnit(a);
    return off ? quantity(plain(shown(a) * factor), off) : { ...a, si: a.si * factor, exact: undefined, percent: false };
  }
  const da = dimensions(a);
  if (!sameDims(da, dimensions(b))) throw new NotMath("different dimensions");
  if (sameDims(da, MONEY) && [a, b].some((v) => v.units.some(([u]) => Number.isNaN(u.factor)))) throw new NeedsRates("money");
  // Temperatures: the second is a difference (`20 °C + 5 °C` is 25 °C).
  const ob = offsetUnit(b);
  const bsi = ob ? b.si - ob.offset! : b.si;
  const exact = a.exact !== undefined && b.exact !== undefined ? (sign === 1 ? a.exact + b.exact : a.exact - b.exact) : undefined;
  const units = a.units.length ? a.units : b.units;
  return { si: a.si + sign * bsi, exact, units, percent: a.percent && b.percent };
}

function dateArithmetic(a: Value, b: Value, sign: 1 | -1): Value {
  const time = (v: Value) => sameDims(dimensions(v), BY_SYMBOL.get("s")!.dims);
  if (a.date && b.date && sign === -1) return { si: a.si - b.si, units: [[BY_SYMBOL.get("d")!, 1]] };
  if (a.date && !b.date && time(b)) return { si: a.si + sign * b.si, units: [], date: true };
  if (b.date && !a.date && time(a) && sign === 1) return { si: b.si + a.si, units: [], date: true };
  throw new NotMath("dates add durations");
}

function multiply(a: Value, b: Value, divide: boolean): Value {
  if (a.date || b.date) throw new NotMath("dates do not multiply");
  let units = a.units.map(([u, e]) => [u, e] as [Unit, number]) as (readonly [Unit, number])[];
  for (const [u, e] of b.units) units = withUnit(units, u, divide ? -e : e);
  // A unit merged into another of the same dimension keeps the value right: si is SI.
  let si: number;
  let exact: bigint | undefined;
  if (divide) {
    if (b.si === 0) throw new NotMath("division by zero");
    si = a.si / b.si;
    exact = a.exact !== undefined && b.exact !== undefined && b.exact !== 0n && a.exact % b.exact === 0n ? a.exact / b.exact : undefined;
  } else {
    si = a.si * b.si;
    exact = a.exact !== undefined && b.exact !== undefined ? a.exact * b.exact : undefined;
  }
  // Offsets only make sense for a lone absolute temperature; a product uses differences.
  const strip = (v: Value) => (offsetUnit(v) ? v.si - offsetUnit(v)!.offset! : v.si);
  if (offsetUnit(a) || offsetUnit(b)) si = divide ? strip(a) / strip(b) : strip(a) * strip(b);
  return { si, exact, units };
}

function power(a: Value, b: Value): Value {
  const exponent = scalar(b);
  if (a.units.length) {
    if (!Number.isInteger(exponent * 6)) throw new NotMath("unit to a fractional power");
    const units = a.units.map(([u, e]) => [u, e * exponent] as const);
    if (units.some(([, e]) => !Number.isInteger(e))) throw new NotMath("unit to a fractional power");
    return { si: a.si ** exponent, units };
  }
  if (a.exact !== undefined && b.exact !== undefined && b.exact >= 0n) {
    const bits = Math.log2(Math.abs(Number(a.exact)) || 1) * Number(b.exact);
    if (bits <= 4096) {
      const r = a.exact ** b.exact;
      return plain(Number(r), r);
    }
  }
  const r = a.si ** exponent;
  if (Number.isNaN(r)) throw new NotMath("no real power");
  return plain(r);
}

class Parser {
  private pos = 0;
  computed = false;
  private readonly tokens: Token[];
  private readonly context: Context;

  constructor(tokens: Token[], context: Context) {
    this.tokens = tokens;
    this.context = context;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }
  private next(): Token {
    return this.tokens[this.pos++];
  }
  private isOp(v: string, offset = 0) {
    const t = this.peek(offset);
    return t.k === "op" && t.v === v;
  }
  private isWord(t: Token, words: Set<string>) {
    return t.k === "id" && words.has(t.v.toLowerCase());
  }
  private isConversion(offset = 0) {
    const t = this.peek(offset);
    return (t.k === "op" && t.v === "->") || this.isWord(t, CONVERSIONS);
  }

  parse(): Result {
    const value = this.expression();
    let target: Target | undefined;
    if (this.isConversion()) {
      this.next();
      target = this.target();
      this.computed = true;
    }
    if (this.peek().k !== "end") throw new NotMath("trailing input");
    return { value, target, computed: this.computed };
  }

  private expression(): Value {
    let left = this.term();
    while (this.isOp("+") || this.isOp("-")) {
      const sign = (this.next() as { v: string }).v === "+" ? 1 : -1;
      left = add(left, this.term(), sign);
      this.computed = true;
    }
    return left;
  }

  private startsValue(t: Token): boolean {
    if (t.k === "num" || t.k === "date") return true;
    if (t.k === "op") return t.v === "(" || t.v === "√";
    if (t.k === "id") return !this.isWord(t, CONVERSIONS) && !this.isWord(t, WORD_OPS);
    return false;
  }

  private term(): Value {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (this.isOp("/") && !left.units.length && !left.date && this.peek(1).k === "num" && this.unitAt(2)) {
        // `1/2 cup`: a fraction of a unit, not one over two cups.
        this.next();
        const n = this.next() as { v: number; exact?: bigint };
        left = this.withUnits(multiply(left, plain(n.v, n.exact), true));
      } else if (this.isOp("*") || this.isOp("/")) {
        this.next();
        left = multiply(left, this.unary(), t.k === "op" && t.v === "/");
      } else if (this.isWord(t, new Set(["mod", "módulo", "modulo"]))) {
        this.next();
        left = modulo(left, this.unary());
      } else if (this.isWord(t, new Set(["of", "de", "del"]))) {
        this.next();
        left = multiply(left, this.unary(), false);
      } else if (this.isWord(t, new Set(["per", "por", "x"]))) {
        this.next();
        // "km por hora" is a rate, "3 por 4" a product.
        const perUnit = t.k === "id" && (t.v.toLowerCase() === "per" || (t.v.toLowerCase() === "por" && left.units.length > 0 && this.peek().k === "id"));
        left = multiply(left, this.unary(), perUnit);
      } else if (this.startsValue(t) && !(t.k === "id" && this.isConversion())) {
        // Implicit multiplication: 2π, 3(4 + 5), (1 + 2)(3 + 4); but `2 h 30 min` and
        // `5 ft 11 in` are sums, and a unit on its own before a number is no product.
        if (left.bare) throw new NotMath("a unit before a number");
        const right = this.unary();
        left = left.units.length && right.units.length && sameDims(dimensions(left), dimensions(right)) && !right.bare
          ? add(left, right, 1)
          : multiply(left, right, false);
      } else {
        return left;
      }
      this.computed = true;
    }
  }

  private unary(): Value {
    if (this.isOp("-")) {
      this.next();
      const v = this.unary();
      const off = offsetUnit(v)?.offset;
      return { ...v, si: off === undefined ? -v.si : 2 * off - v.si, exact: v.exact === undefined ? undefined : -v.exact };
    }
    if (this.isOp("+")) {
      this.next();
      return this.unary();
    }
    if (this.isOp("√")) {
      this.next();
      this.computed = true;
      return power(this.unary(), plain(0.5));
    }
    return this.power();
  }

  private power(): Value {
    const base = this.postfix();
    if (this.isOp("^")) {
      this.next();
      this.computed = true;
      return power(base, this.unary());
    }
    return base;
  }

  private postfix(): Value {
    let v = this.withUnits(this.primary());
    for (;;) {
      if (this.isOp("!")) {
        this.next();
        v = factorial(v);
      } else if (this.isOp("%")) {
        this.next();
        v = { si: v.si / 100, units: v.units, percent: true };
      } else {
        return v;
      }
      this.computed = true;
    }
  }

  /** A number followed by units binds tightly: `60 km / 2 h` is a speed. */
  private withUnits(v: Value): Value {
    let out = v;
    for (;;) {
      const unit = this.unitAt();
      if (unit) {
        this.pos += unit.length;
        let exp = 1;
        if (this.isOp("^") && this.peek(1).k === "num") {
          this.next();
          exp = (this.next() as { v: number }).v;
        }
        out = quantity(out, unit.unit, exp);
        continue;
      }
      // `m/s`, `km/h`: a slash between units belongs to the unit.
      if (this.isOp("/") && out.units.length) {
        const after = this.unitAt(1);
        if (after) {
          this.pos += 1 + after.length;
          let exp = 1;
          if (this.isOp("^") && this.peek(1).k === "num") {
            this.next();
            exp = (this.next() as { v: number }).v;
          }
          out = quantity(out, after.unit, -exp);
          continue;
        }
      }
      return out;
    }
  }

  /** The unit spelt by the tokens at `offset` (one to three words), and how many. */
  private unitAt(offset = 0): { unit: Unit; length: number } | undefined {
    const words: string[] = [];
    for (let i = 0; i < 3; i++) {
      const t = this.peek(offset + i);
      if (t.k !== "id") break;
      words.push(t.v);
    }
    for (let n = words.length; n >= 1; n--) {
      const word = words.slice(0, n).join(" ");
      if (n === 1 && this.peek(offset + 1).k === "op" && (this.peek(offset + 1) as { v: string }).v === "(" && FUNCTIONS.has(word.toLowerCase())) return undefined;
      // `in` is inches only where it cannot start a conversion.
      if (n === 1 && CONVERSIONS.has(word.toLowerCase())) {
        const after = this.peek(offset + 1);
        const conversionFollows = (after.k === "id" && !this.isWord(after, CONVERSIONS)) || (after.k === "op" && after.v === "%");
        if (word !== "in" || conversionFollows) return undefined;
      }
      if (n === 1 && (WORD_OPS.has(word.toLowerCase()) || word.toLowerCase() in CONSTANTS || DAYS.has(word.toLowerCase()))) return undefined;
      const unit = lookup(word, this.context.rates) ?? squared(word, this.context.rates);
      if (unit) return { unit, length: n };
    }
    return undefined;
  }

  private primary(): Value {
    const t = this.next();
    if (t.k === "num") return plain(t.v, t.exact);
    if (t.k === "date") return { si: t.v, units: [], date: true };
    if (t.k === "op" && t.v === "(") {
      const v = this.expression();
      if (!this.isOp(")")) {
        if (this.peek().k !== "end") throw new NotMath("missing )");
      } else this.next();
      return v;
    }
    if (t.k === "id") {
      const word = t.v.toLowerCase();
      if (DAYS.has(word)) {
        this.computed = true;
        return { si: this.context.today + DAYS.get(word)! * 86400, units: [], date: true };
      }
      const fn = FUNCTIONS.get(word);
      if (fn) {
        this.computed = true;
        if (this.isOp("(")) {
          this.next();
          const args: Value[] = [];
          if (!this.isOp(")")) {
            args.push(this.expression());
            while (this.isOp(",")) {
              this.next();
              args.push(this.expression());
            }
          }
          if (this.isOp(")")) this.next();
          else if (this.peek().k !== "end") throw new NotMath("missing )");
          return fn(args);
        }
        return fn([this.unary()]);
      }
      if (word in CONSTANTS) {
        return plain(CONSTANTS[word]);
      }
      // A unit on its own, or a currency symbol before its amount ($20, €3.50).
      this.pos--;
      const unit = this.unitAt();
      if (unit) {
        this.pos += unit.length;
        if (this.peek().k === "num" && unit.unit.dims === MONEY) {
          const n = this.next() as { v: number; exact?: bigint };
          return quantity(plain(n.v, n.exact), unit.unit);
        }
        return { ...quantity(plain(1, 1n), unit.unit), bare: true };
      }
      throw new NotMath(`unknown word ${t.v}`);
    }
    throw new NotMath("expected a value");
  }

  private target(): Target {
    const t = this.peek();
    if (t.k === "op" && t.v === "%") {
      this.next();
      return { kind: "percent" };
    }
    if (t.k === "id") {
      const words: Record<string, Target> = {
        hex: { kind: "base", base: 16 }, hexadecimal: { kind: "base", base: 16 },
        bin: { kind: "base", base: 2 }, binary: { kind: "base", base: 2 }, binario: { kind: "base", base: 2 },
        oct: { kind: "base", base: 8 }, octal: { kind: "base", base: 8 },
        dec: { kind: "base", base: 10 }, decimal: { kind: "base", base: 10 },
        sci: { kind: "scientific" }, scientific: { kind: "scientific" }, "científica": { kind: "scientific" }, cientifica: { kind: "scientific" },
        fraction: { kind: "fraction" }, "fracción": { kind: "fraction" }, fraccion: { kind: "fraction" },
        roman: { kind: "roman" }, romanos: { kind: "roman" }, romano: { kind: "roman" },
        percent: { kind: "percent" }, porcentaje: { kind: "percent" },
      };
      const special = words[t.v.toLowerCase()];
      if (special) {
        this.next();
        return special;
      }
    }
    let units: (readonly [Unit, number])[] = [];
    let divide = false;
    for (;;) {
      const unit = this.unitAt();
      if (!unit) throw new NotMath("unknown unit");
      this.pos += unit.length;
      let exp = 1;
      if (this.isOp("^") && this.peek(1).k === "num") {
        this.next();
        exp = (this.next() as { v: number }).v;
      }
      if (Number.isNaN(unit.unit.factor)) throw new NeedsRates(unit.unit.symbol);
      units = [...units, [unit.unit, divide ? -exp : exp]];
      if (this.isOp("/") || this.isWord(this.peek(), new Set(["per", "por"]))) {
        this.next();
        divide = true;
      } else if (this.isOp("*")) {
        this.next();
      } else if (this.peek().k === "end") {
        return { kind: "units", units };
      } else {
        throw new NotMath("bad unit");
      }
    }
  }
}

/** `m2`, `km3`: a unit with its exponent written as a digit. */
function squared(word: string, rates: Rates): Unit | undefined {
  const m = /^(.*\D)([23])$/u.exec(word);
  if (!m) return undefined;
  const base = lookup(m[1], rates);
  if (!base || base.offset !== undefined) return undefined;
  const exp = Number(m[2]);
  return { symbol: `${base.symbol}${exp === 2 ? "²" : "³"}`, dims: base.dims.map((d) => d * exp), factor: base.factor ** exp };
}

const WORD_OPS = new Set(["mod", "módulo", "modulo", "of", "de", "del", "per", "por", "x"]);

/** Days relative to today. */
const DAYS = new Map<string, number>([
  ["today", 0], ["hoy", 0], ["now", 0],
  ["tomorrow", 1], ["mañana", 1], ["manana", 1],
  ["yesterday", -1], ["ayer", -1],
]);

function modulo(a: Value, b: Value): Value {
  if (a.exact !== undefined && b.exact !== undefined) {
    if (b.exact === 0n) throw new NotMath("modulo by zero");
    const r = ((a.exact % b.exact) + b.exact) % b.exact;
    return plain(Number(r), r);
  }
  const d = dimensions(a);
  if (!sameDims(d, dimensions(b))) throw new NotMath("different dimensions");
  if (b.si === 0) throw new NotMath("modulo by zero");
  return { ...a, si: ((a.si % b.si) + b.si) % b.si, exact: undefined };
}

/** Reads and works out `text`. Throws `NotMath` for anything that is not a calculation. */
export function evaluate(text: string, context: Context): Result {
  if (text.length > 500) throw new NotMath("too long");
  const parser = new Parser(lex(text), context);
  const result = parser.parse();
  if (!Number.isFinite(result.value.si)) throw new NotMath("not finite");
  return result;
}

export { alternatives, currencyCode, BY_SYMBOL };
