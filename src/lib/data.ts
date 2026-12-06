// Loads the static JSON data. Paths are relative so the same build works from a web server
// and from a Tauri bundle.
import type { Catalog, Chapter, ChapterInfo, PlainChapter, Person, Place, HistEvent, Polity, Basemap, SanzhuanEntry, Territory, GuanMarks, JingPassage, ST } from './types';

const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
	let p = cache.get(path);
	if (!p) {
		p = fetch(`./data/${path}`).then((r) => {
			if (!r.ok) throw new Error(`${r.status} ${path}`);
			return r.json();
		});
		cache.set(path, p);
	}
	return p as Promise<T>;
}

export const loadCatalog = () => load<Catalog>('catalog.json');
export const loadChapter = (id: string) => load<Chapter>(`text/${id}.json`);
export const loadPlain = (id: string) => load<PlainChapter>(`text/${id}.json`);
// each reading book has its own people, places, events and states by year
// your own pictures in static/portraits-local/ (never committed) take the place of the woodcuts
type LocalPortraits = Record<string, Record<string, string>>;
let localPortraits: Promise<LocalPortraits> | null = null;
const loadLocalPortraits = () =>
	(localPortraits ??= fetch('./portraits-local/index.json')
		.then((r): Promise<LocalPortraits> => (r.ok ? r.json() : Promise.resolve({})))
		.catch((): LocalPortraits => ({})));
export const loadPeople = (book: string) =>
	Promise.all([load<Person[]>(`${book}/people.json`), loadLocalPortraits()]).then(([people, local]) =>
		people.map((p) => {
			const file = local[book]?.[p.id] ?? local['*']?.[p.id];
			return file ? { ...p, portrait: { image: `portraits-local/${file}`, source: '本机所存' } } : p;
		})
	);
export const loadPlaces = (book: string) => load<Place[]>(`${book}/places.json`);
export const loadEvents = (book: string) => load<HistEvent[]>(`${book}/events.json`);
export const loadPolities = (book: string) => load<Record<string, Polity[]>>(`${book}/polities.json`);
export const loadTerritory = (book: string) => load<Territory>(`${book}/territory.json`).catch(() => null);
export const loadBasemap = (period: string) => load<Basemap>(`basemap-${period}.json`);
export const loadSanzhuan = (chapter: string) => load<{ id: string; entries: SanzhuanEntry[] }>(`sanzhuan/${chapter}.json`);

// ---------------------------------------------------------------- 管錐編
// Its text is never shipped with the app: pipeline/guanzhui.mjs reads it from the reader's own PDF into
// static/data-local/guanzhui/<part>.json. Without it, a 則 shows its title and the 目次's keywords.
type LocalPart = { part: string; chapters: Record<string, Chapter> };
const localParts = new Map<string, Promise<LocalPart | null>>();
const loadLocalPart = (part: string) => {
	let p = localParts.get(part);
	if (!p) {
		p = fetch(`./data-local/guanzhui/${part}.json`)
			.then((r) => (r.ok ? (r.json() as Promise<LocalPart>) : null))
			.catch(() => null);
		localParts.set(part, p);
	}
	return p;
};
/** whether the text of 管錐編 has been imported on this computer */
export const guanzhuiLocal = () => loadLocalPart('yi').then((x) => !!x);

export async function loadGuanzhui(info: ChapterInfo, part: string): Promise<Chapter> {
	const local = await loadLocalPart(part);
	const ch = local?.chapters[info.id];
	if (ch) {
		// the text has one edition: both slots read it
		for (const seg of ch.segs) seg.j ??= seg.d;
		ch.notes.j ??= ch.notes.d;
		return ch;
	}
	const kw: ST[] = info.kw ?? [];
	const msg = {
		s: '此则全文未导入。全文只在本机读取，不随仓库流传：在本机执行npm run guanzhui，指向自己的管锥编第一册PDF即可。',
		t: '此則全文未導入。全文只在本機讀取，不隨倉庫流傳：在本機執行npm run guanzhui，指向自己的管錐編第一冊PDF即可。'
	};
	// the message, with its punctuation as marks after the characters
	const strip = (x: string) => {
		const p: [number, string][] = [];
		let out = '';
		for (const c of x) {
			if ('，。：'.includes(c)) p.push([[...out].length - 1, c]);
			else out += c;
		}
		return { text: out, p };
	};
	const S = strip(msg.s);
	const T = strip(msg.t);
	// the command and "PDF" are set sideways, as Western runs
	const w: [number, number][] = [...T.text.matchAll(/[A-Za-z][A-Za-z ]*[A-Za-z]/g)].map((m) => [m.index!, m[0].length]);
	const st = { s: S.text, t: T.text, p: T.p, w };
	const juan = Number(info.id.split('-')[1]);
	return {
		id: info.id,
		book: 'guanzhui',
		juan,
		title: { s: info.title, t: info.t },
		heading: { d: info.t, j: info.t },
		header: kw,
		segs: [{ id: `${juan}.1.1`, para: 1, d: st, j: st, k: 'missing' }],
		notes: { d: {}, j: {} },
		variants: [],
		mentions: {},
		stats: { missing: true }
	};
}
export const loadGuanMarks = () => load<GuanMarks>('guanzhui/marks.json').catch(() => null);
export const loadJing = (part: string) => load<{ book: ST; base: Record<string, { h: ST; page: string; app?: string }>; passages: Record<string, JingPassage> }>(`guanzhui/jing-${part}.json`).catch(() => null);
