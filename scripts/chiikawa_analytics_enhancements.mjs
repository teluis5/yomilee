import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { atomicWriteFileSync } from './file_safety.mjs';

function normalizeFlightNo(raw) {
  if (!raw) return '';
  const num = String(raw).replace(/[^0-9]/g, '');
  if (!num) return String(raw).trim();
  return `NH${parseInt(num, 10)}`;
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

// ============================================================================
// 1. 羽田空港 スポット / ピア連動解析
// ============================================================================
/**
 * ゲート番号またはODPT到着口文字列から羽田第2ターミナルのピア側を判定する。
 * - 北ピア: ゲート 46〜62 / 到着口 "1,2,3" 系
 * - 南ピア: ゲート 63〜73 / 到着口 "4,5,6" 系
 * - 沖止め/バス: 500番台
 */
export function resolveHndPier(gateOrArrivalText) {
  const s = String(gateOrArrivalText || '').trim().toUpperCase();
  if (!s) return null;
  if (s.includes('北ピア') || /(?:^|[^0-9])1\s*,\s*2(?:\s*,\s*3)?(?:$|[^0-9])/.test(s)) return 'NORTH';
  if (s.includes('南ピア') || /(?:^|[^0-9])4\s*,\s*5(?:\s*,\s*6)?(?:$|[^0-9])/.test(s)) return 'SOUTH';
  const m = s.match(/(\d{2,3})/);
  if (!m) return null;
  const num = parseInt(m[1], 10);
  if (num >= 500 && num <= 599) return 'BUS';
  if (num >= 46 && num <= 62) return 'NORTH';
  if (num >= 63 && num <= 75) return 'SOUTH';
  return null;
}

/**
 * ODPTの arrGate から表示・保存用の現在スポット/ピア表記を解決する。
 */
export function resolveHndSpotFromOdptGate(arrGateRaw, airportCode = 'HND') {
  if (airportCode !== 'HND') return null;
  const raw = String(arrGateRaw || '').trim().toUpperCase();
  if (!raw) return null;
  if (/^(?:[4-9]\d|5\d\d)[A-Z]?$/.test(raw)) {
    return {
      spot: raw,
      pier: resolveHndPier(raw),
      source: 'ODPT_SPOT',
      note: `羽田空港 ${raw}番スポット（ODPT到着情報）連動判定`
    };
  }
  const pier = resolveHndPier(raw);
  if (pier === 'NORTH') {
    return {
      spot: `北ピア(${raw})`,
      pier: 'NORTH',
      source: 'ODPT_PIER',
      note: `羽田第2ターミナル 北ピア（到着口${raw} / 46〜62番ゲート帯）連動判定`
    };
  }
  if (pier === 'SOUTH') {
    return {
      spot: `南ピア(${raw})`,
      pier: 'SOUTH',
      source: 'ODPT_PIER',
      note: `羽田第2ターミナル 南ピア（到着口${raw} / 63〜73番ゲート帯）連動判定`
    };
  }
  return null;
}

/**
 * ゲート番号またはODPT到着口文字列から羽田第2ターミナルの詳細エリアを判定する。
 * - SATELLITE: 46〜48番（別棟サテライト）
 * - NORTH: 50〜62番 / 到着口 "1,2,3" 系
 * - SOUTH: 63〜75番 / 到着口 "4,5,6" 系
 * - BUS: 500番台（沖止め）
 */
export function resolveHndArea(gateOrArrivalText) {
  const s = String(gateOrArrivalText || '').trim().toUpperCase();
  if (!s) return null;
  if (s.includes('北ピア') || /(?:^|[^0-9])1\s*,\s*2(?:\s*,\s*3)?(?:$|[^0-9])/.test(s)) return 'NORTH';
  if (s.includes('南ピア') || /(?:^|[^0-9])4\s*,\s*5(?:\s*,\s*6)?(?:$|[^0-9])/.test(s)) return 'SOUTH';
  const m = s.match(/(\d{2,3})/);
  if (!m) return null;
  const num = parseInt(m[1], 10);
  if (num >= 500 && num <= 599) return 'BUS';
  if (num >= 46 && num <= 48) return 'SATELLITE';
  if (num >= 49 && num <= 62) return 'NORTH';
  if (num >= 63 && num <= 75) return 'SOUTH';
  return null;
}

/**
 * 羽田スポット/ピア親和性スコア。
 * 日中の短時間折返し（35〜95分）では、物理的にまず発生しないゲート跨ぎを強く減衰する：
 * - 沖止め(500番台) ⇄ ボーディングブリッジ: 0.12
 * - サテライト(46〜48番) ⇄ 南ピア: 0.18 / ⇄ 北ピア: 0.35
 * - 北ピア ⇄ 南ピア: 80分以下で 0.45 / 81〜100分で 0.75
 * - 同一スポット番号: 1.22 / 同一エリア: 1.15
 */
export function evaluateHndSpotAffinityEnhanced(currentSpot, candidateDepGate, turnaroundMin = null, depTimeMin = null) {
  const spot = String(currentSpot || '').trim().toUpperCase();
  const gate = String(candidateDepGate || '').trim().toUpperCase();
  if (!spot || !gate) return 1.0;

  const isExactSpotNum = /^(?:[4-9]\d|5\d\d)[A-Z]?$/.test(spot);
  const isExactGateNum = /^(?:[4-9]\d|5\d\d)[A-Z]?$/.test(gate);
  if (isExactSpotNum && isExactGateNum && spot === gate) {
    return 1.22;
  }

  // 105分超の長時間インターバルはトーイング移動が可能なため中立
  if (turnaroundMin !== null && (turnaroundMin < 30 || turnaroundMin > 105)) {
    return 1.0;
  }

  const spotArea = resolveHndArea(spot);
  const gateArea = resolveHndArea(gate);
  if (!spotArea || !gateArea) return 1.0;

  if (spotArea === gateArea) {
    return 1.15;
  }
  // 沖止め(BUS) ⇄ 本館/サテライトの判定
  // ※到着口表記("1,2,3" / "4,5,6")にはバス到着も含まれるため 0.82 へ緩和、夕方18:30以降も地方送り込みで許容
  if (spotArea === 'BUS' || gateArea === 'BUS') {
    if (depTimeMin !== null && depTimeMin >= 1110) return 0.95;
    if (!isExactSpotNum && gateArea === 'BUS') return 0.82;
    return 0.12;
  }
  // サテライト(46〜48) ⇄ 本館の短時間移動を強く抑制
  if (spotArea === 'SATELLITE' || gateArea === 'SATELLITE') {
    const other = spotArea === 'SATELLITE' ? gateArea : spotArea;
    return other === 'SOUTH' ? 0.18 : 0.35;
  }
  // 北ピア ⇄ 南ピア
  if (turnaroundMin !== null && turnaroundMin > 80) {
    return 0.75;
  }
  return 0.45;
}

/**
 * 羽田「到着ピア × 出発ゲートピア」排他確定判定。
 * 同じ到着ピア(NORTH / SOUTH)に前後時間帯の他76P到着機が0機で、
 * かつ同じピアから35〜95分以内に出発する未出発76P便がちょうど1便のみの場合、
 * 物理的にその次便への充当が確定的(isPierLocked: true)と判定する。
 */
export function evaluateHndPierExclusiveLock({
  curArrFn,
  curArrMin,
  currentSpot,
  dayFlights,
  assignedOtherMap = null,
  alreadyFlownSet = null,
  nowMin = null
}) {
  const myPier = resolveHndPier(currentSpot);
  if (!myPier || (myPier !== 'NORTH' && myPier !== 'SOUTH') || curArrMin === null) {
    return { isPierLocked: false };
  }
  const curNormFn = normalizeFlightNo(curArrFn);
  const allList = Array.isArray(dayFlights) ? dayFlights : Object.values(dayFlights || {});

  // 1. 同じピアから 35〜95分以内に出発する未出発・未割当の 76P 便を抽出
  const samePierDeps = allList.filter(df => {
    if (!df || df.origin !== 'HND' || df.isCancelled) return false;
    const is76P = Boolean(df.is76P || df.model === '76P');
    if (!is76P) return false;
    const fn = normalizeFlightNo(df.flightNo);
    if (alreadyFlownSet?.has(fn) || assignedOtherMap?.has(fn)) return false;
    const st = String(df.status || '');
    if (/^(Arrived|Landed)$/i.test(st)) return false;
    const depPier = resolveHndPier(df.depGate);
    if (depPier !== myPier) return false;
    const depM = parseTimeToMinutes(df.actDepTime || df.depTime);
    if (depM === null) return false;
    const turn = depM - curArrMin;
    if (turn < 35 || turn > 95) return false;
    if (nowMin !== null && depM + 20 < nowMin) return false;
    return true;
  });

  if (samePierDeps.length !== 1) {
    return { isPierLocked: false, pier: myPier, samePierDepCount: samePierDeps.length };
  }

  const targetDep = samePierDeps[0];
  const targetDepMin = parseTimeToMinutes(targetDep.actDepTime || targetDep.depTime);

  // 2. 同じピアに前後時間帯（curArrMin - 75分 〜 targetDepMin - 35分）で到着している他の 76P 便がないか確認
  const samePierRivalArrivals = allList.filter(af => {
    if (!af || af.dest !== 'HND' || af.isCancelled) return false;
    const is76P = Boolean(af.is76P || af.model === '76P');
    if (!is76P) return false;
    const fn = normalizeFlightNo(af.flightNo);
    if (fn === curNormFn) return false;
    const arrPier = resolveHndPier(af.arrGate);
    if (arrPier !== myPier) return false;
    const arrM = parseTimeToMinutes(af.actArrTime || af.arrTime);
    if (arrM === null) return false;
    return arrM >= curArrMin - 75 && arrM <= targetDepMin - 35;
  });

  if (samePierRivalArrivals.length > 0) {
    return {
      isPierLocked: false,
      pier: myPier,
      samePierDepCount: 1,
      rivalCount: samePierRivalArrivals.length
    };
  }

  const pierJa = myPier === 'NORTH' ? '北ピア' : '南ピア';
  return {
    isPierLocked: true,
    pier: myPier,
    pierJa,
    lockedFlightNo: normalizeFlightNo(targetDep.flightNo),
    depGate: targetDep.depGate || null,
    depTime: targetDep.actDepTime || targetDep.depTime || '',
    arrTime: targetDep.actArrTime || targetDep.arrTime || '',
    dest: targetDep.dest,
    reason: `羽田${pierJa}に同時間帯の他76P到着機がなく、同ピア${targetDep.depGate ? `${targetDep.depGate}番ゲート` : ''}発の${normalizeFlightNo(targetDep.flightNo)}が唯一の76P折返し枠のため確定的`
  };
}

// ============================================================================
// 2. B767全機 羽田発着 二部グラフ同時割当（競合解消）エンジン
// ============================================================================
/**
 * 羽田到着767便群(A) と 羽田出発767便群(D) の二部グラフ最大重みマッチングを解き、
 * 特定の到着便 curArrFn -> 候補出発便 depFn の「フリート全体整合係数」を算出する。
 *
 * キャッシュキーで同一日・同一モデルに対して一度だけ計算する。
 */
export function buildHndBipartiteMatching(allDayFlights, learnedModel, excludedFlightsSet = null) {
  const transitions = learnedModel?.transitions || {};
  const list = Array.isArray(allDayFlights) ? allDayFlights : Object.values(allDayFlights || {});

  const arrivals = list.filter(f => {
    if (!f || f.isCancelled || f.dest !== 'HND') return false;
    if (!(f.is767 || f.is76P || String(f.model || '').includes('76'))) return false;
    const arrM = parseTimeToMinutes(f.actArrTime || f.arrTime);
    return arrM !== null && arrM >= 450 && arrM <= 1260;
  });

  const departures = list.filter(f => {
    if (!f || f.isCancelled || f.origin !== 'HND') return false;
    if (!(f.is767 || f.is76P || String(f.model || '').includes('76'))) return false;
    if (excludedFlightsSet && excludedFlightsSet.has(normalizeFlightNo(f.flightNo))) return false;
    const depM = parseTimeToMinutes(f.actDepTime || f.depTime);
    return depM !== null && depM >= 510 && depM <= 1320;
  });

  // 全有効エッジ (arrFn -> depFn) の重みを計算（時間より過去の筋＝遷移実績を優位に設定）
  const edgeWeight = (arrF, depF) => {
    const arrM = parseTimeToMinutes(arrF.actArrTime || arrF.arrTime);
    const depM = parseTimeToMinutes(depF.actDepTime || depF.depTime);
    if (arrM === null || depM === null) return 0;
    const turn = depM - arrM;

    const aFn = normalizeFlightNo(arrF.flightNo);
    const dFn = normalizeFlightNo(depF.flightNo);
    const tr = transitions[aFn]?.[dFn] || 0;

    const minTurn = tr > 0 ? 30 : 35;
    const maxTurn = tr > 0 ? 185 : 125;
    if (turn < minTurn || turn > maxTurn) return 0;

    // 過去実績があるスジは長めインターバルでも過度に減点しない
    let turnScore = tr > 0 ? 0.65 : 0.35;
    if (turn >= 45 && turn <= 95) turnScore = 1.0;
    else if (turn >= 35 && turn < 45) turnScore = 0.78;
    else if (turn > 95 && turn <= 135) turnScore = tr > 0 ? 0.85 : 0.45;

    // 過去の筋（遷移実績件数 × ベイズ信頼度平滑化）を時間より明確に支配的なシグナルとする
    let transScore = 0.25;
    if (tr > 0) {
      const totA = Object.values(transitions[aFn] || {}).reduce((s, v) => s + (Number(v) || 0), 0);
      const rate = totA > 0 ? tr / totA : 0;
      const reliability = tr / (tr + 2.0); // 1/1(信頼度0.33)より12/15(信頼度0.86)を高く評価
      transScore = 3.5 + (Math.min(tr, 20) * 1.4 + rate * 8.0) * reliability;
    }
    const strictBonus = (depF.is767Strict ? 1.15 : 0.85);
    const gateAffinity = arrF.arrGate && depF.depGate
      ? evaluateHndSpotAffinityEnhanced(arrF.arrGate, depF.depGate, turn, depM)
      : 1.0;
    return turnScore * transScore * strictBonus * gateAffinity;
  };

  const edges = [];
  const adjByArr = new Map();
  const adjByDep = new Map();

  for (const a of arrivals) {
    const aFn = normalizeFlightNo(a.flightNo);
    for (const d of departures) {
      const dFn = normalizeFlightNo(d.flightNo);
      if (aFn === dFn) continue;
      const w = edgeWeight(a, d);
      if (w <= 0) continue;
      const e = { aFn, dFn, w };
      edges.push(e);
      if (!adjByArr.has(aFn)) adjByArr.set(aFn, []);
      adjByArr.get(aFn).push(e);
      if (!adjByDep.has(dFn)) adjByDep.set(dFn, []);
      adjByDep.get(dFn).push(e);
    }
  }

  // 重み降順グリーディ初期化
  edges.sort((x, y) => y.w - x.w);
  const matchArrToDep = new Map();
  const matchDepToArr = new Map();
  for (const e of edges) {
    if (!matchArrToDep.has(e.aFn) && !matchDepToArr.has(e.dFn)) {
      matchArrToDep.set(e.aFn, e.dFn);
      matchDepToArr.set(e.dFn, e.aFn);
    }
  }

  // 2-opt 局所スワップ改善（総重みが増える交換を反復適用）
  const weightLookup = new Map(edges.map(e => [`${e.aFn}>${e.dFn}`, e.w]));
  const matchedArrs = [...matchArrToDep.keys()];
  for (let pass = 0; pass < 3; pass++) {
    let improved = false;
    for (let i = 0; i < matchedArrs.length; i++) {
      for (let j = i + 1; j < matchedArrs.length; j++) {
        const a1 = matchedArrs[i];
        const a2 = matchedArrs[j];
        const d1 = matchArrToDep.get(a1);
        const d2 = matchArrToDep.get(a2);
        const curW = (weightLookup.get(`${a1}>${d1}`) || 0) + (weightLookup.get(`${a2}>${d2}`) || 0);
        const swapW1 = weightLookup.get(`${a1}>${d2}`) || 0;
        const swapW2 = weightLookup.get(`${a2}>${d1}`) || 0;
        if (swapW1 > 0 && swapW2 > 0 && swapW1 + swapW2 > curW + 0.05) {
          matchArrToDep.set(a1, d2);
          matchArrToDep.set(a2, d1);
          matchDepToArr.set(d2, a1);
          matchDepToArr.set(d1, a2);
          improved = true;
        }
      }
    }
    if (!improved) break;
  }

  return {
    matchArrToDep,
    matchDepToArr,
    weightLookup,
    adjByDep
  };
}

/**
 * 二部マッチング結果から、特定の羽田折返し (curArrFn -> depFn) の競合解消倍率を返す。
 * - 全体最適マッチと一致: 最大 1.15倍
 * - 他機体(ownerArr)が強く占有している便: 最小 0.72倍
 * 過学習・極端なバイアスを防ぐため、倍率は [0.72, 1.15] の穏当な範囲に制限する。
 */
export function getHndContentionFactor(bipartite, curArrFn, candidateDepFn) {
  if (!bipartite || !curArrFn || !candidateDepFn) return 1.0;
  const aFn = normalizeFlightNo(curArrFn);
  const dFn = normalizeFlightNo(candidateDepFn);

  const assignedOwner = bipartite.matchDepToArr.get(dFn);
  if (!assignedOwner) return 1.0;

  if (assignedOwner === aFn) {
    // フリート全体最適マッチで自機(aFn)に割り当てられた本命・残余便
    const myW = bipartite.weightLookup.get(`${aFn}>${dFn}`) || 0;
    const rivals = (bipartite.adjByDep.get(dFn) || []).filter(e => e.aFn !== aFn);
    const maxRivalW = rivals.length > 0 ? Math.max(...rivals.map(r => r.w)) : 0;
    if (myW > maxRivalW * 1.25) return 1.22;
    return 1.12;
  }

  // 別到着便 assignedOwner が dFn を全体最適で強く占有している場合（固定スジ回避を強化）
  const ownerW = bipartite.weightLookup.get(`${assignedOwner}>${dFn}`) || 0;
  const myW = bipartite.weightLookup.get(`${aFn}>${dFn}`) || 0;
  if (ownerW > myW * 1.8) return 0.48;
  if (ownerW > myW * 1.2) return 0.68;
  return 0.86;
}

// ============================================================================
// 3. 連続稼働日数・連続地方泊・整備（運休・羽田帰還）リスク分析
// ============================================================================
export function analyzeOperatingAndMaintenanceProfile(fleetDb, todayStr, currentNightStayCode = null) {
  const allRawFlights = Object.values(fleetDb?.flights || {}).filter(f => Boolean(f?.reg && f?.date));
  const allByRegDate = {};
  const activeRegsByDate = {};
  for (const f of allRawFlights) {
    ((allByRegDate[f.reg] ||= {})[f.date] ||= []).push(f);
    (activeRegsByDate[f.date] ||= new Set()).add(f.reg);
  }

  const flights = allRawFlights.filter(f => {
    if (!f.flightNo || !f.flightNo.startsWith('NH')) return false;
    const num = parseInt(f.flightNo.replace(/[^0-9]/g, ''), 10);
    return num > 0 && num < 2000;
  });

  const byRegDate = {};
  for (const f of flights) {
    ((byRegDate[f.reg] ||= {})[f.date] ||= []).push(f);
  }

  // 全B767実績から「連続地方泊 k 泊目の翌日羽田帰還確率」と「羽田泊翌日の実運休/整備率」を算出
  // ※ 9000番台の訓練飛行や収集初日/軽量モードの未収集ギャップを誤って運休カウントしないよう厳密に除外
  const regionalStreakStats = {};
  let hndStayCount = 0;
  let idleNextAfterHnd = 0;
  let singleDayIdleAfterHnd = 0;
  let multiDayMaintAfterHnd = 0;
  let trainingNextAfterHnd = 0;
  let ja609aHndStayCount = 0;
  let ja609aIdleAfterHnd = 0;
  const fleetOperatingStreaks = [];

  for (const [reg, dm] of Object.entries(byRegDate)) {
    const dates = Object.keys(dm).sort();
    let regStreak = 0;
    let opStreak = 0;
    for (let i = 0; i < dates.length; i++) {
      const d = dates[i];
      const list = [...dm[d]].sort((a, b) => (parseTimeToMinutes(a.depTime) ?? 0) - (parseTimeToMinutes(b.depTime) ?? 0));
      const stay = list[list.length - 1]?.dest || 'HND';
      const prevDiff = i > 0 ? Math.round((new Date(`${d}T00:00:00Z`) - new Date(`${dates[i - 1]}T00:00:00Z`)) / 86400000) : 1;
      if (prevDiff === 1) opStreak++;
      else {
        if (opStreak > 0) fleetOperatingStreaks.push(opStreak);
        opStreak = 1;
      }

      if (i < dates.length - 1) {
        const nd = dates[i + 1];
        const nextDiff = Math.round((new Date(`${nd}T00:00:00Z`) - new Date(`${d}T00:00:00Z`)) / 86400000);
        const nextDayStr = new Date(new Date(`${d}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
        const isFullCoverageDay = reg === 'JA609A' || (activeRegsByDate[nextDayStr]?.size || 0) >= 6;

        if (stay === 'HND') {
          regStreak = 0;
          if (isFullCoverageDay) {
            hndStayCount++;
            if (reg === 'JA609A') ja609aHndStayCount++;
            if (nextDiff >= 2) {
              // 翌日に訓練便(9000番台)や他便で稼働していた場合は運休から除外
              const nextDayAny = allByRegDate[reg]?.[nextDayStr] || [];
              if (nextDayAny.length > 0) {
                trainingNextAfterHnd++;
              } else {
                idleNextAfterHnd++;
                if (reg === 'JA609A') ja609aIdleAfterHnd++;
                if (nextDiff === 2) singleDayIdleAfterHnd++;
                else multiDayMaintAfterHnd++;
              }
            }
          }
        } else {
          regStreak++;
          if (nextDiff === 1) {
            const nList = [...dm[nd]].sort((a, b) => (parseTimeToMinutes(a.depTime) ?? 0) - (parseTimeToMinutes(b.depTime) ?? 0));
            const nStay = nList[nList.length - 1]?.dest || 'HND';
            const bucket = Math.min(regStreak, 4);
            regionalStreakStats[bucket] ||= { hndReturns: 0, total: 0 };
            regionalStreakStats[bucket].total++;
            if (nStay === 'HND') regionalStreakStats[bucket].hndReturns++;
          }
        }
      }
    }
    if (opStreak > 0) fleetOperatingStreaks.push(opStreak);
  }

  // JA609A 自身の直近稼働統計を算出
  const jaMap = byRegDate['JA609A'] || {};
  const jaDates = Object.keys(jaMap).filter(d => d <= todayStr).sort();

  // 連続稼働日数（todayStr または前日から遡る）
  let consecutiveOperatingDays = 0;
  if (jaDates.length > 0) {
    let cursor = new Date(`${jaDates[jaDates.length - 1]}T00:00:00Z`);
    const dateSet = new Set(jaDates);
    while (dateSet.has(cursor.toISOString().slice(0, 10))) {
      consecutiveOperatingDays++;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
  }

  // 直近7日・14日の累積レグ数
  const todayMs = new Date(`${todayStr}T00:00:00Z`).valueOf();
  let recent7dLegs = 0;
  let recent14dLegs = 0;
  for (const d of jaDates) {
    const diffDays = Math.round((todayMs - new Date(`${d}T00:00:00Z`).valueOf()) / 86400000);
    const legs = jaMap[d].length;
    if (diffDays >= 0 && diffDays < 7) recent7dLegs += legs;
    if (diffDays >= 0 && diffDays < 14) recent14dLegs += legs;
  }

  // 前日までの連続地方泊数（todayStr より前の完了日ベース）
  const pastJaDates = jaDates.filter(d => d < todayStr);
  let consecutiveRegionalStaysBeforeToday = 0;
  for (let i = pastJaDates.length - 1; i >= 0; i--) {
    const d = pastJaDates[i];
    const list = [...jaMap[d]].sort((a, b) => (parseTimeToMinutes(a.depTime) ?? 0) - (parseTimeToMinutes(b.depTime) ?? 0));
    const stay = list[list.length - 1]?.dest || 'HND';
    if (stay === 'HND') break;
    consecutiveRegionalStaysBeforeToday++;
  }

  const effectiveRegionalStreak = currentNightStayCode
    ? (currentNightStayCode === 'HND' ? 0 : consecutiveRegionalStaysBeforeToday + 1)
    : consecutiveRegionalStaysBeforeToday;

  const fleetRegionalReturnCurve = {};
  for (const [k, st] of Object.entries(regionalStreakStats)) {
    fleetRegionalReturnCurve[`streak_${k}`] = {
      total: st.total,
      hndReturns: st.hndReturns,
      returnRatePct: st.total > 0 ? Number(((st.hndReturns / st.total) * 100).toFixed(1)) : 0
    };
  }

  // 特別塗装機(JA609A)は通常機と異なり予備機待機や訓練投入されにくいため、
  // 整備ドック入り（複数日運休）率を主指標とし、一般機の1日予備機・訓練率は参考値として分離する
  const fleetMaintenanceDockRateAfterHndPct = hndStayCount > 0
    ? Number(((multiDayMaintAfterHnd / hndStayCount) * 100).toFixed(1))
    : 0;
  const fleetIdleRateAfterHndPct = hndStayCount > 0
    ? Number(((idleNextAfterHnd / hndStayCount) * 100).toFixed(1))
    : 0;

  let hndReturnPressure = 'low';
  if (effectiveRegionalStreak >= 4) hndReturnPressure = 'high';
  else if (effectiveRegionalStreak >= 3) hndReturnPressure = 'medium';

  let maintenanceRiskLevel = 'low';
  if (consecutiveOperatingDays >= 28 && recent14dLegs >= 65) {
    maintenanceRiskLevel = 'elevated';
  } else if (consecutiveOperatingDays >= 14 || recent7dLegs >= 35) {
    maintenanceRiskLevel = 'moderate';
  }

  const notes = [];
  notes.push(`JA609Aは現在 ${consecutiveOperatingDays}日連続稼働中（直近7日: ${recent7dLegs}便 / 14日: ${recent14dLegs}便・羽田泊翌日運休実績 ${ja609aIdleAfterHnd}/${ja609aHndStayCount}回）`);
  if (effectiveRegionalStreak >= 3) {
    notes.push(`地方泊が${effectiveRegionalStreak}泊連続となる見込みのため、羽田帰還圧力が高め（同型機実績では3泊目以降の翌日羽田帰還率 約${fleetRegionalReturnCurve.streak_3?.returnRatePct || 65}%）`);
  } else if (effectiveRegionalStreak === 0) {
    notes.push(`特別塗装機のため訓練・予備機待機は除外し、同型機の複数日整備（ドック入り）実績ベースで羽田泊翌日の整備運休率は約${fleetMaintenanceDockRateAfterHndPct}%`);
  }
  if (maintenanceRiskLevel === 'elevated') {
    notes.push('長期連続稼働帯に入っているため、羽田帰還後の定期整備（Aチェック等）による運休に留意');
  }

  return {
    asOfDate: todayStr,
    specialLiveryPolicy: 'exclude_training_and_standby',
    ja609aConsecutiveOperatingDays: consecutiveOperatingDays,
    ja609aRecent7dLegs: recent7dLegs,
    ja609aRecent14dLegs: recent14dLegs,
    ja609aHndStayStats: { hndStayCount: ja609aHndStayCount, idleAfterHnd: ja609aIdleAfterHnd },
    consecutiveRegionalStaysBeforeToday,
    projectedRegionalStayStreak: effectiveRegionalStreak,
    hndReturnPressure,
    maintenanceRiskLevel,
    fleetMaintenanceDockRateAfterHndPct,
    referenceNormalFleetIdleRatePct: fleetIdleRateAfterHndPct,
    fleetIdleSamples: {
      multiDayMaintAfterHnd,
      singleDayStandbyReference: singleDayIdleAfterHnd,
      trainingReference: trainingNextAfterHnd,
      hndStayCount
    },
    fleetRegionalReturnCurve,
    summaryNote: notes.join('。') + '。'
  };
}

/**
 * 連続地方泊数に応じた羽田泊帰還ブースト係数（穏当な補正）
 */
export function getRegionalReturnHndBoost(regionalStayStreak) {
  if (!Number.isFinite(regionalStayStreak) || regionalStayStreak < 3) return 1.0;
  if (regionalStayStreak === 3) return 1.16;
  return 1.28;
}

// ============================================================================
// 4. 週間予測（D+1〜D+6）リードタイム別アーカイブ保存＆自動検証
// ============================================================================
export function loadWeeklyPredictionsArchive(archiveFile) {
  if (!fs.existsSync(archiveFile)) return [];
  try {
    const raw = fs.readFileSync(archiveFile, 'utf-8');
    return raw
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        try { return JSON.parse(line); } catch { return null; }
      })
      .filter(Boolean);
  } catch (e) {
    console.warn('⚠️ weekly_predictions_archive.jsonl 読み込み警告:', e.message);
    return [];
  }
}

/**
 * 実行日 issuedDate (= todayStr) の Day 1〜Day 6 予測をアーカイブへ保存する。
 * - 過去日 (issuedDate < todayStr) のレコードは絶対に改変しない（Immutable）
 * - 同一日 (issuedDate === todayStr) のレコードのみ最新の予測内容で更新する
 */
export function updateWeeklyPredictionsArchive(archiveFile, todayStr, weeklySchedule, isNightStayConfirmed) {
  const existing = loadWeeklyPredictionsArchive(archiveFile);
  const byKey = new Map();
  for (const rec of existing) {
    if (rec.issuedDate && rec.targetDate) {
      byKey.set(`${rec.issuedDate}|${rec.targetDate}`, rec);
    }
  }

  const nowIso = new Date().toISOString();
  for (const day of (weeklySchedule || [])) {
    if (!day || day.dayIndex < 1 || day.dayIndex > 6 || !day.dateStr) continue;
    const plans = Array.isArray(day.plans) ? day.plans : [];
    if (plans.length === 0) continue;

    const record = {
      issuedDate: todayStr,
      issuedAtIso: nowIso,
      targetDate: day.dateStr,
      leadDays: day.dayIndex,
      isNightStayConfirmed: Boolean(isNightStayConfirmed),
      plans: plans.slice(0, 3).map(p => ({
        planId: p.planId,
        probability: p.probability,
        startAirportCode: p.startAirportCode || p.flights?.[0]?.orig || null,
        stayCode: p.stayCode || p.flights?.[p.flights.length - 1]?.dest || null,
        routeSummary: p.routeSummary || '',
        firstFlight: normalizeFlightNo(p.flights?.[0]?.flightNo || ''),
        flightNos: (p.flights || []).map(f => normalizeFlightNo(f.flightNo)).filter(Boolean)
      }))
    };

    const key = `${todayStr}|${day.dateStr}`;
    byKey.set(key, record);
  }

  const sortedRecords = [...byKey.values()].sort((a, b) => {
    if (a.issuedDate !== b.issuedDate) return a.issuedDate.localeCompare(b.issuedDate);
    return a.targetDate.localeCompare(b.targetDate);
  });

  try {
    const content = sortedRecords.map(r => JSON.stringify(r)).join('\n') + (sortedRecords.length ? '\n' : '');
    atomicWriteFileSync(archiveFile, content, 'utf-8');
  } catch (e) {
    console.warn('⚠️ weekly_predictions_archive.jsonl 保存警告:', e.message);
  }
  return sortedRecords;
}

/**
 * アーカイブされた D+1〜D+6 予測を確定済み実績 (byDate) と突合し、リードタイム別の実測精度を集計する。
 */
export function evaluateWeeklyArchiveAccuracy(archiveRecords, byDate, todayStr) {
  const byLead = {};
  for (let d = 1; d <= 6; d++) {
    byLead[`D+${d}`] = {
      leadDays: d,
      samples: 0,
      planAFirstHits: 0,
      top3FirstHits: 0,
      planAFlightsHit: 0,
      top3FlightsHit: 0,
      totalFlights: 0,
      planAStayHits: 0,
      top3StayHits: 0
    };
  }

  for (const rec of (archiveRecords || [])) {
    if (!rec.targetDate || rec.targetDate >= todayStr) continue;
    const actualList = byDate?.[rec.targetDate];
    if (!actualList || actualList.length < 4) continue;
    const bucket = byLead[`D+${rec.leadDays}`];
    if (!bucket) continue;

    const plans = rec.plans || [];
    if (plans.length === 0) continue;

    const actualFirst = normalizeFlightNo(actualList[0].normFn || actualList[0].flightNo);
    const actualStay = actualList[actualList.length - 1].dest;
    const actualFns = actualList.map(f => normalizeFlightNo(f.normFn || f.flightNo));

    const planA = plans[0];
    const planAFnSet = new Set(planA.flightNos || []);
    const top3FnSet = new Set(plans.flatMap(p => p.flightNos || []));
    const top3FirstSet = new Set(plans.map(p => p.firstFlight).filter(Boolean));
    const top3StaySet = new Set(plans.map(p => p.stayCode).filter(Boolean));

    bucket.samples++;
    if (planA.firstFlight === actualFirst) bucket.planAFirstHits++;
    if (top3FirstSet.has(actualFirst)) bucket.top3FirstHits++;
    if (planA.stayCode === actualStay) bucket.planAStayHits++;
    if (top3StaySet.has(actualStay)) bucket.top3StayHits++;

    bucket.totalFlights += actualFns.length;
    bucket.planAFlightsHit += actualFns.filter(fn => planAFnSet.has(fn)).length;
    bucket.top3FlightsHit += actualFns.filter(fn => top3FnSet.has(fn)).length;
  }

  const pct = (num, den) => den > 0 ? Number(((num / den) * 100).toFixed(1)) : null;
  const summaryByLead = {};
  let totalArchivedRecords = (archiveRecords || []).length;
  let totalEvaluatedRecords = 0;

  for (const [k, b] of Object.entries(byLead)) {
    totalEvaluatedRecords += b.samples;
    summaryByLead[k] = {
      leadDays: b.leadDays,
      samples: b.samples,
      planAFirstHitRate: pct(b.planAFirstHits, b.samples),
      top3FirstHitRate: pct(b.top3FirstHits, b.samples),
      planAFlightHitRate: pct(b.planAFlightsHit, b.totalFlights),
      top3FlightHitRate: pct(b.top3FlightsHit, b.totalFlights),
      planAStayHitRate: pct(b.planAStayHits, b.samples),
      top3StayHitRate: pct(b.top3StayHits, b.samples)
    };
  }

  return {
    totalArchivedRecords,
    totalEvaluatedRecords,
    byLeadTime: summaryByLead
  };
}

// ============================================================================
// 5. 外れ要因の自動分類（評価ログ分析強化）
// ============================================================================
const FAILURE_LABELS = {
  perfect: '完全的中',
  hnd_morning_branch: '羽田朝一分岐',
  regional_morning_miss: '地方朝一外れ',
  hnd_turnaround_branch: '羽田折返し分岐',
  regional_mid_branch: '地方中盤分岐',
  delay_or_disruption: '遅延・イレギュラー運航'
};

export function classifyEvaluationFailure({ actualList, evaluatedFlights, prevNightStayCode, isFirstHit, dayHitFlights }) {
  const total = actualList.length;
  if (dayHitFlights === total) {
    return {
      failureCategory: 'perfect',
      failureCategoryLabel: FAILURE_LABELS.perfect,
      failureDetail: `全${total}便が予測シナリオと一致`
    };
  }

  // 大幅遅延（30分超の実出発/実到着遅延）またはイレギュラー便数（3便以下）の検知
  const hasMajorDelay = actualList.some(f => {
    if (f.realDeparture && f.depTs && (f.realDeparture - f.depTs) >= 35 * 60) return true;
    if (f.realArrival && f.arrTs && (f.realArrival - f.arrTs) >= 35 * 60) return true;
    return false;
  });

  if (!isFirstHit) {
    const first = actualList[0];
    if (prevNightStayCode === 'HND') {
      return {
        failureCategory: 'hnd_morning_branch',
        failureCategoryLabel: FAILURE_LABELS.hnd_morning_branch,
        failureDetail: `羽田泊翌朝の初便 ${first.normFn}(羽田➔${first.dest}) が予測上位3プラン外に分岐`
      };
    }
    return {
      failureCategory: 'regional_morning_miss',
      failureCategoryLabel: FAILURE_LABELS.regional_morning_miss,
      failureDetail: `地方泊(${prevNightStayCode})翌朝の初便 ${first.normFn}(${first.orig}➔${first.dest}) が予測外（機材変更・臨時便等）`
    };
  }

  // 初便的中後、最初に外れた便を特定
  const firstMissIdx = evaluatedFlights.findIndex(ef => !ef.isHit);
  const missActual = firstMissIdx >= 0 ? actualList[firstMissIdx] : null;
  const prevActual = firstMissIdx > 0 ? actualList[firstMissIdx - 1] : null;

  if (hasMajorDelay && firstMissIdx >= 1) {
    return {
      failureCategory: 'delay_or_disruption',
      failureCategoryLabel: FAILURE_LABELS.delay_or_disruption,
      failureDetail: `遅延影響を含み第${firstMissIdx + 1}便 ${missActual?.normFn || ''}(${missActual?.orig || ''}➔${missActual?.dest || ''}) でスジ変更`
    };
  }

  if (missActual && missActual.orig === 'HND') {
    return {
      failureCategory: 'hnd_turnaround_branch',
      failureCategoryLabel: FAILURE_LABELS.hnd_turnaround_branch,
      failureDetail: `${prevActual ? `${prevActual.normFn}着後の` : ''}羽田発 第${firstMissIdx + 1}便 ${missActual.normFn}(羽田➔${missActual.dest}) で別スジへ分岐`
    };
  }

  return {
    failureCategory: 'regional_mid_branch',
    failureCategoryLabel: FAILURE_LABELS.regional_mid_branch,
    failureDetail: `${missActual?.orig || '地方'}発 第${firstMissIdx + 1}便 ${missActual?.normFn || ''} で別スジへ分岐`
  };
}

export function summarizeFailureBreakdown(evalRecords) {
  const counts = {};
  for (const r of (evalRecords || [])) {
    const cat = r.failureCategory || 'perfect';
    counts[cat] = (counts[cat] || 0) + 1;
  }
  const total = (evalRecords || []).length || 1;
  const result = {};
  for (const [cat, count] of Object.entries(counts)) {
    result[cat] = {
      label: FAILURE_LABELS[cat] || cat,
      count,
      ratePct: Number(((count / total) * 100).toFixed(1))
    };
  }
  return result;
}

// ============================================================================
// 6. 他76P同型機フリート需給による休止明け（復帰）判定 ＆ 競合枠調整
// ============================================================================
const ANA_PEER_76P_REGS = [
  'JA608A', 'JA610A', 'JA611A', 'JA612A',
  'JA614A', 'JA615A', 'JA616A', 'JA617A', 'JA618A'
];

const PEER_AIRPORT_SHORT = {
  HND: '羽田', ITM: '伊丹', KIX: '関空', CTS: '新千歳', FUK: '福岡',
  NGO: '中部', OKA: '那覇', HIJ: '広島', NGS: '長崎', MYJ: '松山',
  KOJ: '鹿児島', KMJ: '熊本', KMI: '宮崎', HKD: '函館', MMY: '宮古', ISG: '石垣'
};

function toJstDateStrFromEpoch(sec) {
  if (!sec) return '';
  const jst = new Date(sec * 1000 + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

function toJstTimeStrFromEpoch(sec) {
  if (!sec) return '';
  const jst = new Date(sec * 1000 + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(11, 16);
}

/**
 * ANA国内線76Pの他機体（JA609A除く9機）の本日リアルタイム状況を取得（15分キャッシュ付き）。
 * 通常稼働日には呼ばず、JA609Aが休止中（0便）のときのみ軽量に実行する。
 */
export function fetchPeer76PFleetSnapshot(todayStr, cacheFilePath, options = {}) {
  const ttlMs = options.ttlMs ?? 15 * 60 * 1000;
  const force = Boolean(options.force);

  if (!force && cacheFilePath && fs.existsSync(cacheFilePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFilePath, 'utf-8'));
      const age = Date.now() - Date.parse(cached.fetchedAt || '');
      if (cached.dateStr === todayStr && Number.isFinite(age) && age >= 0 && age < ttlMs && Array.isArray(cached.peers)) {
        return cached;
      }
    } catch {}
  }

  const peers = [];
  const allPeerRawRecs = [];
  for (const reg of ANA_PEER_76P_REGS) {
    const url = `https://api.flightradar24.com/common/v1/flight/list.json?query=${reg}&fetchBy=reg&page=1&limit=8`;
    let rawFlights = [];
    try {
      const cmd = `curl.exe -s -m 10 -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" "${url}"`;
      const stdout = execSync(cmd, { encoding: 'utf-8', maxBuffer: 5 * 1024 * 1024 });
      rawFlights = JSON.parse(stdout)?.result?.response?.data || [];
    } catch {
      peers.push({ reg, fetchError: true, isActiveToday: false, todayFlights: [], lastActiveDate: null });
      continue;
    }

    const todayFlights = [];
    let lastActiveDate = null;
    let lastHistoricalFlight = null;

    for (const f of rawFlights) {
      const fno = normalizeFlightNo(f?.identification?.number?.default || f?.identification?.callsign || '');
      if (!fno || !fno.startsWith('NH')) continue;
      const orig = f?.airport?.origin?.code?.iata || '';
      const dest = f?.airport?.destination?.code?.iata || '';
      const depTs = f?.time?.scheduled?.departure || f?.time?.real?.departure || 0;
      const arrTs = f?.time?.scheduled?.arrival || f?.time?.estimated?.arrival || f?.time?.real?.arrival || 0;
      if (!depTs) continue;
      const dStr = toJstDateStrFromEpoch(depTs);
      const depTime = toJstTimeStrFromEpoch(depTs);
      const arrTime = toJstTimeStrFromEpoch(arrTs);
      const statusText = f?.status?.text || '';
      const rec = { reg, flightNo: fno, orig, dest, dateStr: dStr, depTime, arrTime, statusText };
      allPeerRawRecs.push(rec);

      if (dStr === todayStr) {
        todayFlights.push(rec);
      } else if (dStr < todayStr && !lastActiveDate) {
        lastActiveDate = dStr;
        lastHistoricalFlight = rec;
      }
    }

    todayFlights.sort((a, b) => (parseTimeToMinutes(a.depTime) ?? 0) - (parseTimeToMinutes(b.depTime) ?? 0));
    const isActiveToday = todayFlights.length > 0;
    const lastToday = isActiveToday ? todayFlights[todayFlights.length - 1] : null;
    const lastArrMin = lastToday ? parseTimeToMinutes(lastToday.arrTime || lastToday.depTime) : null;
    const isEveningFinal = lastArrMin !== null && lastArrMin >= 1080; // 18:00以降の最終到着
    const firstToday = isActiveToday ? todayFlights[0] : null;

    peers.push({
      reg,
      fetchError: false,
      isActiveToday,
      todayFlightsCount: todayFlights.length,
      firstFlightNo: firstToday?.flightNo || null,
      firstOrig: firstToday?.orig || null,
      lastFlightNo: lastToday?.flightNo || lastHistoricalFlight?.flightNo || null,
      lastOrig: lastToday?.orig || lastHistoricalFlight?.orig || null,
      lastDest: lastToday?.dest || lastHistoricalFlight?.dest || null,
      lastDepTime: lastToday?.depTime || null,
      lastArrTime: lastToday?.arrTime || null,
      isEveningFinal,
      lastActiveDate: isActiveToday ? todayStr : lastActiveDate,
      todayFlightNos: todayFlights.map(x => x.flightNo),
      todayRouteBrief: todayFlights.map(x => `${x.flightNo}(${PEER_AIRPORT_SHORT[x.orig] || x.orig}→${PEER_AIRPORT_SHORT[x.dest] || x.dest})`).join(' / ')
    });
  }

  const snapshot = {
    dateStr: todayStr,
    fetchedAt: new Date().toISOString(),
    peers
  };

  if (cacheFilePath) {
    try {
      atomicWriteFileSync(cacheFilePath, JSON.stringify(snapshot, null, 2), 'utf-8');
    } catch {}
    // 取得した他76P 9機のフライト実績を ana_b767_flight_history.json ＆ マスターDBへ自動マージ保存（API負荷ゼロ増）
    if (allPeerRawRecs.length > 0) {
      try {
        const dataDir = cacheFilePath.replace(/[\\/][^\\/]+$/, '');
        const histFiles = [
          `${dataDir}/ana_b767_flight_history.json`,
          `${dataDir}/../../../private_data/flight_db/ana_b767_master_history.json`
        ];
        for (const hf of histFiles) {
          if (!fs.existsSync(hf)) continue;
          const db = JSON.parse(fs.readFileSync(hf, 'utf-8'));
          db.flights = db.flights || {};
          let added = 0;
          for (const r of allPeerRawRecs) {
            if (!r.orig || !r.dest || !r.depTime || !r.dateStr) continue;
            const k = `${r.reg}_${r.dateStr}_${r.flightNo}_${r.orig}_${r.dest}`;
            if (!db.flights[k]) {
              db.flights[k] = {
                reg: r.reg,
                date: r.dateStr,
                flightNo: r.flightNo,
                orig: r.orig,
                dest: r.dest,
                depTime: r.depTime,
                arrTime: r.arrTime,
                status: r.statusText,
                source: 'peer_snapshot_auto_merge'
              };
              added++;
            }
          }
          if (added > 0) {
            atomicWriteFileSync(hf, JSON.stringify(db, null, 2), 'utf-8');
          }
        }
      } catch {}
    }
  }
  return snapshot;
}

/**
 * 他76P同型機のリアルタイム状況・ODPT需給・地上目撃（沖止め vs 整備場）を統合して
 * 翌日の休止明け復帰確率と他機体競合倍率を算出する。
 */
export function evaluateIdleResumeWithPeers(
  peerSnapshot,
  todayStr,
  tomorrowDateStr,
  anaFleetData,
  learnedModel,
  groundSighting = null,
  idleDays = 1
) {
  const peers = peerSnapshot?.peers || [];
  const activePeers = peers.filter(p => p.isActiveToday);
  const inactivePeers = peers.filter(p => !p.isActiveToday && !p.fetchError);

  // 1. 明日（tomorrowDateStr）の羽田発76P朝枠需要（09:30以前＝羽田泊必須枠、11:30以前＝午前参考枠）
  const tmrKey = String(tomorrowDateStr || '').replace(/-/g, '');
  const tmrDayMap = anaFleetData?.dates?.[tmrKey] || {};
  const tmrHnd76PAll = Object.values(tmrDayMap).filter(f => f && !f.isCancelled && f.origin === 'HND' && f.is76P);
  const tmrMorningFlights = tmrHnd76PAll
    .filter(f => {
      const dm = parseTimeToMinutes(f.depTime);
      return dm !== null && dm >= 360 && dm <= 570; // 06:00〜09:30
    })
    .sort((a, b) => (parseTimeToMinutes(a.depTime) ?? 0) - (parseTimeToMinutes(b.depTime) ?? 0));
  const tmrMorningDemand = tmrMorningFlights.length;

  // 2. 本日ODPT 76Pの夜間羽田到着便数（18:00〜23:30羽田着＝今夜羽田泊となる総機数の物理目安）
  const todayKey = String(todayStr || '').replace(/-/g, '');
  const todayDayMap = anaFleetData?.dates?.[todayKey] || {};
  const todayEveningHndArrivals = Object.values(todayDayMap).filter(f => {
    if (!f || f.isCancelled || f.dest !== 'HND' || !f.is76P) return false;
    const am = parseTimeToMinutes(f.arrTime || f.actArrTime);
    return am !== null && am >= 1080; // 18:00以降羽田着
  });
  // 18:00以降羽田着のうち、19:00以降に再び羽田発へ出ていく地方泊便を差し引いた純羽田泊数（下限0）
  const todayLateHndDeps = Object.values(todayDayMap).filter(f => {
    if (!f || f.isCancelled || f.origin !== 'HND' || !f.is76P) return false;
    const dm = parseTimeToMinutes(f.depTime);
    return dm !== null && dm >= 1140; // 19:00以降羽田発（地方泊行き）
  });

  // 3. FR24実測による他機体の宿泊先分類
  const confirmedHndPeers = activePeers.filter(p => p.isEveningFinal && p.lastDest === 'HND');
  const confirmedRegionalPeers = activePeers.filter(p => p.isEveningFinal && p.lastDest && p.lastDest !== 'HND');
  const inProgressPeers = activePeers.filter(p => !p.isEveningFinal);

  // 夜間（確定機が多いとき）はFR24実測を重視、昼間はODPTの夜間羽田着見込数と整合をとって推定
  const odptNetHndStayPeers = Math.max(0, todayEveningHndArrivals.length - Math.max(0, todayLateHndDeps.length - 1));
  const hasEveningConfirmation = confirmedHndPeers.length + confirmedRegionalPeers.length >= Math.max(2, Math.floor(activePeers.length * 0.6));
  const estimatedPeerHndStays = hasEveningConfirmation
    ? confirmedHndPeers.length
    : Math.max(confirmedHndPeers.length, Math.min(activePeers.length, odptNetHndStayPeers));

  // 4. 需給バランス ＆ 地上目撃（沖止め vs 整備場）による復帰確率判定
  const gsStatus = groundSighting?.status || 'unknown';
  const surplus = estimatedPeerHndStays - tmrMorningDemand; // <0: 羽田枠不足(復帰濃厚), 0: 均衡, >0: 他機体余剰
  let resumeProbabilityPct = 65;
  let resumeVerdict = '復帰有力';
  let balanceLabel = '需給均衡';

  if (surplus < 0) {
    balanceLabel = `他機体不足（羽田泊見込${estimatedPeerHndStays}機 ＜ 明朝${tmrMorningDemand}枠）`;
  } else if (surplus === 0) {
    balanceLabel = `需給均衡（羽田泊見込${estimatedPeerHndStays}機 ＝ 明朝${tmrMorningDemand}枠）`;
  } else {
    balanceLabel = `羽田やや余剰（羽田泊見込${estimatedPeerHndStays}機 ＞ 明朝${tmrMorningDemand}枠）`;
  }

  if (gsStatus === 'hangar') {
    resumeProbabilityPct = surplus < 0 ? 40 : 25;
    resumeVerdict = '整備運休継続の可能性高';
  } else if (gsStatus === 'remote_stand') {
    if (surplus < 0) {
      resumeProbabilityPct = 92;
      resumeVerdict = '明日復帰 濃厚';
    } else if (surplus === 0) {
      resumeProbabilityPct = 78;
      resumeVerdict = '明日復帰 有力';
    } else if (surplus === 1) {
      resumeProbabilityPct = 65;
      resumeVerdict = '明日復帰 やや有力（玉突き交代）';
    } else {
      resumeProbabilityPct = 50;
      resumeVerdict = '五分五分（玉突き交代次第）';
    }
  } else {
    if (surplus < 0) {
      resumeProbabilityPct = 75;
      resumeVerdict = '復帰有力（他機体不足）';
    } else if (surplus === 0) {
      resumeProbabilityPct = 58;
      resumeVerdict = '復帰やや有力（整備確認要）';
    } else {
      resumeProbabilityPct = 42;
      resumeVerdict = '待機・整備継続の可能性あり';
    }
  }

  // 5. 他機体の羽田着便との競合倍率（ソフト二部マッチング）
  // 既に羽田泊が確定した他機体の前夜到着便が、明日朝の特定便と強い固定ペアを持つ場合は他機体占有とみなしてソフト減衰
  const peerCompetitionMultipliers = {};
  const arrTrans = learnedModel?.overnightArrivalTransitions?.['HND'] || {};
  if (confirmedHndPeers.length > 0 && tmrMorningFlights.length >= 2) {
    const claimScores = {};
    for (const mf of tmrMorningFlights) {
      claimScores[mf.flightNo] = 0;
    }
    for (const peer of confirmedHndPeers) {
      if (!peer.lastFlightNo) continue;
      const tMap = arrTrans[peer.lastFlightNo];
      if (!tMap) continue;
      const tot = Object.values(tMap).reduce((a, b) => a + b, 0);
      if (tot < 3) continue;
      for (const mf of tmrMorningFlights) {
        const rate = (tMap[mf.flightNo] || 0) / tot;
        claimScores[mf.flightNo] = Math.max(claimScores[mf.flightNo] || 0, rate);
      }
    }
    const vals = Object.values(claimScores);
    const maxClaim = Math.max(...vals, 0);
    if (maxClaim >= 0.25) {
      const avgClaim = vals.reduce((a, b) => a + b, 0) / vals.length;
      for (const mf of tmrMorningFlights) {
        const diff = (claimScores[mf.flightNo] || 0) - avgClaim;
        // 他機体が強く吸い込む便は 0.84〜0.98 へソフト減衰、競合が弱い残余枠は 1.02〜1.16 へソフト加点
        const mult = Math.max(0.84, Math.min(1.16, 1.0 - diff * 0.45));
        peerCompetitionMultipliers[mf.flightNo] = Number(mult.toFixed(3));
      }
    }
  }

  const peerSummaries = activePeers.map(p => ({
    reg: p.reg,
    lastFlightNo: p.lastFlightNo,
    lastDest: p.lastDest,
    lastDestName: PEER_AIRPORT_SHORT[p.lastDest] || p.lastDest || '運航中',
    lastArrTime: p.lastArrTime,
    isEveningFinal: p.isEveningFinal,
    statusLabel: p.isEveningFinal
      ? `${PEER_AIRPORT_SHORT[p.lastDest] || p.lastDest}泊確定`
      : `運航中（現在→${PEER_AIRPORT_SHORT[p.lastDest] || p.lastDest}）`
  }));

  const summaryNote =
    `同型機(76P)フリート分析：本日稼働中の他機体 ${activePeers.length}機 / 今夜羽田泊見込 ${estimatedPeerHndStays}機に対し、明朝の羽田発76Pは ${tmrMorningDemand}枠（${tmrMorningFlights.map(f => `${f.depTime} ${f.flightNo}`).join('・') || '確認中'}）。` +
    (gsStatus === 'remote_stand'
      ? `沖止め待機確認済みのため、${resumeVerdict}（見込み ${resumeProbabilityPct}%）と判定しています。`
      : gsStatus === 'hangar'
        ? `整備場目撃のため、${resumeVerdict}（復帰見込み ${resumeProbabilityPct}%）と判定しています。`
        : `${balanceLabel}のため、${resumeVerdict}（復帰見込み ${resumeProbabilityPct}%）と判定しています。`);

  return {
    dateStr: todayStr,
    tomorrowDateStr,
    activePeerCount: activePeers.length,
    inactivePeerCount: inactivePeers.length,
    estimatedPeerHndStays,
    confirmedPeerHndStays: confirmedHndPeers.length,
    hasEveningConfirmation,
    tomorrowMorningHndDemand: tmrMorningDemand,
    tomorrowMorningFlights: tmrMorningFlights.map(f => ({
      flightNo: f.flightNo,
      depTime: f.depTime,
      dest: f.dest,
      destName: PEER_AIRPORT_SHORT[f.dest] || f.dest
    })),
    balanceLabel,
    resumeProbabilityPct,
    resumeVerdict,
    groundSightingStatus: gsStatus,
    idleDays,
    peerCompetitionMultipliers,
    peerSummaries,
    summaryNote
  };
}

// ============================================================================
// 7. 通常運航日向け：実運行データに基づく直近同一朝一便の再出現率 ＆ 他76P同時割当・需給評価
// ============================================================================
/**
 * 過去の実運行データ（ana_b767_flight_history.json）から、
 * 羽田朝発（10:00以前）の「前回と同じ朝一便を再び飛ぶ実測率 / ランダム期待率」を算出し、
 * 経験則ではなく実データに基づく穏当な補正倍率を返す。
 */
export function computeEmpiricalMorningRepeatStats(fleetDb, targetReg = 'JA609A', todayStr = '') {
  const flights = Object.values(fleetDb?.flights || {}).filter(
    f => f && f.reg && f.date && f.flightNo && f.flightNo.startsWith('NH') && (!todayStr || f.date <= todayStr)
  );
  const byRegDate = {};
  for (const f of flights) {
    ((byRegDate[f.reg] ||= {})[f.date] ||= []).push(f);
  }
  for (const reg of Object.keys(byRegDate)) {
    for (const d of Object.keys(byRegDate[reg])) {
      byRegDate[reg][d].sort((a, b) => (a.depTime || '').localeCompare(b.depTime || ''));
    }
  }

  let totalHndStarts = 0;
  let samePrev1 = 0;
  let oppPrev1 = 0;
  const firstCounts = {};
  let targetRecentHndFirstFlights = [];

  for (const reg of Object.keys(byRegDate)) {
    const dates = Object.keys(byRegDate[reg]).sort();
    const seq = [];
    for (const d of dates) {
      const first = byRegDate[reg][d][0];
      if (!first) continue;
      const orig = first.orig || first.origin;
      const dep = first.depTime || '';
      if (orig === 'HND' && dep && dep <= '10:00') {
        const fn = normalizeFlightNo(first.flightNo);
        seq.push({ date: d, fn });
        firstCounts[fn] = (firstCounts[fn] || 0) + 1;
      }
    }
    if (reg === targetReg) targetRecentHndFirstFlights = seq.slice(-5);
    totalHndStarts += seq.length;
    for (let i = 1; i < seq.length; i++) {
      const dayDiff = (new Date(seq[i].date) - new Date(seq[i - 1].date)) / 86400000;
      if (dayDiff > 0 && dayDiff <= 7) {
        oppPrev1++;
        if (seq[i].fn === seq[i - 1].fn) samePrev1++;
      }
    }
  }

  const sumCounts = Object.values(firstCounts).reduce((a, b) => a + b, 0) || 1;
  const expectedRandomRepeat = Object.values(firstCounts).reduce((a, c) => a + Math.pow(c / sumCounts, 2), 0);
  const actualRepeatRate = oppPrev1 > 0 ? samePrev1 / oppPrev1 : expectedRandomRepeat;
  const empiricalRatio = expectedRandomRepeat > 0 ? actualRepeatRate / expectedRandomRepeat : 1.0;

  // 過学習防止のため対数圧縮で [0.92, 1.08] の穏当な範囲に収める
  const repeatMultiplier = Number(
    Math.max(0.92, Math.min(1.08, 1.0 + Math.log(Math.max(0.5, Math.min(2.0, empiricalRatio))) * 0.14)).toFixed(3)
  );

  return {
    totalHndStarts,
    samplePairs: oppPrev1,
    expectedRandomRepeatPct: Number((expectedRandomRepeat * 100).toFixed(1)),
    actualRepeatPct: Number((actualRepeatRate * 100).toFixed(1)),
    empiricalRatio: Number(empiricalRatio.toFixed(3)),
    repeatMultiplier,
    recentTargetFirstFlights: targetRecentHndFirstFlights
  };
}

/**
 * 通常運航日における他76P同型機フリート需給・競合倍率・明日待機リスクを算出する。
 */
export function evaluateNormalDayPeerContext(
  peerSnapshot,
  todayStr,
  tomorrowDateStr,
  anaFleetData,
  learnedModel,
  fleetDb,
  ja609aInfo = {}
) {
  const peers = peerSnapshot?.peers || [];
  const activePeers = peers.filter(p => p.isActiveToday);
  const inactivePeers = peers.filter(p => !p.isActiveToday && !p.fetchError);

  const myNightStay = ja609aInfo.nightStayCode || 'HND';
  const myLastFlightNo = ja609aInfo.lastFlightNo ? normalizeFlightNo(ja609aInfo.lastFlightNo) : null;

  // 1. 明日（tomorrowDateStr）の羽田発76P朝枠需要（06:00〜09:30）
  const tmrKey = String(tomorrowDateStr || '').replace(/-/g, '');
  const tmrDayMap = anaFleetData?.dates?.[tmrKey] || {};
  const tmrHnd76PAll = Object.values(tmrDayMap).filter(f => f && !f.isCancelled && f.origin === 'HND' && f.is76P);
  const tmrMorningFlights = tmrHnd76PAll
    .filter(f => {
      const dm = parseTimeToMinutes(f.depTime);
      return dm !== null && dm >= 360 && dm <= 570;
    })
    .sort((a, b) => (parseTimeToMinutes(a.depTime) ?? 0) - (parseTimeToMinutes(b.depTime) ?? 0));
  const tmrMorningDemand = tmrMorningFlights.length;

  // 2. 本日ODPT 76Pの夜間羽田到着・出発から純羽田泊数を算出
  const todayKey = String(todayStr || '').replace(/-/g, '');
  const todayDayMap = anaFleetData?.dates?.[todayKey] || {};
  const todayEveningHndArrivals = Object.values(todayDayMap).filter(f => {
    if (!f || f.isCancelled || f.dest !== 'HND' || !f.is76P) return false;
    const am = parseTimeToMinutes(f.arrTime || f.actArrTime);
    return am !== null && am >= 1080;
  });
  const todayLateHndDeps = Object.values(todayDayMap).filter(f => {
    if (!f || f.isCancelled || f.origin !== 'HND' || !f.is76P) return false;
    const dm = parseTimeToMinutes(f.depTime);
    return dm !== null && dm >= 1140;
  });

  // 3. FR24実測による他機体の宿泊先分類
  const confirmedHndPeers = activePeers.filter(p => p.isEveningFinal && p.lastDest === 'HND');
  const confirmedRegionalPeers = activePeers.filter(p => p.isEveningFinal && p.lastDest && p.lastDest !== 'HND');
  const sameRegionalPeers = myNightStay !== 'HND'
    ? confirmedRegionalPeers.filter(p => p.lastDest === myNightStay)
    : [];

  const odptNetHndStayTotal = Math.max(0, todayEveningHndArrivals.length - Math.max(0, todayLateHndDeps.length - 1));
  const hasEveningConfirmation = confirmedHndPeers.length + confirmedRegionalPeers.length >= Math.max(2, Math.floor(activePeers.length * 0.6));
  const estimatedPeerHndStays = hasEveningConfirmation
    ? confirmedHndPeers.length
    : Math.max(confirmedHndPeers.length, Math.max(0, Math.min(activePeers.length, odptNetHndStayTotal - (myNightStay === 'HND' ? 1 : 0))));
  const totalHndStaysInclSelf = estimatedPeerHndStays + (myNightStay === 'HND' ? 1 : 0);

  // 4. 需給バランスと明日おやすみ（待機）リスク判定
  const surplus = totalHndStaysInclSelf - tmrMorningDemand;
  let balanceLabel = '需給均衡';
  let standbyRiskLevel = 'low';
  let standbyRiskLabel = '稼働濃厚';
  let probabilitySmoothingAlpha = 1.0; // 1.0 = そのまま, <1.0 = 過集中を緩和

  if (myNightStay !== 'HND') {
    balanceLabel = `${PEER_AIRPORT_SHORT[myNightStay] || myNightStay}泊（同空港の他76P: ${sameRegionalPeers.length}機）`;
    standbyRiskLevel = 'low';
    standbyRiskLabel = '地方泊のため稼働濃厚';
    probabilitySmoothingAlpha = sameRegionalPeers.length > 0 ? 0.85 : 1.0;
  } else if (surplus < 0) {
    balanceLabel = `羽田機体不足（羽田泊計${totalHndStaysInclSelf}機 ＜ 明朝${tmrMorningDemand}枠）`;
    standbyRiskLevel = 'low';
    standbyRiskLabel = '稼働濃厚（枠に対して機体タイト）';
    probabilitySmoothingAlpha = 0.92;
  } else if (surplus === 0) {
    balanceLabel = `需給均衡（羽田泊計${totalHndStaysInclSelf}機 ＝ 明朝${tmrMorningDemand}枠）`;
    standbyRiskLevel = 'low';
    standbyRiskLabel = '稼働有力（需給ぴったり）';
    probabilitySmoothingAlpha = 0.85;
  } else if (surplus === 1) {
    balanceLabel = `羽田1機余剰（羽田泊計${totalHndStaysInclSelf}機 ＞ 明朝${tmrMorningDemand}枠）`;
    standbyRiskLevel = 'medium';
    standbyRiskLabel = 'おやすみ・駐機場待機リスクややあり';
    probabilitySmoothingAlpha = 0.80;
  } else {
    balanceLabel = `羽田${surplus}機余剰（羽田泊計${totalHndStaysInclSelf}機 ＞ 明朝${tmrMorningDemand}枠）`;
    standbyRiskLevel = 'high';
    standbyRiskLabel = 'おやすみ・駐機場待機リスク注意';
    probabilitySmoothingAlpha = 0.75;
  }

  // 5. 羽田泊時の他76Pとの競合倍率（ソフト二部マッチング）＋ 実運行データに基づく直近同一朝一便補正
  const peerCompetitionMultipliers = {};
  const arrTrans = learnedModel?.overnightArrivalTransitions?.['HND'] || {};
  const repeatStats = computeEmpiricalMorningRepeatStats(fleetDb, 'JA609A', todayStr);
  const lastMyHndFirstFn = repeatStats.recentTargetFirstFlights.length > 0
    ? repeatStats.recentTargetFirstFlights[repeatStats.recentTargetFirstFlights.length - 1].fn
    : null;

  if (myNightStay === 'HND' && tmrMorningFlights.length >= 2) {
    const claimScores = {};
    for (const mf of tmrMorningFlights) {
      claimScores[mf.flightNo] = 0;
    }
    for (const peer of confirmedHndPeers) {
      if (!peer.lastFlightNo) continue;
      const tMap = arrTrans[peer.lastFlightNo];
      if (!tMap) continue;
      const tot = Object.values(tMap).reduce((a, b) => a + b, 0);
      if (tot < 3) continue;
      for (const mf of tmrMorningFlights) {
        const rate = (tMap[mf.flightNo] || 0) / tot;
        claimScores[mf.flightNo] = Math.max(claimScores[mf.flightNo] || 0, rate);
      }
    }

    const vals = Object.values(claimScores);
    const maxClaim = Math.max(...vals, 0);
    const avgClaim = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;

    for (const mf of tmrMorningFlights) {
      let mult = 1.0;
      if (maxClaim >= 0.20) {
        const diff = (claimScores[mf.flightNo] || 0) - avgClaim;
        // 他76Pが強く吸い込む枠は減衰、残余枠は加点
        mult *= Math.max(0.82, Math.min(1.18, 1.0 - diff * 0.50));
      }
      // 実運行データに基づく前回同一朝一便の慣性/分散補正
      if (lastMyHndFirstFn && mf.flightNo === lastMyHndFirstFn) {
        mult *= repeatStats.repeatMultiplier;
      }
      peerCompetitionMultipliers[mf.flightNo] = Number(Math.max(0.78, Math.min(1.22, mult)).toFixed(3));
    }
  } else if (myNightStay !== 'HND') {
    // 地方泊（NGO / ITM / CTS / FUK / NGS 等）の朝枠（06:00〜10:30）を取得
    const tmrRegMorningFlights = Object.values(tmrDayMap)
      .filter(f => f && !f.isCancelled && f.origin === myNightStay && f.is76P)
      .filter(f => {
        const dm = parseTimeToMinutes(f.depTime);
        return dm !== null && dm >= 360 && dm <= 630;
      })
      .sort((a, b) => (parseTimeToMinutes(a.depTime) ?? 0) - (parseTimeToMinutes(b.depTime) ?? 0));

    const regArrTrans = learnedModel?.overnightArrivalTransitions?.[myNightStay] || {};
    const myConsecSameAirport = Boolean(ja609aInfo.wasSameRegionalYesterday);
    const tmrDow = tomorrowDateStr ? new Date(`${tomorrowDateStr}T00:00:00Z`).getUTCDay() : 1;
    const isWeekendTmr = tmrDow === 0 || tmrDow === 6;

    if (tmrRegMorningFlights.length >= 2) {
      // 自機の前夜到着便からの接続親和性
      const myTransMap = myLastFlightNo ? (regArrTrans[myLastFlightNo] || {}) : {};
      const myTot = Object.values(myTransMap).reduce((a, b) => a + b, 0);

      // 同空港に泊まる相方の他76Pが吸い込む朝枠
      const peerClaimScores = {};
      let anyPeerConsecSameAirport = false;
      for (const mf of tmrRegMorningFlights) peerClaimScores[mf.flightNo] = 0;

      for (const peer of sameRegionalPeers) {
        if (peer.firstOrig === myNightStay) anyPeerConsecSameAirport = true;
        if (!peer.lastFlightNo) continue;
        const pMap = regArrTrans[peer.lastFlightNo];
        if (!pMap) continue;
        const pTot = Object.values(pMap).reduce((a, b) => a + b, 0);
        if (pTot < 3) continue;
        for (const mf of tmrRegMorningFlights) {
          const rate = (pMap[mf.flightNo] || 0) / pTot;
          peerClaimScores[mf.flightNo] = Math.max(peerClaimScores[mf.flightNo] || 0, rate);
        }
      }

      // 平日かつ両機とも新規到着のときは定石が強く（68.8%）、連続泊・土日は入れ替わり傾向を織り込み穏やかにする
      const bothFreshWeekday = !isWeekendTmr && !myConsecSameAirport && !anyPeerConsecSameAirport;
      const affinityWeight = bothFreshWeekday ? 0.36 : 0.16;
      const rivalWeight = bothFreshWeekday ? 0.30 : 0.12;

      for (const mf of tmrRegMorningFlights) {
        let mult = 1.0;
        if (myTot >= 3) {
          const myRate = (myTransMap[mf.flightNo] || 0) / myTot;
          const avgMyRate = 1 / tmrRegMorningFlights.length;
          mult *= Math.max(0.86, Math.min(1.20, 1.0 + (myRate - avgMyRate) * affinityWeight));
        }
        if (sameRegionalPeers.length > 0) {
          const pVals = Object.values(peerClaimScores);
          const avgP = pVals.reduce((a, b) => a + b, 0) / (pVals.length || 1);
          const diffP = (peerClaimScores[mf.flightNo] || 0) - avgP;
          mult *= Math.max(0.85, Math.min(1.15, 1.0 - diffP * rivalWeight));
        }
        peerCompetitionMultipliers[mf.flightNo] = Number(Math.max(0.80, Math.min(1.22, mult)).toFixed(3));
      }
    }
  }

  const peerSummaries = activePeers.map(p => ({
    reg: p.reg,
    lastFlightNo: p.lastFlightNo,
    lastDest: p.lastDest,
    lastDestName: PEER_AIRPORT_SHORT[p.lastDest] || p.lastDest || '運航中',
    lastArrTime: p.lastArrTime,
    isEveningFinal: p.isEveningFinal,
    statusLabel: p.isEveningFinal
      ? `${PEER_AIRPORT_SHORT[p.lastDest] || p.lastDest}泊確定`
      : `運航中（現在→${PEER_AIRPORT_SHORT[p.lastDest] || p.lastDest}）`
  }));

  const summaryNote = myNightStay === 'HND'
    ? `同型機(76P)フリート分析：本日稼働中の他機体 ${activePeers.length}機 / 今夜羽田泊はちいかわジェット含め計 ${totalHndStaysInclSelf}機見込（他${estimatedPeerHndStays}機）に対し、明朝羽田発76Pは ${tmrMorningDemand}枠（${tmrMorningFlights.map(f => `${f.depTime} ${f.flightNo}`).join('・') || '確認中'}）。${balanceLabel}のため「${standbyRiskLabel}」。`
    : `同型機(76P)フリート分析：ちいかわジェットは${PEER_AIRPORT_SHORT[myNightStay] || myNightStay}泊予定（同空港の他76P: ${sameRegionalPeers.length}機）。本日稼働中の他76Pは ${activePeers.length}機です。`;

  return {
    mode: 'normal_day',
    dateStr: todayStr,
    tomorrowDateStr,
    myNightStay,
    myLastFlightNo,
    activePeerCount: activePeers.length,
    inactivePeerCount: inactivePeers.length,
    estimatedPeerHndStays,
    confirmedPeerHndStays: confirmedHndPeers.length,
    totalHndStaysInclSelf,
    hasEveningConfirmation,
    tomorrowMorningHndDemand: tmrMorningDemand,
    tomorrowMorningFlights: tmrMorningFlights.map(f => ({
      flightNo: f.flightNo,
      depTime: f.depTime,
      dest: f.dest,
      destName: PEER_AIRPORT_SHORT[f.dest] || f.dest
    })),
    balanceLabel,
    standbyRiskLevel,
    standbyRiskLabel,
    probabilitySmoothingAlpha,
    empiricalRepeatStats: repeatStats,
    peerCompetitionMultipliers,
    peerSummaries,
    summaryNote
  };
}
