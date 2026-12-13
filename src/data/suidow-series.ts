type Episode = {
	name: string;
	date: string;
	number?: string;
	unext?: string;
};

export const seriesCategories = [
	{ id: 'mystery', label: 'ミステリー・ドッキリ' },
	{ id: 'challenges', label: '対決・チャレンジ' },
	{ id: 'kurochan', label: 'クロちゃん企画' },
] as const;

type SeriesCard = {
	slug: string;
	name: string;
	summary: string;
	category: (typeof seriesCategories)[number]['id'];
};

type Series = SeriesCard & {
	intro: string;
	groups: { title: string; episodes: Episode[] }[];
	source: { label: string; url: string };
};

export const checkedDate = '2026-12-13';
export const unextFeature = 'https://www.video.unext.jp/po2/suiyobinodowntown';
export const seriesPath = (slug: string) => `/site/tv/${slug}/`;
export const suidowHubPath = seriesPath('suiyobi-no-downtown');

const archivalRelease = {
	label: 'U-NEXTの2018年・2019年放送回 配信発表',
	url: 'https://prtimes.jp/main/html/rd/p/000002518.000031998.html',
};

export const guides: Series[] = [
	{
		slug: 'kokudo-ramen-marathon',
		category: 'challenges',
		name: '国道ラーメンマラソン',
		summary: '第1弾から第4弾までの放送日とコース。U-NEXTの第2〜4弾へのリンク付き。',
		intro: '決められたコースを進み、ラーメン店の前を通ったら1杯食べる対決企画です。2022年の第1弾から放送順に並べました。第2弾はU-NEXTで「ひょうろく、キャラ作ってるんじゃないか説 ほか」（#391）に収録されています。',
		source: { label: 'TBSの第1弾放送予告', url: 'https://www.youtube.com/watch?v=GUPgP6GeMVc' },
		groups: [{
			title: '第1弾から第4弾まで',
			episodes: [
				{ name: '第1弾　国道15号', date: '2022-10-12' },
				{ name: '第2弾　国道20号', date: '2024-09-04', number: '#391', unext: 'SID0246771/ED00734749' },
				{ name: '第3弾　環七', date: '2025-08-20', number: '#430', unext: 'SID0328066/ED00864720' },
				{ name: '第4弾　環八', date: '2026-09-02', number: '#469', unext: 'SID0088697/ED00844331' },
			],
		}],
	},
	{
		slug: 'maskman-trip',
		category: 'challenges',
		name: '正体バレたら即脱落 マスクマン旅',
		summary: 'マスクをかぶった芸能人が互いの正体を探る旅。第1〜4弾を掲載。',
		intro: 'マスク姿の参加者が、声やしぐさを手がかりに互いの正体を当てる旅企画です。前回の伏線を次の回で回収することもあるので、第1弾から放送順に見ると追いやすくなります。',
		source: { label: 'TBSのマスクマン旅 第4弾予告', url: 'https://www.youtube.com/watch?v=XBAAycMBHSE' },
		groups: [{
			title: '第1弾から第4弾まで',
			episodes: [
				{ name: '第1弾', date: '2023-09-13', number: '#347', unext: 'SID0159241/ED00596838' },
				{ name: '第2弾', date: '2024-06-26', number: '#383', unext: 'SID0246771/ED00734741' },
				{ name: '第3弾', date: '2025-06-25', number: '#423', unext: 'SID0328066/ED00864474' },
				{ name: '第4弾', date: '2026-10-07', number: '#471', unext: 'SID0088697/ED00853762' },
			],
		}],
	},
	{
		slug: 'electric-chair-game',
		category: 'challenges',
		name: '電気イスゲーム',
		summary: '初回と完結編、初代トーナメント全7試合、その後の対戦回。',
		intro: '初めてなら2024年6月の初回と完結編から。初代トーナメントを追いたい人は、2024年11月の田村淳対小籔千豊から見ると試合順を追えます。',
		source: { label: 'TBSのトーナメント開幕予告', url: 'https://www.youtube.com/watch?v=i884YCvqLzA' },
		groups: [
			{
				title: '初回・完結編',
				episodes: [
					{ name: '初回　岡野陽一 vs 山添寛', date: '2024-06-12', number: '#381', unext: 'SID0246771/ED00734486' },
					{ name: '完結編　小宮浩信 vs みなみかわ、決勝', date: '2024-06-19', number: '#382', unext: 'SID0246771/ED00734740' },
				],
			},
			{
				title: '初代トーナメント',
				episodes: [
					{ name: '1回戦 第1試合　田村淳 vs 小籔千豊', date: '2024-11-06', number: '#398', unext: 'SID0246771/ED00734756' },
					{ name: '1回戦 第2試合　劇団ひとり vs 岡野陽一', date: '2024-11-20', number: '#400', unext: 'SID0246771/ED00734758' },
					{ name: '1回戦 第3試合　千原ジュニア vs 藤本敏史', date: '2025-02-05', number: '#406', unext: 'SID0328066/ED00864457' },
					{ name: '1回戦 第4試合　今田耕司 vs 東野幸治', date: '2025-03-12', number: '#410', unext: 'SID0328066/ED00864461' },
					{ name: '準決勝 第1試合　小籔千豊 vs 岡野陽一', date: '2025-03-19', number: '#411', unext: 'SID0328066/ED00864462' },
					{ name: '準決勝 第2試合　千原ジュニア vs 今田耕司', date: '2025-04-16', number: '#414', unext: 'SID0328066/ED00864465' },
					{ name: '決勝　小籔千豊 vs 千原ジュニア', date: '2025-04-30', number: '#416', unext: 'SID0328066/ED00864467' },
				],
			},
			{
				title: '電気イスゲーム2025と関連回',
				episodes: [
					{ name: '電気イスゲーム2025 開幕戦　劇団ひとり vs 津田篤宏', date: '2025-11-26', number: '#442', unext: 'SID0328066/ED00864732' },
					{ name: 'ワンマッチ　森田哲矢 vs 山添寛', date: '2026-01-07', number: '#444', unext: 'SID0088697/ED00759406' },
				],
			},
		],
	},
	{
		slug: 'monster-house',
		category: 'kurochan',
		name: 'モンスターハウス',
		summary: 'クロちゃんのシェアハウス生活を追う、2018年放送の全7回。',
		intro: 'クロちゃんを含む男女6人の共同生活を追う企画です。2018年10月3日の第1話から、12月26日の最終回まで放送順に見られます。',
		source: archivalRelease,
		groups: [{
			title: '第1話から最終回まで',
			episodes: [
				{ name: '第1話', date: '2018-10-03', number: '#SP', unext: 'SID0249077/ED00737803' },
				{ name: '第2話', date: '2018-10-31', number: '#153', unext: 'SID0249077/ED00737805' },
				{ name: '第3話', date: '2018-11-14', number: '#154', unext: 'SID0249077/ED00737806' },
				{ name: '第4話', date: '2018-12-05', number: '#156', unext: 'SID0249077/ED00737808' },
				{ name: '第5話', date: '2018-12-12', number: '#157', unext: 'SID0249077/ED00737809' },
				{ name: '第6話', date: '2018-12-19', number: '#158', unext: 'SID0249077/ED00737810' },
				{ name: '最終回', date: '2018-12-26', number: '#SP', unext: 'SID0249077/ED00737811' },
			],
		}],
	},
	{
		slug: 'monster-idol',
		category: 'kurochan',
		name: 'モンスターアイドル',
		summary: 'クロちゃんのアイドルプロデュース企画。第5話のあとにFINALがあります。',
		intro: 'クロちゃんがアイドルグループをプロデュースする2019年の企画です。U-NEXTでは第5話と「FINAL」が別の放送回なので、最後は12月25日放送分へ進みます。',
		source: archivalRelease,
		groups: [{
			title: '第1話からFINALまで',
			episodes: [
				{ name: '第1話', date: '2019-11-06', number: '#191', unext: 'SID0249453/ED00738929' },
				{ name: '第2話', date: '2019-11-13', number: '#192', unext: 'SID0249453/ED00738930' },
				{ name: '第3話', date: '2019-11-20', number: '#193', unext: 'SID0249453/ED00738931' },
				{ name: '第4話', date: '2019-12-04', number: '#194', unext: 'SID0249453/ED00738932' },
				{ name: '第5話', date: '2019-12-18', number: '#195', unext: 'SID0249453/ED00738933' },
				{ name: 'FINAL', date: '2019-12-25', number: '#SP', unext: 'SID0249453/ED00738934' },
			],
		}],
	},
	{
		slug: 'monster-love',
		category: 'kurochan',
		name: 'モンスターラブ',
		summary: 'クロちゃんの恋人探しを追う2022年の企画。本編は全6回。',
		intro: 'クロちゃんの恋人探しを追う企画です。第1話はU-NEXTで「クロちゃん3年ぶりの新連載企画スタート！」というタイトルで掲載されています。第2話から沖縄での共同生活が始まります。',
		source: { label: 'モンスターラブ各話の放送日の記録', url: 'https://mantan-web.jp/article/20241219dog00m200036000c.html' },
		groups: [{
			title: '本編 第1話から最終回まで',
			episodes: [
				{ name: '第1話', date: '2022-11-09', number: '#312', unext: 'SID0159240/ED00596801' },
				{ name: '第2話', date: '2022-11-16', number: '#313', unext: 'SID0159240/ED00596802' },
				{ name: '第3話', date: '2022-11-30', number: '#314', unext: 'SID0159240/ED00596803' },
				{ name: '第4話', date: '2022-12-07', number: '#315', unext: 'SID0159240/ED00596804' },
				{ name: '第5話', date: '2022-12-14', number: '#316', unext: 'SID0159240/ED00596805' },
				{ name: '最終回', date: '2022-12-21', number: '#317', unext: 'SID0159240/ED00596806' },
			],
		}],
	},
	{
		slug: 'kurochan-sugoroku',
		category: 'kurochan',
		name: '新春クロちゃんリアル人生すごろく',
		summary: '止まったマスの出来事が現実に起こるドッキリ。前編・中編・後編の3回。',
		intro: 'クロちゃんが日常生活で選んだ数字ですごろくを進め、止まったマスの出来事が実際に起こる長期ドッキリです。2025年1月に3週連続で放送されました。',
		source: { label: 'TBSの新春クロちゃんリアル人生すごろく予告', url: 'https://www.youtube.com/watch?v=y6Q9btGVN10' },
		groups: [{
			title: '前編・中編・後編',
			episodes: [
				{ name: '前編', date: '2025-01-08', number: '#402', unext: 'SID0328066/ED00864453' },
				{ name: '中編', date: '2025-01-15', number: '#403', unext: 'SID0328066/ED00864454' },
				{ name: '後編', date: '2025-01-22', number: '#404', unext: 'SID0328066/ED00864455' },
			],
		}],
	},
	{
		slug: 'hyoroku-kenken',
		category: 'mystery',
		name: 'ひょうろくとケンケンの冬休み',
		summary: 'ひょうろくとケンケンの共同生活を追う長期ドッキリ。前後編。',
		intro: 'ひょうろくがケンケンを預かることになる長期ドッキリです。2025年2月19日の前編から、2月26日の完結編へ進みます。U-NEXTでの完結編の表記は「後編」です。',
		source: { label: 'TBSの完結編予告', url: 'https://www.youtube.com/watch?v=N2K7Pqw6IcE' },
		groups: [{
			title: '前編・後編',
			episodes: [
				{ name: '前編', date: '2025-02-19', number: '#407', unext: 'SID0328066/ED00864458' },
				{ name: '後編（完結編）', date: '2025-02-26', number: '#408', unext: 'SID0328066/ED00864459' },
			],
		}],
	},
	{
		slug: 'mujinto-weight-gain',
		category: 'challenges',
		name: '無人島で太ることも可能説',
		summary: '無人島にある食材で体重を増やす対決。2025年7月の前後編。',
		intro: '無人島にある食材だけで、24時間でどれだけ体重を増やせるか競う企画です。2025年7月9日の対決から、翌週の後編につながります。',
		source: { label: 'TBSの無人島体重増加対決 後編予告', url: 'https://www.youtube.com/watch?v=HIR7_giuN60' },
		groups: [{
			title: '前編・後編',
			episodes: [
				{ name: '前編', date: '2025-07-09', number: '#424', unext: 'SID0328066/ED00864714' },
				{ name: '後編', date: '2025-07-16', number: '#425', unext: 'SID0328066/ED00864715' },
			],
		}],
	},
];

export const detective = {
	slug: 'meitantei-tsuda',
	category: 'mystery',
	name: '名探偵津田',
	summary: '第1弾から第5話前編まで。長袖SPや倉田SPも放送順に掲載。',
} satisfies SeriesCard;

export const seriesIndex = [detective, ...guides];
