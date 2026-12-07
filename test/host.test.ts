import assert from "node:assert/strict";
import { test } from "node:test";

// The plugin host (QuickJS) has neither URL nor TextDecoder: the engine must not need them.
test("the engine answers without URL or TextDecoder", async () => {
  const saved = { URL: globalThis.URL, TextDecoder: globalThis.TextDecoder };
  // @ts-expect-error: removed on purpose, as in the plugin host.
  delete globalThis.URL;
  // @ts-expect-error: removed on purpose, as in the plugin host.
  delete globalThis.TextDecoder;
  try {
    const engine = await import(`../src/engine.ts?host=${Date.now()}`);
    const rows = "suggest" in engine
      ? engine.suggest("!gh tauri", { custom: engine.parseCustom(["my https://my.example.org/s?q={q}"]).bangs, wikiLanguage: "en" })
      : engine.answer("20 usd in eur + 5 km in m".split(" + ")[0], { rates: new Map([["EUR", 1], ["USD", 0.8]]), today: 0, separators: "en" }).rows;
    assert.ok(rows.length > 0);
  } finally {
    Object.assign(globalThis, saved);
  }
});
