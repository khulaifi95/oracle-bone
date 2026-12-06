// 管錐編: a book of its own on the shelf, and a layer of marks in the chapters it discusses.
// Called by build.mjs once the other books are built, so that the anchors can be found in their text.
//
// What is committed: the 目次 (data/guanzhui/contents.json), the anchors (index.json), and where each
// section's quotation of the classic stands (jingwen.json, written by pipeline/jing.mjs). The text of
// 管錐編 is never committed: it is read on the reader's own computer from their PDF (pipeline/guanzhui.mjs)
// into static/data-local/, and the app loads it from there when it is present.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { toSimplified, toTraditional } from '../script.mjs';

const PART_T = { yi: '周易正義', shi: '毛詩正義', zuo: '左傳正義', shiji: '史記會注考證' };
const PART_S = { yi: '周易正义', shi: '毛诗正义', zuo: '左传正义', shiji: '史记会注考证' };
/** the classic each part reads, as the 版心 and the chapter list name it */
const SHORT = { yi: ['周易', '周易'], shi: ['毛诗', '毛詩'], zuo: ['左传', '左傳'], shiji: ['史记', '史記'] };

const NUM = '〇一二三四五六七八九';
/** 27 → 二七, as the book numbers its 則 */
export const zhDigits = (n) => [...String(n)].map((d) => (d === '0' ? '○' : NUM[Number(d)])).join('');

export const book = {
	id: 'guanzhui',
	kind: 'commentary',
	title: '管锥编',
	t: '管錐編',
	author: { s: '钱锺书', t: '錢鍾書' },
	cluster: { s: '第一册 · 四种二百一十二则', t: '第一冊 · 四種二百一十二則' },
	printed: { s: '管锥编', t: '管錐編' },
	notes: [
		{
			k: 'fn', s: '原注', t: '原注', color: '#5b6b7a', on: true, who: '钱锺书',
			info: {
				s: '原书页下的外文出处注。正文中只留色点，点击在左栏展开。',
				t: '原書頁下的外文出處注。正文中只留色點，點擊在左欄展開。'
			}
		}
	],
	notesLead: {
		s: '《管锥编》原书页下有外文出处注，这里作为“原注”，正文中只留色点。作者后来的四次增订（增订一至四）三联本已排入各则相关处，这里低一格、另起，前标“增订”。',
		t: '《管錐編》原書頁下有外文出處注，這裏作為「原注」，正文中只留色點。作者後來的四次增訂（增訂一至四）三聯本已排入各則相關處，這裏低一格、另起，前標「增訂」。'
	},
	calendar: { start: 1, m1: 0, eras: [], note: { s: '', t: '' } },
	sides: [],
	timeline: { breaks: [[0, 0], [1, 1]], from: 0, to: 0, major: [0, 0], minor: [], marks: [] },
	map: null,
	parallels: { books: [], chapters: [], how: { s: '', t: '' }, sources: { s: '', t: '' } },
	data: {
		s: '目次据三联书店二〇〇七年第二版第一册。全文只在本机读取：用 npm run guanzhui 从自己的 PDF 导入到 static/data-local/，不进仓库。经文据维基文库所录《周易正义》《毛诗正义》《春秋左传正义》《史记三家注》。',
		t: '目次據三聯書店二〇〇七年第二版第一冊。全文只在本機讀取：用 npm run guanzhui 從自己的 PDF 導入到 static/data-local/，不進倉庫。經文據維基文庫所錄《周易正義》《毛詩正義》《春秋左傳正義》《史記三家註》。'
	},
	legend: { person: ['', ''], place: ['', ''] }
};

const edition = {
	id: 'd',
	name: '三联书店本',
	short: '三联本',
	full: '钱锺书《管锥编》第一册，生活·读书·新知三联书店，二〇〇七年第二版（钱锺书集）',
	date: '2007',
	layout: { cols: 10, rows: 28, noteRows: 28, frame: '四周单边', mouth: '白口', fishtail: 1, desc: '依三联本行款，行二十八字；原书横排，此改直排' },
	commentary: ['fn'],
	source: {
		name: '读者自藏 PDF（本机导入）',
		url: '',
		licence: '版权所有，不得传播：全文只在本机，不进仓库',
		basis: '“观者”二〇〇九年据三联本录入校对的 Word 本。录文以‚‛代「」、†‡代《》，并有聲作聱、過作遍、置作臵、違作遏、尋作尉等成批误字，导入时一并改正。'
	}
};

/**
 * @param {object} o
 * @param {string} o.ROOT
 * @param {(rel: string, data: unknown) => Promise<void>} o.write
 * @param {(s: string) => string} o.key  the build's search key (simplified, no punctuation)
 * @param {Record<string, { segs: any[], notes: any }>} o.texts  every chapter built, by id
 */
export async function buildGuanzhui({ ROOT, write, key, texts }) {
	const read = async (rel, fallback) => {
		try {
			return JSON.parse(await readFile(path.join(ROOT, rel), 'utf8'));
		} catch (e) {
			if (fallback !== undefined) return fallback;
			throw e;
		}
	};
	const contents = await read('data/guanzhui/contents.json');
	const index = await read('data/guanzhui/index.json');
	const jingwen = await read('data/guanzhui/jingwen.json', {});
	const problems = [];
	const byN = new Map(contents.entries.map((e) => [e.n, e]));
	const chId = (n) => `guanzhui-${n}`;

	// ---- chapters: one per 則; the text itself comes from data-local (or the app shows the keywords)
	const chapters = contents.entries.map((e) => ({
		id: chId(e.n),
		juan: e.n,
		juanZh: `${SHORT[e.part][1]} ${zhDigits(e.k)}`,
		title: e.title.s,
		t: e.title.t,
		kind: e.part,
		n: zhDigits(e.k),
		court: e.part,
		/** the 目次's keywords: the app shows them, and the chapter's heading, until the text is imported */
		kw: e.kw.map((k) => ({ s: k.s, t: k.t })),
		stats: { page: e.page }
	}));
	// ---- finding a phrase of our text
	const keyed = new Map();
	const keysOf = (ch) => {
		if (keyed.has(ch)) return keyed.get(ch);
		const out = [];
		for (const s of texts[ch]?.segs ?? []) for (const ed of ['d', 'j']) out.push({ seg: s.id, ed, text: s[ed].s, k: key(s[ed].s) });
		keyed.set(ch, out);
		return out;
	};
	/** the segment and character offset (in each edition) where a phrase stands */
	function find(ch, phrase) {
		const want = key(toSimplified(phrase));
		const hits = {};
		for (const u of keysOf(ch)) {
			const at = u.k.indexOf(want);
			if (at < 0 || hits[u.ed]) continue;
			// the offset in the segment's own characters (the key drops punctuation, which the text has none of)
			hits[u.ed] = { seg: u.seg, i: at, len: [...want].length };
		}
		const h = hits.j ?? hits.d;
		if (!h) return null;
		return { seg: h.seg, i: { d: hits.d?.seg === h.seg ? hits.d.i : -1, j: hits.j?.seg === h.seg ? hits.j.i : -1 }, len: h.len };
	}

	// ---- the margin marks
	const marks = { chapters: {}, people: {}, books: {}, headings: {}, entries: {}, elsewhere: [] };
	const add = (obj, k, v) => (obj[k] ??= []).push(v);
	const kwOf = (e, t) => (typeof t.kw === 'number' ? e.kw[t.kw] : t.kw);
	const place = (owner, t, kw, entryInfo) => {
		for (const a of t.at ?? []) {
			if (!texts[a.ch]) {
				problems.push(`${owner}: no chapter ${a.ch}`);
				continue;
			}
			if (a.note) {
				const notes = texts[a.ch].notes;
				const id = Object.keys(notes.j).find((id) => notes.j[id].parts.some((p) => key(p.s).includes(key(a.note)))) ?? Object.keys(notes.d).find((id) => notes.d[id].parts.some((p) => key(p.s).includes(key(a.note))));
				if (!id) problems.push(`${owner}: note “${a.note}” not found in ${a.ch}`);
				else add(marks.chapters, a.ch, { note: id, ...entryInfo, kw });
				continue;
			}
			const from = find(a.ch, a.at);
			const to = a.to ? find(a.ch, a.to) : null;
			if (!from || (a.to && !to)) {
				problems.push(`${owner}: “${!from ? a.at : a.to}” not found in ${a.ch}`);
				continue;
			}
			add(marks.chapters, a.ch, { seg: from.seg, i: from.i, len: from.len, ...(to ? { to: to.seg } : {}), ...entryInfo, kw });
		}
		if (t.person) add(marks.people, t.person, { ...entryInfo, kw });
		if (t.book) add(marks.books, t.book, { ...entryInfo, kw });
		if (t.heading) add(marks.headings, t.heading, { ...entryInfo, kw });
	};
	for (const ent of index.entries) {
		const e = byN.get(ent.n);
		if (!e) {
			problems.push(`index.json: no 則 ${ent.n}`);
			continue;
		}
		const info = { entry: chId(e.n) };
		marks.entries[chId(e.n)] = { title: e.title, part: e.part, k: e.k, people: ent.people ?? [], topics: ent.topics.map((t) => ({ kw: kwOf(e, t), at: t.at?.map((a) => a.ch) ?? [] })) };
		for (const t of ent.topics) {
			const kw = kwOf(e, t);
			if (!kw) problems.push(`index.json: 則 ${ent.n} has no keyword ${t.kw}`);
			place(`則 ${ent.n}`, t, kw, info);
		}
		for (const p of ent.people ?? []) if (!(marks.people[p] ?? []).some((x) => x.entry === info.entry)) add(marks.people, p, { ...info, kw: null });
	}
	for (const ent of index.elsewhere) {
		const info = { entry: null, ref: ent.id, title: ent.title, vol: ent.vol };
		marks.elsewhere.push({ id: ent.id, title: ent.title, vol: ent.vol, topics: ent.topics.map((t) => ({ kw: t.kw, at: t.at?.map((a) => a.ch) ?? [] })) });
		for (const t of ent.topics) place(ent.id, t, t.kw, info);
	}
	// sections that quote a passage of our chapters: a lighter mark, one per passage
	let quoted = 0;
	for (const [lemma, loc] of Object.entries(jingwen.lemmas ?? {})) {
		if (!loc.app) continue;
		const [ch, seg] = loc.app.split('/');
		if (!texts[ch]?.segs.some((s) => s.id === seg)) continue;
		const n = Number(lemma.split('.')[0]);
		const e = byN.get(n);
		if (!e) continue;
		add(marks.chapters, ch, { seg, quote: lemma, entry: chId(n), kw: null });
		quoted++;
	}
	for (const list of Object.values(marks.chapters)) list.sort((a, b) => (a.seg ?? '').localeCompare(b.seg ?? '', undefined, { numeric: true }));
	await write('guanzhui/marks.json', marks);

	if (problems.length) {
		console.error('管錐編 anchors:\n  ' + problems.join('\n  '));
		process.exitCode = 1;
	}
	const anchored = Object.values(marks.chapters).flat().filter((m) => !m.quote).length;
	console.log(`管錐編: ${chapters.length} 則, ${anchored} marks in the chapters, ${quoted} quoted passages, ${problems.length} problems`);

	return {
		...book,
		chapters,
		editions: {
			d: { ...edition, t: toTraditional(edition.name), shortT: '三聯本', fullT: toTraditional(edition.full) },
			j: { ...edition, id: 'j', t: toTraditional(edition.name), shortT: '三聯本', fullT: toTraditional(edition.full) }
		},
		parts: Object.keys(PART_T).map((id) => ({ id, s: PART_S[id], t: PART_T[id], short: SHORT[id] }))
	};
}
