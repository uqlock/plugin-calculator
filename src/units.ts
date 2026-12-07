// Units the calculator knows, by dimension. A quantity is kept in SI base units
// (`factor` converts from the unit, `offset` shifts absolute temperatures); the unit it
// was written in only decides how it is shown.

/** Exponents of the base dimensions, in the order of `DIMENSIONS`. */
export type Dims = readonly number[];

/**
 * Length, mass, time, current, temperature, amount, luminosity, information (bits),
 * money (euros) and angle (radians). Angle and information are dimensions of their own
 * so that `30°` stays an angle and `8 bit` never turns into a plain 8.
 */
export const DIMENSIONS = ["L", "M", "T", "I", "Θ", "N", "J", "D", "C", "A"] as const;

export interface Unit {
  /** How the unit is shown. */
  symbol: string;
  dims: Dims;
  /** Size of one unit in SI base units. */
  factor: number;
  /** For absolute temperatures: SI value of zero in this unit. */
  offset?: number;
  /** Shown with no space before it (`30°`, `5%`). */
  tight?: boolean;
}

const dims = (spec: Partial<Record<(typeof DIMENSIONS)[number], number>>): Dims =>
  DIMENSIONS.map((d) => spec[d] ?? 0);

export const sameDims = (a: Dims, b: Dims) => a.every((x, i) => x === b[i]);
export const isDimensionless = (d: Dims) => d.every((x) => x === 0);

const L = dims({ L: 1 });
const M = dims({ M: 1 });
const T = dims({ T: 1 });
const AREA = dims({ L: 2 });
const VOLUME = dims({ L: 3 });
const SPEED = dims({ L: 1, T: -1 });
const ACCEL = dims({ L: 1, T: -2 });
const FORCE = dims({ M: 1, L: 1, T: -2 });
const ENERGY = dims({ M: 1, L: 2, T: -2 });
const POWER = dims({ M: 1, L: 2, T: -3 });
const PRESSURE = dims({ M: 1, L: -1, T: -2 });
const FREQ = dims({ T: -1 });
const CURRENT = dims({ I: 1 });
const VOLT = dims({ M: 1, L: 2, T: -3, I: -1 });
const OHM = dims({ M: 1, L: 2, T: -3, I: -2 });
const CHARGE = dims({ I: 1, T: 1 });
const TEMP = dims({ Θ: 1 });
const DATA = dims({ D: 1 });
const RATE = dims({ D: 1, T: -1 });
const ANGLE = dims({ A: 1 });
export const MONEY = dims({ C: 1 });

interface Spec {
  symbol: string;
  dims: Dims;
  factor: number;
  offset?: number;
  tight?: boolean;
  /** Spellings matched exactly (case matters: `mm` and `Mm`, `b` and `B`). */
  exact?: string[];
  /** Spellings matched in any case: names, plurals, Spanish. */
  names?: string[];
}

const u = (symbol: string, d: Dims, factor: number, exact: string[] = [], names: string[] = [], extra: Partial<Spec> = {}): Spec => ({
  symbol,
  dims: d,
  factor,
  exact: [symbol, ...exact],
  names,
  ...extra,
});

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;
const YEAR = 365.2425 * DAY;
const INCH = 0.0254;
const FOOT = 12 * INCH;
const POUND = 0.45359237;
const GALLON = 3.785411784e-3;
const CALORIE = 4.184;

const SPECS: Spec[] = [
  // Length
  u("m", L, 1, [], ["meter", "meters", "metre", "metres", "metro", "metros"]),
  u("km", L, 1e3, ["Km", "KM"], ["kilometer", "kilometers", "kilometre", "kilometres", "kilómetro", "kilómetros", "kilometro", "kilometros"]),
  u("cm", L, 1e-2, [], ["centimeter", "centimeters", "centimetre", "centimetres", "centímetro", "centímetros", "centimetro", "centimetros"]),
  u("mm", L, 1e-3, [], ["millimeter", "millimeters", "millimetre", "millimetres", "milímetro", "milímetros", "milimetro", "milimetros"]),
  u("µm", L, 1e-6, ["um", "μm"], ["micrometer", "micrometers", "micron", "microns", "micra", "micras"]),
  u("nm", L, 1e-9, [], ["nanometer", "nanometers", "nanómetro", "nanómetros"]),
  u("mi", L, 1609.344, [], ["mile", "miles", "milla", "millas"]),
  u("yd", L, 0.9144, [], ["yard", "yards", "yarda", "yardas"]),
  u("ft", L, FOOT, ["′"], ["foot", "feet", "pie", "pies"]),
  u("in", L, INCH, ["″"], ["inch", "inches", "pulgada", "pulgadas"]),
  u("nmi", L, 1852, [], ["nautical mile", "nautical miles", "milla náutica", "millas náuticas"]),
  u("au", L, 149597870700, ["AU"], ["astronomical unit", "astronomical units"]),
  u("ly", L, 9460730472580800, [], ["light year", "light years", "lightyear", "lightyears", "año luz", "años luz"]),
  u("pc", L, 3.0856775814913673e16, [], ["parsec", "parsecs"]),

  // Mass
  u("kg", M, 1, [], ["kilogram", "kilograms", "kilogramo", "kilogramos", "kilo", "kilos"]),
  u("g", M, 1e-3, [], ["gram", "grams", "gramo", "gramos"]),
  u("mg", M, 1e-6, [], ["milligram", "milligrams", "miligramo", "miligramos"]),
  u("µg", M, 1e-9, ["ug", "mcg"], ["microgram", "micrograms", "microgramo", "microgramos"]),
  u("t", M, 1e3, [], ["tonne", "tonnes", "metric ton", "metric tons", "tonelada", "toneladas"]),
  u("lb", M, POUND, ["lbs"], ["pound", "pounds", "libra", "libras"]),
  u("oz", M, POUND / 16, [], ["ounce", "ounces", "onza", "onzas"]),
  u("st", M, 14 * POUND, [], ["stone", "stones"]),
  u("ct", M, 2e-4, [], ["carat", "carats", "quilate", "quilates"]),

  // Time
  u("s", T, 1, ["sec", "secs"], ["second", "seconds", "segundo", "segundos", "seg"]),
  u("ms", T, 1e-3, [], ["millisecond", "milliseconds", "milisegundo", "milisegundos"]),
  u("µs", T, 1e-6, ["us", "μs"], ["microsecond", "microseconds", "microsegundo", "microsegundos"]),
  u("ns", T, 1e-9, [], ["nanosecond", "nanoseconds", "nanosegundo", "nanosegundos"]),
  u("min", T, MINUTE, ["mins"], ["minute", "minutes", "minuto", "minutos"]),
  u("h", T, HOUR, ["hr", "hrs"], ["hour", "hours", "hora", "horas"]),
  u("d", T, DAY, [], ["day", "days", "día", "días", "dia", "dias"]),
  u("wk", T, 7 * DAY, [], ["week", "weeks", "semana", "semanas"]),
  u("mo", T, YEAR / 12, [], ["month", "months", "mes", "meses"]),
  u("yr", T, YEAR, ["y"], ["year", "years", "año", "años"]),

  // Area and volume
  u("ha", AREA, 1e4, [], ["hectare", "hectares", "hectárea", "hectáreas", "hectarea", "hectareas"]),
  u("acre", AREA, 4046.8564224, [], ["acres", "acre", "acres"]),
  u("L", VOLUME, 1e-3, ["l"], ["liter", "liters", "litre", "litres", "litro", "litros"]),
  u("mL", VOLUME, 1e-6, ["ml"], ["milliliter", "milliliters", "millilitre", "millilitres", "mililitro", "mililitros"]),
  u("cL", VOLUME, 1e-5, ["cl"], ["centiliter", "centiliters", "centilitro", "centilitros"]),
  u("dL", VOLUME, 1e-4, ["dl"], ["deciliter", "deciliters", "decilitro", "decilitros"]),
  u("gal", VOLUME, GALLON, [], ["gallon", "gallons", "galón", "galones", "galon"]),
  u("qt", VOLUME, GALLON / 4, [], ["quart", "quarts"]),
  u("pt", VOLUME, GALLON / 8, [], ["pint", "pints", "pinta", "pintas"]),
  u("cup", VOLUME, GALLON / 16, [], ["cups", "taza", "tazas"]),
  u("fl oz", VOLUME, GALLON / 128, ["floz"], ["fluid ounce", "fluid ounces"]),
  u("tbsp", VOLUME, GALLON / 256, [], ["tablespoon", "tablespoons", "cucharada", "cucharadas"]),
  u("tsp", VOLUME, GALLON / 768, [], ["teaspoon", "teaspoons", "cucharadita", "cucharaditas"]),

  // Speed and acceleration
  u("km/h", SPEED, 1e3 / HOUR, ["kmh", "kph", "km/hr"], []),
  u("mph", SPEED, 1609.344 / HOUR, [], []),
  u("kn", SPEED, 1852 / HOUR, ["kt"], ["knot", "knots", "nudo", "nudos"]),
  u("c", SPEED, 299792458, [], ["speed of light", "velocidad de la luz"]),
  u("g₀", ACCEL, 9.80665, ["gn"], ["standard gravity", "gravedad"]),

  // Force, energy, power, pressure
  u("N", FORCE, 1, [], ["newton", "newtons"]),
  u("kN", FORCE, 1e3, [], ["kilonewton", "kilonewtons"]),
  u("lbf", FORCE, POUND * 9.80665, [], ["pound-force"]),
  u("J", ENERGY, 1, [], ["joule", "joules", "julio", "julios"]),
  u("kJ", ENERGY, 1e3, [], ["kilojoule", "kilojoules"]),
  u("MJ", ENERGY, 1e6, [], ["megajoule", "megajoules"]),
  // "Calories" in everyday speech are food calories, kilocalories; `cal` is the small one.
  u("cal", ENERGY, CALORIE, [], []),
  u("kcal", ENERGY, 1e3 * CALORIE, ["Cal"], ["kilocalorie", "kilocalories", "kilocaloría", "kilocalorías", "calorie", "calories", "caloría", "calorías", "caloria", "calorias"]),
  u("Wh", ENERGY, HOUR, [], ["watt hour", "watt hours"]),
  u("kWh", ENERGY, 1e3 * HOUR, ["kwh"], ["kilowatt hour", "kilowatt hours", "kilovatio hora", "kilovatios hora"]),
  u("MWh", ENERGY, 1e6 * HOUR, [], []),
  u("eV", ENERGY, 1.602176634e-19, [], ["electronvolt", "electronvolts"]),
  u("BTU", ENERGY, 1055.05585262, ["btu"], []),
  u("W", POWER, 1, [], ["watt", "watts", "vatio", "vatios"]),
  u("kW", POWER, 1e3, ["kw"], ["kilowatt", "kilowatts", "kilovatio", "kilovatios"]),
  u("MW", POWER, 1e6, [], ["megawatt", "megawatts"]),
  u("GW", POWER, 1e9, [], ["gigawatt", "gigawatts"]),
  u("hp", POWER, 745.69987158227022, [], ["horsepower"]),
  u("CV", POWER, 735.49875, [], ["caballo de vapor", "caballos de vapor", "caballos", "cv"]),
  u("Pa", PRESSURE, 1, [], ["pascal", "pascals"]),
  u("hPa", PRESSURE, 100, [], ["hectopascal", "hectopascals"]),
  u("kPa", PRESSURE, 1e3, [], ["kilopascal", "kilopascals"]),
  u("MPa", PRESSURE, 1e6, [], ["megapascal", "megapascals"]),
  u("bar", PRESSURE, 1e5, [], ["bars"]),
  u("mbar", PRESSURE, 100, [], ["millibar", "millibars"]),
  u("atm", PRESSURE, 101325, [], ["atmosphere", "atmospheres", "atmósfera", "atmósferas"]),
  u("psi", PRESSURE, POUND * 9.80665 / (INCH * INCH), [], []),
  u("mmHg", PRESSURE, 133.322387415, [], []),

  // Electricity and frequency
  u("A", CURRENT, 1, ["amp", "amps"], ["ampere", "amperes", "amperio", "amperios"]),
  u("mA", CURRENT, 1e-3, [], ["milliampere", "milliamperes", "miliamperio", "miliamperios"]),
  u("V", VOLT, 1, [], ["volt", "volts", "voltio", "voltios"]),
  u("mV", VOLT, 1e-3, [], ["millivolt", "millivolts"]),
  u("kV", VOLT, 1e3, [], ["kilovolt", "kilovolts"]),
  u("Ω", OHM, 1, ["ohm", "ohms"], ["ohmio", "ohmios"]),
  u("kΩ", OHM, 1e3, ["kohm"], []),
  u("Ah", CHARGE, HOUR, [], ["amp hour", "amp hours"]),
  u("mAh", CHARGE, 3.6, ["mah"], []),
  u("Hz", FREQ, 1, ["hz"], ["hertz", "hercio", "hercios"]),
  u("kHz", FREQ, 1e3, ["khz"], ["kilohertz"]),
  u("MHz", FREQ, 1e6, ["mhz"], ["megahertz"]),
  u("GHz", FREQ, 1e9, ["ghz"], ["gigahertz"]),
  u("rpm", FREQ, 1 / 60, ["RPM"], []),

  // Temperature: absolute in conversions, a difference in sums.
  u("°C", TEMP, 1, ["C", "ºC", "℃"], ["celsius", "degree celsius", "degrees celsius", "grado celsius", "grados celsius", "centígrados", "centigrados"], { offset: 273.15, tight: true }),
  u("°F", TEMP, 5 / 9, ["F", "ºF", "℉"], ["fahrenheit", "degree fahrenheit", "degrees fahrenheit", "grados fahrenheit"], { offset: 273.15 - (32 * 5) / 9, tight: true }),
  u("K", TEMP, 1, [], ["kelvin", "kelvins"], { offset: 0 }),

  // Information: bits, decimal and binary multiples. Lowercase `mb` means megabytes,
  // as people write it.
  u("bit", DATA, 1, ["b"], ["bits"]),
  u("B", DATA, 8, [], ["byte", "bytes"]),
  u("kB", DATA, 8e3, ["KB", "kb"], ["kilobyte", "kilobytes"]),
  u("MB", DATA, 8e6, ["mb"], ["megabyte", "megabytes"]),
  u("GB", DATA, 8e9, ["gb"], ["gigabyte", "gigabytes"]),
  u("TB", DATA, 8e12, ["tb"], ["terabyte", "terabytes"]),
  u("PB", DATA, 8e15, ["pb"], ["petabyte", "petabytes"]),
  u("KiB", DATA, 8 * 1024, ["kib"], ["kibibyte", "kibibytes"]),
  u("MiB", DATA, 8 * 1024 ** 2, ["mib"], ["mebibyte", "mebibytes"]),
  u("GiB", DATA, 8 * 1024 ** 3, ["gib"], ["gibibyte", "gibibytes"]),
  u("TiB", DATA, 8 * 1024 ** 4, ["tib"], ["tebibyte", "tebibytes"]),
  u("kbit", DATA, 1e3, ["Kb", "kbit"], ["kilobit", "kilobits"]),
  u("Mbit", DATA, 1e6, ["Mb"], ["megabit", "megabits"]),
  u("Gbit", DATA, 1e9, ["Gb"], ["gigabit", "gigabits"]),
  u("bps", RATE, 1, [], []),
  u("kbps", RATE, 1e3, ["Kbps"], []),
  u("Mbps", RATE, 1e6, ["mbps"], []),
  u("Gbps", RATE, 1e9, ["gbps"], []),
  u("MB/s", RATE, 8e6, ["MBps"], []),
  u("GB/s", RATE, 8e9, ["GBps"], []),

  // Angle
  u("rad", ANGLE, 1, [], ["radian", "radians", "radián", "radianes"]),
  u("°", ANGLE, Math.PI / 180, ["º", "deg"], ["degree", "degrees", "grado", "grados"], { tight: true }),
  u("grad", ANGLE, Math.PI / 200, ["gon"], ["gradian", "gradians"]),
  u("turn", ANGLE, 2 * Math.PI, [], ["turns", "revolution", "revolutions", "vuelta", "vueltas"]),
  u("′", ANGLE, Math.PI / 10800, ["arcmin"], ["arcminute", "arcminutes"]),
];

/** Currencies: ISO codes, plus symbols and names people type. */
export const CURRENCY_NAMES: Record<string, string[]> = {
  EUR: ["€", "euro", "euros"],
  USD: ["$", "us$", "dollar", "dollars", "dólar", "dólares", "dolar", "dolares"],
  GBP: ["£", "pound sterling", "pounds sterling", "libra esterlina", "libras esterlinas"],
  JPY: ["¥", "yen", "yenes"],
  CHF: ["franc", "francs", "franco suizo", "francos suizos"],
  CNY: ["yuan", "renminbi", "yuanes"],
  MXN: ["peso mexicano", "pesos mexicanos"],
  BRL: ["real", "reais", "reales"],
  INR: ["₹", "rupee", "rupees", "rupia", "rupias"],
  KRW: ["₩", "won"],
  TRY: ["₺", "lira", "liras"],
  PLN: ["zł", "zloty", "zlotys"],
  SEK: ["swedish krona", "corona sueca", "coronas suecas"],
  NOK: ["norwegian krone", "corona noruega", "coronas noruegas"],
  DKK: ["danish krone", "corona danesa", "coronas danesas"],
  CAD: ["c$", "canadian dollar", "canadian dollars"],
  AUD: ["a$", "australian dollar", "australian dollars"],
};

/** Exact spellings, then lowercase spellings, to units. */
const EXACT = new Map<string, Unit>();
const FOLDED = new Map<string, Unit>();
for (const spec of SPECS) {
  const unit: Unit = { symbol: spec.symbol, dims: spec.dims, factor: spec.factor, offset: spec.offset, tight: spec.tight };
  for (const s of spec.exact ?? []) EXACT.set(s, unit);
  for (const n of spec.names ?? []) FOLDED.set(n.toLowerCase(), unit);
}

const SYMBOLS_FOLDED = new Map<string, Set<Unit>>();
for (const [spelling, unit] of EXACT) {
  const key = spelling.toLowerCase();
  const set = SYMBOLS_FOLDED.get(key) ?? new Set<Unit>();
  set.add(unit);
  SYMBOLS_FOLDED.set(key, set);
}

/** Every built-in unit, by symbol, for the alternatives the calculator offers. */
export const BY_SYMBOL = new Map<string, Unit>([...EXACT.values()].map((unit) => [unit.symbol, unit]));

/**
 * Euros per unit of each currency, from the latest rates; empty until they arrived.
 * A currency unit's `factor` is its value in euros.
 */
export type Rates = ReadonlyMap<string, number>;

/** The unit spelt `word`, or undefined. `rates` adds the currencies it knows. */
export function lookup(word: string, rates: Rates): Unit | undefined {
  const exact = EXACT.get(word);
  if (exact) return exact;
  const folded = word.toLowerCase();
  const named = FOLDED.get(folded);
  if (named) return named;
  // `kj`, `w`: a symbol in the wrong case, when only one unit is spelt that way.
  const symbols = SYMBOLS_FOLDED.get(folded);
  if (symbols && symbols.size === 1) return [...symbols][0];
  const code = currencyCode(word);
  if (code !== undefined) {
    const euros = rates.get(code);
    // A currency without a rate is still a currency: the caller asks for rates.
    return { symbol: code, dims: MONEY, factor: euros ?? Number.NaN };
  }
  return undefined;
}

/** The ISO code of the currency spelt `word`, or undefined. */
export function currencyCode(word: string): string | undefined {
  const upper = word.toUpperCase();
  if (/^[A-Z]{3}$/.test(upper) && (upper in CURRENCY_NAMES || KNOWN_CODES.has(upper))) return upper;
  const folded = word.toLowerCase();
  for (const [code, names] of Object.entries(CURRENCY_NAMES)) {
    if (names.includes(folded)) return code;
  }
  return undefined;
}

/** ISO codes the European Central Bank publishes reference rates for. */
const KNOWN_CODES = new Set([
  "EUR", "USD", "JPY", "BGN", "CZK", "DKK", "GBP", "HUF", "PLN", "RON", "SEK", "CHF", "ISK", "NOK", "TRY",
  "AUD", "BRL", "CAD", "CNY", "HKD", "IDR", "ILS", "INR", "KRW", "MXN", "MYR", "NZD", "PHP", "SGD", "THB", "ZAR",
]);

/** Common units shown as alternatives for a result of dimension `d`. */
export function alternatives(d: Dims): string[] {
  const table: [Dims, string[]][] = [
    [L, ["m", "km", "cm", "mi", "ft", "in"]],
    [M, ["kg", "g", "lb", "oz"]],
    [T, ["s", "min", "h", "d"]],
    [AREA, ["ha", "acre"]],
    [VOLUME, ["L", "mL", "gal", "cup"]],
    [SPEED, ["km/h", "mph", "kn"]],
    [ENERGY, ["kJ", "kcal", "kWh"]],
    [POWER, ["W", "kW", "hp", "CV"]],
    [PRESSURE, ["bar", "psi", "atm", "kPa"]],
    [TEMP, ["°C", "°F", "K"]],
    [DATA, ["MB", "GB", "MiB", "GiB"]],
    [RATE, ["Mbps", "MB/s"]],
    [ANGLE, ["°", "rad"]],
    [FORCE, ["N", "lbf"]],
  ];
  return table.find(([dd]) => sameDims(dd, d))?.[1] ?? [];
}
