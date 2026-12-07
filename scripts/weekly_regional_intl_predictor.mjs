#!/usr/bin/env node
/**
 * weekly_regional_intl_predictor.mjs
 * グループC（AIRDO ロコン / スカイマーク BC1・BC2 / ソラシド ナッシー）の
 * FR24履歴学習型 運航追跡＆翌日3大プラン予測エンジン
 * ＋ グループD（ANA国際線ポケモン3機）の国内線レア間合い投入検知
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
const OUTPUT_FILE = path.join(DATA_DIR, 'regional_intl_weekly_prediction.json');
const SRC_OUTPUT_FILE = path.join(SRC_DATA_DIR, 'regional_intl_weekly_prediction.json');

export const REGIONAL_FLEET = [
  {
    id: 'rokon-ado',
    reg: 'JA607A',
    airline: 'ADO',
    name: 'ロコンジェット北海道',
    aircraftType: 'Boeing 767-300ER',
    color: '#0369a1',
    peerRegs: ['JA601A', 'JA605A', 'JA612A'],
    homeHubs: ['HND', 'CTS']
  },
  {
    id: 'pikachu-bc1',
    reg: 'JA73AB',
    airline: 'SKY',
    name: 'ピカチュウジェット BC1',
    aircraftType: 'Boeing 737-800',
    color: '#eab308',
    peerRegs: ['JA73NG', 'JA73AA', 'JA73AC'],
    homeHubs: ['HND', 'OKA', 'UKB', 'FUK']
  },
  {
    id: 'pikachu-bc2',
    reg: 'JA73NG',
    airline: 'SKY',
    name: 'ピカチュウジェット BC2',
    aircraftType: 'Boeing 737-800',
    color: '#ca8a04',
    peerRegs: ['JA73AB', 'JA73AA', 'JA73AC'],
    homeHubs: ['HND', 'OKA', 'UKB', 'FUK']
  },
  {
    id: 'exeggutor-sna',
    reg: 'JA803X',
    airline: 'SNA',
    name: 'ナッシージェット宮崎',
    aircraftType: 'Boeing 737-800',
    color: '#65a30d',
    peerRegs: ['JA801X', 'JA802X', 'JA805X'],
    homeHubs: ['HND', 'KMI', 'OKA']
  }
];

export const INTL_POKEMON_FLEET = [
  { id: 'pokemon-green', reg: 'JA923A', name: 'ポケモンジェット 緑', aircraftType: 'B787-9', color: '#16a34a' },
  { id: 'pikachu-nh', reg: 'JA894A', name: 'ピカチュウジェット NH', aircraftType: 'B787-9', color: '#eab308' },
  { id: 'eevee-nh', reg: 'JA784A', name: 'イーブイジェット NH', aircraftType: 'B777-300ER', color: '#d97706' }
];

const DOMESTIC_AIRPORTS = new Set([
  'HND', 'NRT', 'ITM', 'KIX', 'UKB', 'NGO', 'CTS', 'FUK', 'OKA', 'ISG', 'MMY', 'SHI',
  'MYJ', 'NGS', 'KMJ', 'KOJ', 'HIJ', 'YGJ', 'UBJ', 'KCZ', 'HKD', 'KMI', 'AKJ', 'MMB',
  'KMQ', 'TOY', 'OIT', 'TAK', 'AOJ', 'AXT', 'SDJ', 'SYO', 'ONJ', 'FSZ', 'HAC', 'IWJ',
  'TTJ', 'OKJ', 'HSG', 'TSJ', 'FUJ', 'IKI', 'KKJ', 'KUH', 'OBO', 'SHB', 'WKJ', 'MBE',
  'RIS', 'NTQ', 'GAJ', 'FKS', 'MSJ', 'HNA', 'ASJ', 'IBR'
]);

const AIRPORT_NAMES = {
  HND: '東京(羽田)', NRT: '東京(成田)', ITM: '大阪(伊丹)', KIX: '大阪(関空)', UKB: '神戸',
  NGO: '名古屋(中部)', CTS: '札幌(新千歳)', FUK: '福岡', OKA: '沖縄(那覇)', ISG: '石垣',
  MMY: '宮古', SHI: '下地島', MYJ: '松山', NGS: '長崎', KMJ: '熊本', KOJ: '鹿児島',
  HIJ: '広島', TAK: '高松', KCZ: '高知', HKD: '函館', AXT: '秋田', AOJ: '青森',
  MSJ: '三沢', HNA: '花巻', SDJ: '仙台', SYO: '庄内', TOY: '富山', KMQ: '小松',
  FSZ: '静岡', UBJ: '山口宇部', TKS: '徳島', KMI: '宮崎', OIT: '大分', ASJ: '奄美',
  HSG: '佐賀', HAC: '八丈島', NTQ: '能登', OKJ: '岡山', IBR: '茨城', AKJ: '旭川',
  MMB: '女満別', OBO: '帯広', KUH: '釧路', KKJ: '北九州', JFK: 'ニューヨーク',
  SIN: 'シンガポール', SYD: 'シドニー', HNL: 'ホノルル', SFO: 'サンフランシスコ',
  LAX: 'ロサンゼルス', ORD: 'シカゴ', LHR: 'ロンドン', YVR: 'バンクーバー',
  MNL: 'マニラ', CGK: 'ジャカルタ', BKK: 'バンコク', SEA: 'シアトル',
  BOM: 'ムンバイ', DEL: 'デリー', ICN: 'ソウル', GMP: 'キンポ', TPE: '台北',
  HKG: '香港', PVG: '上海', PEK: '北京', KUL: 'クアラルンプール', HAN: 'ハノイ',
  SGN: 'ホーチミン', MUC: 'ミュンヘン', FRA: 'フランクフルト', CDG: 'パリ',
  VIE: 'ウィーン', BRU: 'ブリュッセル', IST: 'イスタンブール', EWR: 'ニューアーク',
  IAH: 'ヒューストン', IAD: 'ワシントン', PER: 'パース', IWJ: '石見'
};

function formatAirport(code) {
  if (!code) return '';
  return AIRPORT_NAMES[code] ? `${AIRPORT_NAMES[code]} (${code})` : code;
}

function shortAirportName(code) {
  if (!code) return '';
  const fullName = AIRPORT_NAMES[code] || code;
  return fullName.replace(/東京\(|大阪\(|札幌\(|沖縄\(|名古屋\(|\)/g, '').trim();
}

function parseTimeToMinutes(t) {
  if (!t || typeof t !== 'string') return null;
  const m = t.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function getTodayJstDateStr(offsetDays = 0) {
  const now = new Date();
  const jst = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60000 + offsetDays * 86400000);
  return `${jst.getFullYear()}-${String(jst.getMonth() + 1).padStart(2, '0')}-${String(jst.getDate()).padStart(2, '0')}`;
}

function fetchAircraftFlightsFR24(reg, limit = 80) {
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

function parseFR24List(rawList, todayStr) {
  const parsed = [];
  for (const f of rawList) {
    const flightNo = f.identification?.number?.default || f.identification?.callsign || '';
    const orig = f.airport?.origin?.code?.iata || '';
    const dest = f.airport?.destination?.code?.iata || '';
    if (!flightNo || !orig || !dest) continue;
    const statusText = f.status?.text || '';
    const isLanded = Boolean(f.time?.real?.arrival) || /Landed/i.test(statusText);
    const isLive = !isLanded && Boolean(f.time?.real?.departure);
    const depTs = f.time?.real?.departure || f.time?.scheduled?.departure || f.time?.estimated?.departure;
    const arrTs = f.time?.real?.arrival || f.time?.scheduled?.arrival || f.time?.estimated?.arrival;
    const schedDepTs = f.time?.scheduled?.departure || depTs;
    const schedArrTs = f.time?.scheduled?.arrival || arrTs;
    const depStr = schedDepTs ? new Date(schedDepTs * 1000 + 9 * 3600 * 1000).toISOString().substr(11, 5) : '';
    const arrStr = schedArrTs ? new Date(schedArrTs * 1000 + 9 * 3600 * 1000).toISOString().substr(11, 5) : '';
    const dateStr = schedDepTs ? new Date(schedDepTs * 1000 + 9 * 3600 * 1000).toISOString().substr(0, 10) : '';

    parsed.push({
      flightNo, origin: orig, dest, origCode: orig, destCode: dest,
      originName: formatAirport(orig), destinationName: formatAirport(dest),
      route: `${AIRPORT_NAMES[orig] || orig} ➔ ${AIRPORT_NAMES[dest] || dest}`,
      depTime: depStr, arrTime: arrStr, timeRange: `${depStr} - ${arrStr}`,
      dateJst: dateStr, status: statusText, isLive, isLanded, isToday: dateStr === todayStr
    });
  }
  return parsed;
}

function normalizeTo100Percent(items, weightKey = 'weight', minFloor = 5) {
  if (!items || items.length === 0) return [];
  const total = items.reduce((s, it) => s + (it[weightKey] || 0), 0);
  if (total <= 0) {
    const eq = Math.floor(100 / items.length);
    return items.map((it, idx) => ({ ...it, probability: idx === 0 ? 100 - eq * (items.length - 1) : eq }));
  }
  const rawList = items.map((it, index) => {
    const rawVal = ((it[weightKey] || 0) / total) * 100;
    const floored = Math.max(minFloor, Math.floor(rawVal));
    return { ...it, floored, remainder: rawVal - floored, originalIndex: index };
  });
  let allocated = rawList.reduce((s, it) => s + it.floored, 0);
  let diff = 100 - allocated;
  rawList.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < diff; i++) rawList[i % rawList.length].floored += 1;
  return rawList.sort((a, b) => a.originalIndex - b.originalIndex).map(it => ({ ...it, probability: it.floored }));
}

const FLEET_HISTORY_DB_FILE = path.join(DATA_DIR, 'special_liveries_fleet_history.json');

function mergeAndLoadFleetHistory(airline, freshFlights) {
  let db = {};
  try {
    if (fs.existsSync(FLEET_HISTORY_DB_FILE)) db = JSON.parse(fs.readFileSync(FLEET_HISTORY_DB_FILE, 'utf-8'));
  } catch {}
  const bucket = (db[airline] ||= {});
  for (const f of freshFlights) {
    if (!f?.flightNo || !f?.dateJst || !f?.origin || !f?.dest || !f?.depTime || !f?.arrTime) continue;
    const regKey = f.reg || airline;
    const key = `${regKey}|${f.dateJst}|${f.flightNo}|${f.origin}|${f.dest}`;
    bucket[key] = {
      reg: regKey,
      dateJst: f.dateJst,
      flightNo: f.flightNo,
      origin: f.origin,
      dest: f.dest,
      depTime: f.depTime,
      arrTime: f.arrTime
    };
  }
  try {
    fs.writeFileSync(FLEET_HISTORY_DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch {}
  return Object.values(bucket);
}

function buildScheduleModelFromHistory(allFlights, airline = 'GENERIC') {
  // 過去蓄積＋今回の同型機フリート履歴を統合して「便カタログ」「同日遷移」「前夜着➔翌朝発遷移」を構築
  const merged = mergeAndLoadFleetHistory(airline, allFlights);
  const flightCatalog = new Map();
  const flightCounts = new Map();
  const transitions = new Map();
  const overnightTransitions = new Map();

  // reg単位・日付単位で正しく整理
  const byRegDate = new Map();
  for (const f of merged) {
    if (!f.depTime || !f.arrTime) continue;
    const key = `${f.flightNo}|${f.origin}|${f.dest}`;
    if (!flightCatalog.has(key)) {
      flightCatalog.set(key, { flightNo: f.flightNo, origin: f.origin, dest: f.dest, depTime: f.depTime, arrTime: f.arrTime });
    }
    flightCounts.set(f.flightNo, (flightCounts.get(f.flightNo) || 0) + 1);
    const rk = f.reg || airline;
    if (!byRegDate.has(rk)) byRegDate.set(rk, new Map());
    const dMap = byRegDate.get(rk);
    if (!dMap.has(f.dateJst)) dMap.set(f.dateJst, []);
    dMap.get(f.dateJst).push(f);
  }

  for (const dMap of byRegDate.values()) {
    const dates = [...dMap.keys()].sort();
    for (let di = 0; di < dates.length; di++) {
      const list = dMap.get(dates[di]).sort((a, b) => a.depTime.localeCompare(b.depTime));
      for (let i = 1; i < list.length; i++) {
        const prev = list[i - 1], cur = list[i];
        if (prev.dest === cur.origin && prev.flightNo !== cur.flightNo) {
          const turn = (parseTimeToMinutes(cur.depTime) ?? 0) - (parseTimeToMinutes(prev.arrTime) ?? 0);
          if (turn >= 20 && turn <= 240) {
            const tk = `${prev.flightNo}>${cur.flightNo}`;
            transitions.set(tk, (transitions.get(tk) || 0) + 1);
          }
        }
      }
      if (di < dates.length - 1 && (new Date(dates[di + 1]) - new Date(dates[di])) / 86400000 === 1) {
        const nextList = dMap.get(dates[di + 1]).sort((a, b) => a.depTime.localeCompare(b.depTime));
        const last1 = list[list.length - 1];
        const first2 = nextList[0];
        if (last1 && first2 && last1.dest === first2.origin) {
          const ok = `${last1.flightNo}>${first2.flightNo}`;
          overnightTransitions.set(ok, (overnightTransitions.get(ok) || 0) + 1);
        }
      }
    }
  }
  return { catalog: [...flightCatalog.values()], flightCounts, transitions, overnightTransitions };
}

function predictRegionalJet(jetMeta, ownFlights, peerFlights, todayStr, tmrStr) {
  const todayFlights = ownFlights.filter(f => f.isToday).sort((a, b) => a.depTime.localeCompare(b.depTime));
  const curLive = todayFlights.find(f => f.isLive) || null;
  const landedToday = todayFlights.filter(f => f.isLanded);
  const lastCompleted = curLive || landedToday[landedToday.length - 1] || ownFlights.find(f => f.isLanded);

  let flightState = '確認中';
  let currentLocation = '確認中';
  if (curLive) {
    flightState = '飛行中 🟢';
    currentLocation = `${formatAirport(curLive.origin)} ➔ ${formatAirport(curLive.dest)}`;
  } else if (landedToday.length > 0) {
    flightState = '着陸済・駐機中 🟡';
    currentLocation = formatAirport(landedToday[landedToday.length - 1].dest);
  } else if (lastCompleted) {
    flightState = '駐機待機中 🟡';
    currentLocation = formatAirport(lastCompleted.dest);
  }

  // モデル学習（自機＋同型ピア機＋永続フリートDB）
  const model = buildScheduleModelFromHistory([...ownFlights, ...peerFlights], jetMeta.airline);
  const startAirport = lastCompleted?.dest || jetMeta.homeHubs[0] || 'HND';
  const startArrMin = curLive
    ? (parseTimeToMinutes(curLive.arrTime) ?? 600)
    : (landedToday.length > 0 ? (parseTimeToMinutes(landedToday[landedToday.length - 1].arrTime) ?? 900) : 1320);

  const nowJst = new Date(Date.now() + 9 * 3600 * 1000);
  const nowMin = nowJst.getUTCHours() * 60 + nowJst.getUTCMinutes();
  const flownTodaySet = new Set(todayFlights.map(f => f.flightNo));

  // 本日の残り予想（FR24に既にScheduled便が出ていればそれを優先、なければ履歴学習から探索）
  const scheduledRem = todayFlights.filter(f => !f.isLive && !f.isLanded);
  let nightStayProbabilities = [];
  let isNightStayConfirmed = false;
  let nightStayName = `${shortAirportName(startAirport)} (有力)`;
  let nightStayCode = startAirport;

  if (scheduledRem.length > 0) {
    const finalStay = scheduledRem[scheduledRem.length - 1].dest;
    nightStayCode = finalStay;
    nightStayName = `${shortAirportName(finalStay)} (予定)`;
    nightStayProbabilities = [{ airport: shortAirportName(finalStay), code: finalStay, probability: 100 }];
  } else {
    // 履歴学習から本日残りの着地確率を計算
    const stayPaths = [];
    function dfs(curAp, curMin, pathF, w, depth) {
      if (depth >= 4 || curMin >= 1350) {
        stayPaths.push({ finalStayCode: curAp, weight: w });
        return;
      }
      if (jetMeta.homeHubs.includes(curAp) && curMin >= 1110) {
        stayPaths.push({ finalStayCode: curAp, weight: w * (curMin >= 1200 ? 2.6 : 1.2) });
      }
      const cands = model.catalog.filter(c => {
        if (c.origin !== curAp || flownTodaySet.has(c.flightNo)) return false;
        if (pathF.some(pf => pf.flightNo === c.flightNo)) return false;
        const dm = parseTimeToMinutes(c.depTime);
        return dm !== null && dm >= nowMin && dm >= curMin + 30 && dm <= curMin + 180;
      }).slice(0, 4);

      if (cands.length === 0) {
        stayPaths.push({ finalStayCode: curAp, weight: w * 0.7 });
        return;
      }
      for (const c of cands) {
        const am = parseTimeToMinutes(c.arrTime) ?? (curMin + 100);
        const cnt = model.flightCounts.get(c.flightNo) || 1;
        dfs(c.dest, am, [...pathF, c], w * (1 + Math.min(cnt, 4) * 0.3), depth + 1);
      }
    }
    dfs(startAirport, startArrMin, [], 1.0, 0);

    const stayMap = new Map();
    for (const p of stayPaths) stayMap.set(p.finalStayCode, (stayMap.get(p.finalStayCode) || 0) + p.weight);
    const rawStays = [...stayMap.entries()]
      .map(([code, weight]) => ({ code, airport: shortAirportName(code), weight }))
      .sort((a, b) => b.weight - a.weight).slice(0, 3);
    nightStayProbabilities = normalizeTo100Percent(rawStays, 'weight', 5);
    if (nightStayProbabilities.length > 0) {
      nightStayCode = nightStayProbabilities[0].code;
      isNightStayConfirmed = (nowMin >= 1260 && nightStayProbabilities.length === 1);
      nightStayName = isNightStayConfirmed
        ? `${nightStayProbabilities[0].airport} (確定)`
        : `${nightStayProbabilities[0].airport} (${nightStayProbabilities[0].probability}%)`;
    }
  }

  // 翌日の3大プラン予測（ビームサーチ：前夜着便相関・夜間インターバル・第1便重複禁止・確率較正）
  const lastTodayArrMin = lastCompleted ? parseTimeToMinutes(lastCompleted.arrTime) : null;
  const completed = [];
  for (const stay of nightStayProbabilities) {
    const morning = model.catalog.filter(f =>
      f.origin === stay.code &&
      (parseTimeToMinutes(f.depTime) ?? 0) >= 360 &&
      (parseTimeToMinutes(f.depTime) ?? 0) <= 660
    );
    const mWeights = morning.map(f => {
      let w = 1.0 + Math.log1p(model.flightCounts.get(f.flightNo) || 0) * 0.55;
      if (lastCompleted && lastCompleted.dest === stay.code) {
        const ov = model.overnightTransitions.get(`${lastCompleted.flightNo}>${f.flightNo}`) || 0;
        if (ov > 0) w *= (1.0 + Math.min(ov, 6) * 0.40);
        const depM = parseTimeToMinutes(f.depTime);
        if (lastTodayArrMin !== null && depM !== null) {
          const gapH = ((24 * 60 - lastTodayArrMin) + depM) / 60;
          if (gapH < 9.0) w *= 0.72;
          else if (gapH < 10.0) w *= 0.85;
          else if (gapH < 11.0) w *= 0.96;
          else w *= 1.08;
        }
      }
      return { flights: [f], weight: w };
    });
    const totM = mWeights.reduce((s, it) => s + it.weight, 0) || 1;
    let beam = mWeights.map(it => ({ flights: it.flights, score: (stay.probability / 100) * it.weight / totM }))
      .sort((a, b) => b.score - a.score).slice(0, 12);

    for (let step = 1; step < 7 && beam.length; step++) {
      const nextBeam = [];
      for (const state of beam) {
        const last = state.flights[state.flights.length - 1];
        const arrM = parseTimeToMinutes(last.arrTime) ?? 0;
        if (arrM >= 1050) completed.push(state);
        const nexts = model.catalog.filter(f => {
          const depM = parseTimeToMinutes(f.depTime) ?? 0;
          const turn = depM - arrM;
          return f.origin === last.dest && turn >= 30 && turn <= 185 && !state.flights.some(p => p.flightNo === f.flightNo);
        }).map(f => {
          const tr = model.transitions.get(`${last.flightNo}>${f.flightNo}`) || 0;
          const cnt = model.flightCounts.get(f.flightNo) || 0;
          return { flight: f, weight: (1 + tr * 2.4 + Math.log1p(cnt) * 0.4) };
        }).sort((a, b) => b.weight - a.weight).slice(0, 6);

        if (nexts.length === 0) { completed.push(state); continue; }
        const tot = nexts.reduce((s, it) => s + it.weight, 0) || 1;
        for (const it of nexts) nextBeam.push({ flights: [...state.flights, it.flight], score: state.score * it.weight / tot });
      }
      beam = nextBeam.sort((a, b) => b.score - a.score).slice(0, 20);
    }
    for (const st of beam) {
      const lastArr = parseTimeToMinutes(st.flights[st.flights.length - 1]?.arrTime) ?? 0;
      const legFactor = st.flights.length >= 3 && lastArr >= 960 ? 1.0 : 0.2;
      completed.push({ ...st, score: st.score * legFactor });
    }
  }

  const seen = new Set();
  const sortedAll = completed.sort((a, b) => b.score - a.score).filter(p => {
    const k = p.flights.map(f => f.flightNo).join('>');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const multiLeg = sortedAll.filter(p => p.flights.length >= 3);
  const pool = multiLeg.length >= 3 ? multiLeg : sortedAll;
  // Plan A〜C の第1便重複禁止（異なる始発便から上位3プランを選出）
  const top3 = [];
  const usedFirst = new Set();
  for (const p of pool) {
    const fn = p.flights[0]?.flightNo || '';
    if (!usedFirst.has(fn)) {
      top3.push(p);
      usedFirst.add(fn);
      if (top3.length >= 3) break;
    }
  }
  if (top3.length < 3) {
    for (const p of pool) {
      if (!top3.includes(p)) {
        top3.push(p);
        if (top3.length >= 3) break;
      }
    }
  }

  const cal3 = top3.map(p => ({ ...p, calScore: Math.pow(Math.max(1e-6, p.score), 0.80) }));
  const norm3 = normalizeTo100Percent(cal3, 'calScore', 0);
  const tomorrowPlans = norm3.map((plan, idx) => {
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
        tag: 'FR24履歴予想'
      }))
    };
  });

  return {
    ...jetMeta,
    flightState,
    currentLocation,
    currentFlight: curLive,
    todayFlights,
    recentFlights: ownFlights.slice(0, 6),
    nightStayName,
    nightStayCode,
    isNightStayConfirmed,
    nightStayProbabilities,
    tomorrowDate: tmrStr,
    tomorrowPlans
  };
}

function buildIntlRecentAndPredicted(parsed, todayStr) {
  // FR24は新しい順で返る: 予定(未出発), 飛行中, 着陸済
  const scheduled = parsed.filter(f => !f.isLive && !f.isLanded)
    .sort((a, b) => a.dateJst.localeCompare(b.dateJst) || a.depTime.localeCompare(b.depTime));
  const completedOrLive = parsed.filter(f => f.isLive || f.isLanded);
  const recent2 = completedOrLive.slice(0, 2);

  // 過去履歴から折り返しペア・羽田/成田発次便を学習
  const ordered = [...completedOrLive].sort((a, b) =>
    a.dateJst.localeCompare(b.dateJst) || a.depTime.localeCompare(b.depTime)
  );
  const nextPairMap = new Map();
  const hubOutMap = new Map();
  for (let i = 0; i < ordered.length - 1; i++) {
    const cur = ordered[i];
    const nxt = ordered[i + 1];
    if (cur.dest === nxt.origin) {
      const k = `${cur.flightNo}>${nxt.flightNo}`;
      if (!nextPairMap.has(cur.flightNo)) nextPairMap.set(cur.flightNo, new Map());
      const m = nextPairMap.get(cur.flightNo);
      const prevCnt = m.get(nxt.flightNo)?.count || 0;
      m.set(nxt.flightNo, { ...nxt, count: prevCnt + 1 });
    }
    if (nxt.origin === 'HND' || nxt.origin === 'NRT') {
      const hk = nxt.origin;
      if (!hubOutMap.has(hk)) hubOutMap.set(hk, new Map());
      const hm = hubOutMap.get(hk);
      const prevCnt = hm.get(nxt.flightNo)?.count || 0;
      hm.set(nxt.flightNo, { ...nxt, count: prevCnt + 1 });
    }
  }

  const predicted = [...scheduled.slice(0, 2).map(f => ({ ...f, isPredicted: true, predTag: 'FR24予定' }))];
  let anchor = predicted.length > 0 ? predicted[predicted.length - 1] : (recent2[0] || null);
  let anchorDate = anchor?.dateJst || todayStr;

  function addDaysStr(dStr, days) {
    const dt = new Date(`${dStr}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
  }

  while (predicted.length < 2 && anchor) {
    let cand = null;
    const pairM = nextPairMap.get(anchor.flightNo);
    if (pairM && pairM.size > 0) {
      cand = [...pairM.values()].sort((a, b) => b.count - a.count)[0];
    } else if ((anchor.dest === 'HND' || anchor.dest === 'NRT') && hubOutMap.has(anchor.dest)) {
      const cands = [...hubOutMap.get(anchor.dest).values()]
        .filter(c => c.flightNo !== anchor.flightNo)
        .sort((a, b) => b.count - a.count);
      cand = cands[0] || null;
    } else {
      // 同じ海外空港から羽田/成田へ戻る過去実績便を探す
      const retCands = ordered.filter(f => f.origin === anchor.dest && (f.dest === 'HND' || f.dest === 'NRT'));
      if (retCands.length > 0) {
        cand = retCands[retCands.length - 1];
      } else if (anchor.origin === 'HND' || anchor.origin === 'NRT') {
        // 履歴にない初路線でも折り返し便（偶数/奇数の+1便）として推論
        const num = parseInt(String(anchor.flightNo).replace(/[^0-9]/g, ''), 10);
        const retNo = Number.isFinite(num) ? `NH${num % 2 === 1 ? num + 1 : num - 1}` : 'NH便';
        const depMin = (parseTimeToMinutes(anchor.arrTime) ?? 1080) + 110;
        const wrapDepMin = depMin % 1440;
        const wrapArrMin = (wrapDepMin + 420) % 1440;
        const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        cand = {
          flightNo: retNo,
          origin: anchor.dest,
          dest: anchor.origin,
          origCode: anchor.dest,
          destCode: anchor.origin,
          route: `${AIRPORT_NAMES[anchor.dest] || anchor.dest} ➔ ${AIRPORT_NAMES[anchor.origin] || anchor.origin}`,
          depTime: fmt(wrapDepMin),
          arrTime: fmt(wrapArrMin)
        };
      }
    }
    if (!cand) break;

    const depM = parseTimeToMinutes(cand.depTime) ?? 600;
    const ancArrM = parseTimeToMinutes(anchor.arrTime) ?? 600;
    const ancDepM = parseTimeToMinutes(anchor.depTime) ?? 600;
    // 前便の到着が翌日跨ぎ or 次便が前便より早い時刻なら+1日
    let nextDate = anchorDate;
    if (ancArrM < ancDepM) nextDate = addDaysStr(nextDate, 1);
    if (depM <= ancArrM + 60) nextDate = addDaysStr(nextDate, 1);

    const predObj = {
      ...cand,
      dateJst: nextDate,
      isLive: false,
      isLanded: false,
      isPredicted: true,
      predTag: 'ローテ予想'
    };
    predicted.push(predObj);
    anchor = predObj;
    anchorDate = nextDate;
  }

  return { recent2, predicted2: predicted.slice(0, 2) };
}

export async function generateRegionalAndIntlPrediction() {
  console.log('⚡ === グループC（中堅国内4機）＆ グループD（国際線レア国内投入監視）実行 ===');
  const todayStr = getTodayJstDateStr(0);
  const tmrStr = getTodayJstDateStr(1);

  const regionalJets = [];
  for (const jetMeta of REGIONAL_FLEET) {
    process.stdout.write(`📡 [${jetMeta.reg}] ${jetMeta.name} を取得中... `);
    const ownRaw = fetchAircraftFlightsFR24(jetMeta.reg, 80);
    const ownParsed = parseFR24List(ownRaw, todayStr);
    const peerParsed = [];
    for (const preg of (jetMeta.peerRegs || [])) {
      const pr = fetchAircraftFlightsFR24(preg, 40);
      peerParsed.push(...parseFR24List(pr, todayStr));
    }
    const res = predictRegionalJet(jetMeta, ownParsed, peerParsed, todayStr, tmrStr);
    regionalJets.push(res);
    console.log(`✅ [${res.flightState}] ${res.currentLocation} | 明日プランA: ${res.tomorrowPlans[0]?.routeSummary || '解析中'}`);
  }

  // グループD: 国際線3機のレア国内投入（国内空港⇔国内空港）検知＋直近2便＆予測2便
  const intlMonitors = [];
  for (const intlMeta of INTL_POKEMON_FLEET) {
    process.stdout.write(`🌏 [${intlMeta.reg}] ${intlMeta.name} 国内間合い監視中... `);
    const raw = fetchAircraftFlightsFR24(intlMeta.reg, 40);
    const parsed = parseFR24List(raw, todayStr);
    const rareDomesticFlights = parsed.filter(f =>
      DOMESTIC_AIRPORTS.has(f.origin) && DOMESTIC_AIRPORTS.has(f.dest) && f.origin !== f.dest
    );
    const todayRare = rareDomesticFlights.filter(f => f.isToday);
    const curLive = parsed.find(f => f.isLive) || null;
    const { recent2, predicted2 } = buildIntlRecentAndPredicted(parsed, todayStr);
    const latest = curLive || recent2[0] || parsed[0] || null;
    intlMonitors.push({
      ...intlMeta,
      currentFlight: curLive,
      latestFlight: latest,
      rareDomesticAlert: todayRare.length > 0,
      todayRareDomesticFlights: todayRare,
      recentRareDomesticFlights: rareDomesticFlights.slice(0, 3),
      recentFlights: recent2,
      predictedNextFlights: predicted2
    });
    console.log(todayRare.length > 0 ? `🚨 国内線投入検知 (${todayRare[0].flightNo} ${todayRare[0].route})` : '✅ 国際線通常運用');
  }

  const now = new Date();
  const jstNow = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60000);
  const nowJa = `${jstNow.getFullYear()}年${jstNow.getMonth() + 1}月${jstNow.getDate()}日 ${String(jstNow.getHours()).padStart(2, '0')}:${String(jstNow.getMinutes()).padStart(2, '0')}`;

  const result = {
    updatedAt: nowJa,
    updatedAtIso: new Date().toISOString(),
    regionalJets,
    intlMonitors
  };

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(result, null, 2), 'utf-8');
  if (fs.existsSync(SRC_DATA_DIR)) {
    fs.writeFileSync(SRC_OUTPUT_FILE, JSON.stringify(result, null, 2), 'utf-8');
  }
  console.log(`💾 グループC/D予測データを保存しました: ${OUTPUT_FILE}`);

  // 全国内機（ロコン・BC1・BC2・ナッシー）の翌日以降スナップショットをImmutable保存
  try {
    const snapFile = path.join(DATA_DIR, 'regional_prediction_snapshots.json');
    let snaps = {};
    if (fs.existsSync(snapFile)) {
      try { snaps = JSON.parse(fs.readFileSync(snapFile, 'utf-8')); } catch {}
    }
    const todayJstStr = jstNow.toISOString().slice(0, 10);
    for (const rj of regionalJets) {
      if (!rj?.tomorrowDate || !Array.isArray(rj.tomorrowPlans) || rj.tomorrowPlans.length === 0) continue;
      const key = `${rj.id}:${rj.tomorrowDate}`;
      if (rj.tomorrowDate > todayJstStr || !snaps[key]) {
        snaps[key] = rj.tomorrowPlans;
      }
    }
    fs.writeFileSync(snapFile, JSON.stringify(snaps, null, 2), 'utf-8');
    console.log(`📸 グループCスナップショット保存完了: ${Object.keys(snaps).length} 件`);
  } catch (e) {
    console.warn('⚠️ グループCスナップショット保存スキップ:', e.message);
  }

  return result;
}

if (process.argv[1] && process.argv[1].endsWith('weekly_regional_intl_predictor.mjs')) {
  generateRegionalAndIntlPrediction().catch(err => {
    console.error('Fatal Error:', err);
    process.exit(1);
  });
}
