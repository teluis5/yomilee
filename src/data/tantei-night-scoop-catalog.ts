export const catalog = {
	checkedOn: '2026-12-14',
	currentSource: 'https://video.unext.jp/title/SID0052759',
	currentProduct: '探偵！ナイトスクープ(松本人志局長ver)',
	previousSource: 'https://video.unext.jp/title/SID0057350',
	previousProduct: '探偵ナイトスクープ（西田敏行局長ver）',
	officialSite: 'https://www.asahi.co.jp/knight-scoop/',
	youtubeChannel: 'https://www.youtube.com/@Knight_in_night',
	tver: 'https://tver.jp/series/srhpb49vkv',
	abema: 'https://abema.tv/video/title/871-3',
};

export const confirmedEpisodes = [
	{
		number: 149,
		date: '2026/5/15',
		title: 'キ●タマが欲しい６才の娘',
		id: 'ED00808065',
		description: '6歳の娘の素朴な疑問を解決してほしいという依頼。',
		tags: ['子どもの疑問', '家族'],
	},
	{
		number: 150,
		date: '2026/5/22',
		title: 'プロ野球選手でも尿意MAXなら打ち取れる？',
		id: 'ED00808066',
		description: '尿意を我慢しているプロ野球選手を打ち取りたいという検証依頼。',
		tags: ['検証', 'スポーツ'],
	},
	{
		number: 155,
		date: '2026/6/26',
		title: '骨折しても酒をやめない88歳！お酒とひ孫どっちが大事？',
		id: 'ED00808071',
		description: 'お酒好きのおじいちゃんに家族が本音を聞く依頼など。',
		tags: ['家族', 'シニア'],
	},
	{
		number: 163,
		date: '2026/9/4',
		title: '18年間乗り続けた愛車と最後のお別れ',
		id: 'ED00808079',
		description: '長年連れ添った愛車との別れに密着。',
		tags: ['感動', '家族'],
	},
] as const;

export const youtubeClips = [
	{
		title: 'き●たまが欲しい６才の娘',
		videoId: 'RPJeJzVaWUA',
		episode: 149,
		keywords: '娘 子ども 家族 きんたま 2026年5月15日',
	},
	{
		title: '糸井悶絶！プロ野球選手でも尿意MAXなら打ち取れる！？',
		videoId: 'ho70b9PSZ-4',
		episode: 150,
		keywords: '野球 検証 糸井嘉男 尿意 2026年5月22日',
	},
] as const;

export const youtubeClipsUnmatched = [
	{
		title: '幼少期の孤独を救ってくれたおっちゃんを探して！唯一の手がかりは「本物の刀を持っていた」！？',
		videoId: 'Tk4ytJbgK2o',
		published: '2026/12/12',
		keywords: 'おっちゃん 刀 孤独 人探し',
	},
	{
		title: '絶対に抜けないワインのコルク！？',
		videoId: 'ZO-8TIEI8PA',
		published: '2026/12/12',
		keywords: 'ワイン コルク',
	},
	{
		title: '末期がんの娘から大阪に住む母へ...伝書鳩で手紙を届けたい。',
		videoId: '2AqKqzEdpH4',
		published: '2026/11/28',
		keywords: '家族 母 娘 伝書鳩 手紙',
	},
	{
		title: '亡き後に判明した新事実...漫画家だった母は生前どんな作品を描いていたのか？',
		videoId: '5C1Gkdj7zrs',
		published: '2026/11/21',
		keywords: '母 漫画家 作品 家族',
	},
	{
		title: '〖検証〗ハエを飛ばせ続けると疲れて落ちる？',
		videoId: '03iZQumJwQA',
		published: '2026/11/21',
		keywords: '検証 ハエ 実験',
	},
	{
		title: '亡き愛犬になってほしい。',
		videoId: 'hE9rm-7DK4w',
		published: '2026/11/14',
		keywords: '愛犬 ペット 家族',
	},
	{
		title: '105歳パワフルおばあちゃん。波瀾万丈の人生クイズ！',
		videoId: 'CK5cLueCjMQ',
		published: '2026/11/14',
		keywords: '105歳 おばあちゃん クイズ 人生',
	},
	{
		title: 'お父さんから部屋を奪いたい姉妹...勝手に家を改造してみた。',
		videoId: 'diAiuUdHxno',
		published: '2026/08/15',
		keywords: '父 姉妹 子ども部屋 家族 改造',
	},
] as const;

export const getEpisodeUrl = (id: string) => `https://video.unext.jp/episode/SID0052759/${id}`;
