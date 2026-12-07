import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRates, utf8 } from "../src/rates.ts";

test("rates per euro become euros per unit, with the euro itself", () => {
  const rates = parseRates('{"amount":1.0,"base":"EUR","date":"2026-12-04","rates":{"USD":1.25,"JPY":160}}');
  assert.equal(rates.get("EUR"), 1);
  assert.equal(rates.get("USD"), 0.8);
  assert.equal(rates.get("JPY"), 1 / 160);
});

test("anything else is refused", () => {
  for (const body of [
    "not json",
    '{"base":"USD","rates":{"EUR":0.8}}',
    '{"base":"EUR"}',
    '{"base":"EUR","rates":{}}',
    '{"base":"EUR","rates":{"USD":0}}',
    '{"base":"EUR","rates":{"USD":-1}}',
    '{"base":"EUR","rates":{"USD":"1.2"}}',
    '{"base":"EUR","rates":{"usd":1.2}}',
    '{"base":"EUR","rates":{"__proto__x":1}}',
  ]) {
    assert.throws(() => parseRates(body), Error, body);
  }
});

test("UTF-8 decodes like TextDecoder and refuses malformed bytes", () => {
  const text = '{"€":"ü","x":"𝄞"}';
  assert.equal(utf8(new TextEncoder().encode(text)), text);
  for (const bad of [[0xc0, 0x80], [0xe0, 0x80, 0x80], [0xed, 0xa0, 0x80], [0xf5, 0x80, 0x80, 0x80], [0xe2, 0x82], [0x80]]) {
    assert.throws(() => utf8(new Uint8Array(bad)), Error, String(bad));
  }
});
