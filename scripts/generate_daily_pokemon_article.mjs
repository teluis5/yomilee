import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const YOMILEE_ROOT = path.resolve(__dirname, '..');

function escapeYaml(str) {
  return String(str || '').replace(/"/g, '\\"').replace(/\r?\n/g, ' ').trim();
}

function escapeCell(str) {
  return String(str || '-').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function getTodayJstStr() {
  const now = new Date();
  const jst = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60 * 1000);
  const y = jst.getFullYear();
  const m = String(jst.getMonth() + 1).padStart(2, '0');
  const d = String(jst.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatMonthDay(dateStr) {
  if (!dateStr) return '';
  const [, mm, dd] = dateStr.split('-');
  return `${Number(mm)}月${Number(dd)}日`;
}

function readJsonSafe(p) {
  try {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch {}
  return null;
}

function buildDomesticTodayTable(flights = []) {
  if (!flights.length) {
    return '| 便名 | 区間（出発 ➔ 到着） | 定刻ダイヤ | 現在のステータス |\n| :--- | :--- | :--- | :--- |\n| 確認中 | 運航データ取得中 | - | 最新情報を確認中 |';
  }
  const rows = flights.map((f) => {
    const label = f.isPredicted ? `<b>${escapeCell(f.flightNo)} (予想)</b>` : `<b>${escapeCell(f.flightNo)}</b>`;
    const route = f.route || `${f.originName || f.origCode || '-'} ➔ ${f.destinationName || f.destCode || '-'}`;
    const time = f.time || f.timeRange || (f.depTime && f.arrTime ? `${f.depTime} - ${f.arrTime}` : '-');
    const status = f.status || (f.isLive ? '✈️ 飛行中' : f.isLanded ? '✅ 着陸済' : '🕒 運航予定');
    return `| ${label} | ${escapeCell(route)} | ${escapeCell(time)} | ${escapeCell(status)} |`;
  });
  return [
    '| 便名 | 区間（出発 ➔ 到着） | 定刻ダイヤ | 現在のステータス |',
    '| :--- | :--- | :--- | :--- |',
    ...rows
  ].join('\n');
}

function buildFleetOverviewTable(pokemonAircraft = []) {
  if (!pokemonAircraft.length) {
    return '| 航空会社 | 機体 | 機材 / レジ | 区分 | 現在地 / 状況 | 今夜ステイ・運用 |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n| - | 確認中 | - | - | データ取得中 | - |';
  }
  const rows = pokemonAircraft.map((a) => {
    const scopeLabel = a.scope === 'international' ? '国際線' : '国内線';
    const statusText = a.isPreService
      ? `${a.flightState || '就航前'}（12/12就航予定）`
      : `${a.flightState || '確認中'} / ${a.currentLocation || '確認中'}`;
    const stayText = a.nightStayName || (a.scope === 'international' ? '国際線ローテ' : '確認中');
    return `| <b>${escapeCell(a.airline)}</b> | <b>${escapeCell(a.name)}</b> | ${escapeCell(a.model)} (${escapeCell(a.reg)}) | ${scopeLabel} | ${escapeCell(statusText)} | ${escapeCell(stayText)} |`;
  });
  return [
    '| 航空会社 | 機体 | 機材 / レジ | 区分 | 現在地 / 状況 | 今夜ステイ・運用 |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |',
    ...rows
  ].join('\n');
}

function buildPlanFlightTable(plan) {
  const flights = (plan?.flights || []).map((f) =>
    `| <b>${escapeCell(f.flightNo)}</b> | ${escapeCell(f.route || '-')} | ${escapeCell(f.time || '-')} | ${escapeCell(f.confidence || `${plan.probability ?? '-'}%`)} |`
  );
  if (!flights.length) return '（運航便データ準備中）';
  return [
    '| 便名 | 区間（出発 ➔ 到着） | 定刻ダイヤ | 予想確度 |',
    '| :--- | :--- | :--- | :--- |',
    ...flights
  ].join('\n');
}

function buildTomorrowSectionForJet(jet, tomorrowMd) {
  const plans = jet.tomorrowPlans || [];
  const header = `### ✈️ ${jet.airline}｜${jet.name}（${jet.reg} / ${jet.model}）`;
  const metaLine = `- **現在地**: ${jet.currentLocation || '確認中'} / **今夜ステイ見通し**: ${jet.nightStayName || '確認中'}`;

  if (!plans.length) {
    return `${header}\n\n${metaLine}\n\n明日（${tomorrowMd}）の運航予想は、最新ダイヤを解析中です。`;
  }

  const planA = plans[0];
  const probA = planA.probability != null ? `（確率 ${planA.probability}%）` : '';
  const titleA = planA.title || planA.planName || 'プランA';
  const summaryA = planA.routeSummary ? `\n\nルート概要: **${planA.routeSummary}**` : '';
  const tableA = buildPlanFlightTable(planA);

  const altLines = plans.slice(1, 3).map((p, idx) => {
    const pName = p.planName || p.title || `プラン${idx + 2}`;
    const pProb = p.probability != null ? ` ${p.probability}%` : '';
    return `- **${pName}${pProb}**: ${p.routeSummary || 'ルート集計中'}`;
  });
  const altBlock = altLines.length ? `\n\n**対抗シナリオ**:\n${altLines.join('\n')}` : '';

  return `${header}\n\n${metaLine}\n\n#### ${titleA}${probA}${summaryA}\n\n${tableA}${altBlock}`;
}

function buildInternationalSection(intlAircraft = []) {
  if (!intlAircraft.length) {
    return '現在、国際線ポケモンジェットの運航データを取得中です。';
  }
  return intlAircraft.map((a) => {
    const header = `### 🌍 ${a.airline}｜${a.name}（${a.reg} / ${a.model}）`;
    const alertLine = a.rareDomesticAlert
      ? `\n\n> **国内線レア投入検知**: 本日・直近で国内線への間合い投入が観測されています。`
      : '';
    const recentRows = (a.recentFlights || []).slice(0, 3).map((f) =>
      `| ${escapeCell(f.dateJst || '-')} | <b>${escapeCell(f.flightNo)}</b> | ${escapeCell(f.route)} | ${escapeCell(f.timeRange || '-')} | ${escapeCell(f.status || '-')} |`
    );
    const nextRows = (a.predictedNextFlights || []).slice(0, 3).map((f) =>
      `| ${escapeCell(f.dateJst || '-')} | <b>${escapeCell(f.flightNo)}</b> | ${escapeCell(f.route)} | ${escapeCell(f.timeRange || '-')} | ${escapeCell(f.predTag || 'ローテ予想')} |`
    );

    const recentTable = recentRows.length
      ? `**直近の運航実績**\n\n| 日付 | 便名 | 区間 | ダイヤ | 状況 |\n| :--- | :--- | :--- | :--- | :--- |\n${recentRows.join('\n')}`
      : '**直近の運航実績**: データ取得中';

    const nextTable = nextRows.length
      ? `**次回運航予想（ローテ予測）**\n\n| 日付 | 便名 | 区間 | ダイヤ | 区分 |\n| :--- | :--- | :--- | :--- | :--- |\n${nextRows.join('\n')}`
      : '**次回運航予想**: ローテーション解析中';

    return `${header}\n\n- **現在の状況**: ${a.flightState || '確認中'} / ${a.currentLocation || '確認中'}${alertLine}\n\n${recentTable}\n\n${nextTable}`;
  }).join('\n\n');
}

/**
 * special_liveries_predictions.json（全11機統合サマリー）と pokemon_weekly_prediction.json から
 * ポケモンジェット全9機の日次スケジュール＆明日予想記事を生成・更新する（毎朝6時以降に作成・更新）
 */
export function generateDailyPokemonArticle(predictionData = null, options = {}) {
  const { force = process.argv.includes('--force') } = options;
  const now = new Date();
  const jstHour = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60 * 1000).getHours();
  if (!force && jstHour < 6) {
    console.log(`ℹ️ ポケモンジェット日次記事は毎朝6時以降に作成します（現在JST ${jstHour}時台のためスキップ）`);
    return null;
  }

  const summaryPath = path.join(YOMILEE_ROOT, 'data', 'special_liveries_predictions.json');
  const pokemonPath = path.join(YOMILEE_ROOT, 'data', 'pokemon_weekly_prediction.json');
  const summaryData = readJsonSafe(summaryPath);
  const data = predictionData || readJsonSafe(pokemonPath);

  if (!summaryData && !data) {
    console.warn('⚠️ ポケモン予測JSONが見つかりません');
    return null;
  }

  const todayStr = getTodayJstStr();
  const slug = 'pokemon-jet-schedule';
  const targetDir = path.join(YOMILEE_ROOT, 'src', 'content', 'blog', slug);
  const indexPath = path.join(targetDir, 'index.mdx');
  const heroPath = path.join(targetDir, 'hero.jpg');
  const ogpJpgPath = path.join(YOMILEE_ROOT, 'public', 'brand', 'pokemonjet_ogp.jpg');
  const fallbackHero = path.join(YOMILEE_ROOT, 'src', 'content', 'blog', 'ana-chiikawa-jet-schedule-guide', 'hero.jpg');

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  if (fs.existsSync(ogpJpgPath)) {
    fs.copyFileSync(ogpJpgPath, heroPath);
  } else if (!fs.existsSync(heroPath) && fs.existsSync(fallbackHero)) {
    fs.copyFileSync(fallbackHero, heroPath);
  }

  // 全9機のポケモンジェットを抽出（special_liveries_predictions.json 優先、なければ pokemon_weekly_prediction.json）
  let pokemonAircraft = (summaryData?.aircraft || []).filter((a) => a.category === 'ポケモン');
  if (!pokemonAircraft.length && data?.jets) {
    pokemonAircraft = data.jets.map((j) => ({
      ...j,
      airline: 'ANA',
      model: j.modelCode || '-',
      scope: j.type === 'international' ? 'international' : 'domestic',
      nightStayName: data.domesticPredictions?.[j.id]?.nightStayName || (j.type === 'international' ? '国際線ローテ' : '確認中'),
      tomorrowDate: data.domesticPredictions?.[j.id]?.tomorrowDate || null,
      tomorrowPlans: data.domesticPredictions?.[j.id]?.tomorrowPlans || []
    }));
  }

  const domesticPokemon = pokemonAircraft.filter((a) => a.scope !== 'international');
  const intlPokemon = pokemonAircraft.filter((a) => a.scope === 'international');
  const totalCount = pokemonAircraft.length;

  const jets = data?.jets || [];
  const redJetDetail = jets.find((j) => j.reg === 'JA819A') || jets[0] || {};
  const redSummary = pokemonAircraft.find((a) => a.reg === 'JA819A') || {};
  const dp = data?.domesticPrediction || {};

  const tomorrowDateStr = domesticPokemon.find((a) => a.tomorrowDate)?.tomorrowDate || dp.tomorrowDate;
  const todayMd = formatMonthDay(todayStr);
  const tomorrowMd = tomorrowDateStr ? formatMonthDay(tomorrowDateStr) : '翌日';
  const nightStayStatus = dp.isNightStayConfirmed
    ? `確定（${dp.nightStayName || redSummary.nightStayName || '確認済'}）`
    : `未確定（有力候補: ${dp.nightStayName || redSummary.nightStayName || '確認中'}）`;
  const updatedAtLabel = data?.updatedAt || summaryData?.updatedAt || todayStr;

  const title = `【${todayMd}速報】ポケモンジェット全${totalCount}機 本日の運行状況＆明日${tomorrowMd}のフライト予想【ANA・AIRDO・スカイマーク・ソラシド】`;
  const description = `本日${todayMd}のポケモン特別塗装機全${totalCount}機（ANA赤・青・緑・ピカチュウNH・イーブイNH／AIRDOロコン／スカイマークBC1・BC2／ソラシド・ナッシー）のリアルタイム運行状況と明日${tomorrowMd}の運航予想をまとめました。`;

  const domesticTomorrowSections = domesticPokemon
    .map((jet) => buildTomorrowSectionForJet(jet, tomorrowMd))
    .join('\n\n');

  const mdxContent = `---
title: "${escapeYaml(title)}"
description: "${escapeYaml(description)}"
pubDate: "2026-11-18"
updatedDate: "${todayStr}"
heroImage: "./hero.jpg"
categories: ["ポケモン", "旅行"]
---
import ProblemBox from '../../../components/ProblemBox.astro';
import ConclusionBox from '../../../components/ConclusionBox.astro';

<ProblemBox>
- 今日（${todayMd}）の国内線ポケモンジェット（ANA赤・ロコン・ピカチュウBC1/BC2・ナッシー）はどの空港を飛んでいる？
- 国際線ポケモンジェット（緑・ピカチュウNH・イーブイNH）の現在地と次回予想便は？
- 明日（${tomorrowMd}）の国内線ポケモンジェット全${domesticPokemon.length}機の運航予想をまとめて知りたい！
</ProblemBox>

日本の空を飛ぶポケモン特別塗装機<b>「ポケモンジェット」全${totalCount}機</b>（ANA・AIRDO・スカイマーク・ソラシドエア）の、**${todayMd}**のリアルタイム運航状況と**${tomorrowMd}**のフライト予想です。

※ちいかわジェットやJAL Jubilee Expressなど**ポケモン以外の特別塗装機**は、[特別塗装機（ちいかわ・JAL等）本日の運行状況＆明日予想](/blog/special-liveries-schedule/)にまとめています。

<div style="background: #fef2f2; border: 2px solid #fecaca; border-radius: 8px; padding: 1.2rem; margin: 1.25rem 0;">
  <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem;">
    <span style="background: #dc2626; color: #ffffff; font-weight: bold; font-size: 0.85rem; padding: 0.25rem 0.6rem; border-radius: 4px;">
      ● LIVE 自動更新中
    </span>
    <span style="font-size: 0.85rem; color: #64748b;">更新時刻: ${updatedAtLabel}</span>
  </div>
  <p style="margin: 0 0 0.5rem 0; font-weight: bold; color: #1e293b; font-size: 1.05rem;">
    📍 ANA国内線 JA819A（ポケモンジェット 赤）現在地: <b>${redJetDetail.currentLocation || redSummary.currentLocation || '確認中'}</b>
  </p>
  <p style="margin: 0; color: #475569; font-size: 0.9rem; line-height: 1.6;">
    運航ステータス: <b>${redJetDetail.flightState || redSummary.flightState || '確認中'}</b> / 今夜の駐機先見通し: <b>${nightStayStatus}</b>
  </p>
</div>

## 🌐 ポケモンジェット全${totalCount}機 リアルタイム現在地・駐機先一覧

${buildFleetOverviewTable(pokemonAircraft)}

## ✈️ 【本日 ${todayMd}】ANA国内線 JA819A（ポケモンジェット 赤）運航スケジュール

${buildDomesticTodayTable(redJetDetail.todayFlights)}

## 🔮 【明日 ${tomorrowMd}】国内線ポケモンジェット（全${domesticPokemon.length}機）の運航予想

同型機の運航実績と今夜の駐機先見通しをもとに算出した、国内線ポケモンジェット各機の明日（${tomorrowMd}）の運航予想です。

${domesticTomorrowSections}

## 🌍 国際線ポケモンジェット（全${intlPokemon.length}機）最新フライト＆次回予想

${buildInternationalSection(intlPokemon)}

<ConclusionBox>
- 本日（${todayMd}）のポケモンジェット全${totalCount}機の最新状況と、国内線${domesticPokemon.length}機の明日（${tomorrowMd}）の運航予想をまとめました。
- 全体のリアルタイムMAPや詳細履歴は[特別塗装機 11機 運航予想まとめ](/site/special-liveries/)・[ANAポケモンジェット詳細トラッカー](/site/pokemonjet/)もあわせてご活用ください。
- ポケモン以外の特別塗装機（ちいかわジェット・JAL Jubilee Express等）の予想は[特別塗装機（ポケモン以外）本日の運行状況＆明日予想](/blog/special-liveries-schedule/)をご覧ください。
</ConclusionBox>
`;

  fs.writeFileSync(indexPath, mdxContent, 'utf-8');
  console.log(`📝 ポケモンジェット全${totalCount}機の日次記事を更新しました: ${indexPath}`);
  return indexPath;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  generateDailyPokemonArticle();
}
