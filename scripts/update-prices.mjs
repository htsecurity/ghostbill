// Refreshes the bundled offline price snapshot from LiteLLM's public price list (MIT licensed).
// Usage: node scripts/update-prices.mjs
import { writeFile } from 'node:fs/promises';

const PRICES_URL = 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json';
const REGION_PREFIX = /^(us|eu|au|apac|jp|ca|in|us-gov|global|anthropic|openai)\./;
const KEEP_FIELD = /cost/;

const res = await fetch(PRICES_URL);
if (!res.ok) throw new Error(`LiteLLM price list: HTTP ${res.status}`);
const all = await res.json();
const out = {};
for (const [key, value] of Object.entries(all)) {
  if (key === 'sample_spec' || REGION_PREFIX.test(key)) continue;
  if (key.includes('/') && !key.startsWith('openrouter/')) continue;
  if (typeof value?.input_cost_per_token !== 'number') continue;
  if (value.mode && !['chat', 'responses'].includes(value.mode)) continue;
  const slim = {};
  for (const [field, v] of Object.entries(value)) if (KEEP_FIELD.test(field) && typeof v === 'number') slim[field] = v;
  out[key] = slim;
}
const snapshot = { source: PRICES_URL, license: 'MIT (BerriAI/litellm)', fetchedAt: new Date().toISOString(), models: out };
await writeFile(new URL('../src/core/pricing/snapshot.json', import.meta.url), JSON.stringify(snapshot));
process.stdout.write(`Saved ${Object.keys(out).length} models\n`);
