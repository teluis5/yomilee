import { suidowHubPath } from './suidow-series';

type ThemeEpisode = {
	name: string;
	date: string;
	summary: string;
	unext: string;
};

type Theme = {
	slug: string;
	name: string;
	summary: string;
	intro: string;
	series: string[];
	groups: {
		id: string;
		title: string;
		episodes: ThemeEpisode[];
	}[];
	sources: { label: string; url: string }[];
};

export const themePath = (slug: string) => `${suidowHubPath}${slug}/`;

export const themes: Theme[] = [
	{
		slug: 'food',
		name: '大食い・グルメ企画',
		summary: '国道ラーメンマラソン、満腹×ジャンケン、寿司合戦など。',
		intro: 'ラーメンを食べながら走る企画から、寿司皿を積んで競うゲームまで、「食べる」が勝負のカギになる放送回を集めました。続きものは同じ企画の中で放送順に並べています。',
		series: ['kokudo-ramen-marathon', 'mujinto-weight-gain'],
		groups: [
			{
				id: 'manpuku',
				title: '満腹×ジャンケン',
				episodes: [
					{ name: '第1試合', date: '2025-08-13', summary: 'ジャンケンに負けると、自分が出したカードの食べ物を食べる心理戦。', unext: 'SID0328066/ED00864719' },
					{ name: '第2試合 ナダル vs 岡野陽一', date: '2025-10-22', summary: 'ナダルと岡野陽一が、食べる量とジャンケンの手の両方を読み合います。', unext: 'SID0328066/ED00864728' },
				],
			},
			{
				id: 'sushi',
				title: '寿司合戦',
				episodes: [
					{ name: '初回', date: '2025-05-21', summary: '食べた寿司の皿を積むか、相手の皿を崩すか。皿の枚数を競うコンビ対決。', unext: 'SID0328066/ED00864470' },
					{ name: 'チャンピオントーナメント', date: '2026-04-08', summary: '約1年ぶりに復活。前回の出場組に新たな挑戦者を加えてトーナメントを行います。', unext: 'SID0088697/ED00804435' },
				],
			},
			{
				id: 'other-food',
				title: '1回から楽しめる食べ物企画',
				episodes: [
					{ name: '大食王vs東大王「大食いクイズ」', date: '2019-07-31', summary: '大食いチームと東大王が対決。食べるとクイズのヒントが得られます。', unext: 'SID0249453/ED00738922' },
					{ name: 'ラーメンを1日に10回来店して食べていく大食い', date: '2025-04-23', summary: '同じ店でのおかわりと、同じ店に何度も来て食べる行動を比べた検証。', unext: 'SID0328066/ED00864466' },
					{ name: 'マンガの食べ物を再現しながら全巻読破', date: '2026-11-25', summary: '芸人コンビがマンガを選び、作中に出てきた料理を食べながら全巻読破を目指します。', unext: 'SID0088697/ED00866301' },
				],
			},
		],
		sources: [
			{ label: 'TBS「満腹×ジャンケン」予告', url: 'https://www.youtube.com/watch?v=i6CEiyzevqM' },
			{ label: 'TBS「寿司合戦」予告', url: 'https://www.youtube.com/watch?v=cjH6CtXg_s8' },
			{ label: 'TBS「マンガ全巻読破」放送情報', url: 'https://www.tbs.co.jp/tv/20261125_C6CB.html' },
		],
	},
	{
		slug: 'games',
		name: '対決・ゲーム企画',
		summary: '電気イスゲーム、マスクマン旅、タッグ相撲、GPSボール争奪戦など。',
		intro: '電気イスゲームのような心理戦から、タッグ相撲やGPSボール争奪戦まで、独自ルールの対決を集めました。気になる企画から選べます。',
		series: ['electric-chair-game', 'maskman-trip'],
		groups: [
			{
				id: 'tag-sumo',
				title: 'タッグ相撲',
				episodes: [
					{ name: '第1回 最強コンビ決定戦', date: '2022-06-22', summary: '芸人コンビが2対2で取り組む、変則相撲トーナメントの初回。', unext: 'SID0159240/ED00596788' },
					{ name: '第2回 最強コンビ決定戦', date: '2023-05-31', summary: '8組のコンビが第2回大会で対戦。番組内では「ぬるっとクイズ王」も放送。', unext: 'SID0159241/ED00596826' },
					{ name: '最弱コンビ決定戦', date: '2023-11-22', summary: '最弱の組が決まるまで続く、負け残りのトーナメント。', unext: 'SID0159241/ED00596847' },
					{ name: '第3回 最強コンビ決定戦', date: '2024-05-29', summary: '最強コンビを決める第3回。U-NEXTでは「歯無し運動会 ほか」に収録されています。', unext: 'SID0246771/ED00734485' },
				],
			},
			{
				id: 'mind-games',
				title: '心理戦・争奪戦',
				episodes: [
					{ name: 'アイマスクを外させる心理ゲーム', date: '2023-02-22', summary: '外してはいけないと聞かされたメンバーを、言葉で誘導するゲーム。', unext: 'SID0159241/ED00596814' },
					{ name: '100万円争奪金網デスマッチ', date: '2023-09-06', summary: '賞金入りのボールを持って、金網に囲まれたリングから出られるかを競います。', unext: 'SID0159241/ED00596837' },
					{ name: 'ダブル八百長対決 第4弾', date: '2023-10-11', summary: '両者が相手に内緒で負けるよう指示されている勝負。', unext: 'SID0159241/ED00596841' },
					{ name: 'GPSボール争奪戦', date: '2025-09-10', summary: '位置情報を頼りに、各地に散らばった7つのボールを探します。', unext: 'SID0328066/ED00864723' },
				],
			},
		],
		sources: [
			{ label: 'TBS「第3回タッグ相撲」予告', url: 'https://www.youtube.com/watch?v=wc-2HJHn4o4' },
			{ label: 'TBS「アイマスクの心理ゲーム」予告', url: 'https://www.youtube.com/watch?v=18RKuhiKsIo' },
			{ label: 'TBS「GPSボール争奪戦」予告', url: 'https://www.youtube.com/watch?v=8lH01uMR_34' },
		],
	},
];
