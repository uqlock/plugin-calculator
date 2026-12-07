// The plugin's logic: works out each address-bar input, fetches the exchange rates the
// first time a currency is typed (only with `net:api.frankfurter.dev` granted), and
// copies the answer the user chooses.

import { getConfig, log, logic, net, onCommand, onOmniboxInput, request, suggest } from "@uqlock/widgets";
import { answer, isBareNumber, MAX_ROWS, type Row } from "./engine.ts";
import { parseRates, RATES_URL, utf8 } from "./rates.ts";

let separators: "en" | "es" = "en";
let rates = new Map<string, number>();
let ratesRequest: Promise<boolean> | undefined;
/** The rows last shown, for the copy commands. */
let shown: Row[] = [];
let latest = 0;
let configured: Promise<void> | undefined;

/** Reads the settings once, at the first input (requests need the runtime started). */
function configure(): Promise<void> {
  configured ??= getConfig<{ separators?: "en" | "es" }>().then(
    (config) => {
      separators = config.separators === "es" ? "es" : "en";
    },
    (e: unknown) => log("error", `cannot read the settings: ${e instanceof Error ? e.message : String(e)}`),
  );
  return configured;
}

/** Today in the user's time zone, as UTC midnight in seconds. */
function today(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 1000;
}

/** Fetches the rates once per session; false when they cannot be had. */
function fetchRates(): Promise<boolean> {
  ratesRequest ??= net
    .fetch(RATES_URL)
    .then((response) => {
      if (response.status !== 200 || response.body === undefined) throw new Error(`the exchange rates answered ${response.status}`);
      rates = parseRates(utf8(response.body));
      return true;
    })
    .catch((e: unknown) => {
      // 403 when the network permission was not granted: currencies stay unanswered.
      log("warn", `no exchange rates: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    });
  return ratesRequest;
}

async function show(input: number, text: string): Promise<void> {
  await configure();
  let result = answer(text, { rates, today: today(), separators });
  if (result.needsRates && (await fetchRates()) && input === latest) {
    result = answer(text, { rates, today: today(), separators });
  }
  if (input !== latest) return;
  shown = result.rows;
  await suggest(
    input,
    result.rows.map((r, i) => ({ title: r.title, detail: r.detail, key: `copy-${i}`, score: r.score })),
  );
}

onOmniboxInput(({ input, text, mode }) => {
  latest = input;
  // In live mode the plugin sees every search; a bare number is not a question for it.
  if (mode === "live" && isBareNumber(text)) {
    shown = [];
    suggest(input, []).catch((e: unknown) => log("error", `cannot answer: ${e instanceof Error ? e.message : String(e)}`));
    return;
  }
  show(input, text).catch((e: unknown) => log("error", `cannot answer: ${e instanceof Error ? e.message : String(e)}`));
});

for (let i = 0; i < MAX_ROWS; i++) {
  onCommand(`copy-${i}`, (_context, gesture) => {
    const row = shown[i];
    if (row) void request({ req: "clipboard_write", text: row.copy, gesture });
  });
}


export const { start, handle } = logic([]);
