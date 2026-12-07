import assert from "node:assert/strict";
import { test } from "node:test";
import { answer, fraction, isBareNumber, type Options } from "../src/engine.ts";

// 2026-12-07 as UTC midnight, in seconds.
const TODAY = Date.UTC(2026, 11, 7) / 1000;
// Euros per unit: 1 USD = 0.8 EUR, 1 GBP = 1.2 EUR.
const RATES = new Map([["EUR", 1], ["USD", 0.8], ["GBP", 1.2], ["JPY", 0.0064]]);
const options: Options = { rates: RATES, today: TODAY, separators: "en" };

/** The first row's text without "= ". */
const first = (text: string, o: Options = options) => {
  const rows = answer(text, o).rows;
  assert.ok(rows.length > 0, `no answer for ${JSON.stringify(text)}`);
  return rows[0].title.replace(/^= /, "");
};
const nothing = (text: string) => assert.deepEqual(answer(text, options), { rows: [], needsRates: false }, text);

test("arithmetic follows precedence and hides binary noise", () => {
  assert.equal(first("2+3*4"), "14");
  assert.equal(first("(2+3)*4"), "20");
  assert.equal(first("0.1 + 0.2"), "0.3");
  assert.equal(first("-2^2"), "-4");
  assert.equal(first("2^3^2"), "512");
  assert.equal(first("10 / 4"), "2.5");
  assert.equal(first("7 mod 3"), "1");
  assert.equal(first("-7 mod 3"), "2");
  assert.equal(first("2(3+4)"), "14");
  assert.equal(first("3 × 4 ÷ 2 − 1"), "5");
  assert.equal(first("1,234,567 + 1"), "1,234,568");
});

test("integers stay exact however large", () => {
  assert.equal(answer("2^64", options).rows[0].copy, "18446744073709551616");
  assert.equal(answer("30!", options).rows[0].copy, "265252859812191058636308480000000");
  assert.equal(first("2^64"), "18,446,744,073,709,551,616");
  assert.equal(first("2^100"), "1.267650600 × 10³⁰".replace("1.267650600", "1.2676506"));
  assert.equal(first("ncr(52, 5)"), "2,598,960");
  assert.equal(first("gcd(84, 36)"), "12");
  assert.equal(first("lcm(4, 6)"), "12");
});

test("functions, constants and implicit products", () => {
  assert.equal(first("sqrt(16) + 9"), "13");
  assert.equal(first("sqrt 2"), "1.41421356237");
  assert.equal(first("2pi"), "6.28318530718");
  assert.equal(first("sin(30°)"), "0.5");
  assert.equal(first("cos(pi)"), "-1");
  assert.equal(first("asin(1)"), "90°");
  assert.equal(first("log(1000)"), "3");
  assert.equal(first("ln(e)"), "1");
  assert.equal(first("max(3, 9, 4)"), "9");
  assert.equal(first("round(2.567, 2)"), "2.57");
  assert.equal(first("5!"), "120");
});

test("percentages read the way people say them", () => {
  assert.equal(first("240 + 15%"), "276");
  assert.equal(first("240 - 15%"), "204");
  assert.equal(first("15% of 240"), "36");
  assert.equal(first("15% de 240"), "36");
  assert.equal(first("50 * 10%"), "5");
  assert.equal(first("0.25 in %"), "25%");
});

test("words in English and Spanish", () => {
  assert.equal(first("3 plus 4 times 2"), "11");
  assert.equal(first("10 menos 4 por 2"), "2");
  assert.equal(first("9 al cuadrado"), "81");
  assert.equal(first("raíz de 81"), "9");
  assert.equal(first("what is 6 times 7?"), "42");
  assert.equal(first("cuánto es 20 dividido entre 4"), "5");
  assert.equal(first("la mitad de 30"), "15");
  assert.equal(first("2+2="), "4");
});

test("units convert and combine", () => {
  assert.equal(first("5 km in mi"), "3.10685596119 mi");
  assert.equal(first("5 km a millas"), "3.10685596119 mi");
  assert.equal(first("100 °F in °C"), "37.7777777778°C");
  assert.equal(first("100 F to C"), "37.7777777778°C");
  assert.equal(first("-40 °C in °F"), "-40°F");
  assert.equal(first("20 °C + 5 °C"), "25°C");
  assert.equal(first("60 km / 2 h"), "30 km/h");
  assert.equal(first("100 km/h in mph"), "62.1371192237 mph");
  assert.equal(first("3 km + 200 m"), "3.2 km");
  assert.equal(first("5 kg * 9.81 m/s^2 in N"), "49.05 N");
  assert.equal(first("6 in in cm"), "15.24 cm");
  assert.equal(first("1 GiB in MB"), "1,073.741824 MB");
  assert.equal(first("2 m2 in ft2"), "21.5278208334 ft²");
  assert.equal(first("1 ha in m^2"), "10,000 m²");
  assert.equal(first("90 km por hora en m/s"), "25 m/s");
  assert.equal(first("1 kWh in kJ"), "3,600 kJ");
});

test("a quantity on its own offers other units, a lone number nothing", () => {
  const rows = answer("5 km", options).rows;
  assert.equal(rows[0].title, "= 5 km");
  assert.ok(rows.some((r) => r.title === "= 3.10685596119 mi"));
  nothing("42");
  nothing("km");
});

test("number bases, fractions, roman numerals and scientific notation", () => {
  assert.equal(first("255 in hex"), "0xFF");
  assert.equal(first("0xff + 1"), "256");
  assert.equal(first("10 in bin"), "0b1010");
  assert.equal(first("0b1010 in dec"), "10");
  assert.equal(first("0.75 in fraction"), "3/4");
  assert.equal(first("2026 in roman"), "MMXXVI");
  assert.equal(first("123456 in sci"), "1.23456 × 10⁵");
  assert.equal(fraction(1 / 3), "1/3");
  assert.throws(() => fraction(Math.PI));
});

test("currencies need rates, and convert with them", () => {
  assert.deepEqual(answer("20 usd in eur", { ...options, rates: new Map() }), { rows: [], needsRates: true });
  assert.equal(first("20 usd in eur"), "16.00 EUR");
  assert.equal(first("$20 to €"), "16.00 EUR");
  assert.equal(first("10 £ + 5 €"), "14.17 GBP");
  const rows = answer("100 eur in usd", options).rows;
  assert.equal(rows[0].title, "= 125.00 USD");
  assert.equal(rows[1].title, "= 1 EUR = 1.25 USD");
  assert.equal(answer("1 usd in jpy", options).rows[1].title, "= 1 USD = 125 JPY");
});

test("dates add durations and subtract to days", () => {
  assert.equal(first("2026-12-25 - today"), "18 d");
  assert.equal(first("today + 3 weeks"), "Mon, 28 Dec 2026");
  assert.equal(first("days until 2027-01-01"), "25 d");
  assert.equal(first("días hasta 2027-01-01"), "25 d");
  assert.equal(answer("tomorrow", options).rows[0].copy, "2026-12-08");
  nothing("2026-02-30 + 1 d");
});

test("Spanish separators", () => {
  const es = { ...options, separators: "es" as const };
  assert.equal(first("1234.5 * 2", es), "2.469");
  assert.equal(first("1,5 + 1", es), "2,5");
});

test("anything that is not a calculation gets no rows", () => {
  for (const text of ["windows 11", "iphone 15 pro", "hello", "2024 election", "c++", "f(x)", "1/0", "5 km + 3 kg", "h2o", "a b c", "", "((", "sqrt(-1)", "x".repeat(600)]) {
    nothing(text);
  }
});

test("copying takes the plain value", () => {
  assert.equal(answer("1000 * 1000", options).rows[0].copy, "1000000");
  assert.equal(answer("5 km in mi", options).rows[0].copy, "3.10685596119 mi");
});

test("fractions of units, mixed units and everyday durations", () => {
  assert.equal(first("1/2 cup in ml"), "118.29411825 mL");
  assert.equal(first("2 h 30 min in min"), "150 min");
  assert.equal(first("5 ft 11 in in cm"), "180.34 cm");
  assert.equal(first("30 days from today"), "Wed, 6 Jan 2027");
  assert.equal(first("hace 7 días"), "Mon, 30 Nov 2026");
  assert.equal(first("2 weeks ago"), "Mon, 23 Nov 2026");
});

test("symbols in the wrong case still convert, and food calories are kilocalories", () => {
  assert.equal(first("500 calories in kj"), "2,092 kJ");
  assert.equal(first("60 w * 3 h in kWh"), "0.18 kWh");
});

test("a unit before a number is no product, and alternatives stay readable", () => {
  for (const text of ["c 3", "t 4", "s 10", "km 5"]) nothing(text);
  const rows = answer("5 in", options).rows;
  assert.ok(rows.length <= 4);
  assert.ok(!rows.some((r) => r.title.includes("km") || r.title.includes("mi")), rows.map((r) => r.title).join());
  assert.deepEqual(answer("100 usd", options).rows.map((r) => r.title), ["= 100.00 USD", "= 80.00 EUR", "= 66.67 GBP"]);
});

test("a bare number is not a calculation, anything with an operator, unit or word is", () => {
  for (const text of ["2024", " 15 ", "-3", "+7", "1,234.5", "1.234,5", "1 000 000", "3 141"]) {
    assert.equal(isBareNumber(text), true, text);
  }
  for (const text of ["2+2", "15%", "5 km", "2^10", "iphone 15", "15 de 240", "0x1f", "", "pi", "1e3"]) {
    assert.equal(isBareNumber(text), false, text);
  }
});
