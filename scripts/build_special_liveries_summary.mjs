#!/usr/bin/env node
/**
 * build_special_liveries_summary.mjs
 * 11機マスター（special_liveries_registry.json）を軸に、
 * グループA（ちいかわ・ポケモン赤青）・B（JAL Jubilee）・C（中堅4機）・D（国際3機）
 * の最新予想を1つの統合JSON（special_liveries_predictions.json）へ集約する。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { evaluateSpecialLiveries } from './evaluate_special_liveries.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const YOMILEE_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(YOMILEE_ROOT, 'data');
const SRC_DATA_DIR = path.join(YOMILEE_ROOT, 'src', 'data');

function readJsonSafe(p) {
  try {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch {}
  return null;
}

export function buildSpecialLiveriesSummary() {
  const registry = readJsonSafe(path.join(DATA_DIR, 'special_liveries_registry.json'));
  const chiikawa = readJsonSafe(path.join(DATA_DIR, 'chiikawa_weekly_prediction.json'));
  const pokemon = readJsonSafe(path.join(DATA_DIR, 'pokemon_weekly_prediction.json'));
  const jal = readJsonSafe(path.join(DATA_DIR, 'jal_weekly_prediction.json'));
  const regional = readJsonSafe(path.join(DATA_DIR, 'regional_intl_weekly_prediction.json'));

  const items = [];
  for (const meta of (registry?.aircraft || [])) {
    if (meta.id === 'chiikawa' && chiikawa) {
      const tmr = chiikawa.weeklySchedule?.[1] || {};
      items.push({
        ...meta,
        flightState: chiikawa.aircraft?.flightState || '確認中',
        currentLocation: chiikawa.aircraft?.currentLocation || '確認中',
        nightStayName: chiikawa.aircraft?.nightStay || '確認中',
        isNightStayConfirmed: Boolean(chiikawa.aircraft?.isNightStayConfirmed),
        tomorrowDate: tmr.dateStr || null,
        tomorrowPlans: (tmr.plans || []).slice(0, 3),
        rareDomesticAlert: false
      });
    } else if ((meta.id === 'pokemon-red' || meta.id === 'pokemon-blue') && pokemon) {
      const jet = (pokemon.jets || []).find(j => j.id === meta.id);
      const pred = pokemon.domesticPredictions?.[meta.id] || {};
      items.push({
        ...meta,
        isPreService: Boolean(jet?.isPreService),
        flightState: jet?.flightState || '確認中',
        currentLocation: jet?.currentLocation || '確認中',
        nightStayName: pred.nightStayName || '確認中',
        isNightStayConfirmed: Boolean(pred.isNightStayConfirmed),
        tomorrowDate: pred.tomorrowDate || null,
        tomorrowPlans: (pred.tomorrowPlans || []).slice(0, 3),
        rareDomesticAlert: false
      });
    } else if (meta.id === 'jal-jubilee' && jal) {
      const jet = (jal.jets || []).find(j => j.id === meta.id);
      const pred = jal.domesticPredictions?.[meta.id] || {};
      items.push({
        ...meta,
        flightState: jet?.flightState || '確認中',
        currentLocation: jet?.currentLocation || '確認中',
        nightStayName: pred.nightStayName || '確認中',
        isNightStayConfirmed: Boolean(pred.isNightStayConfirmed),
        tomorrowDate: pred.tomorrowDate || null,
        tomorrowPlans: (pred.tomorrowPlans || []).slice(0, 3),
        rareDomesticAlert: false
      });
    } else if (meta.group === 'C_REGIONAL_DOMESTIC' && regional) {
      const jet = (regional.regionalJets || []).find(j => j.id === meta.id);
      items.push({
        ...meta,
        flightState: jet?.flightState || '確認中',
        currentLocation: jet?.currentLocation || '確認中',
        nightStayName: jet?.nightStayName || '確認中',
        isNightStayConfirmed: Boolean(jet?.isNightStayConfirmed),
        tomorrowDate: jet?.tomorrowDate || null,
        tomorrowPlans: (jet?.tomorrowPlans || []).slice(0, 3),
        rareDomesticAlert: false
      });
    } else if (meta.group === 'D_ANA_INTERNATIONAL' && (regional || pokemon)) {
      const mon = (regional?.intlMonitors || []).find(m => m.id === meta.id);
      const pkJet = (pokemon?.jets || []).find(j => j.id === meta.id || j.reg === meta.reg);
      const pkRecent = Array.isArray(pkJet?.recentFlights) ? pkJet.recentFlights : [];
      const monRecent = Array.isArray(mon?.recentFlights) ? mon.recentFlights : [];
      const recentFlights = monRecent.length > 0 ? monRecent : pkRecent.slice(0, 2);
      const predictedNextFlights = Array.isArray(mon?.predictedNextFlights) ? mon.predictedNextFlights : [];
      const latest = mon?.currentFlight || mon?.latestFlight || pkJet?.currentFlight || recentFlights[0] || null;
      const flightState = mon?.currentFlight
        ? '飛行中 🟢'
        : (pkJet?.flightState && pkJet.flightState !== '確認中'
          ? pkJet.flightState
          : (latest ? '国際線運用中' : '確認中'));
      const currentLocation = latest?.flightNo && latest?.route
        ? `${latest.flightNo} ${latest.route}`
        : (pkJet?.currentLocation || '確認中');
      items.push({
        ...meta,
        flightState,
        currentLocation,
        nightStayName: '国際線ローテ',
        isNightStayConfirmed: false,
        tomorrowDate: null,
        tomorrowPlans: [],
        rareDomesticAlert: Boolean(mon?.rareDomesticAlert),
        todayRareDomesticFlights: mon?.todayRareDomesticFlights || [],
        recentRareDomesticFlights: mon?.recentRareDomesticFlights || [],
        recentFlights,
        predictedNextFlights
      });
    } else {
      items.push({ ...meta, flightState: '未取得', tomorrowPlans: [] });
    }
  }

  const out = {
    updatedAt: new Date().toISOString(),
    totalCount: items.length,
    rareDomesticAlertsCount: items.filter(i => i.rareDomesticAlert).length,
    aircraft: items
  };

  const outPath = path.join(DATA_DIR, 'special_liveries_predictions.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf-8');
  if (fs.existsSync(SRC_DATA_DIR)) {
    fs.writeFileSync(path.join(SRC_DATA_DIR, 'special_liveries_predictions.json'), JSON.stringify(out, null, 2), 'utf-8');
  }
  console.log(`✅ 11機統合予測サマリーを保存しました: ${outPath}`);
  try {
    evaluateSpecialLiveries();
  } catch (e) {
    console.warn('⚠️ 特別塗装機 予想採点スキップ:', e.message);
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('build_special_liveries_summary.mjs')) {
  buildSpecialLiveriesSummary();
}
