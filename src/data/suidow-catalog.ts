import catalog from './suidow-catalog.json';
import { suidowHubPath } from './suidow-series';

export const catalogPath = `${suidowHubPath}episodes/`;
export const catalogSeriesPath = `${suidowHubPath}series/`;
export const seriesAnchor = (slug: string) => `${catalogSeriesPath}#${slug}`;

export const watchUrl = (episode: CatalogEpisode) =>
	`https://video.unext.jp/episode/${episode.collection}/${episode.id}`;

export { catalog };
export type CatalogEpisode = (typeof catalog.episodes)[number];
type CatalogSeries = (typeof catalog.series)[number];

export const episodesById = new Map(catalog.episodes.map((episode) => [episode.id, episode]));
export const seriesByEpisode = new Map<string, CatalogSeries[]>();
for (const series of catalog.series) {
	for (const id of series.episodes) {
		const matches = seriesByEpisode.get(id) ?? [];
		matches.push(series);
		seriesByEpisode.set(id, matches);
	}
}

export const formatCatalogDate = (date: string) => date.replaceAll('-', '/');
