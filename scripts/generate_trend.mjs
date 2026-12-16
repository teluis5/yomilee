import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execSync, execFileSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const YOMILEE_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = process.env.YOMILEE_SHARED_WORKSPACE_ROOT || path.resolve(YOMILEE_ROOT, '../..');

// 引数解析
const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isForce = args.includes('--force');
const isAutoPush = args.includes('--auto-push');
const apiKeyArg = args.find(a => a.startsWith('--api-key='))?.split('=')[1];
const limitArg = args.find(a => a.startsWith('--limit='))?.split('=')[1];
const targetLimit = limitArg ? Math.max(1, parseInt(limitArg, 10)) : 20; // デフォルト20記事（1日2回実行で計40記事）

// ジャンル指定: all, news, tech, ai, product, lifestyle
const genreArg = args.find(a => a.startsWith('--genre='))?.split('=')[1]?.toLowerCase() || 'all';

// APIキーの自動解決 (.secrets/gemini-key.txt も探索)
function resolveApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  if (apiKeyArg) return apiKeyArg.trim();

  const secretPath = path.join(WORKSPACE_ROOT, '.secrets', 'gemini-key.txt');
  if (fs.existsSync(secretPath)) {
    try {
      const content = fs.readFileSync(secretPath, 'utf-8').trim();
      if (content) return content;
    } catch {
      // 無視
    }
  }

  const localSecretPath = path.join(YOMILEE_ROOT, '.secrets', 'gemini-key.txt');
  if (fs.existsSync(localSecretPath)) {
    try {
      const content = fs.readFileSync(localSecretPath, 'utf-8').trim();
      if (content) return content;
    } catch {
      // 無視
    }
  }

  return '';
}

const GEMINI_API_KEY = resolveApiKey();

// 今日の日付 (JST)
function getJSTDate() {
  const now = new Date();
  const jstOffset = 9 * 60; // JST: UTC+9
  const localOffset = now.getTimezoneOffset();
  const jstDate = new Date(now.getTime() + (jstOffset + localOffset) * 60 * 1000);
  const yyyy = jstDate.getFullYear();
  const mm = String(jstDate.getMonth() + 1).padStart(2, '0');
  const dd = String(jstDate.getDate()).padStart(2, '0');
  return { yyyy, mm, dd, dateStr: `${yyyy}-${mm}-${dd}`, formattedJa: `${yyyy}年${Number(mm)}月${Number(dd)}日` };
}

function decodeXml(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .trim();
}

// 共通HTTPリクエスト用ヘッダー
const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
};

// -------------------------------------------------------------
// 各種情報収集フェッチャー
// -------------------------------------------------------------

// 1. Yahoo!ニュース（主要 / IT / 経済 / エンタメ）
async function fetchYahooNews(type = 'top-picks') {
  const url = `https://news.yahoo.co.jp/rss/topics/${type}.xml`;
  const labelMap = {
    'top-picks': 'Yahoo! 主要ニュース',
    'it': 'Yahoo! ITニュース',
    'business': 'Yahoo! 経済・マネー',
    'entertainment': 'Yahoo! エンタメ・話題'
  };
  const label = labelMap[type] || `Yahoo! ${type}`;
  console.log(`📡 ${label} を取得中...`);
  try {
    const res = await fetch(url, { headers: FETCH_HEADERS });
    if (!res.ok) throw new Error(`Status: ${res.status}`);
    const xml = await res.text();

    const items = [];
    const itemRegex = /<item\b[\s\S]*?<\/item>/g;
    let match;

    while ((match = itemRegex.exec(xml)) !== null) {
      const content = match[0];
      const title = decodeXml(content.match(/<title>(.*?)<\/title>/)?.[1] || '');
      const link = decodeXml(content.match(/<link>(.*?)<\/link>/)?.[1] || '');

      if (title && link) {
        const genreHint = type === 'it' ? 'tech' : (type === 'business' ? 'lifestyle' : 'news');
        items.push({
          sourceType: `yahoo_${type}`,
          title,
          link,
          description: '',
          image: null,
          genreHint,
          score: 80,
          sourceName: label
        });
      }
    }
    return items;
  } catch (e) {
    console.warn(`⚠️ ${label} の取得に失敗しました:`, e.message);
    return [];
  }
}

// 2. PR TIMES（新商品・新サービス・注目発表）
async function fetchPRTimes() {
  console.log('📡 PR TIMES（新商品・新サービス発表）を取得中...');
  try {
    const res = await fetch('https://prtimes.jp/index.rdf', { headers: FETCH_HEADERS });
    if (!res.ok) throw new Error(`Status: ${res.status}`);
    const xml = await res.text();

    const items = [];
    const itemRegex = /<item\b[\s\S]*?<\/item>/g;
    let match;

    while ((match = itemRegex.exec(xml)) !== null) {
      const content = match[0];
      const title = decodeXml(content.match(/<title>(.*?)<\/title>/)?.[1] || '');
      const link = decodeXml(content.match(/<link>(.*?)<\/link>/)?.[1] || '');
      const descRaw = decodeXml(content.match(/<description>([\s\S]*?)<\/description>/)?.[1] || '');

      // 画像URLをdescriptionまたはタグから抽出
      const imgMatch = descRaw.match(/https:\/\/prcdn\.freetls\.fastly\.net\/release_image\/[^\s\"\'\<\>]+/i) ||
                       content.match(/<image>(.*?)<\/image>/i);
      const image = imgMatch ? imgMatch[0] : null;

      // 新商品・新発売・新機能・先行予約・限定などのキーワード判定
      const isProduct = /新発売|新登場|発売|先行|発表|新商品|新モデル|新サービス|誕生|開始|リニューアル|オープン/i.test(title);

      if (title && link && isProduct) {
        // descriptionから画像テキスト等を除去して簡潔に
        const cleanDesc = descRaw.replace(/\[画像\d+:[^\]]+\]/g, '').replace(/\[[^\]]+株式会社\]/g, '').trim().slice(0, 150);

        items.push({
          sourceType: 'prtimes',
          title,
          link,
          description: cleanDesc,
          image,
          genreHint: 'product',
          score: 85,
          sourceName: 'PR TIMES 新商品・新サービス'
        });
      }
    }
    return items;
  } catch (e) {
    console.warn('⚠️ PR TIMES の取得に失敗しました:', e.message);
    return [];
  }
}

// 3. はてなブックマーク（総合・テクノロジー・暮らし・経済）
async function fetchHatena(category = 'life') {
  const urlMap = {
    general: 'https://b.hatena.ne.jp/hotentry.rss',
    it: 'https://b.hatena.ne.jp/hotentry/it.rss',
    life: 'https://b.hatena.ne.jp/hotentry/life.rss',
    economics: 'https://b.hatena.ne.jp/hotentry/economics.rss'
  };
  const labelMap = {
    general: 'はてなブックマーク（総合人気）',
    it: 'はてなブックマーク（テクノロジー・AI）',
    life: 'はてなブックマーク（暮らし・生活）',
    economics: 'はてなブックマーク（経済・マネー）'
  };

  const url = urlMap[category] || urlMap.life;
  const label = labelMap[category] || labelMap.life;
  console.log(`📡 ${label} を取得中...`);

  try {
    const res = await fetch(url, { headers: FETCH_HEADERS });
    if (!res.ok) throw new Error(`Status: ${res.status}`);
    const xml = await res.text();

    const items = [];
    const itemRegex = /<item\b[\s\S]*?<\/item>/g;
    let match;

    while ((match = itemRegex.exec(xml)) !== null) {
      const content = match[0];
      const title = decodeXml(content.match(/<title>(.*?)<\/title>/)?.[1] || '');
      const link = decodeXml(content.match(/<link>(.*?)<\/link>/)?.[1] || '');
      const countStr = content.match(/<hatena:bookmarkcount>(.*?)<\/hatena:bookmarkcount>/)?.[1] || '0';
      const desc = decodeXml(content.match(/<description>([\s\S]*?)<\/description>/)?.[1] || '');
      const image = content.match(/<hatena:imageurl>(.*?)<\/hatena:imageurl>/)?.[1] || null;

      if (title && link) {
        const bookmarks = parseInt(countStr, 10);
        const genreHint = category === 'it' ? 'tech' : (category === 'general' ? 'news' : 'lifestyle');

        items.push({
          sourceType: `hatena_${category}`,
          title,
          link,
          bookmarks,
          description: desc,
          image,
          genreHint,
          score: bookmarks + 30,
          sourceName: label
        });
      }
    }

    items.sort((a, b) => b.score - a.score);
    return items;
  } catch (e) {
    console.warn(`⚠️ ${label} の取得に失敗しました:`, e.message);
    return [];
  }
}

// 4. Google Trends (急上昇)
async function fetchGoogleTrends() {
  console.log('📡 Google Trends (JP) から急上昇ワードを取得中...');
  try {
    const res = await fetch('https://trends.google.com/trending/rss?geo=JP', { headers: FETCH_HEADERS });
    if (!res.ok) throw new Error(`Status: ${res.status}`);
    const xml = await res.text();

    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;

    while ((match = itemRegex.exec(xml)) !== null) {
      const itemContent = match[1];
      const titleMatch = itemContent.match(/<title>(.*?)<\/title>/);
      const trafficMatch = itemContent.match(/<ht:approx_traffic>(.*?)<\/ht:approx_traffic>/);
      const pictureMatch = itemContent.match(/<ht:picture>(.*?)<\/ht:picture>/);

      const title = decodeXml(titleMatch ? titleMatch[1] : '');

      if (title) {
        const newsItems = [];
        const newsRegex = /<ht:news_item>([\s\S]*?)<\/ht:news_item>/g;
        let nMatch;
        while ((nMatch = newsRegex.exec(itemContent)) !== null) {
          const nContent = nMatch[1];
          const nTitle = nContent.match(/<ht:news_item_title>(.*?)<\/ht:news_item_title>/)?.[1] || '';
          const nUrl = nContent.match(/<ht:news_item_url>(.*?)<\/ht:news_item_url>/)?.[1] || '';
          const nSource = nContent.match(/<ht:news_item_source>(.*?)<\/ht:news_item_source>/)?.[1] || '';
          if (nTitle && nUrl) {
            newsItems.push({ title: decodeXml(nTitle), url: nUrl, source: decodeXml(nSource) });
          }
        }

        items.push({
          sourceType: 'google_trends',
          title,
          traffic: trafficMatch ? trafficMatch[1] : '急上昇',
          picture: pictureMatch ? pictureMatch[1] : null,
          genreHint: 'news',
          score: 110,
          news: newsItems,
          sourceName: 'Google急上昇トレンド'
        });
      }
    }
    return items;
  } catch (e) {
    console.warn('⚠️ Google Trends の取得に失敗しました:', e.message);
    return [];
  }
}

// 5. Google News（GU・ユニクロ・アパレル人気コラボ特化）
async function fetchGoogleNewsCollabs() {
  console.log('📡 Google News（GU・ユニクロ・注目コラボ速報）を取得中...');
  const queries = [
    'GU コラボ OR ジーユー コラボ',
    'ユニクロ コラボ OR UNIQLO コラボ',
    'ユニクロ 特別コレクション OR GU コレクション',
    'ユニクロ UT コラボ OR GU ちいかわ'
  ];
  const items = [];
  for (const q of queries) {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ja&gl=JP&ceid=JP:ja`;
      const res = await fetch(url, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const xml = await res.text();
      const itemRegex = /<item\b[\s\S]*?<\/item>/g;
      let match;
      while ((match = itemRegex.exec(xml)) !== null) {
        const content = match[0];
        const title = decodeXml(content.match(/<title>(.*?)<\/title>/)?.[1] || '');
        const link = decodeXml(content.match(/<link>(.*?)<\/link>/)?.[1] || '');
        const pubDate = decodeXml(content.match(/<pubDate>(.*?)<\/pubDate>/)?.[1] || '');
        const desc = decodeXml(content.match(/<description>([\s\S]*?)<\/description>/)?.[1] || '').replace(/<[^>]+>/g, '').trim();

        if (title && link) {
          // GUやユニクロのコラボに関連するタイトルを厳選
          if (/GU|ジーユー|ユニクロ|UNIQLO|UT/i.test(title)) {
            items.push({
              sourceType: 'collab_news',
              sourceName: 'Google News コラボ速報',
              title,
              link,
              description: desc,
              pubDate,
              score: 250,
              genreHint: 'product'
            });
          }
        }
      }
    } catch (e) {
      console.warn(`⚠️ Google News コラボ取得エラー [${q}]:`, e.message);
    }
  }
  console.log(`✅ GU・ユニクロ・注目コラボ候補を ${items.length} 件取得しました`);
  return items;
}

// 福袋の記事だけを選び、ニュース一覧ではなく元記事のURLを使う。
async function fetchFukubukuroNews() {
  const query = encodeURIComponent('福袋 予約 販売');
  const url = `https://www.bing.com/news/search?q=${query}&format=rss&setlang=ja-jp`;
  const response = await fetch(url, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`福袋フィード取得失敗: HTTP ${response.status}`);
  const xml = await response.text();
  const items = [];
  for (const match of xml.matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const content = match[0];
    const title = decodeXml(content.match(/<title>(.*?)<\/title>/)?.[1] || '');
    const rssLink = decodeXml(content.match(/<link>(.*?)<\/link>/)?.[1] || '');
    const pubDate = decodeXml(content.match(/<pubDate>(.*?)<\/pubDate>/)?.[1] || '');
    const published = Date.parse(pubDate);
    if (!title.includes('福袋') || !rssLink || !Number.isFinite(published) || Date.now() - published > 14 * 86400000) continue;
    let link;
    try {
      const feedLink = new URL(rssLink);
      link = feedLink.hostname.endsWith('bing.com') && feedLink.pathname.includes('/apiclick') ? feedLink.searchParams.get('url') : rssLink;
      if (!link || !['http:', 'https:'].includes(new URL(link).protocol)) continue;
    } catch { continue; }
    items.push({ sourceType: 'fukubukuro_news', sourceName: 'Bing News 福袋', title, link, pubDate, genreHint: 'product', score: 100 });
  }
  return items;
}

// -------------------------------------------------------------
// カテゴリ自動判定ロジック（ヨミトク 5大カテゴリ体系）
// -------------------------------------------------------------
function determineCategories(topic) {
  const text = `${topic.title} ${topic.description || ''}`;

  // 1. スポーツ（野球・サッカー・格闘技・アスリート）
  const isSports = /ドラフト|日本シリーズ|プロ野球|12球団|競合抽選|指名選手|育成指名|補強|巨人|ジャイアンツ|阪神タイガース|阪神|ベイスターズ|ソフトバンクホークス|ソフトバンク|東北楽天|楽天イーグルス|千葉ロッテ|ロッテ|オリックス|バファローズ|ヤクルトスワローズ|ヤクルト|日本ハム|ファイターズ|日ハム|埼玉西武|西武ライオンズ|中日ドラゴンズ|mlb|メジャーリーグ|メジャー挑戦|大谷翔平|佐々木朗希|プロ志望届|クライマックスシリーズ|高校野球|甲子園|現役ドラフト|二刀流|サッカー日本代表|ワールドカップ|オリンピック|箱根駅伝|大相撲|格闘技/i.test(text);

  // 2. IT・ガジェット・AI
  const isTech = /AI|ChatGPT|Claude|Gemini|OpenAI|生成AI|LLM|プログラミング|スマホ|iPhone|Android|Pixel|Galaxy|格安SIM|povo|通信障害|ガジェット|スマートウォッチ|アプリ|Web開発|PC|MacBook|Windows|ソフトウェア|脆弱性|GitHub|Google|Apple|TSMC|RTX|PHP|アドセンス|WAF|セキュリティ/i.test(text);

  // 3. 新商品・トレンド（店舗・発売・セール）
  const isProduct = /新発売|新登場|新商品|先行予約|福袋|コラボ|限定発売|オープン|開店|新店舗|バロー|業務スーパー|コストコ|カルディ|無印良品|ニトリ|コンビニおにぎり|スタバ|ミスド|マクドナルド|Amazonセール|楽天スーパーセール|復刻シリーズ|ミニコンポ/i.test(text);

  // 4. 旅行・おでかけ・観光
  const isTravel = /宿泊記|乗車記|観光列車|温泉|ホテル|旅館|絶景|観光|おでかけ|スポット|京都|北海道|萩|虎ノ門ヒルズ|豊島園|ディズニー|USJ|リゾート|ドライブ|瀬戸内海|鳥取|沖縄訪問|イルミネーション|紅葉|桜/i.test(text);

  if (isSports) {
    return ['スポーツ'];
  } else if (isTech) {
    return ['IT・ガジェット'];
  } else if (isProduct) {
    return ['新商品・トレンド'];
  } else if (isTravel) {
    return ['旅行・おでかけ'];
  } else {
    return ['暮らし・生活'];
  }
}

// スラッグ生成 (日付-キーワード-短縮ハッシュ)
function generateSlug(topic, dateInfo) {
  const words = (topic.title.match(/[a-zA-Z0-9]+/g) || [])
    .filter(w => w.length >= 3 && !/^\d+$/.test(w))
    .slice(0, 3)
    .map(w => w.toLowerCase());

  const hashSource = topic.link || topic.title;
  const hash = crypto.createHash('md5').update(hashSource).digest('hex').slice(0, 6);

  if (words.length > 0) {
    return `${dateInfo.dateStr}-${words.join('-')}-${hash}`;
  }
  return `${dateInfo.dateStr}-trend-${hash}`;
}

// 既存記事との重複チェック
function isDuplicateTopic(topic, blogDir) {
  const dirs = fs.readdirSync(blogDir);
  const targetLink = topic.link || topic.news?.[0]?.url || '';

  for (const dir of dirs) {
    const indexPath = path.join(blogDir, dir, 'index.mdx');
    if (fs.existsSync(indexPath)) {
      const content = fs.readFileSync(indexPath, 'utf-8');
      if (targetLink && content.includes(targetLink)) {
        return true;
      }
      if (topic.title.length > 10 && content.includes(topic.title.slice(0, 15))) {
        return true;
      }
    }
  }
  return false;
}

// -------------------------------------------------------------
// 一次情報フェッチャー & 品質バリデータ（低品質・AIポエム排除）
// -------------------------------------------------------------
async function fetchPageContent(url) {
  if (!url || !url.startsWith('http')) return '';
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, { headers: FETCH_HEADERS, signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return '';
    const html = await res.text();
    const cleanText = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleanText.slice(0, 3000);
  } catch {
    return '';
  }
}

function validateArticleQuality(content) {
  const bannedPhrases = [
    '日常の作業効率化、暮らしの快適さ向上',
    '日々の生活の中にあるちょっとした不便や疑問',
    'これ、生活がちょっと便利になりそう！',
    'いかがでしたでしょうか',
    'と言えるでしょう',
    'してみてはいかがでしょうか'
  ];

  for (const phrase of bannedPhrases) {
    if (content.includes(phrase)) {
      throw new Error(`低品質・AI定型句を検知しました: "${phrase}"`);
    }
  }

  if (!content.includes('|')) {
    throw new Error('必須要件である「Markdownテーブル（比較表）」が含まれていません。');
  }

  return true;
}

// -------------------------------------------------------------
// 1話題に特化した Gemini API 記事執筆（AI・ニュース・新商品対応）
// -------------------------------------------------------------
async function generateSingleArticleWithGemini(topic, dateInfo, categories) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY が未設定です。.secrets/gemini-key.txt または環境変数を確認してください。低品質なフォールバック記事の生成は禁止されています。');
  }

  console.log(`🤖 Gemini で【1話題深掘り・yomilee等身大ブロガー風】記事を執筆中: "${topic.title.slice(0, 25)}..."`);

  // 一次情報Webページの本文を取得
  const targetUrl = topic.link || topic.news?.[0]?.url || '';
  let webContent = '';
  if (targetUrl) {
    console.log(`🌐 一次情報Webページから本文を取得中: ${targetUrl}`);
    webContent = await fetchPageContent(targetUrl);
  }

  if (!webContent) throw new Error('情報源の本文を取得できないため記事生成を中止します。');
  if (genreArg === 'fukubukuro' && (!webContent.includes('福袋') || webContent.length < 100)) throw new Error('福袋の元記事を確認できないため記事生成を中止します。');

  const topicData = `タイトル: ${topic.title}
情報源: ${topic.sourceName || '話題のトピック'}
URL: ${targetUrl}
一次情報本文抜粋（事実・数字・スペック）:
${webContent ? webContent.slice(0, 2000) : (topic.description || topic.news?.map(n => n.title).join(' / ') || '一次情報なし')}
概要・抜粋: ${topic.description || ''}`;

  let systemInstruction = `あなたはスポーツ・注目の新商品・ガジェット・暮らしの話題を発信する人気情報メディア「ヨミトク（YomiToku）」の専任エディター「yomilee」です。
読者に寄り添う親しみやすく等身大の語り口で、提示された【1つの話題（スポーツ、最新AI・テクノロジー、注目の新商品、暮らしのトレンド、時事など）】を深く・わかりやすく・読者目線で掘り下げた単独ブログ記事（1話題1記事）を執筆してください。

【ヨミトクの黄金法則（高PV・高CTR・検索上位を獲得する絶対ルール）】
当メディアの実績データ（検索2位・CTR70%超）から導かれた以下の「4大法則」を必ず記事に適用してください：

1. **「事実（Fact）のまとめ」ではなく「評価・オピニオン（Review / Grade）」を必ず書く**:
   - 一次ニュースやスペックの丸写しは厳禁です。読者が個人・特化ブログに求めているのは「結局買いなのか？」「点数をつけるなら何点か？」「勝敗を分けた真因は何か？」という明確な白黒判定です。
   - **新商品・ガジェット**: 「コスパや完成度の採点（★5段階評価）」「従来機やライバル製品との決定的な違い」「買うべき人 vs 見送り推奨の人」を明記。
   - **GU・ユニクロ等のファッション・コラボ記事**:
     - タイトルには必ず【ブランド名×コラボ先】＋【発売時期・発売日】＋【注目アイテムや見どころ】を明記（例: 【GU×ちいかわ 2026冬】発売日はいつ？全アイテム一覧・即完売予想＆オンライン購入のコツ徹底解説）。
     - 【発売日・オンライン販売開始時間（GUは午前中、ユニクロは午前7時〜等）】
     - 【全アイテム価格表（アウター、トップス、ボトムス、小物グッズなど）】
     - 【サイズ感・シルエットの注意点（メンズ/ウィメンズ/ユニセックス、オーバーサイズ感など）】
     - 【取扱店舗・オンライン購入のコツ、整理券・購入制限情報】
     - 「絶対に買うべきマストバイ3選」と「見送りでも良いアイテム」の本音ジャッジを明記。
   - **スポーツ・エンタメ**: 単なる勝敗や指名結果だけでなく、「独自の採点（A〜C評価）」「勝敗を分けたターニングポイント」「ファンの本音やOBの視点まとめ」。
   - **時事・生活・サービス**: 「私たちの家計や普段の暮らしへのリアルな損得」「知っておかないと損する注意点」。

2. **本文前半に必ず「一目でわかる比較表・採点表（Markdown Table）」を設置する**:
   - スクロールした読者が1秒で優劣や特徴を把握できるよう、H2の最初のセクション内に必ず【マークダウンの表（Table）】を作成してください。
   - 例: 「12球団採点一覧表」「従来モデルと新型のスペック・価格比較表」「メリット・デメリット対比表」など。

3. **検索者の指を止める高CTRタイトル（32〜45文字）**:
   - 日付や「まとめ」といった事務的な文言は一切使わないこと！
   - 読者の興味を惹きつける具体的で魅力的なパワーワード（【徹底採点】【本音レビュー】【何が進化した？】【買いか見送りか】【勝敗の分かれ目】など）を自然に組み込む。
   - 例: 「【徹底比較】〇〇は買い？旧モデルと何が変わったのか？使ってわかった本音レビュー」
   - 例: 「【2026ドラフト採点】12球団の勝ち組・負け組はどこ？ファンの本音と補強の成否を分析」

4. **親しみやすさと読者目線の共感**:
   - 語り口: 「〜ですよね」「〜してみてはいかがでしょうか」「実際に気になったので詳しく調べてみました」「日々の生活やお買い物がちょっと快適になりそうですね」など、温かみがあり丁寧なブログ調。
   - 硬いニュース報道調（「〜と報じられた」「今後の展開が期待される」）や、AI特有の不自然な定型句（「いかがでしたでしょうか」）は絶対に使わないこと。

【記事構成ルール】
- **Frontmatter**:
  title: キャッチーな個別記事タイトル（32〜45文字、日付や「まとめ」は含めない）
  description: 110〜130文字程度で、読者の好奇心をそそる導入要約
  pubDate: "${dateInfo.dateStr}"
  categories: ${JSON.stringify(categories)}
  heroImage: "./hero.jpg"
- **導入部**:
  - 親しみやすい導入の挨拶と、その話題に注目した理由や世間のざわつき
  - <ProblemBox> コンポーネントを配置（読者が「まさにそれが知りたかった」「気になっていた」と感じる疑問や関心を3〜4項目）
- **本文セクション**:
  - H2見出し 3〜4つで構成（読者の疑問を順序立てて解決）:
    - H2セクション1: 背景・要点と【一目でわかる比較・採点テーブル】
    - H2セクション2: 深掘り分析（生活への変化、メリット、勝敗の要因など）
    - H2セクション3: 本音の評価・注意点（買うべき人・見送るべき人、今後の課題など）
    - H2セクション4: まとめと一次情報リンク
  - 一次情報リンク: [元記事や公式発表はこちら](${topic.link || topic.news?.[0]?.url || ''})
- **まとめ部**:
  - <ConclusionBox> コンポーネントを配置（記事の要点まとめ3点・今日から試せるワンアクション）
- **HTML/MDX構文**:
  - <br />、<hr />などは必ず自己閉じタグにすること。
  - 出力はMarkdown本文のみ（Frontmatter含む、\`\`\`mdx のコードブロックで囲まないこと）。`;

  if (genreArg === 'fukubukuro') {
    systemInstruction = `あなたはヨミトクの編集者です。確認できた福袋の情報を読者に正確に伝えるMDX記事を作成してください。
提示された資料の範囲だけを事実として使い、価格・販売日時・内容・店舗・抽選条件が不明なら「未確認」と明記してください。実体験や人気、在庫、倍率を捏造しないでください。推測で補わず、根拠として情報源のリンクを記事中に載せてください。
タイトルに「福袋」を含め、冒頭に確認済み情報と確認日時、本文に購入方法と注意点を記載し、Markdown表を1つ付けてください。Frontmatterには title、description、pubDate: "${dateInfo.dateStr}"、categories: ${JSON.stringify(categories)}、heroImage: "./hero.jpg" を含めてください。HTMLのvoidタグは自己終了し、出力はfrontmatterを含むMDX本文だけにしてください。`;
  }

  const userPrompt = genreArg === 'fukubukuro'
    ? `確認日: ${dateInfo.formattedJa}（${dateInfo.dateStr}）\n\n${topicData}\n\n資料に基づく福袋記事を作成してください。`
    : `日付: ${dateInfo.formattedJa}（${dateInfo.dateStr}）\n\n【取り上げる話題】\n${topicData}\n\n上記の話題を「ヨミトクの黄金法則」に従って徹底的に料理し、読者が「読んで得した！」「このブログの意見が一番腑に落ちた！」と唸るハイクオリティなヨミトク記事を1本執筆してください！`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${GEMINI_API_KEY}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        parts: [{ text: systemInstruction + '\n\n---\n\n' + userPrompt }]
      }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 8192
      }
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API呼び出しエラー (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  let generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!generatedText) {
    throw new Error('Gemini APIからテキストが取得できませんでした。');
  }

  generatedText = generatedText.replace(/^```(?:mdx|markdown)?\s*\n/, '').replace(/\n```\s*$/, '').trim();

  // <ProblemBox> / <ConclusionBox> 使用時の import 欠落を自動補完
  const missingImports = [];
  if (/<ProblemBox[\s>]/.test(generatedText) && !/import\s+ProblemBox\s+from/.test(generatedText)) {
    missingImports.push("import ProblemBox from '../../../components/ProblemBox.astro';");
  }
  if (/<ConclusionBox[\s>]/.test(generatedText) && !/import\s+ConclusionBox\s+from/.test(generatedText)) {
    missingImports.push("import ConclusionBox from '../../../components/ConclusionBox.astro';");
  }
  if (missingImports.length > 0) {
    generatedText = generatedText.replace(
      /^(---\r?\n[\s\S]*?\r?\n---)\s*/,
      `$1\n\n${missingImports.join('\n')}\n\n`
    );
  }

  if (genreArg === 'fukubukuro' && !/^title:.*福袋/m.test(generatedText)) throw new Error('福袋記事のタイトルを確認できないため公開を中止します。');

  // 品質バリデーション検査（低品質・AIポエム・表欠落の検知）
  validateArticleQuality(generatedText);

  return generatedText;
}

// サムネイル画像（hero.jpg）の取得・保存
async function prepareHeroImage(targetDir, imageUrl) {
  const heroPath = path.join(targetDir, 'hero.jpg');

  if (genreArg === 'fukubukuro') {
    const genericImage = path.join(WORKSPACE_ROOT, '..', '13_Assets', 'eyecatch', 'general', 'lucky_bag_gift_pop.jpg');
    if (!fs.existsSync(genericImage)) throw new Error('福袋用の共通画像がないため記事生成を中止します。');
    fs.copyFileSync(genericImage, heroPath);
    return;
  }

  if (imageUrl) {
    try {
      console.log(`🖼️ サムネイル画像をダウンロード中: ${imageUrl}`);
      const res = await fetch(imageUrl, { headers: FETCH_HEADERS });
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > 500) {
          fs.writeFileSync(heroPath, Buffer.from(buffer));
          console.log(`✅ hero.jpg を保存しました (${buffer.byteLength} bytes)`);
          return;
        }
      }
    } catch (e) {
      console.warn('⚠️ サムネイル画像の取得に失敗しました。フォールバック画像を適用します。', e.message);
    }
  }

  // フォールバックJPEG
  const minimalJpgBase64 = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  fs.writeFileSync(heroPath, Buffer.from(minimalJpgBase64, 'base64'));
  console.log('✅ フォールバック hero.jpg を保存しました');
}

// 安全なGitコミット＆プッシュ（複数記事一括対応）
function performAutoPush(createdSlugs) {
  console.log('\n🔒 === 安全なGitコミット＆プッシュを開始 ===');

  if (!createdSlugs || createdSlugs.length === 0) {
    console.log('ℹ️ プッシュ対象の記事がありません。');
    return true;
  }

  // 1. リモートURLの照合
  try {
    const remoteOutput = execSync('git remote -v', { cwd: YOMILEE_ROOT, encoding: 'utf-8' });
    const isTargetRepo = remoteOutput.includes('teluis5/yomilee');
    if (!isTargetRepo) {
      throw new Error(`リモートURLが teluis5/yomilee と一致しません！誤爆防止のためプッシュを中断します:\n${remoteOutput}`);
    }
    console.log('✅ リモートURL照合OK: yomilee リポジトリを確認しました。');
  } catch (err) {
    console.error('❌ リモートURL照合エラー:', err.message);
    return false;
  }

  // 2. ステージング & コミット & プッシュ
  try {
    for (const slug of createdSlugs) {
      const targetRel = `src/content/blog/${slug}`;
      console.log(`📦 ステージング中: ${targetRel}`);
      execSync(`git add "${targetRel}"`, { cwd: YOMILEE_ROOT, stdio: 'inherit' });
    }

    // ステータス確認
    const status = execSync('git status --porcelain', { cwd: YOMILEE_ROOT, encoding: 'utf-8' });
    if (!status.trim()) {
      console.log('ℹ️ コミットする新しい差分がありません。');
      return true;
    }

    const commitMsg = `feat(yomilee): add ${createdSlugs.length} daily article(s) (${createdSlugs[0].slice(0, 10)})`;
    console.log(`💬 コミット実行: "${commitMsg}"`);
    execSync(`git commit -m "${commitMsg}"`, { cwd: YOMILEE_ROOT, stdio: 'inherit' });

    console.log('🚀 リモート (origin main) へプッシュ中...');
    execSync('git push origin main', { cwd: YOMILEE_ROOT, stdio: 'inherit' });

    console.log('🎉 Gitプッシュが完了しました！GitHub Pagesの自動デプロイが開始されます。');
    return true;
  } catch (err) {
    console.error('❌ Gitプッシュ処理中にエラーが発生しました:', err.message);
    return false;
  }
}

function recordTrendArticleSource(slug, topic, articleMdx) {
  try {
    const titleMatch = articleMdx.match(/^title:\s*"?(.+?)"?\s*$/m);
    const title = titleMatch ? titleMatch[1] : topic.title;

    let evidenceType = 'news_secondary';
    let primaryKind = 'news';
    if (topic.sourceType === 'prtimes') {
      evidenceType = 'official_primary';
      primaryKind = 'official';
    } else if (topic.sourceType && topic.sourceType.startsWith('hatena_')) {
      evidenceType = 'external_blog';
      primaryKind = 'blog';
    }

    const sources = [];
    const seenUrls = new Set();
    if (topic.link) {
      seenUrls.add(topic.link);
      sources.push({
        kind: primaryKind,
        name: topic.sourceName || topic.title,
        url: topic.link,
        note: 'トレンド自動収集フィードから取得した元記事URL。',
      });
    }
    if (Array.isArray(topic.news)) {
      for (const n of topic.news) {
        if (!n || (!n.url && !n.title)) continue;
        if (n.url && seenUrls.has(n.url)) continue;
        if (n.url) seenUrls.add(n.url);
        sources.push({
          kind: 'news',
          name: n.source ? `${n.source}：${n.title || ''}` : (n.title || '関連ニュース'),
          url: n.url || '',
          note: 'Google急上昇トレンドに関連づけられた参照報道。',
        });
      }
    }

    const payload = {
      site: 'yomilee',
      slug,
      title,
      evidenceType,
      summary: `${topic.sourceName || 'トレンド情報源'}をもとに generate_trend.mjs で自動執筆。`,
      sources,
      unverifiedPoints: ['記事内の独自採点（★評価）や買い判定は編集部ルールによるAI評価'],
      generator: 'generate_trend',
    };

    const recordScript = path.join(WORKSPACE_ROOT, '5_script', 'record_article_source.py');
    execFileSync('python', [recordScript, '--payload-json', JSON.stringify(payload)], {
      cwd: WORKSPACE_ROOT,
      stdio: 'inherit',
      timeout: 15000,
    });
  } catch (err) {
    console.warn('⚠️ 記事情報源のFirestore記録をスキップしました:', err.message);
  }
}

// -------------------------------------------------------------
// メイン処理
// -------------------------------------------------------------
async function main() {
  console.log(`🚀 === yomileeblog 自動記事生成 (ジャンル: ${genreArg}, 上限: ${targetLimit}記事) ===`);
  const dateInfo = getJSTDate();
  console.log(`📅 対象日付: ${dateInfo.dateStr} (${dateInfo.formattedJa})`);
  console.log(`🔑 Gemini APIキー状態: ${GEMINI_API_KEY ? '設定済み ✅' : '未設定（フォールバックモード） ⚠️'}`);

  const candidatePool = [];

  // ジャンルに応じた情報収集
  // GU・ユニクロ等の注目コラボ情報を常に収集してプールに投入
  if (genreArg === 'fukubukuro') {
    candidatePool.push(...await fetchFukubukuroNews());
  } else {
    candidatePool.push(...await fetchGoogleNewsCollabs());
  }

  if (genreArg === 'all' || genreArg === 'news') {
    const yahooTop = await fetchYahooNews('top-picks');
    const yahooEnt = await fetchYahooNews('entertainment');
    const hatenaGeneral = await fetchHatena('general');
    const googleTrends = await fetchGoogleTrends();
    candidatePool.push(...yahooTop, ...yahooEnt, ...hatenaGeneral, ...googleTrends);
  }

  if (genreArg === 'all' || genreArg === 'tech' || genreArg === 'ai') {
    const hatenaTech = await fetchHatena('it');
    const yahooIT = await fetchYahooNews('it');
    candidatePool.push(...hatenaTech, ...yahooIT);
  }

  if (genreArg === 'all' || genreArg === 'product') {
    const prtimes = await fetchPRTimes();
    candidatePool.push(...prtimes);
  }

  if (genreArg === 'all' || genreArg === 'lifestyle') {
    const hatenaLife = await fetchHatena('life');
    const yahooBiz = await fetchYahooNews('business');
    const hatenaEcon = await fetchHatena('economics');
    candidatePool.push(...hatenaLife, ...yahooBiz, ...hatenaEcon);
  }

  // 重複排除とスコアリング
  const uniqueCandidates = [];
  for (const item of candidatePool) {
    if (genreArg === 'fukubukuro' && !item.title.includes('福袋')) continue;
    if (!uniqueCandidates.some(c => c.title === item.title || (c.link && c.link === item.link))) {
      uniqueCandidates.push(item);
    }
  }

  // スコア順にソート（メガトレンド最優先 ＋ 画像ありボーナス ＋ 指定ジャンル適合ブースト）
  function calcMegaTrendScore(item) {
    let score = item.score || 50;
    if (item.image || item.picture) score += 20;

    // ソース元ブースト
    if (item.sourceType === 'google_trends') score += 200; // Google急上昇（最優先）
    if (item.sourceType === 'prtimes') score += 150;       // 新商品・新サービス発表
    if (item.sourceType && item.sourceType.startsWith('yahoo_top')) score += 120; // Yahoo主要速報
    if (item.sourceType && item.sourceType.startsWith('yahoo_it')) score += 90;

    // GU・ユニクロ等のアパレル大型コラボ（爆発的PV・SNSトレンド最優先）
    const isCollabFashion = /GU|ジーユー|ユニクロ|UNIQLO/i.test(item.title) && /コラボ|コレクション|発売|ちいかわ|アンダーカバー|rokh|JW ANDERSON|マリメッコ|KAWS|UT|限定|即完売/i.test(item.title);
    if (isCollabFashion) score += 350;

    // スポーツ・野球・大型イベント・福袋・セール等の検索ボリューム爆発キーワード
    const megaKeywords = /ドラフト|現役ドラフト|日本シリーズ|プロ野球|ストーブリーグ|FA|戦力外|新発売|福袋|ブラックフライデー|セール|コラボ|オープン|新店舗|iPhone|Android|Pixel|Apple|Google|ちいかわ|限定|先行予約/i;
    if (megaKeywords.test(item.title)) score += 120;

    // はてブの個人的な小ネタ・愚痴・日記系は大幅減点（検索需要が極小のため除外）
    if (item.sourceType && item.sourceType.startsWith('hatena_')) {
      const personalNoise = /おっさん|死ぬほど|ブス|因習村|BBQ|キムチ|手放し|潜入|コップ|沸騰|note|増田|anond/i;
      if (personalNoise.test(item.title)) {
        score -= 300;
      } else {
        score -= 50;
      }
    }

    return score;
  }

  uniqueCandidates.sort((a, b) => {
    let aScore = calcMegaTrendScore(a);
    let bScore = calcMegaTrendScore(b);

    if (genreArg === 'ai' || genreArg === 'tech') {
      const techPattern = /AI|ChatGPT|Claude|Gemini|OpenAI|生成AI|LLM|スマホ|iPhone|Android|Pixel|Galaxy|ガジェット|アプリ|新機能|ツール|Apple|Google|Microsoft/i;
      if (techPattern.test(a.title)) aScore += 60;
      if (techPattern.test(b.title)) bScore += 60;
    } else if (genreArg === 'product') {
      const prodPattern = /新発売|新商品|新登場|発売|先行|発表|限定|コラボ|新モデル|誕生|オープン/i;
      if (prodPattern.test(a.title)) aScore += 60;
      if (prodPattern.test(b.title)) bScore += 60;
    } else if (genreArg === 'news') {
      if (a.sourceType.startsWith('yahoo_top') || a.sourceType === 'hatena_general' || a.sourceType === 'google_trends') aScore += 40;
      if (b.sourceType.startsWith('yahoo_top') || b.sourceType === 'hatena_general' || b.sourceType === 'google_trends') bScore += 40;
    }

    return bScore - aScore;
  });

  console.log(`📊 収集した候補総数: ${uniqueCandidates.length}件`);

  if (uniqueCandidates.length === 0) {
    console.error('❌ 該当ジャンルの情報を取得できませんでした。');
    process.exit(1);
  }

  // 既存記事との重複排除を行いながら targetLimit 件を選定
  const blogDir = path.join(YOMILEE_ROOT, 'src', 'content', 'blog');
  const selectedTopics = [];

  for (const candidate of uniqueCandidates) {
    if (selectedTopics.length >= targetLimit) break;

    if (!isForce && isDuplicateTopic(candidate, blogDir)) {
      console.log(`⏭️ 既存記事と重複のためスキップ: "${candidate.title.slice(0, 25)}..."`);
      continue;
    }

    selectedTopics.push(candidate);
  }

  if (selectedTopics.length === 0) {
    console.log('ℹ️ 新規に作成可能な未執筆記事はありませんでした。');
    return;
  }

  console.log(`\n🎯 今回生成する話題: ${selectedTopics.length}件`);
  const createdSlugs = [];
  let failedCount = 0;

  for (let i = 0; i < selectedTopics.length; i++) {
    const topic = selectedTopics[i];
    const categories = determineCategories(topic);
    const slug = generateSlug(topic, dateInfo);
    const targetDir = path.join(blogDir, slug);

    console.log(`\n--- [記事 ${i + 1}/${selectedTopics.length}] ---`);
    console.log(`📌 タイトル: ${topic.title}`);
    console.log(`📰 情報源: ${topic.sourceName}`);
    console.log(`📁 スラッグ: ${slug}`);
    console.log(`📂 カテゴリ: ${categories.join(', ')}`);

    if (fs.existsSync(targetDir) && !isForce) {
      console.log(`ℹ️ すでにディレクトリが存在します: ${slug} (スキップ)`);
      continue;
    }

    if (isDryRun) {
      console.log('🧪 --dry-run モード: ファイルを保存せず候補を確認しました。');
      continue;
    }
    fs.mkdirSync(targetDir, { recursive: true });

    // サムネイル画像保存
    const imageUrl = topic.image || topic.picture;
    await prepareHeroImage(targetDir, imageUrl);

    // 記事本文の生成
    let articleMdx = '';
    if (isDryRun) {
      console.log('🧪 --dry-run モード: 記事生成をシミュレーションします（ファイル保存なし）。');
      continue;
    } else {
      try {
        articleMdx = await generateSingleArticleWithGemini(topic, dateInfo, categories);
      } catch (err) {
        failedCount++;
        console.error(`❌ 記事生成失敗 (${err.message})。低品質記事の生成を回避するためスキップします。`);
        // 作成した空ディレクトリを削除
        if (fs.existsSync(targetDir)) {
          fs.rmSync(targetDir, { recursive: true, force: true });
        }
        continue;
      }
      // APIレート制限回避のための安全なインターバル（1.5秒）
      if (i < selectedTopics.length - 1) {
        await new Promise(r => setTimeout(r, 1500));
      }
    }

    // ファイル書き出し（MDX自己終了タグ正規化を実施）
    articleMdx = articleMdx.replace(/<(br|hr)\s*>/gi, '<$1 />');
    const mdxPath = path.join(targetDir, 'index.mdx');
    fs.writeFileSync(mdxPath, articleMdx, 'utf-8');
    console.log(`💾 記事を保存しました: ${mdxPath}`);

    recordTrendArticleSource(slug, topic, articleMdx);

    createdSlugs.push(slug);
  }

  // 自動Gitプッシュ
  if (isAutoPush && createdSlugs.length > 0) {
    performAutoPush(createdSlugs);
  } else if (createdSlugs.length > 0) {
    console.log('\n💡 コミット＆プッシュまで自動実行する場合は --auto-push を指定してください。');
  }

  if (failedCount > 0) {
    console.error(`❌ 記事生成に ${failedCount} 件失敗しました（作成 ${createdSlugs.length} 件）。`);
    process.exitCode = 1;
  } else {
    console.log('\n🎉 すべての処理が完了しました！');
  }
}

main().catch(err => {
  console.error('❌ エラーが発生しました:', err);
  process.exit(1);
});
