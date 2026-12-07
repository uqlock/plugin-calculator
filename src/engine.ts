// What the address bar shows for a calculation: the answer first, then the same value
// in other forms (other units, other currencies). Pure.

import { BY_SYMBOL, NeedsRates, NotMath, alternatives, dimensions, evaluate, shown, type Context, type Target, type Value } from "./calc.ts";
import { MONEY, isDimensionless, lookup, sameDims, type Unit } from "./units.ts";

/** A row: what it says, the text a choice copies, and its rank (0-100). */
export interface Row {
  title: string;
  detail: string;
  copy: string;
  score: number;
}

export interface Answer {
  rows: Row[];
  /** The input names a currency and the rates are missing: fetch them and ask again. */
  needsRates: boolean;
}

export interface Options extends Context {
  /** `1,234.5` or `1.234,5`. */
  separators: "en" | "es";
}

export const MAX_ROWS = 6;
const SUPER: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const superscript = (n: number) => String(n).split("").map((c) => SUPER[c] ?? c).join("");

/** `x` for reading (grouped) and for copying (plain). */
export function formatNumber(x: number, exact: bigint | undefined, separators: Options["separators"]): { text: string; copy: string } {
  const [group, point] = separators === "es" ? [".", ","] : [",", "."];
  const grouped = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  if (exact !== undefined) {
    const digits = (exact < 0n ? -exact : exact).toString();
    const sign = exact < 0n ? "-" : "";
    if (digits.length <= 24) return { text: sign + grouped(digits), copy: sign + digits };
    const mantissa = `${digits[0]}${point}${digits.slice(1, 10).replace(/0+$/, "")}`.replace(new RegExp(`\\${point}$`), "");
    return { text: `${sign}${mantissa} × 10${superscript(digits.length - 1)}`, copy: sign + digits };
  }
  if (!Number.isFinite(x)) throw new NotMath("not finite");
  if (x === 0) return { text: "0", copy: "0" };
  const a = Math.abs(x);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = x.toExponential(9).split("e");
    const mantissa = m.replace(/\.?0+$/, "").replace(".", point);
    return { text: `${mantissa} × 10${superscript(Number(e))}`, copy: `${m.replace(/\.?0+$/, "")}e${Number(e)}` };
  }
  // Twelve significant digits hide binary noise (0.1 + 0.2 is 0.3).
  const plain = String(Number(x.toPrecision(12)));
  const [int, frac] = plain.replace("-", "").split(".");
  const sign = x < 0 ? "-" : "";
  return {
    text: sign + grouped(int) + (frac ? point + frac : ""),
    copy: plain,
  };
}

/** How `units` are written: `km/h`, `kg·m/s²`. */
export function formatUnits(units: Value["units"]): string {
  const part = ([u, e]: readonly [Unit, number]) => `${u.symbol}${Math.abs(e) === 1 ? "" : superscript(Math.abs(e))}`;
  const up = units.filter(([, e]) => e > 0).map(part);
  const down = units.filter(([, e]) => e < 0).map(part);
  if (!down.length) return up.join("·");
  const denominator = down.length > 1 ? `(${down.join("·")})` : down[0];
  return `${up.length ? up.join("·") : "1"}/${denominator}`;
}

function withUnit(n: { text: string; copy: string }, units: Value["units"]): { text: string; copy: string } {
  if (!units.length) return n;
  const symbol = formatUnits(units);
  const tight = units.length === 1 && units[0][1] === 1 && units[0][0].tight;
  const gap = tight ? "" : " ";
  return { text: `${n.text}${gap}${symbol}`, copy: `${n.copy}${gap}${symbol}` };
}

function quantity(v: Value, units: Value["units"], separators: Options["separators"]) {
  const x = shown(v, units);
  if (units.length === 1 && sameDims(units[0][0].dims, MONEY) && Math.abs(x) < 1e15) {
    // Money in cents: 18.52 EUR, not 18.5168039996 EUR.
    const cents = formatNumber(Math.round(x * 100) / 100, undefined, separators);
    const point = separators === "es" ? "," : ".";
    const [int, frac = ""] = cents.text.split(point);
    const [cint, cfrac = ""] = cents.copy.split(".");
    return withUnit({ text: `${int}${point}${frac.padEnd(2, "0")}`, copy: `${cint}.${cfrac.padEnd(2, "0")}` }, units);
  }
  const exact = v.exact !== undefined && !units.length ? v.exact : undefined;
  return withUnit(formatNumber(x, exact, separators), units);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDate(seconds: number): { text: string; copy: string } {
  const d = new Date(Math.round(seconds / 86400) * 86400 * 1000);
  const iso = d.toISOString().slice(0, 10);
  return { text: `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, copy: iso };
}

function integer(v: Value): bigint {
  if (!isDimensionless(dimensions(v)) || v.date) throw new NotMath("not a plain number");
  if (v.exact !== undefined) return v.exact;
  if (Number.isSafeInteger(v.si)) return BigInt(v.si);
  throw new NotMath("not a whole number");
}

function roman(n: bigint): string {
  if (n < 1n || n > 3999n) throw new NotMath("roman numerals go from 1 to 3999");
  const table: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let left = Number(n);
  let out = "";
  for (const [value, letters] of table) {
    while (left >= value) {
      out += letters;
      left -= value;
    }
  }
  return out;
}

/** The fraction closest to `x` with a denominator up to 10,000, if it is exact enough. */
export function fraction(x: number): string {
  let [h0, h1, k0, k1] = [0, 1, 1, 0];
  let r = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(r);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > 10000) throw new NotMath("no simple fraction");
    if (Math.abs(h1 / k1 - x) < 1e-12 * Math.max(1, Math.abs(x))) break;
    r = 1 / (r - a);
    if (!Number.isFinite(r)) break;
  }
  if (Math.abs(h1 / k1 - x) > 1e-9 * Math.max(1, Math.abs(x))) throw new NotMath("no simple fraction");
  return k1 === 1 ? `${h1}` : `${h1}/${k1}`;
}

function inTarget(v: Value, target: Target, separators: Options["separators"]): { text: string; copy: string } {
  switch (target.kind) {
    case "units": {
      const want = target.units.reduce((d, [u, e]) => d.map((x, i) => x + u.dims[i] * e), dimensions({ si: 0, units: [] }) as number[]);
      if (v.date) throw new NotMath("a date is not an amount");
      if (!sameDims(dimensions(v), want)) throw new NotMath("those units do not convert");
      return quantity(v, target.units, separators);
    }
    case "base": {
      const n = integer(v);
      const abs = n < 0n ? -n : n;
      const prefix = { 2: "0b", 8: "0o", 10: "", 16: "0x" }[target.base];
      const digits = abs.toString(target.base);
      const text = `${n < 0n ? "-" : ""}${prefix}${target.base === 16 ? digits.toUpperCase() : digits}`;
      return { text, copy: text };
    }
    case "scientific": {
      const [m, e] = v.si.toExponential(9).split("e");
      const mantissa = m.replace(/\.?0+$/, "");
      return { text: `${mantissa} × 10${superscript(Number(e))}`, copy: `${mantissa}e${Number(e)}` };
    }
    case "fraction": {
      const f = fraction(shown(v));
      return withUnit({ text: f, copy: f }, v.units);
    }
    case "roman": {
      const r = roman(integer(v));
      return { text: r, copy: r };
    }
    case "percent": {
      if (!isDimensionless(dimensions(v))) throw new NotMath("not a ratio");
      const n = formatNumber(v.si * 100, undefined, separators);
      return { text: `${n.text}%`, copy: `${n.copy}%` };
    }
  }
}

/** The rows for `text`, or none when it is not a calculation. */
export function answer(text: string, options: Options): Answer {
  try {
    return { rows: rows(text, options), needsRates: false };
  } catch (e) {
    if (e instanceof NeedsRates) return { rows: [], needsRates: true };
    if (e instanceof NotMath || e instanceof RangeError) return { rows: [], needsRates: false };
    throw e;
  }
}

function rows(text: string, options: Options): Row[] {
  const { value, target, computed } = evaluate(text, options);
  const echo = text.trim();
  const sep = options.separators;
  // A number on its own, or a word, is not a question; `5 km` is (it converts).
  if (!computed && !(value.units.length && /\d/.test(text))) return [];
  const out: Row[] = [];
  const push = (shown: { text: string; copy: string }, detail: string, score: number) => {
    if (out.length < MAX_ROWS && !out.some((r) => r.copy === shown.copy)) out.push({ title: `= ${shown.text}`, detail, copy: shown.copy, score });
  };
  if (value.date) {
    push(formatDate(value.si), echo, 95);
    const days = Math.round((value.si - options.today) / 86400);
    if (days !== 0) push({ text: `${Math.abs(days)} days ${days > 0 ? "from now" : "ago"}`, copy: String(days) }, echo, 70);
    return out;
  }
  if (target) {
    push(inTarget(value, target, sep), echo, 95);
    if (target.kind === "base" && target.base !== 10) push(formatNumber(Number(integer(value)), integer(value), sep), echo, 70);
    if (target.kind === "units" && sameDims(dimensions(value), MONEY) && target.units.length === 1) {
      // One unit of each currency in the other.
      const from = value.units[0]?.[0];
      const to = target.units[0][0];
      if (from && from !== to) {
        const rate = formatNumber(Number((from.factor / to.factor).toPrecision(6)), undefined, sep);
        push({ text: `1 ${from.symbol} = ${rate.text} ${to.symbol}`, copy: rate.copy }, "Reference rate of the European Central Bank", 60);
      }
    }
    return out;
  }
  push(quantity(value, value.units, sep), echo, computed ? 95 : 80);
  const d = dimensions(value);
  if (value.units.length) {
    // Other units where the number reads well, at most three.
    const others = sameDims(d, MONEY)
      ? ["EUR", "USD", "GBP"].map((code) => lookup(code, options.rates)).filter((u): u is Unit => u !== undefined && Number.isFinite(u.factor))
      : alternatives(d).map((symbol) => BY_SYMBOL.get(symbol)).filter((u): u is Unit => u !== undefined);
    let added = 0;
    for (const unit of others) {
      if (added >= 3 || (value.units.length === 1 && value.units[0][0].symbol === unit.symbol)) continue;
      const x = Math.abs(shown(value, [[unit, 1]]));
      if (x !== 0 && (x < 0.01 || x >= 1e7)) continue;
      push(quantity(value, [[unit, 1]], sep), echo, 70);
      added++;
    }
  }
  return out;
}

/**
 * Whether `text` is only a number (digits with an optional sign, decimal mark and group
 * separators): something people search for, not a calculation to answer while they type.
 */
export function isBareNumber(text: string): boolean {
  return /^[-+]?\d[\d.,_\s  ]*$/.test(text.trim());
}
