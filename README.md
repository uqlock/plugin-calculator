<p align="center"><img src="icon.png" width="96" height="96" alt=""></p>

# Calculator

Answers in the address bar of [Nyzuri Browser](https://github.com/uqlock/browser),
after `=` (or the keyword `calc`):
arithmetic, units, percentages, currencies, dates and number bases, written the way you
would say them, in English or Spanish. Choose an answer to copy it.

| You type | You get |
|---|---|
| `= 240 + 15%` | 276 |
| `= 15% de 240` | 36 |
| `= 2^64` | 18,446,744,073,709,551,616 (exact) |
| `= 60 km / 2 h` | 30 km/h |
| `= 5 kg * 9.81 m/s^2 in N` | 49.05 N |
| `= 1/2 cup in ml` | 118.29411825 mL |
| `= 2 h 30 min in min` | 150 min |
| `= 100 °F in °C` | 37.7777777778°C |
| `= 20 usd in eur` | the amount at today's reference rate |
| `= días hasta 2027-01-01` | the days left |
| `= hoy + 3 semanas` | the date |
| `= 255 in hex` | 0xFF |
| `= 2026 in roman` | MMXXVI |
| `= cuánto es 20 dividido entre 4` | 5 |

## What it understands

- **Numbers**: `+ - * / ^ mod !`, `×`, `÷`, `²`, parentheses, implicit products (`2pi`,
  `3(4 + 5)`), `0x`, `0b`, `0o`, scientific notation, thousands separators. Whole
  numbers stay exact however large they get.
- **Functions**: `sqrt`, `cbrt`, `abs`, `round`, `floor`, `ceil`, `exp`, `ln`, `log`,
  `sin`, `cos`, `tan` (radians, or degrees with `°`), their inverses, `min`, `max`,
  `gcd`, `lcm`, `ncr`, `npr`, `avg`, `sum`; constants `pi`, `e`, `tau`, `phi`.
- **Units** with dimensional analysis: length, mass, time, area, volume, speed,
  force, energy, power, pressure, temperature, electricity, frequency, data sizes and
  rates, angles. Units combine (`kg·m/s²`) and convert (`in`, `to`, `en`, `a`, `as`).
- **Percentages**: `x + 15%`, `x - 15%`, `15% of x`, `0.25 in %`.
- **Currencies**: about thirty, by code, symbol or name.
- **Dates**: ISO dates, `today`, `tomorrow`, `yesterday`, durations added and
  subtracted, `days until …`, `… ago`.
- **Words**: plus, minus, times, divided by, squared, square root of, half of, and
  their Spanish forms.

Anything that is not a calculation gets no answer, so ordinary searches are left
alone.

## Privacy

- `omnibox.keyword`: the plugin sees only what you type after `=` or its keyword,
  never anything else you type in the address bar, and nothing from private tabs.
- `clipboard.write`: to copy the answer you choose, only when you choose it.
- `net:api.frankfurter.dev` (optional): exchange rates are the European Central
  Bank's reference rates, served by [Frankfurter](https://frankfurter.dev). They are
  fetched once per session, the first time you type a currency, and the request
  carries nothing you typed. Without this permission everything except currencies
  works.
- `omnibox.suggest` (optional, off until you turn it on): answers while you type,
  without `=`, as in other browsers' address bars. The plugin then sees everything
  you type in the address bar outside private tabs and protected containers, and the
  browser asks you to confirm by holding the button. It stores nothing you type (it
  holds only the answers last shown, in memory, to copy them), answers only
  calculations (a bare number such as `2024` gets no answer), and the browser never
  puts its answer where Enter goes: Enter still opens or searches what you typed. If you also
  allowed exchange rates, it could in principle send what you type to
  api.frankfurter.dev; it sends only the request for the day's rates (`fetchRates` in
  `src/logic.ts`, the address in `src/rates.ts`).

## Install

From the official marketplace: Settings, Plugins, Marketplaces, Official, Calculator.

## Development

Needs Node 22.18 or later and [devkit](https://github.com/uqlock/devkit).

```sh
npm ci
npm run check   # type-check
npm test        # unit tests
npm run build   # devkit build: the plugin in dist/
```

`src/calc.ts` reads and evaluates, `src/units.ts` holds the units, `src/engine.ts`
formats the rows, and `src/rates.ts` checks the exchange rates; all are pure.
`src/logic.ts` connects them to the browser. The tests also run the engine without
`URL` and `TextDecoder`, which the plugin host does not have.

## License

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or
[MIT license](LICENSE-MIT) at your option.
