#!/usr/bin/env node
/**
 * weekly_pokemon_predictor.mjs
 * ANA ポケモン特別塗装機（全5機・ピカチュウ/イーブイ/赤/緑/前期）
 * リアルタイム運航追跡 ＆ 国内線（JA819A）週間フライト予測エンジン
 * 
 * ちいかわジェット（JA609A）で確立した
 * 【公式ODPTダイヤ突合 × FR24リアルタイム × ターンアラウンド × スポット連動判定 × 翌日3大プラン予測】
 * をポケモンジェット全機へ完全展開する統合予測エンジン。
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
const ANA_FLEET_STATUS_FILE = path.join(DATA_DIR, 'ana_fleet_status.json');
const OUTPUT_JSON_FILE = path.join(DATA_DIR, 'pokemon_weekly_prediction.json');
const SRC_OUTPUT_JSON_FILE = path.join(SRC_DATA_DIR, 'pokemon_weekly_prediction.json');
const SNAPSHOT_FILE = path.join(DATA_DIR, 'pokemon_prediction_snapshots.json');

// 全日本空輸 (ANA) ポケモンジェット フリートマスター（国内線: 赤・青 / 国際線: NH・イーブイ・緑）
export const POKEMON_JET_FLEET = [
  {
    id: 'pokemon-red',
    reg: 'JA819A',
    name: 'ポケモンジェット 赤',
    nameEn: 'Pokemon Jet Red',
    type: 'domestic',
    aircraftType: 'Boeing 787-8 Dreamliner',
    modelCode: 'B788',
    odptModelPattern: '^(78P|788)$',
    category: '国内線仕様機',
    badge: '国内線 (最も会いやすい！)',
    theme: 'ポケモン30周年記念（赤・ほのおタイプパートナー）',
    routesSummary: '羽田 ➔ 福岡 / 新千歳 / 伊丹 / 松山 / 函館 / 那覇 / 宮古 / 石垣 / 長崎',
    color: '#ef4444',
    serviceStart: '2026-07-29'
  },
  {
    id: 'pokemon-blue',
    reg: 'JA56AN',
    name: 'ポケモンジェット 青',
    nameEn: 'Pokemon Jet Blue',
    type: 'domestic',
    aircraftType: 'Boeing 737-800',
    modelCode: 'B738',
    odptModelPattern: '^(738|73H)$',
    category: '国内線仕様機',
    badge: '12/12就航予定 (国内線738)',
    theme: 'ポケモン30周年記念（青・みずタイプパートナー / 初便: 羽田〜能登）',
    routesSummary: '羽田 / 伊丹 / 新千歳 / 福岡 / 那覇 / 地方空港全般',
    color: '#2563eb',
    serviceStart: '2026-12-12'
  },
  {
    id: 'pikachu-nh',
    reg: 'JA894A',
    name: 'ピカチュウジェット NH',
    nameEn: 'Pikachu Jet NH',
    type: 'international',
    aircraftType: 'Boeing 787-9 Dreamliner',
    modelCode: 'B789',
    category: '国際線仕様機',
    badge: '国際線 中長距離',
    theme: 'そらとぶピカチュウプロジェクト（ピカチュウ・リザードン・ラティアス等）',
    routesSummary: '羽田/成田 ➔ シンガポール / バンクーバー / ホノルル / シドニー / マニラ / ジャカルタ',
    color: '#eab308',
    serviceStart: '2023-06-04'
  },
  {
    id: 'eevee-nh',
    reg: 'JA784A',
    name: 'イーブイジェット NH',
    nameEn: 'Eevee Jet NH',
    type: 'international',
    aircraftType: 'Boeing 777-300ER',
    modelCode: 'B77W',
    category: '国際線フラッグシップ大型機',
    badge: '国際線 長距離幹線',
    theme: 'そらとぶピカチュウプロジェクト（イーブイ・ブイズ進化形8種）',
    routesSummary: '羽田/成田 ➔ サンフランシスコ / シカゴ / ロンドン / ニューヨーク',
    color: '#d97706',
    serviceStart: '2023-08-31'
  },
  {
    id: 'pokemon-green',
    reg: 'JA923A',
    name: 'ポケモンジェット 緑',
    nameEn: 'Pokemon Jet Green',
    type: 'international',
    aircraftType: 'Boeing 787-9 Dreamliner',
    modelCode: 'B789',
    category: '国際線仕様機',
    badge: '国際線 中長距離',
    theme: 'ポケモン30周年記念（緑・くさタイプパートナー）',
    routesSummary: '羽田/成田 ➔ ホノルル / 北米 / 欧州 / アジア幹線',
    color: '#22c55e',
    serviceStart: '2026-09-18'
  }
];

// 空港名称辞書
const AIRPORT_NAMES = {
  HND: '東京(羽田)',
  NRT: '東京(成田)',
  ITM: '大阪(伊丹)',
  KIX: '大阪(関空)',
  UKB: '神戸',
  NGO: '名古屋(中部)',
  CTS: '札幌(新千歳)',
  FUK: '福岡',
  OKA: '沖縄(那覇)',
  ISG: '石垣',
  MMY: '宮古',
  MYJ: '松山',
  NGS: '長崎',
  KMJ: '熊本',
  KOJ: '鹿児島',
  HIJ: '広島',
  TAK: '高松',
  KCZ: '高知',
  HKD: '函館',
  AKX: '秋田',
  SYO: '庄内',
  TOY: '富山',
  KMQ: '小松',
  FSZ: '静岡',
  UBJ: '山口宇部',
  TKS: '徳島',
  KMI: '宮崎',
  OIT: '大分',
  ASJ: '奄美',
  SIN: 'シンガポール',
  BKK: 'バンコク',
  CGK: 'ジャカルタ',
  HNL: 'ホノルル',
  SFO: 'サンフランシスコ',
  LAX: 'ロサンゼルス',
  ORD: 'シカゴ',
  JFK: 'ニューヨーク',
  LHR: 'ロンドン',
  CDG: 'パリ(シャルルドゴール)',
  FRA: 'フランクフルト',
  MUC: 'ミュンヘン',
  SYD: 'シドニー',
  YVR: 'バンクーバー',
  MNL: 'マニラ',
  SEA: 'シアトル'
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

// FR24 API 取得（curl経由でWAFを安全に通過）
export function fetchAircraftFlightsFR24(reg, limit = 15) {
  const url = `https://api.flightradar24.com/common/v1/flight/list.json?query=${reg}&fetchBy=reg&page=1&limit=${limit}`;
  try {
    const cmd = `curl.exe -s -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" "${url}"`;
    const stdout = execSync(cmd, { encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024, timeout: 15000 });
    const json = JSON.parse(stdout);
    return json.result?.response?.data || [];
  } catch (e) {
    console.warn(`⚠️ [FR24] ${reg} のフライトデータ取得失敗: ${e.message}`);
    return [];
  }
}

// ODPT 機材・ダイヤデータ読み込み
function loadOdptData() {
  if (fs.existsSync(ANA_FLEET_STATUS_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(ANA_FLEET_STATUS_FILE, 'utf-8'));
      const updated = Date.parse(data.updatedAt || '');
      if (Number.isFinite(updated) && Date.now() - updated <= 2 * 60 * 60 * 1000) return data;
      console.warn('⚠️ ANAの機材データが古いため便の予想を保留します。');
      return null;
    } catch (e) {
      console.warn('⚠️ ODPT機材データ読み込み失敗:', e.message);
    }
  }
  return null;
}

// 羽田空港（第2ターミナル）のスポット親和性判定
function evaluateHndSpotAffinity(currentSpot, candidateDepGate, turnaroundMin) {
  if (!currentSpot || !candidateDepGate) return 1.0;
  const s1 = parseInt(String(currentSpot).replace(/[^0-9]/g, ''), 10);
  const s2 = parseInt(String(candidateDepGate).replace(/[^0-9]/g, ''), 10);
  if (isNaN(s1) || isNaN(s2)) return 1.0;

  if (s1 === s2) {
    if (turnaroundMin >= 40 && turnaroundMin <= 85) return 4.0;
    return 2.2;
  }
  const isBus1 = s1 >= 500 && s1 < 600;
  const isBus2 = s2 >= 500 && s2 < 600;
  if (isBus1 && isBus2) return 2.8;
  if (isBus1 !== isBus2) {
    if (turnaroundMin <= 75) return 0.2;
    return 0.6;
  }
  const diff = Math.abs(s1 - s2);
  if (diff <= 3) return 1.5;
  if (diff <= 8) return 1.2;
  if (diff >= 12 && turnaroundMin <= 85) return 0.25;
  return 1.0;
}

// Hamilton法による100%正規化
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
  for (let i = 0; i < diff; i++) {
    rawList[i % rawList.length].floored += 1;
  }
  return rawList.sort((a, b) => a.originalIndex - b.originalIndex)
    .map(it => ({ ...it, probability: it.floored }));
}

// ============================================================================
// 国内線仕様機（JA819A 赤 / JA56AN 青）の本日残り便＆今夜ステイ先予測エンジン
// ============================================================================
function predictDomesticTodayRemainder(todayFlights, todayStr, odptData, modelRegex = /78P|788/, fallbackAirport = 'HND') {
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

  // DFS探索で残りの全有効パスを探索
  const completedPaths = [];

  function dfs(curAirport, curArrMin, curFn, pathFlights, pathWeight, depth) {
    if (depth >= 4 || curArrMin >= 1380) {
      completedPaths.push({
        remFlights: [...pathFlights],
        finalStayCode: curAirport,
        weight: pathWeight
      });
      return;
    }

    // 羽田着で18:00以降なら羽田ステイも評価
    if (curAirport === 'HND' && curArrMin >= 1080) {
      let hndFactor = curArrMin >= 1200 ? 2.5 : (curArrMin >= 1140 ? 1.0 : 0.45);
      completedPaths.push({
        remFlights: [...pathFlights],
        finalStayCode: 'HND',
        weight: pathWeight * hndFactor
      });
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
      completedPaths.push({
        remFlights: [...pathFlights],
        finalStayCode: curAirport,
        weight: pathWeight * 0.6
      });
      return;
    }

    for (const df of candidates.slice(0, 4)) {
      const depM = parseTimeToMinutes(df.depTime) ?? (curArrMin + 50);
      const arrM = parseTimeToMinutes(df.arrTime) ?? (depM + 90);
      const turn = depM - curArrMin;

      let edgeWeight = 1.0;
      if (turn >= 45 && turn <= 85) edgeWeight *= 1.8;
      else if (turn < 45) edgeWeight *= 0.9;
      else if (turn > 120) edgeWeight *= 0.35;

      const origName = AIRPORT_NAMES[df.origin] || df.origin;
      const destName = AIRPORT_NAMES[df.dest] || df.dest;
      const nextFlightObj = {
        flightNo: df.flightNo,
        orig: df.origin,
        dest: df.dest,
        origCode: df.origin,
        destCode: df.dest,
        route: `${origName} ➔ ${destName}`,
        depTime: df.depTime,
        arrTime: df.arrTime,
        time: `${df.depTime}発 - ${df.arrTime}着`,
        model: df.model
      };

      dfs(df.dest, arrM, df.flightNo, [...pathFlights, nextFlightObj], pathWeight * edgeWeight, depth + 1);
    }
  }

  dfs(startAirport, startArrMin, lastFl.flightNo, [], 1.0, 0);

  if (completedPaths.length === 0) {
    const stayName = AIRPORT_NAMES[startAirport] || startAirport;
    return {
      nightStayName: `${stayName} (有力)`,
      nightStayCode: startAirport,
      isNightStayConfirmed: false,
      nightStayProbabilities: [{ airport: stayName, code: startAirport, probability: 100 }],
      predictedRemainingToday: [],
      todayPlans: []
    };
  }

  // 宿泊地集計
  const stayWeightMap = new Map();
  for (const p of completedPaths) {
    stayWeightMap.set(p.finalStayCode, (stayWeightMap.get(p.finalStayCode) || 0) + p.weight);
  }
  const rawStayItems = [...stayWeightMap.entries()]
    .map(([code, weight]) => ({
      code,
      airport: shortAirportName(code),
      weight
    }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4);

  const nightStayProbabilities = normalizeTo100Percent(rawStayItems, 'weight', 5);
  const topStay = nightStayProbabilities[0];

  // パスマージ
  const pathMap = new Map();
  for (const p of completedPaths) {
    const key = `${p.remFlights.map(f => f.flightNo).join('>')}|${p.finalStayCode}`;
    if (!pathMap.has(key)) pathMap.set(key, { ...p });
    else pathMap.get(key).weight += p.weight;
  }
  const uniquePaths = [...pathMap.values()].sort((a, b) => b.weight - a.weight);

  const bestPath = uniquePaths[0];
  const predictedRemainingToday = (bestPath?.remFlights || []).map((rf, idx) => ({
    flightNo: rf.flightNo,
    origCode: rf.orig,
    destCode: rf.dest,
    route: rf.route,
    depTime: rf.depTime,
    arrTime: rf.arrTime,
    time: `${rf.depTime}発 - ${rf.arrTime}着 (予想)`,
    status: idx === bestPath.remFlights.length - 1 ? `予想 (${topStay.airport}泊候補)` : '後続便候補',
    isPredicted: true
  }));

  // 本日プラン
  const top3 = uniquePaths.slice(0, 3);
  const normTop3 = normalizeTo100Percent(top3, 'weight', 10);
  const planLetters = ['プランA', 'プランB', 'プランC'];
  const rankLabels = ['本命 ◎', '有力 ◯', '対抗 ▲'];

  const todayPlans = normTop3.map((p, idx) => {
    const allF = [
      ...todayFlights.map(tf => ({
        flightNo: tf.flightNo,
        orig: tf.origCode,
        dest: tf.destCode,
        route: tf.route,
        time: `${tf.depTime}発 - ${tf.arrTime}着`,
        tag: tf.isLive ? '飛行中 🟢' : '運航完了'
      })),
      ...p.remFlights.map((rf, rIdx) => ({
        flightNo: rf.flightNo,
        orig: rf.orig,
        dest: rf.dest,
        route: rf.route,
        time: rf.time,
        tag: rIdx === p.remFlights.length - 1 ? `🌙${shortAirportName(p.finalStayCode)}泊候補` : '予想接続 (78P)'
      }))
    ].map((f, fIdx) => ({
      ...f,
      step: `第${fIdx + 1}便`
    }));

    const stops = [allF[0]?.orig || 'HND', ...allF.map(f => f.dest)].filter(Boolean);
    const routeSummary = stops.map(s => shortAirportName(s)).join(' ➔ ') + '(泊)';
    const stayLabel = shortAirportName(p.finalStayCode);

    return {
      planId: `today-plan-${idx + 1}`,
      planName: `${planLetters[idx]} (${stayLabel}泊)`,
      stayCode: p.finalStayCode,
      rank: rankLabels[idx],
      probability: p.probability,
      title: `【今夜${stayLabel}泊シナリオ】${routeSummary}`,
      routeSummary,
      flights: allF
    };
  });

  const isNightStayConfirmed = nightStayProbabilities.length === 1 && topStay.probability === 100 && (uniquePaths[0]?.remFlights?.length || 0) === 0;

  return {
    nightStayName: isNightStayConfirmed ? `${topStay.airport} (確定)` : `${topStay.airport} (${topStay.probability}%)`,
    nightStayCode: topStay.code,
    isNightStayConfirmed,
    nightStayProbabilities,
    predictedRemainingToday,
    todayPlans
  };
}

// ============================================================================
// 国内線仕様機（JA819A 赤 / JA56AN 青）の翌日3大プラン予測エンジン
// ============================================================================
function predictTomorrowDomesticPlans(priorStays, targetDateStr, odptData, history, modelRegex = /78P|788/) {
  const flights = Object.values(odptData?.dates?.[targetDateStr.replace(/-/g, '')] || {})
    .filter(f => !f.isCancelled && modelRegex.test(String(f.model || '')) &&
      f.origin && f.dest && parseTimeToMinutes(f.depTime) !== null && parseTimeToMinutes(f.arrTime) !== null);
  if (!flights.length || !priorStays.length) return [];

  const counts = new Map();
  const transitions = new Map();
  const overnightTransitions = new Map();
  const past = history.filter(f => f.dateJst < targetDateStr && (f.isLanded || f.isLive))
    .sort((a, b) => a.dateJst.localeCompare(b.dateJst) || a.depTime.localeCompare(b.depTime));
  const byDate = new Map();
  for (let i = 0; i < past.length; i++) {
    const f = past[i];
    counts.set(f.flightNo, (counts.get(f.flightNo) || 0) + 1);
    if (!byDate.has(f.dateJst)) byDate.set(f.dateJst, []);
    byDate.get(f.dateJst).push(f);
    const previous = past[i - 1];
    if (previous && previous.dateJst === f.dateJst && previous.destCode === f.origCode) {
      const key = `${previous.flightNo}>${f.flightNo}`;
      transitions.set(key, (transitions.get(key) || 0) + 1);
    }
  }
  const sortedDates = [...byDate.keys()].sort();
  for (let i = 0; i < sortedDates.length - 1; i++) {
    const d1 = sortedDates[i], d2 = sortedDates[i + 1];
    if ((new Date(d2) - new Date(d1)) / 86400000 !== 1) continue;
    const last1 = byDate.get(d1)[byDate.get(d1).length - 1];
    const first2 = byDate.get(d2)[0];
    if (last1 && first2 && last1.destCode === first2.origCode) {
      const k = `${last1.flightNo}>${first2.flightNo}`;
      overnightTransitions.set(k, (overnightTransitions.get(k) || 0) + 1);
    }
  }
  const lastPastFlight = past[past.length - 1] || null;
  const lastArrMin = lastPastFlight ? parseTimeToMinutes(lastPastFlight.arrTime) : null;

  const completed = [];
  for (const stay of priorStays) {
    const morning = flights.filter(f => f.origin === stay.code &&
      parseTimeToMinutes(f.depTime) >= 360 && parseTimeToMinutes(f.depTime) <= 660);
    const morningWeights = morning.map(f => {
      // 確定78P/738枠での単純回数バイアスを対数圧縮 + 前夜着便相関 + 夜間インターバル倍率
      let w = 1.0 + Math.log1p(counts.get(f.flightNo) || 0) * 0.45;
      if (lastPastFlight && lastPastFlight.destCode === stay.code) {
        const ov = overnightTransitions.get(`${lastPastFlight.flightNo}>${f.flightNo}`) || 0;
        if (ov > 0) w *= (1.0 + Math.min(ov, 5) * 0.35);
        const depM = parseTimeToMinutes(f.depTime);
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
    const morningWeightTotal = morningWeights.reduce((sum, item) => sum + item.weight, 0) || 1;
    let beam = morningWeights.map(item => ({
      flights: item.flights,
      score: (stay.probability / 100) * item.weight / morningWeightTotal
    })).sort((a, b) => b.score - a.score).slice(0, 12);

    for (let step = 1; step < 8 && beam.length; step++) {
      const nextBeam = [];
      for (const state of beam) {
        const last = state.flights[state.flights.length - 1];
        const arrival = parseTimeToMinutes(last.arrTime);
        if (arrival >= 1020) completed.push(state);
        const next = flights.filter(f => {
          const departure = parseTimeToMinutes(f.depTime);
          const turn = departure - arrival;
          return f.origin === last.dest && turn >= (last.dest === 'HND' ? 35 : 30) &&
            turn <= (last.dest === 'HND' ? 270 : 180) &&
            !state.flights.some(prev => prev.flightNo === f.flightNo);
        }).map(f => {
          const turn = parseTimeToMinutes(f.depTime) - arrival;
          const transition = transitions.get(`${last.flightNo}>${f.flightNo}`) || 0;
          const weight = (1 + Math.min(transition, 5)) * (turn <= 90 ? 1.5 : 1);
          return { flight: f, weight };
        }).sort((a, b) => b.weight - a.weight).slice(0, 8);
        if (!next.length) {
          const lastArr = parseTimeToMinutes(last.arrTime) ?? 0;
          const legFactor = state.flights.length >= 3 && lastArr >= 960 ? 1.0 : 0.08;
          completed.push({ ...state, score: state.score * legFactor });
          continue;
        }
        const total = next.reduce((sum, item) => sum + item.weight, 0);
        for (const item of next) nextBeam.push({
          flights: [...state.flights, item.flight],
          score: state.score * (item.weight / total) * 1.15
        });
      }
      beam = nextBeam.sort((a, b) => b.score - a.score).slice(0, 24);
    }
    for (const st of beam) {
      const lastArr = parseTimeToMinutes(st.flights[st.flights.length - 1]?.arrTime) ?? 0;
      const legFactor = st.flights.length >= 3 && lastArr >= 960 ? 1.0 : 0.15;
      completed.push({ ...st, score: st.score * legFactor });
    }
  }
  const seen = new Set();
  const sortedAll = completed.sort((a, b) => b.score - a.score).filter(plan => {
    const key = plan.flights.map(f => f.flightNo).join('>');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const multiLeg = sortedAll.filter(p => p.flights.length >= 3);
  const pool = multiLeg.length >= 3 ? multiLeg : sortedAll;
  // プランA/B/Cが同じ朝一便で独占されないよう、原則として異なる第1便から上位3プランを選出する
  const candidates = [];
  const usedFirstFns = new Set();
  for (const p of pool) {
    const firstFn = p.flights[0]?.flightNo || '';
    if (!usedFirstFns.has(firstFn)) {
      candidates.push(p);
      usedFirstFns.add(firstFn);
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
  // 同型機(78P/738)との朝枠競合を踏まえ、極端な1点集中を温度スケーリング(α=0.80)で緩和
  const calibrated = candidates.map(p => ({ ...p, calScore: Math.pow(Math.max(1e-6, p.score), 0.80) }));
  const normalized = normalizeTo100Percent(calibrated, 'calScore', 0);
  return normalized.map((plan, idx) => {
    const path = plan.flights;
    const routeSummary = [path[0].origin, ...path.map(f => f.dest)].map(shortAirportName).join(' ➔ ');
    return {
      planId: `tomorrow-plan-${idx + 1}`,
      planName: `プラン${['A', 'B', 'C'][idx]}`,
      stayCode: path[path.length - 1].dest,
      rank: ['本命', '候補', '候補'][idx],
      probability: plan.probability,
      routeSummary,
      flights: path.map((f, i) => ({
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

// ============================================================================
// メイン実行エントリーポイント
// ============================================================================
export async function generatePokemonWeeklyPrediction() {
  console.log('⚡ === ANA ポケモンジェット全機 リアルタイム追跡＆週間予測エンジン ===');
  const now = new Date();
  const jstNow = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60 * 1000);
  const nowJa = `${jstNow.getFullYear()}年${jstNow.getMonth() + 1}月${jstNow.getDate()}日 ${String(jstNow.getHours()).padStart(2, '0')}:${String(jstNow.getMinutes()).padStart(2, '0')}`;
  const todayStr = getTodayJstDateStr();

  const odptData = loadOdptData();
  const rawJetsData = [];

  for (const jetMeta of POKEMON_JET_FLEET) {
    process.stdout.write(`📡 [${jetMeta.reg}] ${jetMeta.name} の最新フライトを取得中... `);
    const rawFls = fetchAircraftFlightsFR24(jetMeta.reg, 50);
    if (jetMeta.id === 'pokemon-red' && rawFls.length === 0) {
      throw new Error('ポケモンジェット赤の運航データを取得できません。予想の更新を中止します。');
    }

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
        flightNo,
        origin: orig,
        dest: dest,
        originName: formatAirport(orig),
        destinationName: formatAirport(dest),
        origCode: orig,
        destCode: dest,
        route: `${AIRPORT_NAMES[orig] || orig} ➔ ${AIRPORT_NAMES[dest] || dest}`,
        depTime: depStr,
        arrTime: arrStr,
        timeRange: `${depStr} - ${arrStr}`,
        dateJst: dateStr,
        status: statusText,
        isLive,
        isLanded,
        isToday: dateStr === todayStr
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
    }

    rawJetsData.push({
      ...jetMeta,
      isPreService: todayStr < (jetMeta.serviceStart || '2000-01-01'),
      flightState,
      currentLocation: curLoc,
      currentFlight: curFl,
      todayFlights: todayFlights.reverse(),
      recentFlights: recentFlights.slice(0, 6),
      history: recentFlights
    });
    console.log(`✅ [${flightState}] ${curLoc}`);
  }

  // 国内線（JA819A 赤 / JA56AN 青）の深層予測
  const tomorrowDate = new Date(jstNow.getTime() + 24 * 3600 * 1000);
  const tmrStr = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;

  let snapshots = {};
  if (fs.existsSync(SNAPSHOT_FILE)) {
    try {
      snapshots = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf-8'));
    } catch (error) {
      console.warn(`⚠️ 前夜予想スナップショット読み込み警告: ${error.message}`);
      snapshots = {};
    }
  }

  const domesticPredictions = {};
  const dayFlights = odptData?.dates?.[todayStr.replace(/-/g, '')] || {};

  for (const jet of rawJetsData.filter(j => j.type === 'domestic')) {
    const modelRegex = new RegExp(jet.odptModelPattern || '^(78P|788)$');
    const observed = jet.todayFlights.filter(f => f.isLive || f.isLanded);
    const lastKnownAirport = jet.recentFlights.find(f => f.isLanded && f.destCode)?.destCode || 'HND';
    const todayRemainder = predictDomesticTodayRemainder(observed, todayStr, odptData, modelRegex, lastKnownAirport);
    const tomorrowPlans = predictTomorrowDomesticPlans(todayRemainder.nightStayProbabilities, tmrStr, odptData, jet.history, modelRegex);

    const snapKey = `${jet.id}:${todayStr}`;
    const snapTmrKey = `${jet.id}:${tmrStr}`;
    const previous = snapshots[snapKey] || (jet.id === 'pokemon-red' ? snapshots[todayStr] : null) || null;
    if (tomorrowPlans.length > 0) {
      snapshots[snapTmrKey] = { updatedAtIso: new Date().toISOString(), plans: tomorrowPlans };
      if (jet.id === 'pokemon-red') {
        snapshots[tmrStr] = snapshots[snapTmrKey];
      }
    }

    const todayComparison = (previous?.plans?.[0]?.flights || []).map((flight, index) => {
      const reported = dayFlights[flight.flightNo];
      let update = null;
      if (reported?.isCancelled && reported.status) update = '当日情報で欠航';
      else if (reported?.status && reported.model && !modelRegex.test(reported.model)) {
        update = `当日の機種は${reported.model}`;
      }
      const actual = observed[index] || null;
      return { predicted: flight, actual, update };
    });

    domesticPredictions[jet.id] = {
      id: jet.id,
      reg: jet.reg,
      name: jet.name,
      isPreService: jet.isPreService,
      ...todayRemainder,
      tomorrowDate: tmrStr,
      tomorrowPlans,
      previousPredictionAt: previous?.updatedAtIso || null,
      todayComparison
    };
  }

  fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshots, null, 2), 'utf-8');
  // 全ポケモンジェット（赤・青・緑・ピカチュウNH・イーブイNH）の履歴を永続DBへ自動蓄積
  try {
    const fleetHistFile = path.join(DATA_DIR, 'special_liveries_fleet_history.json');
    let fdb = {};
    if (fs.existsSync(fleetHistFile)) fdb = JSON.parse(fs.readFileSync(fleetHistFile, 'utf-8'));
    const bucket = (fdb.ANA_POKEMON ||= {});
    for (const jet of rawJetsData) {
      for (const f of (jet.history || [])) {
        if (!f?.flightNo || !f?.dateJst || !f?.origCode || !f?.destCode || !f?.depTime) continue;
        const k = `${jet.reg}|${f.dateJst}|${f.flightNo}|${f.origCode}|${f.destCode}`;
        bucket[k] = { reg: jet.reg, dateJst: f.dateJst, flightNo: f.flightNo, origin: f.origCode, dest: f.destCode, depTime: f.depTime, arrTime: f.arrTime || '' };
      }
    }
    fs.writeFileSync(fleetHistFile, JSON.stringify(fdb, null, 2), 'utf-8');
  } catch {}
  const domesticPrediction = domesticPredictions['pokemon-red'] || null;

  for (const jet of rawJetsData) delete jet.history;
  const result = {
    updatedAt: nowJa,
    updatedAtIso: new Date().toISOString(),
    totalJets: rawJetsData.length,
    jets: rawJetsData,
    domesticPrediction,
    domesticPredictions
  };

  fs.mkdirSync(path.dirname(OUTPUT_JSON_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_JSON_FILE, JSON.stringify(result, null, 2), 'utf-8');
  if (fs.existsSync(SRC_DATA_DIR)) {
    fs.writeFileSync(SRC_OUTPUT_JSON_FILE, JSON.stringify(result, null, 2), 'utf-8');
  }

  console.log(`💾 ポケモン予測データを保存しました: ${OUTPUT_JSON_FILE}`);
  return result;
}

if (process.argv[1] && process.argv[1].endsWith('weekly_pokemon_predictor.mjs')) {
  generatePokemonWeeklyPrediction().catch(err => {
    console.error('Fatal Error:', err);
    process.exit(1);
  });
}
