import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.mjs';
import { createSnapshot } from './lib/playtime.mjs';
import { createSteamApi } from './lib/steamApi.mjs';
import { createSupabaseSteamStore } from './lib/steamStore.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function collectSteamSnapshots({ store, api, timeZone = 'Asia/Shanghai', intervalMs = 250 }) {
  const links = await store.listLinks();
  let succeeded = 0;
  let failed = 0;
  for (const link of links) {
    try {
      const rows = await api.ownedGames(link.steamId);
      const snapshot = createSnapshot(rows, new Date(), timeZone);
      await store.saveSnapshot(link.userId, snapshot);
      succeeded++;
      console.log(`[steam-collector] ${succeeded + failed}/${links.length} captured games=${snapshot.gameCount}`);
    } catch (error) {
      failed++;
      console.warn(`[steam-collector] ${succeeded + failed}/${links.length} failed code=${error.code || 'unknown'}`);
    }
    if (succeeded + failed < links.length && intervalMs > 0) await wait(intervalMs);
  }
  return { total: links.length, succeeded, failed };
}

async function main() {
  if (!config.supabase.url || !config.supabase.serviceKey) throw new Error('采集器需要 SUPABASE_URL 与 SERVICE_ROLE_KEY');
  const store = createSupabaseSteamStore(config.supabase);
  const api = createSteamApi({ apiKey: config.steam.apiKey, baseUrl: config.steam.baseUrl });
  const result = await collectSteamSnapshots({ store, api, timeZone: config.steam.timeZone, intervalMs: config.steam.collectIntervalMs });
  console.log(`[steam-collector] done total=${result.total} succeeded=${result.succeeded} failed=${result.failed}`);
  if (result.failed) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(`[steam-collector] ${error.message}`);
    process.exitCode = 1;
  });
}
