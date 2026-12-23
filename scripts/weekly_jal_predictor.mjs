#!/usr/bin/env node
/**
 * weekly_jal_predictor.mjs
 * JAL 特別塗装機（JAL Jubilee Express / JA339J / B737-800 `73H`）
 * リアルタイム運航追跡 ＆ 本日残り便・翌日3大プラン予測エンジン
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const YOMILEE_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(YOMILEE_ROOT, 'data');
const SRC_DATA_DIR = path.join(YOMILEE_ROOT, 'src', 'data');
const JAL_FLEET_STATUS_FILE = path.join(DATA_DIR, 'jal_fleet_status.json');
const OUTPUT_JSON_FILE = path.join(DATA_DIR, 'jal_weekly_prediction.json');
const SRC_OUTPUT_JSON_FILE = path.join(SRC_DATA_DIR, 'jal_weekly_prediction.json');
const SNAPSHOT_FILE = path.join(DATA_DIR, 'jal_prediction_snapshots.json');

export const JAL_SPECIAL_FLEET = [
  {
    id: 'jal-jubilee',
    reg: 'JA339J',
    name: 'JAL Jubilee Express',
    nameEn: 'JAL Jubilee Express',
    type: 'domestic',
    aircraftType: 'Boeing 737-800',
    modelCode: 'B738',
    odptModelPattern: '^(73H|738)$',
    category: '国内線仕様機',
    badge: '東京ディズニーシー25周年',
    theme: '東京ディズニーシー25周年“スパークリング・ジュビリー”特別塗装機',
    routesSummary: '羽田 / 伊丹 ➔ 三沢 / 大分 / 函館 / 福岡 / 札幌 / 沖縄 等 737-800幹線・地方線',
    color: '#0284c7',
    serviceStart: '2026-06-04'
  }
];

const AIRPORT_NAMES = {
  HND: '東京(羽田)', NRT: '東京(成田)', ITM: '大阪(伊丹)', KIX: '大阪(関空)', UKB: '神戸',
  NGO: '名古屋(中部)', CTS: '札幌(新千歳)', FUK: '福岡', OKA: '沖縄(那覇)', ISG: '石垣',
  MMY: '宮古', MYJ: '松山', NGS: '長崎', KMJ: '熊本', KOJ: '鹿児島', HIJ: '広島',
  TAK: '高松', KCZ: '高知', HKD: '函館', AXT: '秋田', AOJ: '青森', MSJ: '三沢',
  HNA: '花巻', SDJ: '仙台', SYO: '庄内', TOY: '富山', KMQ: '小松', FSZ: '静岡',
  UBJ: '山口宇部', TKS: '徳島', KMI: '宮崎', OIT: '大分', ASJ: '奄美', HSG: '佐賀',
  HAC: '八丈島', NTQ: '能登', OKJ: '岡山', IZO: '出雲', YGJ: '米子', AKJ: '旭川',
  MMB: '女満別', OBO: '帯広', KUH: '釧路', KKJ: '北九州', SHM: '南紀白浜', GAJ: '山形'
};

function formatAirport(code) {
  if (!code) return '';
  return AIRPORT_NAMES[code] ? `${AIRPORT_NAMES[code]} (${code})` : code;
}

function shortAirportName(code) {
  if (!code) return '';
  const fullName = AIRPORT_NAMES[code] || code;
  return fullName.replace(/東京\(|\)|大阪\(|札幌\(|沖縄\(/g, '').trim();
}

function parseTimeToMinutes(t) {
  if (!t || typeof t !== 'string') return null;
  const m = t.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function getTodayJstDateStr() {
  const now = new Date();
  const jst = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60 * 1000);
  const yyyy = jst.getFullYear();
  const mm = String(jst.getMonth() + 1).padStart(2, '0');
  const dd = String(jst.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function fetchAircraftFlightsFR24(reg, limit = 40) {
  const url = `https://api.flightradar24.com/common/v1/flight/list.json?query=${reg}&fetchBy=reg&page=1&limit=${limit}`;
  try {
    const cmd = `curl.exe -s -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" "${url}"`;
    const stdout = execSync(cmd, { encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024, timeout: 15000 });
    const json = JSON.parse(stdout);
    return json.result?.response?.data || [];
  } catch (e) {
    console.warn(`⚠️ [FR24] ${reg} 取得失敗: ${e.message}`);
    return [];
  }
}

function loadJalOdptData() {
  if (!fs.existsSync(JAL_FLEET_STATUS_FILE)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(JAL_FLEET_STATUS_FILE, 'utf-8'));
    const updated = Date.parse(data.updatedAt || '');
    if (Number.isFinite(updated) && Date.now() - updated <= 3 * 60 * 60 * 1000) return data;
    console.warn('⚠️ JAL機材データが古いため保留します。');
  } catch {}
  return null;
}

function normalizeTo100Percent(items, weightKey = 'weight', minFloor = 5) {
  if (!items || items.length === 0) return [];
  const total = items.reduce((sum, it) => sum + (it[weightKey] || 0), 0);
  if (total <= 0) {
    const eq = Math.floor(100 / items.length);
    return items.map((it, idx) => ({ ...it, probability: idx === 0 ? 100 - eq * (items.length - 1) : eq }));
  }
  const rawList = items.map((it, index) => {
    const rawVal = ((it[weightKey] || 0) / total) * 100;
    const floored = Math.max(minFloor, Math.floor(rawVal));
    return { ...it, floored, remainder: rawVal - floored, originalIndex: index };
  });
  let allocated = rawList.reduce((sum, it) => sum + it.floored, 0);
  let diff = 100 - allocated;
  rawList.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < diff; i++) rawList[i % rawList.length].floored += 1;
  return rawList.sort((a, b) => a.originalIndex - b.originalIndex).map(it => ({ ...it, probability: it.floored }));
}

function predictTodayRemainder(todayFlights, todayStr, odptData, modelRegex = /^(73H|738)$/, fallbackAirport = 'HND') {
  const dKey = todayStr.replace(/-/g, '');
  const dayFlights = odptData?.dates?.[dKey] || {};
  const lastFl = todayFlights.length > 0 ? todayFlights[todayFlights.length - 1] : null;
  const nowJst = new Date(Date.now() + 9 * 3600 * 1000);
  const nowMin = nowJst.getUTCHours() * 60 + nowJst.getUTCMinutes();

  if (!lastFl || Object.keys(dayFlights).length === 0) {
    const stayCode = fallbackAirport || 'HND';
    const stayName = shortAirportName(stayCode);
    const confirmedIdle = !lastFl && nowMin >= 1230;
    return {
      nightStayName: confirmedIdle ? `${stayName} (確定)` : `${stayName} (待機見込)`,
      nightStayCode: stayCode,
      isNightStayConfirmed: confirmedIdle,
      nightStayProbabilities: [{ airport: stayName, code: stayCode, probability: 100 }],
      predictedRemainingToday: [],
      todayPlans: []
    };
  }

  const startAirport = lastFl.destCode;
  const startArrMin = parseTimeToMinutes(lastFl.arrTime) ?? 900;
  const alreadyFlownSet = new Set(todayFlights.map(f => f.flightNo));
  const completedPaths = [];

  function dfs(curAirport, curArrMin, pathFlights, pathWeight, depth) {
    if (depth >= 4 || curArrMin >= 1380) {
      completedPaths.push({ remFlights: [...pathFlights], finalStayCode: curAirport, weight: pathWeight });
      return;
    }
    if ((curAirport === 'HND' || curAirport === 'ITM') && curArrMin >= 1080) {
      const factor = curArrMin >= 1200 ? 2.5 : (curArrMin >= 1140 ? 1.0 : 0.45);
      completedPaths.push({ remFlights: [...pathFlights], finalStayCode: curAirport, weight: pathWeight * factor });
    }
    const minTurn = curAirport === 'HND' ? 35 : 30;
    const maxTurn = curAirport === 'HND' ? 240 : 180;
    const candidates = Object.values(dayFlights).filter(df => {
      if (df.origin !== curAirport || df.isCancelled) return false;
      if (/^(Departed|InAir|Arrived|Landed|TakeOff)$/i.test(String(df.status || ''))) return false;
      if (alreadyFlownSet.has(df.flightNo)) return false;
      if (pathFlights.some(pf => pf.flightNo === df.flightNo)) return false;
      if (!df.model || !modelRegex.test(String(df.model))) return false;
      const depM = parseTimeToMinutes(df.actDepTime || df.depTime);
      return depM !== null && depM >= nowMin && depM >= curArrMin + minTurn && depM <= curArrMin + maxTurn;
    });

    if (candidates.length === 0) {
      completedPaths.push({ remFlights: [...pathFlights], finalStayCode: curAirport, weight: pathWeight * 0.6 });
      return;
    }
    for (const df of candidates.slice(0, 4)) {
      const depM = parseTimeToMinutes(df.depTime) ?? (curArrMin + 50);
      const arrM = parseTimeToMinutes(df.arrTime) ?? (depM + 85);
      const turn = depM - curArrMin;
      let edgeWeight = turn >= 45 && turn <= 85 ? 1.8 : (turn > 120 ? 0.35 : 1.0);
      const nextFlightObj = {
        flightNo: df.flightNo,
        orig: df.origin,
        dest: df.dest,
        origCode: df.origin,
        destCode: df.dest,
        route: `${AIRPORT_NAMES[df.origin] || df.origin} ➔ ${AIRPORT_NAMES[df.dest] || df.dest}`,
        depTime: df.depTime,
        arrTime: df.arrTime,
        time: `${df.depTime}発 - ${df.arrTime}着`,
        model: df.model
      };
      dfs(df.dest, arrM, [...pathFlights, nextFlightObj], pathWeight * edgeWeight, depth + 1);
    }
  }

  dfs(startAirport, startArrMin, [], 1.0, 0);

  if (completedPaths.length === 0) {
    const stayName = shortAirportName(startAirport);
    return {
      nightStayName: `${stayName} (確定)`,
      nightStayCode: startAirport,
      isNightStayConfirmed: true,
      nightStayProbabilities: [{ airport: stayName, code: startAirport, probability: 100 }],
      predictedRemainingToday: [],
      todayPlans: []
    };
  }

  const stayWeightMap = new Map();
  for (const p of completedPaths) {
    stayWeightMap.set(p.finalStayCode, (stayWeightMap.get(p.finalStayCode) || 0) + p.weight);
  }
  const rawStayItems = [...stayWeightMap.entries()]
    .map(([code, weight]) => ({ code, airport: shortAirportName(code), weight }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4);
  const nightStayProbabilities = normalizeTo100Percent(rawStayItems, 'weight', 5);
  const topStay = nightStayProbabilities[0];

  const pathMap = new Map();
  for (const p of completedPaths) {
    const key = `${p.remFlights.map(f => f.flightNo).join('>')}|${p.finalStayCode}`;
    if (!pathMap.has(key)) pathMap.set(key, { ...p });
    else pathMap.get(key).weight += p.weight;
  }
  const uniquePaths = [...pathMap.values()].sort((a, b) => b.weight - a.weight);
  const bestPath = uniquePaths[0];
  const predictedRemainingToday = (bestPath?.remFlights || []).map((rf, idx) => ({
    ...rf,
    time: `${rf.depTime}発 - ${rf.arrTime}着 (予想)`,
    status: idx === bestPath.remFlights.length - 1 ? `予想 (${topStay.airport}泊候補)` : '後続便候補',
    isPredicted: true
  }));

  const isNightStayConfirmed = nightStayProbabilities.length === 1 && topStay.probability === 100 && (uniquePaths[0]?.remFlights?.length || 0) === 0;
  return {
    nightStayName: isNightStayConfirmed ? `${topStay.airport} (確定)` : `${topStay.airport} (${topStay.probability}%)`,
    nightStayCode: topStay.code,
    isNightStayConfirmed,
    nightStayProbabilities,
    predictedRemainingToday,
    todayPlans: []
  };
}

function evaluateSpotAffinity(currentGate, candidateDepGate, turnaroundMin) {
  if (!currentGate || !candidateDepGate) return 1.0;
  const g1 = String(currentGate).trim();
  const g2 = String(candidateDepGate).trim();
  if (!g1 || !g2) return 1.0;
  const s1 = parseInt(g1.replace(/[^0-9]/g, ''), 10);
  const s2 = parseInt(g2.replace(/[^0-9]/g, ''), 10);
  if (isNaN(s1) || isNaN(s2)) return 1.0;
  if (s1 === s2) return (turnaroundMin >= 35 && turnaroundMin <= 85) ? 2.4 : 1.5;
  const diff = Math.abs(s1 - s2);
  if (diff <= 3) return 1.35;
  if (diff <= 7) return 1.1;
  if (diff >= 12 && turnaroundMin <= 75) return 0.45;
  return 0.9;
}

function loadAccumulatedJalHistory(freshHistory, reg) {
  const mergedMap = new Map();
  try {
    const fleetHistFile = path.join(DATA_DIR, 'special_liveries_fleet_history.json');
    if (fs.existsSync(fleetHistFile)) {
      const fdb = JSON.parse(fs.readFileSync(fleetHistFile, 'utf-8'));
      for (const f of Object.values(fdb.JAL_JUBILEE || {})) {
        if (reg && f.reg && f.reg !== reg) continue;
        if (!f?.flightNo || !f?.dateJst || !f?.origin || !f?.dest || !f?.depTime) continue;
        const k = `${f.dateJst}|${f.flightNo}|${f.origin}|${f.dest}`;
        mergedMap.set(k, {
          flightNo: f.flightNo,
          origCode: f.origin,
          destCode: f.dest,
          depTime: f.depTime,
          arrTime: f.arrTime || '',
          dateJst: f.dateJst,
          isLanded: true,
          isLive: false
        });
      }
    }
  } catch {}
  for (const f of (freshHistory || [])) {
    if (!f?.flightNo || !f?.dateJst || !f?.origCode || !f?.destCode || !f?.depTime) continue;
    if (!f.isLanded && !f.isLive) continue;
    const k = `${f.dateJst}|${f.flightNo}|${f.origCode}|${f.destCode}`;
    mergedMap.set(k, f);
  }
  return [...mergedMap.values()];
}

function scoreCompletedJalPath(flights, logSum, steps) {
  const n = flights.length;
  if (n === 0) return 0;
  const geoMean = Math.exp(logSum / Math.max(1, steps));
  const lastArr = parseTimeToMinutes(flights[n - 1]?.arrTime) ?? 0;
  const lastDest = flights[n - 1]?.dest || '';
  let legFactor = 1.0;
  if (n <= 2) legFactor = 0.25;
  else if (n === 3) legFactor = 0.55;
  else if (n === 4) legFactor = 0.80;
  else if (n >= 5 && n <= 7) legFactor = 1.18;
  const endFactor = lastArr >= 1200 ? 1.15 : (lastArr >= 1140 ? 1.05 : (lastArr >= 1080 ? 0.90 : 0.65));
  const hubBonus = (lastDest === 'HND' || lastDest === 'ITM') ? 1.06 : 0.98;
  return geoMean * legFactor * endFactor * hubBonus;
}

function predictTomorrowPlans(priorStays, targetDateStr, odptData, history, modelRegex = /^(73H|738)$/, reg = 'JA339J', forcedMorningFlight = null) {
  const flights = Object.values(odptData?.dates?.[targetDateStr.replace(/-/g, '')] || {})
    .filter(f => !f.isCancelled && modelRegex.test(String(f.model || '')) &&
      f.origin && f.dest && parseTimeToMinutes(f.depTime) !== null && parseTimeToMinutes(f.arrTime) !== null);
  if (!flights.length || !priorStays.length) return [];

  const counts = new Map();
  const firstFlightCounts = new Map();
  const firstDepHourCounts = new Map();
  const transitions = new Map();
  const overnightTransitions = new Map();
  const accumulated = loadAccumulatedJalHistory(history, reg);
  const past = accumulated.filter(f => f.dateJst < targetDateStr && (f.isLanded || f.isLive))
    .sort((a, b) => a.dateJst.localeCompare(b.dateJst) || a.depTime.localeCompare(b.depTime));
  const byDate = new Map();
  for (let i = 0; i < past.length; i++) {
    const f = past[i];
    counts.set(f.flightNo, (counts.get(f.flightNo) || 0) + 1);
    if (!byDate.has(f.dateJst)) byDate.set(f.dateJst, []);
    byDate.get(f.dateJst).push(f);
    const prev = past[i - 1];
    if (prev && prev.dateJst === f.dateJst && prev.destCode === f.origCode) {
      const k = `${prev.flightNo}>${f.flightNo}`;
      transitions.set(k, (transitions.get(k) || 0) + 1);
    }
  }
  const sortedDates = [...byDate.keys()].sort();
  for (let i = 0; i < sortedDates.length; i++) {
    const d1 = sortedDates[i];
    const list1 = byDate.get(d1);
    const first1 = list1[0];
    if (first1) {
      const fk = `${first1.origCode}|${first1.flightNo}`;
      firstFlightCounts.set(fk, (firstFlightCounts.get(fk) || 0) + 1);
      const dm = parseTimeToMinutes(first1.depTime);
      if (dm !== null) {
        const hk = `${first1.origCode}|${Math.floor(dm / 60)}`;
        firstDepHourCounts.set(hk, (firstDepHourCounts.get(hk) || 0) + 1);
      }
    }
    if (i < sortedDates.length - 1) {
      const d2 = sortedDates[i + 1];
      if ((new Date(d2) - new Date(d1)) / 86400000 !== 1) continue;
      const last1 = list1[list1.length - 1];
      const first2 = byDate.get(d2)[0];
      if (last1 && first2 && last1.destCode === first2.origCode) {
        const k = `${last1.flightNo}>${first2.flightNo}`;
        overnightTransitions.set(k, (overnightTransitions.get(k) || 0) + 1);
      }
    }
  }
  const lastPastFlight = past[past.length - 1] || null;
  const lastArrMin = lastPastFlight ? parseTimeToMinutes(lastPastFlight.arrTime) : null;

  const completed = [];
  for (const stay of priorStays) {
    let morning = flights.filter(f => f.origin === stay.code &&
      parseTimeToMinutes(f.depTime) >= 360 && parseTimeToMinutes(f.depTime) <= 660);
    if (forcedMorningFlight) {
      const matched = flights.find(f => f.flightNo === forcedMorningFlight.flightNo);
      morning = matched ? [matched] : morning;
    }
    const morningWeights = morning.map(f => {
      if (forcedMorningFlight && f.flightNo === forcedMorningFlight.flightNo) {
        return { flights: [f], weight: 10.0 };
      }
      const fk = `${stay.code}|${f.flightNo}`;
      const firstCnt = firstFlightCounts.get(fk) || 0;
      const totalCnt = counts.get(f.flightNo) || 0;
      // 確定73H枠での総出現回数バイアスを抑え、「実際の初便実績回数」＋時間帯分布を主軸にする
      let w = 0.7 + Math.log1p(firstCnt) * 1.35 + Math.log1p(totalCnt) * 0.12;
      const depM = parseTimeToMinutes(f.depTime);
      if (depM !== null) {
        const hk = `${stay.code}|${Math.floor(depM / 60)}`;
        const hCnt = firstDepHourCounts.get(hk) || 0;
        if (hCnt > 0) w *= (1.0 + Math.min(hCnt, 8) * 0.10);
        else if (depM >= 570) w *= 0.80;
        else if (depM <= 510) w *= 1.08;
      }
      if (lastPastFlight && lastPastFlight.destCode === stay.code) {
        const ov = overnightTransitions.get(`${lastPastFlight.flightNo}>${f.flightNo}`) || 0;
        if (ov > 0) w *= (1.0 + Math.min(ov, 5) * 0.45);
        if (stay.code === 'HND' && lastArrMin !== null && depM !== null) {
          const gapH = ((24 * 60 - lastArrMin) + depM) / 60;
          if (gapH < 9.0) w *= 0.72;
          else if (gapH < 10.0) w *= 0.85;
          else if (gapH < 11.0) w *= 0.96;
          else w *= 1.08;
        }
      }
      return { flights: [f], weight: w };
    });
    const totalW = morningWeights.reduce((s, it) => s + it.weight, 0) || 1;
    let beam = morningWeights.map(it => {
      const p0 = Math.max(1e-6, (stay.probability / 100) * it.weight / totalW);
      return { flights: it.flights, logSum: Math.log(p0), steps: 1 };
    }).sort((a, b) => b.logSum - a.logSum).slice(0, 14);

    for (let step = 1; step < 8 && beam.length; step++) {
      const nextBeam = [];
      for (const state of beam) {
        const last = state.flights[state.flights.length - 1];
        const arrival = parseTimeToMinutes(last.arrTime);
        if (arrival >= 1140) {
          completed.push({ ...state, score: scoreCompletedJalPath(state.flights, state.logSum, state.steps) });
        }
        const next = flights.filter(f => {
          const dep = parseTimeToMinutes(f.depTime);
          const turn = dep - arrival;
          return f.origin === last.dest && turn >= (last.dest === 'HND' ? 35 : 30) &&
            turn <= (last.dest === 'HND' ? 270 : 180) && !state.flights.some(p => p.flightNo === f.flightNo);
        }).map(f => {
          const turn = parseTimeToMinutes(f.depTime) - arrival;
          const tr = transitions.get(`${last.flightNo}>${f.flightNo}`) || 0;
          const spotAffinity = (last.dest === 'HND' || last.dest === 'ITM')
            ? evaluateSpotAffinity(last.arrGate, f.depGate, turn)
            : 1.0;
          return { flight: f, weight: (1 + Math.min(tr, 8) * 1.6) * (turn <= 95 ? 1.25 : 0.9) * spotAffinity };
        }).sort((a, b) => b.weight - a.weight).slice(0, 8);
        if (!next.length) {
          completed.push({ ...state, score: scoreCompletedJalPath(state.flights, state.logSum, state.steps) });
          continue;
        }
        const tot = next.reduce((s, it) => s + it.weight, 0) || 1;
        for (const it of next) {
          const pEdge = Math.max(1e-6, it.weight / tot);
          nextBeam.push({ flights: [...state.flights, it.flight], logSum: state.logSum + Math.log(pEdge), steps: state.steps + 1 });
        }
      }
      beam = nextBeam.sort((a, b) => (b.logSum / b.steps) - (a.logSum / a.steps)).slice(0, 26);
    }
    for (const st of beam) {
      completed.push({ ...st, score: scoreCompletedJalPath(st.flights, st.logSum, st.steps) });
    }
  }

  const seen = new Set();
  const sortedAll = completed.sort((a, b) => b.score - a.score).filter(p => {
    const k = p.flights.map(f => f.flightNo).join('>');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const multiLeg = sortedAll.filter(p => p.flights.length >= 4);
  const pool = multiLeg.length >= 3 ? multiLeg : (sortedAll.filter(p => p.flights.length >= 3).length >= 3 ? sortedAll.filter(p => p.flights.length >= 3) : sortedAll);
  // Plan A〜C の第1便重複禁止（異なる始発便から上位3プランを選出）
  const candidates = [];
  const usedFirst = new Set();
  for (const p of pool) {
    const fn = p.flights[0]?.flightNo || '';
    if (!usedFirst.has(fn)) {
      candidates.push(p);
      usedFirst.add(fn);
      if (candidates.length >= 3) break;
    }
  }
  if (candidates.length < 3) {
    for (const p of pool) {
      if (!candidates.includes(p)) {
        candidates.push(p);
        if (candidates.length >= 3) break;
      }
    }
  }
  const calibrated = candidates.map(p => ({ ...p, calScore: Math.pow(Math.max(1e-6, p.score), 0.80) }));
  const normalized = normalizeTo100Percent(calibrated, 'calScore', 0);

  return normalized.map((plan, idx) => {
    const pathF = plan.flights;
    const routeSummary = [pathF[0].origin, ...pathF.map(f => f.dest)].map(shortAirportName).join(' ➔ ');
    return {
      planId: `tomorrow-plan-${idx + 1}`,
      planName: `プラン${['A', 'B', 'C'][idx]}`,
      stayCode: pathF[pathF.length - 1].dest,
      rank: ['本命', '候補', '候補'][idx],
      probability: plan.probability,
      routeSummary,
      flights: pathF.map((f, i) => ({
        step: `第${i + 1}便`,
        flightNo: f.flightNo,
        orig: f.origin,
        dest: f.dest,
        route: `${AIRPORT_NAMES[f.origin] || f.origin} ➔ ${AIRPORT_NAMES[f.dest] || f.dest}`,
        time: `${f.depTime}発 - ${f.arrTime}着`,
        tag: '予想'
      }))
    };
  });
}

function parseTargetModeArg() {
  const idx = process.argv.indexOf('--target-mode');
  if (idx !== -1 && process.argv[idx + 1] === 'today') return 'today';
  return 'tomorrow';
}

export async function generateJalWeeklyPrediction(opts = {}) {
  const targetMode = opts.targetMode || parseTargetModeArg();
  console.log(`⚡ === JAL 特別塗装機 (Jubilee Express) 追跡＆週間予測エンジン [mode: ${targetMode}] ===`);
  const now = new Date();
  const jstNow = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60 * 1000);
  const nowJa = `${jstNow.getFullYear()}年${jstNow.getMonth() + 1}月${jstNow.getDate()}日 ${String(jstNow.getHours()).padStart(2, '0')}:${String(jstNow.getMinutes()).padStart(2, '0')}`;
  const todayStr = getTodayJstDateStr();
  const odptData = loadJalOdptData();
  const rawJetsData = [];

  for (const jetMeta of JAL_SPECIAL_FLEET) {
    process.stdout.write(`📡 [${jetMeta.reg}] ${jetMeta.name} の最新フライトを取得中... `);
    const rawFls = fetchAircraftFlightsFR24(jetMeta.reg, 40);
    const todayFlights = [];
    const recentFlights = [];
    let curFl = null;
    let flightState = '確認中';
    let curLoc = '確認中';

    for (const f of rawFls) {
      const flightNo = f.identification?.number?.default || f.identification?.callsign || '';
      const orig = f.airport?.origin?.code?.iata || '';
      const dest = f.airport?.destination?.code?.iata || '';
      const statusText = f.status?.text || '';
      const isLanded = Boolean(f.time?.real?.arrival) || /Landed/i.test(statusText);
      const isLive = !isLanded && Boolean(f.time?.real?.departure);
      const depTs = f.time?.real?.departure || f.time?.scheduled?.departure || f.time?.estimated?.departure;
      const arrTs = f.time?.real?.arrival || f.time?.scheduled?.arrival || f.time?.estimated?.arrival;
      const depStr = depTs ? new Date(depTs * 1000 + 9 * 3600 * 1000).toISOString().substr(11, 5) : '';
      const arrStr = arrTs ? new Date(arrTs * 1000 + 9 * 3600 * 1000).toISOString().substr(11, 5) : '';
      const dateStr = depTs ? new Date(depTs * 1000 + 9 * 3600 * 1000).toISOString().substr(0, 10) : '';

      const flObj = {
        flightNo, origin: orig, dest, originName: formatAirport(orig), destinationName: formatAirport(dest),
        origCode: orig, destCode: dest, route: `${AIRPORT_NAMES[orig] || orig} ➔ ${AIRPORT_NAMES[dest] || dest}`,
        depTime: depStr, arrTime: arrStr, timeRange: `${depStr} - ${arrStr}`, dateJst: dateStr,
        status: statusText, isLive, isLanded, isToday: dateStr === todayStr
      };
      if (flObj.isToday) todayFlights.push(flObj);
      recentFlights.push(flObj);
      if (isLive && !curFl) {
        curFl = flObj;
        flightState = '飛行中 🟢';
        curLoc = `${formatAirport(orig)} ➔ ${formatAirport(dest)}`;
      }
    }

    const landedFlights = todayFlights.filter(f => f.isLanded);
    if (!curFl && landedFlights.length > 0) {
      const last = landedFlights[0];
      curLoc = formatAirport(last.dest);
      flightState = '着陸済・駐機中 🟡';
    } else if (!curFl && recentFlights.length > 0) {
      const lastRecent = recentFlights.find(f => f.isLanded && f.destCode);
      if (lastRecent) {
        curLoc = formatAirport(lastRecent.destCode);
        flightState = '駐機待機中 🟡';
      }
    }

    rawJetsData.push({
      ...jetMeta,
      flightState,
      currentLocation: curLoc,
      currentFlight: curFl,
      todayFlights: todayFlights.reverse(),
      recentFlights: recentFlights.slice(0, 6),
      history: recentFlights
    });
    console.log(`✅ [${flightState}] ${curLoc}`);
  }

  const tomorrowDate = new Date(jstNow.getTime() + 24 * 3600 * 1000);
  const tmrStr = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;
  let snapshots = {};
  if (fs.existsSync(SNAPSHOT_FILE)) {
    try { snapshots = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf-8')); } catch {}
  }

  const domesticPredictions = {};
  for (const jet of rawJetsData) {
    const modelRegex = new RegExp(jet.odptModelPattern || '^(73H|738)$');
    const observed = jet.todayFlights.filter(f => f.isLive || f.isLanded);
    const lastKnownAirport = jet.recentFlights.find(f => f.isLanded && f.destCode)?.destCode || 'HND';
    const lastBeforeToday = jet.history.find(f => f.dateJst < todayStr && f.isLanded && f.destCode) || null;
    const todayRemainder = predictTodayRemainder(observed, todayStr, odptData, modelRegex, lastKnownAirport);
    const planTargetDate = targetMode === 'today' ? todayStr : tmrStr;
    const priorStays = targetMode === 'today'
      ? [{ code: lastBeforeToday?.destCode || lastKnownAirport, airport: shortAirportName(lastBeforeToday?.destCode || lastKnownAirport), probability: 100 }]
      : todayRemainder.nightStayProbabilities;
    const forcedMorning = targetMode === 'today' && jet.todayFlights.length > 0 ? jet.todayFlights[0] : null;
    const tomorrowPlans = predictTomorrowPlans(priorStays, planTargetDate, odptData, jet.history, modelRegex, jet.reg, forcedMorning);
    if (tomorrowPlans.length > 0) {
      snapshots[`${jet.id}:${planTargetDate}`] = { updatedAtIso: new Date().toISOString(), targetMode, plans: tomorrowPlans };
    }
    domesticPredictions[jet.id] = {
      id: jet.id,
      reg: jet.reg,
      name: jet.name,
      targetMode,
      targetDate: planTargetDate,
      ...todayRemainder,
      tomorrowDate: planTargetDate,
      tomorrowPlans
    };
  }

  fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshots, null, 2), 'utf-8');
  // JAL Jubilee Express の履歴を永続DBへ自動蓄積
  try {
    const fleetHistFile = path.join(DATA_DIR, 'special_liveries_fleet_history.json');
    let fdb = {};
    if (fs.existsSync(fleetHistFile)) fdb = JSON.parse(fs.readFileSync(fleetHistFile, 'utf-8'));
    const bucket = (fdb.JAL_JUBILEE ||= {});
    for (const jet of rawJetsData) {
      for (const f of (jet.history || [])) {
        if (!f?.flightNo || !f?.dateJst || !f?.origCode || !f?.destCode || !f?.depTime) continue;
        const k = `${jet.reg}|${f.dateJst}|${f.flightNo}|${f.origCode}|${f.destCode}`;
        bucket[k] = { reg: jet.reg, dateJst: f.dateJst, flightNo: f.flightNo, origin: f.origCode, dest: f.destCode, depTime: f.depTime, arrTime: f.arrTime || '' };
      }
    }
    fs.writeFileSync(fleetHistFile, JSON.stringify(fdb, null, 2), 'utf-8');
  } catch {}
  for (const jet of rawJetsData) delete jet.history;

  const result = {
    updatedAt: nowJa,
    updatedAtIso: new Date().toISOString(),
    totalJets: rawJetsData.length,
    jets: rawJetsData,
    domesticPredictions
  };
  fs.mkdirSync(path.dirname(OUTPUT_JSON_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_JSON_FILE, JSON.stringify(result, null, 2), 'utf-8');
  if (fs.existsSync(SRC_DATA_DIR)) {
    fs.writeFileSync(SRC_OUTPUT_JSON_FILE, JSON.stringify(result, null, 2), 'utf-8');
  }
  console.log(`💾 JAL予測データを保存しました: ${OUTPUT_JSON_FILE}`);
  return result;
}

if (process.argv[1] && process.argv[1].endsWith('weekly_jal_predictor.mjs')) {
  generateJalWeeklyPrediction().catch(err => {
    console.error('Fatal Error:', err);
    process.exit(1);
  });
}
