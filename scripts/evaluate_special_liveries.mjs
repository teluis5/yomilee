import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const YOMILEE_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(YOMILEE_ROOT, 'data');

const EVAL_OUT_FILE = path.join(DATA_DIR, 'special_liveries_evaluation.json');
const REGISTRY_FILE = path.join(DATA_DIR, 'special_liveries_registry.json');
const SUMMARY_FILE = path.join(DATA_DIR, 'special_liveries_predictions.json');

function readJsonSafe(filePath, fallback = null) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {}
  return fallback;
}

function normFn(fn) {
  return String(fn || '').trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * 特別塗装機（ちいかわジェット以外の国内機）について、
 * スナップショット予想（Plan A〜C）と実運航を突合し、的中率を自動採点・蓄積する。
 */
export function evaluateSpecialLiveries() {
  const registry = readJsonSafe(REGISTRY_FILE, { aircraft: [] });
  const summary = readJsonSafe(SUMMARY_FILE, { aircraft: [] });
  const existing = readJsonSafe(EVAL_OUT_FILE, { updatedAt: null, records: {}, summaryByAircraft: {} });

  const pokemonSnaps = readJsonSafe(path.join(DATA_DIR, 'pokemon_prediction_snapshots.json'), {});
  const jalSnaps = readJsonSafe(path.join(DATA_DIR, 'jal_prediction_snapshots.json'), {});

  // 実運航の取得元: summary内の todayFlights / recentFlights
  const actualsByIdDate = {};
  for (const ac of summary.aircraft || []) {
    if (!ac?.id || ac.id === 'chiikawa' || ac.scope === 'international') continue;
    const allF = [...(ac.recentFlights || []), ...(ac.todayFlights || [])];
    for (const f of allF) {
      const d = f.dateStr || f.date;
      if (!d || !f.flightNo) continue;
      ((actualsByIdDate[ac.id] ||= {})[d] ||= []).push({
        flightNo: normFn(f.flightNo),
        depTime: f.depTime || '',
        isLanded: Boolean(f.isLanded)
      });
    }
    for (const d of Object.keys(actualsByIdDate[ac.id] || {})) {
      const seen = new Set();
      actualsByIdDate[ac.id][d] = actualsByIdDate[ac.id][d]
        .filter(x => {
          const k = `${x.flightNo}|${x.depTime}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        })
        .sort((a, b) => a.depTime.localeCompare(b.depTime));
    }
  }

  // スナップショット統合 (id:date -> plans)
  const snapByIdDate = { ...pokemonSnaps, ...jalSnaps };

  const records = { ...(existing.records || {}) };
  const todayJst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

  for (const ac of registry.aircraft || []) {
    if (!ac?.id || ac.id === 'chiikawa' || ac.scope === 'international') continue;
    if (ac.serviceStart && ac.serviceStart > todayJst) continue;

    const acActuals = actualsByIdDate[ac.id] || {};
    for (const [d, actualList] of Object.entries(acActuals)) {
      if (d >= todayJst) continue; // 確定した過去日のみ採点
      if (actualList.length === 0) continue;

      const key = `${ac.id}:${d}`;
      const snap = snapByIdDate[key];
      const plans = Array.isArray(snap) ? snap : (snap?.plans || null);
      if (!plans || plans.length === 0) continue;

      const actualFirst = actualList[0].flightNo;
      const planAFirst = normFn(plans[0]?.flights?.[0]?.flightNo);
      const top3Firsts = plans.slice(0, 3).map(p => normFn(p?.flights?.[0]?.flightNo)).filter(Boolean);

      const planAFlights = (plans[0]?.flights || []).map(f => normFn(f.flightNo));
      const actualSet = new Set(actualList.map(f => f.flightNo));
      const hitFlights = planAFlights.filter(fn => actualSet.has(fn)).length;

      records[key] = {
        id: ac.id,
        name: ac.name,
        reg: ac.reg,
        date: d,
        actualFirst,
        planAFirst,
        top1Hit: planAFirst === actualFirst,
        top3Hit: top3Firsts.includes(actualFirst),
        hitFlights,
        totalPlanAFlights: planAFlights.length,
        actualFlightsCount: actualList.length
      };
    }
  }

  // 機体別集計
  const summaryByAircraft = {};
  for (const rec of Object.values(records)) {
    const s = (summaryByAircraft[rec.id] ||= {
      id: rec.id,
      name: rec.name,
      reg: rec.reg,
      days: 0,
      top1Hits: 0,
      top3Hits: 0,
      hitFlightsSum: 0,
      totalFlightsSum: 0
    });
    s.days++;
    if (rec.top1Hit) s.top1Hits++;
    if (rec.top3Hit) s.top3Hits++;
    s.hitFlightsSum += rec.hitFlights;
    s.totalFlightsSum += rec.totalPlanAFlights;
  }

  for (const s of Object.values(summaryByAircraft)) {
    s.top1HitRatePct = s.days ? Number(((s.top1Hits / s.days) * 100).toFixed(1)) : 0;
    s.top3HitRatePct = s.days ? Number(((s.top3Hits / s.days) * 100).toFixed(1)) : 0;
    s.legHitRatePct = s.totalFlightsSum ? Number(((s.hitFlightsSum / s.totalFlightsSum) * 100).toFixed(1)) : 0;
  }

  const out = {
    updatedAt: new Date().toISOString(),
    totalEvaluatedRecords: Object.keys(records).length,
    summaryByAircraft,
    records
  };
  fs.writeFileSync(EVAL_OUT_FILE, JSON.stringify(out, null, 2), 'utf-8');
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const res = evaluateSpecialLiveries();
  console.log(`✅ 特別塗装機 予想採点完了: 累計 ${res.totalEvaluatedRecords} 件`);
  for (const s of Object.values(res.summaryByAircraft)) {
    console.log(`  - ${s.name}(${s.reg}): ${s.days}日 | PlanA初便的中 ${s.top1HitRatePct}% | PlanA〜C ${s.top3HitRatePct}% | 便別一致 ${s.legHitRatePct}%`);
  }
}
