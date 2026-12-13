import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { DEFAULT_OVERPASS_URL, fetchRaw, parseOverpassResponse } from './poi/overpass';
import { buildPois } from './poi/pipeline';
import { serializeDataset, summarize, toDataset, validatePois } from './poi/serialize';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_PATH = resolve(ROOT, '.cache/overpass.json');
const OUTPUT_PATH = resolve(ROOT, 'public/poi.json');

async function loadRaw(useCache: boolean): Promise<string> {
  if (useCache) {
    console.log(`Reading cached Overpass response from ${CACHE_PATH}`);
    return readFile(CACHE_PATH, 'utf8');
  }
  const url = process.env.OVERPASS_URL || DEFAULT_OVERPASS_URL;
  console.log(`Fetching places from ${url}`);
  const raw = await fetchRaw({
    url,
    log: (message) => {
      console.log(message);
    },
  });
  await mkdir(dirname(CACHE_PATH), { recursive: true });
  await writeFile(CACHE_PATH, raw);
  return raw;
}

async function writeAtomically(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, content);
  await rename(temporaryPath, path);
}

async function main(): Promise<void> {
  const useCache = process.argv.includes('--from-cache');
  const response = parseOverpassResponse(await loadRaw(useCache));
  const pois = buildPois(response);

  const errors = validatePois(pois);
  if (errors.length > 0) {
    throw new Error(`Validation failed, ${OUTPUT_PATH} left untouched:\n- ${errors.join('\n- ')}`);
  }

  const dataset = toDataset(pois, response.dataTimestamp);
  const json = serializeDataset(dataset);
  await writeAtomically(OUTPUT_PATH, json);
  console.log(summarize(dataset, Buffer.byteLength(json), gzipSync(json).length));
  console.log(`Wrote ${OUTPUT_PATH}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
