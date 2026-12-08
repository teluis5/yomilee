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

function buildTodayTable(flights = []) {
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

function buildOverviewTable(otherAircraft = []) {
  if (!otherAircraft.length) {
    return '| 航空会社 | 機体 | 機材 / レジ | テーマ | 現在地 / 状況 | 今夜ステイ |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n| - | 確認中 | - | - | データ取得中 | - |';
  }
  const rows = otherAircraft.map((a) => {
    const statusText = a.flightState && a.flightState !== '確認中'
      ? `${a.flightState} / ${a.currentLocation || '確認中'}`
      : (a.currentLocation || a.flightState || '確認中');
    const stayText = a.nightStayName || (a.scope === 'international' ? '国際線ローテ' : '確認中');
    return `| <b>${escapeCell(a.airline)}</b> | <b>${escapeCell(a.name)}</b> | ${escapeCell(a.model)} (${escapeCell(a.reg)}) | ${escapeCell(a.category || '特別塗装')} | ${escapeCell(statusText)} | ${escapeCell(stayText)} |`;
  });
  return [
    '| 航空会社 | 機体 | 機材 / レジ | テーマ | 現在地 / 状況 | 今夜ステイ |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |',
    ...rows
  ].join('\n');
}

function buildTomorrowPlans(plans = [], tomorrowMd) {
  if (!plans.length) {
    return `明日（${tomorrowMd}）の運航予想は、今夜の駐機先が確定し次第更新されます。`;
  }
  return plans.slice(0, 3).map((plan, idx) => {
    const flights = (plan.flights || []).map((f) =>
      `| <b>${escapeCell(f.flightNo)}</b> | ${escapeCell(f.route || '-')} | ${escapeCell(f.time || '-')} | ${escapeCell(f.confidence || `${plan.probability ?? '-'}%`)} |`
    );
    const table = flights.length
      ? [
          '| 便名 | 区間（出発 ➔ 到着） | 定刻ダイヤ | 予想確度 |',
          '| :--- | :--- | :--- | :--- |',
          ...flights
        ].join('\n')
      : '（運航便データ準備中）';
    const title = plan.title || plan.planName || `プラン${idx + 1}`;
    const prob = plan.probability != null ? `（確率 ${plan.probability}%）` : '';
    const summary = plan.routeSummary ? `\n\nルート概要: **${plan.routeSummary}**` : '';
    return `#### ${title}${prob}${summary}\n\n${table}`;
  }).join('\n\n');
}

/**
 * special_liveries_predictions.json からポケモン以外の特別塗装機（ちいかわジェット・JAL Jubilee Express 等）を抽出し、
 * 本日の運行状況＆明日のフライト予想記事を生成・更新する（毎朝6時以降に作成・更新）
 */
export function generateDailyOtherLiveriesArticle(options = {}) {
  const { force = process.argv.includes('--force') } = options;
  const now = new Date();
  const jstHour = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60 * 1000).getHours();
  if (!force && jstHour < 6) {
    console.log(`ℹ️ 特別塗装機（ポケモン以外）日次記事は毎朝6時以降に作成します（現在JST ${jstHour}時台のためスキップ）`);
    return null;
  }

  const summaryPath = path.join(YOMILEE_ROOT, 'data', 'special_liveries_predictions.json');
  const summaryData = readJsonSafe(summaryPath);
  if (!summaryData || !Array.isArray(summaryData.aircraft)) {
    console.warn('⚠️ special_liveries_predictions.json が見つかりません:', summaryPath);
    return null;
  }

  const otherAircraft = summaryData.aircraft.filter((a) => a.category !== 'ポケモン');
  if (!otherAircraft.length) {
    console.warn('⚠️ ポケモン以外の特別塗装機データが見つかりません。');
    return null;
  }

  const chiikawaData = readJsonSafe(path.join(YOMILEE_ROOT, 'data', 'chiikawa_weekly_prediction.json'));
  const jalData = readJsonSafe(path.join(YOMILEE_ROOT, 'data', 'jal_weekly_prediction.json'));

  const todayStr = getTodayJstStr();
  const slug = 'special-liveries-schedule';
  const targetDir = path.join(YOMILEE_ROOT, 'src', 'content', 'blog', slug);
  const indexPath = path.join(targetDir, 'index.mdx');
  const heroPath = path.join(targetDir, 'hero.jpg');

  const heroCandidates = [
    path.join(YOMILEE_ROOT, 'public', 'brand', 'special_cards', 'jal-jubilee.jpg'),
    path.join(YOMILEE_ROOT, 'public', 'brand', 'chiikawajet_ogp.jpg'),
    path.join(YOMILEE_ROOT, 'src', 'content', 'blog', 'chiikawa-jet-schedule', 'hero.jpg')
  ];

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  if (!fs.existsSync(heroPath)) {
    const srcHero = heroCandidates.find((p) => fs.existsSync(p));
    if (srcHero) fs.copyFileSync(srcHero, heroPath);
  }

  const tomorrowDateStr = otherAircraft.find((a) => a.tomorrowDate)?.tomorrowDate;
  const todayMd = formatMonthDay(todayStr);
  const tomorrowMd = tomorrowDateStr ? formatMonthDay(tomorrowDateStr) : '翌日';
  const updatedAtLabel = chiikawaData?.updatedAt || jalData?.updatedAt || summaryData.updatedAt || todayStr;

  const shortNames = otherAircraft.map((a) => a.name.replace(/\s*\(.*?\)\s*/g, '')).join('・');
  const title = `【${todayMd}速報】特別塗装機（${shortNames}）本日の運行状況＆明日${tomorrowMd}のフライト予想`;
  const description = `本日${todayMd}のポケモン以外の特別塗装機全${otherAircraft.length}機（${shortNames}）のリアルタイム運行状況と、明日${tomorrowMd}のフライト予想をまとめました。`;

  const chiikawaTodayFlights = (chiikawaData?.weeklySchedule || []).find((d) => d.statusType === 'today')?.flights
    || chiikawaData?.weeklySchedule?.[0]?.flights
    || [];
  const jalJets = jalData?.jets || [];

  const detailSections = otherAircraft.map((a) => {
    let todayFlights = [];
    if (a.id === 'chiikawa') {
      todayFlights = chiikawaTodayFlights;
    } else {
      const jalJet = jalJets.find((j) => j.id === a.id || j.reg === a.reg);
      if (jalJet?.todayFlights) todayFlights = jalJet.todayFlights;
    }

    const stayLabel = a.isNightStayConfirmed
      ? `確定（${a.nightStayName || '確認済'}）`
      : `見通し（${a.nightStayName || '確認中'}）`;

    const extraLink = a.id === 'chiikawa'
      ? `\n\n> ちいかわジェット（JA609A）の過去履歴・週間詳細予想は[ちいかわジェット単体速報記事](/blog/chiikawa-jet-schedule/)や[週間運航ダッシュボード](/site/chiikawajet/)でも確認できます。`
      : '';

    return [
      `## ✈️ ${a.airline}｜${a.name}（${a.reg} / ${a.model}）`,
      '',
      `- **テーマ**: ${a.category || '特別塗装'}（${a.note || ''}）`,
      `- **現在の位置**: **${a.currentLocation || '確認中'}**`,
      `- **今夜の駐機先**: **${stayLabel}**${extraLink}`,
      '',
      `### 【本日 ${todayMd}】運航スケジュール`,
      '',
      buildTodayTable(todayFlights),
      '',
      `### 【明日 ${tomorrowMd}】運航予想（プランA〜C）`,
      '',
      buildTomorrowPlans(a.tomorrowPlans || [], tomorrowMd)
    ].join('\n');
  }).join('\n\n---\n\n');

  const mdxContent = `---
title: "${escapeYaml(title)}"
description: "${escapeYaml(description)}"
pubDate: "${todayStr}"
updatedDate: "${todayStr}"
heroImage: "./hero.jpg"
categories: ["旅行", "ちいかわ"]
---
import ProblemBox from '../../../components/ProblemBox.astro';
import ConclusionBox from '../../../components/ConclusionBox.astro';

<ProblemBox>
- 今日（${todayMd}）のちいかわジェット（JA609A）や JAL Jubilee Express（JA339J）はどこを飛んでいる？
- ポケモン以外の特別塗装機の今夜の駐機先（ナイトステイ）はどこになりそう？
- 明日（${tomorrowMd}）の始発便や1日の運航予想をまとめてチェックしたい！
</ProblemBox>

日本の国内線で運航中の**ポケモン以外の特別塗装機（全${otherAircraft.length}機：${shortNames}）**について、**${todayMd}**のリアルタイム運航状況と**${tomorrowMd}**の予想スケジュールをまとめました。

※ポケモンジェット全9機の予想は[ポケモンジェット全9機 本日の運行状況＆明日予想](/blog/pokemon-jet-schedule/)に分けて掲載しています。

<div style="background: #f0f9ff; border: 2px solid #bae6fd; border-radius: 8px; padding: 1.2rem; margin: 1.25rem 0;">
  <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem;">
    <span style="background: #0284c7; color: #ffffff; font-weight: bold; font-size: 0.85rem; padding: 0.25rem 0.6rem; border-radius: 4px;">
      ● LIVE 自動更新中
    </span>
    <span style="font-size: 0.85rem; color: #64748b;">更新時刻: ${updatedAtLabel}</span>
  </div>
  <p style="margin: 0; color: #334155; font-size: 0.95rem; line-height: 1.6;">
    対象機材: <b>${otherAircraft.map((a) => `${a.airline} ${a.reg}`).join(' / ')}</b>（ポケモン以外の特別塗装機 全${otherAircraft.length}機）
  </p>
</div>

## 🌐 特別塗装機（ポケモン以外）リアルタイム現在地・駐機先一覧

${buildOverviewTable(otherAircraft)}

${detailSections}

<ConclusionBox>
- 本日（${todayMd}）のポケモン以外の特別塗装機（${shortNames}）の現在地・運行状況と明日（${tomorrowMd}）の予想をまとめました。
- 11機全体のリアルタイムMAPは[特別塗装機 11機 運航予想まとめ](/site/special-liveries/)をご覧ください。
- ポケモンジェット全9機の予想は[ポケモンジェット全9機 本日の運行状況＆明日予想](/blog/pokemon-jet-schedule/)をご確認ください。
</ConclusionBox>
`;

  fs.writeFileSync(indexPath, mdxContent, 'utf-8');
  console.log(`📝 特別塗装機（ポケモン以外）全${otherAircraft.length}機の日次記事を更新しました: ${indexPath}`);
  return indexPath;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  generateDailyOtherLiveriesArticle();
}
