type Episode = {
	name: string;
	date: string;
	number: string;
	unext: string;
};

type Series = {
	slug: string;
	name: string;
	summary: string;
	intro: string;
	groups: { title: string; episodes: Episode[] }[];
	source: { label: string; url: string };
};

export const checkedDate = '2026-12-13';
export const unextFeature = 'https://www.video.unext.jp/po2/suiyobinodowntown';
export const tverSeriesUrl = 'https://tver.jp/series/srf5mcrw4o';
export const seriesPath = (slug: string) => `/site/tv/${slug}/`;

const archivalRelease = {
	label: 'U-NEXTの2018年・2019年放送回 配信発表',
	url: 'https://prtimes.jp/main/html/rd/p/000002518.000031998.html',
};

export const guides: Series[] = [
	{
		slug: 'electric-chair-game',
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
		name: 'モンスターラブ',
		summary: 'クロちゃんの恋人探しを追う2022年の企画。本編は全6回。',
		intro: 'クロちゃんの恋人探しを追う企画です。第1話はU-NEXTで「クロちゃん3年ぶりの新連載企画スタート！」というタイトルで掲載されています。第2話から沖縄での共同生活が始まります。',
		source: { label: 'TVerでの過去の再配信と放送日の記録', url: 'https://mantan-web.jp/article/20241219dog00m200036000c.html' },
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
];

export const detective = {
	slug: 'meitantei-tsuda',
	name: '名探偵津田',
	summary: '第1弾から第5話前編まで。特別編とTVerの配信期限も掲載。',
};

export const seriesIndex = [detective, ...guides];
