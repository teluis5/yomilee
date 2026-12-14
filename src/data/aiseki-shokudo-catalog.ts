export const catalog = {
	checkedOn: '2026-12-14',
	source: 'https://video.unext.jp/title/SID0050835',
	abcArchive: 'https://www.asahi.co.jp/aisekishokudou/backnumber/',
	youtubeSource: 'https://www.youtube.com/playlist?list=UUwNy0xYVR3mlfFTUBoZchrg',
	collection: 'SID0050835',
	count: 416,
	// U-NEXT episode IDs captured from its seven public catalog pages on checkedOn.
	idRanges: [
		[319400, 1], [823426, 2], [319401, 24], [823428, 1], [319425, 4], [823429, 12],
		[342808, 1], [823441, 1], [342862, 2], [342813, 39], [319429, 2], [342852, 1],
		[319431, 1], [823442, 1], [319432, 1], [823443, 1], [342853, 2], [319433, 3],
		[342855, 1], [319436, 1], [342856, 5], [319437, 1], [342861, 1], [319438, 2],
		[290968, 9], [299566, 1], [299568, 5], [317234, 2], [306099, 4], [319440, 1],
		[306103, 5], [317345, 8], [323190, 5], [342662, 1], [323195, 8], [333599, 6],
		[342663, 27], [342691, 1], [385447, 1], [342692, 23], [391222, 1], [392166, 14],
		[392181, 37], [488737, 1], [489542, 2], [489545, 1], [494499, 4], [500359, 3],
		[502027, 8], [509243, 32], [592610, 1], [598185, 52], [744395, 43],
	] as const,
};

const ids = catalog.idRanges.flatMap(([start, length]) =>
	Array.from({ length }, (_, offset) => `ED${String(start + offset).padStart(8, '0')}`),
);

export const allEpisodes = ids.map((id, index) => ({
	number: index + 1,
	id,
	url: `https://video.unext.jp/episode/${catalog.collection}/${id}`,
}));

export const episodeByNumber = new Map(allEpisodes.map((episode) => [episode.number, episode]));

// A short, manually indexed set of official YouTube clips with a confirmed U-NEXT full-episode match.
// YouTube publishes highlights; these links are not full-length episodes.
export const youtubeClips = [
	{
		title: '時代と寝た男相席｜ホリ＆広燈',
		videoId: 'auYG9y8KUkk',
		episode: 310,
		broadcastDate: '2024/9/3',
		programUrl: 'https://www.asahi.co.jp/aisekishokudou/backnumber/240903.html',
		keywords: '時代と寝た男 ホリ 広燈 ものまね',
	},
	{
		title: '世界遺産登録を目指す街でパワフルな旅人が相席',
		videoId: 'HEmT1uPtBPI',
		episode: 391,
		broadcastDate: '2026/5/5',
		programUrl: 'https://www.asahi.co.jp/aisekishokudou/backnumber/260505.html',
		keywords: '明日香村 島田珠代 藤井隆 世界遺産',
	},
	{
		title: 'M!LK塩﨑太智の相席旅',
		videoId: 'CzbUocyvhAs',
		episode: 387,
		broadcastDate: '2026/4/7',
		programUrl: 'https://www.asahi.co.jp/aisekishokudou/backnumber/260407.html',
		keywords: 'M!LK 塩﨑太智 京都 宇治',
	},
	{
		title: '竹中知華の相席旅',
		videoId: 'qZMm7TE_cMU',
		episode: 400,
		broadcastDate: '2026/7/14',
		programUrl: 'https://www.asahi.co.jp/aisekishokudou/backnumber/260714.html',
		keywords: '竹中知華 沖縄 読谷村',
	},
	{
		title: 'ホンジャマカ石塚英彦「こってり＆さっぱりグルメ相席」',
		videoId: 'Jt4f4aAjp_w',
		episode: 414,
		broadcastDate: '2026/10/20',
		programUrl: 'https://www.asahi.co.jp/aisekishokudou/backnumber/261020.html',
		keywords: 'ホンジャマカ 石塚英彦 牧野ステテコ グルメ',
	},

	{
		title: '【相席食堂】ロケ頂上決戦！漫才協会-1グランプリ ギター漫談師 結城たかし',
		videoId: 'JV20G5E8JDA',
		episode: null,
		broadcastDate: '2026/12/8',
		programUrl: 'https://www.asahi.co.jp/aisekishokudou/backnumber/261208.html',
		keywords: '漫才協会-1グランプリ 後半戦 結城たかし',
	},
	{
		title: '【相席食堂】ロケ頂上決戦！漫才協会-1グランプリ コンビ歴61年の漫才師 おぼん・こぼん',
		videoId: 'sT1ITAyOGRc',
		episode: null,
		broadcastDate: '2026/12/8',
		programUrl: 'https://www.asahi.co.jp/aisekishokudou/backnumber/261208.html',
		keywords: '漫才協会-1グランプリ 後半戦 おぼん こぼん',
	},
] as const;

export const featuredEpisodes = [
	{ number: 310, title: '時代と寝た男相席｜ホリ・広燈', tags: ['ものまね', '人気企画'] },
	{ number: 363, title: '次世代グルメスター相席', tags: ['グルメ', '大食い'] },
	{ number: 365, title: 'ぽっちゃりメガネ-1グランプリ 前半戦', tags: ['グルメ', '対決・ランキング'] },
	{ number: 366, title: 'ぽっちゃりメガネ-1グランプリ 後半戦', tags: ['グルメ', '対決・ランキング'] },
	{ number: 369, title: '自然体相席・千鳥の野球チームを作ろう', tags: ['シリーズ企画', 'スポーツ'] },
	{ number: 370, title: 'が～まるちょばのパントマイム相席', tags: ['旅人・出演者'] },
	{ number: 371, title: '強面（こわもて）相席', tags: ['テーマ相席'] },
	{ number: 372, title: 'マニア-1グランプリ 前半戦', tags: ['対決・ランキング', 'マニア'] },
	{ number: 373, title: 'マニア-1グランプリ 後半戦', tags: ['対決・ランキング', 'マニア'] },
	{ number: 375, title: '世界の格闘技相席・第1弾', tags: ['シリーズ企画', '格闘技'] },
	{ number: 376, title: 'RIP SLYME相席 前編', tags: ['旅人・出演者', '音楽'] },
	{ number: 377, title: 'RIP SLYME相席 完結編', tags: ['旅人・出演者', '音楽'] },
	{ number: 378, title: '街ブラ-1グランプリ2026 開幕', tags: ['対決・ランキング', 'ロケ企画'] },
	{ number: 379, title: '街ブラ-1グランプリ2026 中盤戦', tags: ['対決・ランキング', 'ロケ企画'] },
	{ number: 380, title: '街ブラ-1グランプリ2026 王者決定', tags: ['対決・ランキング', 'ロケ企画'] },
	{ number: 381, title: 'たくろう凱旋相席・世界の格闘技相席', tags: ['シリーズ企画', '格闘技'] },
	{ number: 385, title: '大悟が選ぶおかわり賞ランキング', tags: ['ランキング', '名場面'] },
	{ number: 387, title: 'いま話題の人相席｜M!LK塩﨑太智ほか', tags: ['旅人・出演者'] },
	{ number: 391, title: '島田珠代・藤井隆の明日香村相席', tags: ['旅人・出演者', '奈良'] },
	{ number: 392, title: 'おめでとう相席・世界の格闘技相席', tags: ['シリーズ企画', '格闘技'] },
	{ number: 393, title: 'イクメンパパ相席｜JOY・ユージ', tags: ['テーマ相席', '対決'] },
	{ number: 394, title: '猫相席', tags: ['テーマ相席', '動物'] },
	{ number: 395, title: '仲良し双子相席', tags: ['テーマ相席', '旅人・出演者'] },
	{ number: 396, title: '強烈旅人おかわり相席', tags: ['おかわり', '旅人・出演者'] },
	{ number: 397, title: 'THE & 開幕', tags: ['対決・ランキング', 'ロケ企画'] },
	{ number: 398, title: 'THE & 後半戦', tags: ['対決・ランキング', 'ロケ企画'] },
	{ number: 399, title: '西川忠志の弾丸日帰り韓国相席', tags: ['海外', '旅人・出演者'] },
	{ number: 400, title: '元NHK相席｜登坂淳一・竹中知華', tags: ['テーマ相席', '旅人・出演者'] },
	{ number: 401, title: 'syudou・アフロの相席', tags: ['音楽', '旅人・出演者'] },
	{ number: 402, title: '山下健二郎・世界の格闘技相席', tags: ['シリーズ企画', '格闘技'] },
	{ number: 403, title: 'THE SECOND優勝おめでとう相席｜トット', tags: ['おめでとう相席', '旅人・出演者'] },
	{ number: 404, title: '大悟が選ぶおかわり賞ランキング 2024年下半期', tags: ['ランキング', '名場面'] },
	{ number: 405, title: 'ネクストブレイク相席', tags: ['旅人・出演者'] },
	{ number: 406, title: 'ロケスター発掘！青田買いスペシャル2026 前半戦', tags: ['対決・ランキング', 'ロケ企画'] },
	{ number: 407, title: 'ロケスター発掘！青田買いスペシャル2026 後半戦', tags: ['対決・ランキング', 'ロケ企画'] },
	{ number: 408, title: '港町相席｜カレー特集', tags: ['グルメ', 'テーマ相席'] },
	{ number: 409, title: '女子旅相席', tags: ['テーマ相席', '旅人・出演者'] },
	{ number: 410, title: 'とんがり相席', tags: ['テーマ相席', '旅人・出演者'] },
	{ number: 411, title: 'ゴゴスマ相席', tags: ['テーマ相席', '旅人・出演者'] },
	{ number: 412, title: '大巨人相席', tags: ['テーマ相席', '旅人・出演者'] },
	{ number: 413, title: 'スーパーアスリート相席', tags: ['テーマ相席', 'スポーツ'] },
	{ number: 414, title: 'こってり＆さっぱり相席｜石塚英彦・牧野ステテコ', tags: ['グルメ', '旅人・出演者'] },
	{ number: 415, title: '極み人相席｜COWCOW多田・パンクブーブー佐藤', tags: ['旅人・出演者'] },
	{ number: 416, title: 'ダブリューインパクト 前半戦', tags: ['対決・ランキング', 'ロケ企画'] },
] as const;

export const formatDate = (date: string) => date.replaceAll('-', '/');
