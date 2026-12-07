// The European Central Bank's reference rates, as Frankfurter serves them
// (`https://api.frankfurter.dev/v1/latest?base=EUR`): one request per session, and only
// once the user typed a currency. Pure: the logic fetches, this checks.

/** Where the rates come from. */
export const RATES_URL = "https://api.frankfurter.dev/v1/latest?base=EUR";

/**
 * `bytes` as UTF-8 text (the plugin host has no `TextDecoder`); malformed sequences
 * are refused.
 */
export function utf8(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i];
    const length = b < 0x80 ? 1 : b >= 0xc2 && b < 0xe0 ? 2 : b >= 0xe0 && b < 0xf0 ? 3 : b >= 0xf0 && b < 0xf5 ? 4 : 0;
    if (length === 0 || i + length > bytes.length) throw new Error("the exchange rates are not UTF-8");
    let cp = length === 1 ? b : b & (0xff >> (length + 1));
    for (let k = 1; k < length; k++) {
      const c = bytes[i + k];
      if ((c & 0xc0) !== 0x80) throw new Error("the exchange rates are not UTF-8");
      cp = (cp << 6) | (c & 0x3f);
    }
    if ((length === 3 && (cp < 0x800 || (cp >= 0xd800 && cp < 0xe000))) || (length === 4 && (cp < 0x10000 || cp > 0x10ffff))) {
      throw new Error("the exchange rates are not UTF-8");
    }
    out += String.fromCodePoint(cp);
    i += length;
  }
  return out;
}

/** Most currencies accepted from one answer. */
const MAX_RATES = 64;

/**
 * Euros per unit of each currency in `body` (Frankfurter gives units per euro), or an
 * error saying what is wrong with it.
 */
export function parseRates(body: string): Map<string, number> {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error("the exchange rates are not JSON");
  }
  const rates = (json as { base?: unknown; rates?: unknown }).rates;
  if ((json as { base?: unknown }).base !== "EUR" || typeof rates !== "object" || rates === null) {
    throw new Error("the exchange rates are not based on the euro");
  }
  const entries = Object.entries(rates as Record<string, unknown>);
  if (entries.length === 0 || entries.length > MAX_RATES) throw new Error("the exchange rates have an unexpected size");
  const out = new Map<string, number>([["EUR", 1]]);
  for (const [code, perEuro] of entries) {
    if (!/^[A-Z]{3}$/.test(code) || typeof perEuro !== "number" || !Number.isFinite(perEuro) || perEuro <= 0) {
      throw new Error(`the exchange rate of ${code.slice(0, 8)} is not a positive number`);
    }
    out.set(code, 1 / perEuro);
  }
  return out;
}
