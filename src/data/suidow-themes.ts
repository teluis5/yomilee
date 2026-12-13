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
	{
		slug: 'pranks',
		name: 'ドッキリ企画',
		summary: '1週間予告ドッキリ、「人がいる」シリーズ、冠番組パターンドッキリなど。',
		intro: '「1週間予告ドッキリ」は、その年に最もドッキリを仕掛けられた芸能人に、予告したうえで7つの仕掛けを試す恒例企画です。ランキングの対象年と実際の放送日を分けて掲載し、「人がいる」などのドッキリも企画ごとにまとめました。',
		series: ['meitantei-tsuda'],
		groups: [
			{
				id: 'announced-pranks',
				title: '1週間予告ドッキリ',
				episodes: [
					{ name: '2018年のダマされ王', date: '2019-02-20', summary: 'パンサー尾形が1週間の予告ドッキリに挑みます。同じ回では「悲鳴−1グランプリ」も放送。', unext: 'SID0249453/ED00738239' },
					{ name: '2019年のダマされ王', date: '2020-01-29', summary: '2019年のランキングを発表。遅刻しそうなとき、電話だけで約束の相手を引き留められるか試す検証も収録されています。', unext: 'SID0159238/ED00677491' },
					{ name: '2020年のダマされ王', date: '2021-02-03', summary: 'コロコロチキチキペッパーズのナダルに1週間の予告ドッキリ。豆柴の大群とクロちゃんの企画も同じ回で見られます。', unext: 'SID0159239/ED00637922' },
					{ name: '2021年のダマされ王', date: '2022-02-09', summary: '2021年のランキングと1週間の予告ドッキリ。「雪山風船太郎レース」と同じ放送回です。', unext: 'SID0159240/ED00596771' },
					{ name: '2022年のダマされ王', date: '2023-02-08', summary: 'ザ・マミィの酒井貴士が、日常の違和感から仕掛けを見抜けるかに注目。', unext: 'SID0159241/ED00596812' },
					{ name: '2023年のダマされ王', date: '2024-02-07', summary: 'みなみかわに予告ドッキリを実施。「足つぼ最強トーナメント」も収録。', unext: 'SID0246771/ED00734470' },
					{ name: '2024年のダマされ王', date: '2025-01-29', summary: 'きしたかの高野が挑戦。同じ回で、説教が途中から怪談に変わっても気づかれないかを試します。', unext: 'SID0328066/ED00864456' },
					{ name: '2025年のダマされ王', date: '2026-02-11', summary: 'きしたかの高野が再びターゲットに。街の人の学生時代の部活を予想する「部活カジノ」も放送。', unext: 'SID0088697/ED00777505' },
				],
			},
			{
				id: 'hidden-person',
				title: '「人がいる」ドッキリ',
				episodes: [
					{ name: '自宅に知らない人が何人も隠れていたら？', date: '2019-02-27', summary: '芸人が帰宅してから、自宅のあちこちに隠れた仕掛け人にいつ気づくかを見ます。', unext: 'SID0249453/ED00738240' },
					{ name: '車のサードシートにも人がいる', date: '2021-08-18', summary: '後部座席で驚かす役を頼まれた芸人に、さらに後ろの3列目に人を隠す逆ドッキリ。', unext: 'SID0159239/ED00638705' },
					{ name: '「部屋に人がいる」の直後に、もう1人現れたら？', date: '2022-10-26', summary: '知らない人に驚いた直後、「大丈夫ですか？」と声をかけてきた別の人物を頼るか試します。', unext: 'SID0159240/ED00596799' },
					{ name: '仕掛け人を終えて帰宅したら、自宅にも人がいる', date: '2023-10-25', summary: '他人を驚かす役を終えた芸人が、今度は自分の家で同じドッキリを受けます。', unext: 'SID0159241/ED00596843' },
				],
			},
			{
				id: 'other-pranks',
				title: '1回から楽しめるドッキリ',
				episodes: [
					{ name: '冠番組パターンドッキリ', date: '2023-04-26', summary: '旅番組のMCだと思って受けた仕事が、実は足袋の紹介番組。勘違いを誘うオファーを6パターン試します。', unext: 'SID0159241/ED00596821' },
					{ name: '一卵性の三つ子ドッキリ', date: '2024-07-31', summary: 'そっくりな3人が仕掛け人に。アクリル板で船を作る津軽海峡の検証も同じ回に収録されています。', unext: 'SID0246771/ED00734745' },
				],
			},
		],
		sources: [
			{ label: '予告ドッキリの放送記録', url: 'https://setsu.jp/category/wd/announcementprank/' },
			{ label: '「人がいる」ドッキリの放送記録', url: 'https://setsu.jp/s1382/' },
			{ label: 'TBS「三つ子ドッキリ」予告', url: 'https://www.youtube.com/watch?v=hN8j3fUJD3k' },
		],
	},
	{
		slug: 'experiments',
		name: '説検証企画',
		summary: 'みんなの説SP、パネラーの説検証SP、新元号を当てる生活など。',
		intro: '一度にいくつも見られる「みんなの説SP」や「パネラーの説検証SP」と、一つの仮説をじっくり試す回を集めました。企画ごとに放送日とU-NEXTへの直リンクを掲載しています。',
		series: ['mujinto-weight-gain'],
		groups: [
			{
				id: 'viewers-theories',
				title: 'みんなの説SP',
				episodes: [
					{ name: '一人暮らしでもトイレでノックされたら返事をする？', date: '2021-03-31', summary: '身近な反応を試す説から、築年数が最も長い賃貸物件を探す説まで取り上げます。', unext: 'SID0159239/ED00596757' },
					{ name: '「2〜3個買ってきて」と言われたら何個買う？', date: '2025-04-09', summary: '頼まれた個数の受け取り方や、四角く切ったイカがナタデココに似ているかを検証。', unext: 'SID0328066/ED00864464' },
					{ name: '手ぶらで歩いているおばあちゃんは見つかる？', date: '2026-05-27', summary: '持ち物にまつわる説のほか、テレビ局で出会う人を服装と見た目だけでひょうろくだと思うかも試します。', unext: 'SID0088697/ED00821183' },
					{ name: 'カラオケで「Jupiter」の歌い出しを高くすると？', date: '2026-10-28', summary: '平原綾香の「Jupiter」を題材にした説など、短い検証を続けて楽しめる回。', unext: 'SID0088697/ED00858873' },
				],
			},
			{
				id: 'panelist-theories',
				title: 'パネラーの説検証SP',
				episodes: [
					{ name: '初回', date: '2019-01-09', summary: '収録のオープニングでパネラーたちが話してきた説をまとめて紹介。今田耕司や指原莉乃のダウンタウンにまつわる説も登場します。', unext: 'SID0249453/ED00738235' },
					{ name: '第2弾', date: '2020-03-04', summary: '前回から約1年分のオープニングトークを振り返り、パネラーが唱えた説を検証します。', unext: 'SID0159238/ED00677495' },
					{ name: '第4弾', date: '2024-02-28', summary: '約2年半ぶりの特番。収録してきたオープニングトークから、いくつかの説を選んで実際に試します。', unext: 'SID0246771/ED00734473' },
				],
			},
			{
				id: 'standalone-experiments',
				title: '一つの説をじっくり検証',
				episodes: [
					{ name: '新元号を当てるまで脱出できない生活', date: '2019-05-08', summary: '外からの情報がない状態で、ななまがりの2人が新元号を予想し続けます。', unext: 'SID0249453/ED00738247' },
					{ name: 'マンボNo.5、あらゆるシーンに有効説', date: '2024-03-27', summary: '「マンボNo.5」を映像に重ねると、緊迫した場面の印象まで変わるのかを試します。', unext: 'SID0246771/ED00734477' },
					{ name: '拾ったレシートで白装束を作ってお遍路できる？', date: '2026-09-09', summary: '四国を目指して歩きながらレシートを集め、白装束を作るまでを追うロケ企画。', unext: 'SID0088697/ED00846330' },
					{ name: '大人が本気を出せば、ちょうちょをどこまでも追える？', date: '2026-10-14', summary: '芸人たちが自分たちで羽化させた1匹の蝶を、どこまで追い続けられるかに挑みます。', unext: 'SID0088697/ED00855496' },
				],
			},
		],
		sources: [
			{ label: 'TBS「みんなの説SP」予告', url: 'https://www.youtube.com/watch?v=J5p523XR6KQ' },
			{ label: 'TBS「パネラーの説検証SP」予告', url: 'https://www.youtube.com/watch?v=PieOWJ8hkJ4' },
			{ label: '新元号を当てるまで脱出できない生活の放送記録', url: 'https://setsu.jp/s1609/' },
			{ label: 'TBS「ちょうちょの追跡」予告', url: 'https://www.youtube.com/watch?v=x3PfwD5dslM' },
		],
	},
];
