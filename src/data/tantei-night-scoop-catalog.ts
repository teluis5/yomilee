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
		title: 'お父さんから部屋を奪いたい姉妹...勝手に家を改造してみた。',
		videoId: 'diAiuUdHxno',
		keywords: '父 姉妹 子ども部屋 家族 改造',
	},
] as const;

export const getEpisodeUrl = (id: string) => `https://video.unext.jp/episode/SID0052759/${id}`;
