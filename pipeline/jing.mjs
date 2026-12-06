// 勾連經文: finds, for each section of 管錐編, the passage of the classic it opens by quoting, and
// writes that passage (with its 注 and 疏) for the 經文 tab.
//
//   npm run jing            fetch what is missing, then match
//
// Reads data/guanzhui/lemmas.json (the classic's words each section quotes, written by
// pipeline/guanzhui.mjs) and the Wikisource texts of 周易正義, 毛詩正義, 春秋左傳正義 and 史記三家註
// (cached in sources/cache/jing/, not committed). Writes
//   data/guanzhui/jingwen.json            where each quotation stands (committed; build.mjs reads it)
//   static/data/guanzhui/jing-<part>.json the passages themselves (public domain; committed)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normChar, toSimplified } from './script.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, 'sources/cache/jing');
const UA = 'OracleBoneReader/0.1 (personal non-commercial reader)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** the Wikisource pages each part reads */
const SOURCES = {
	yi: { book: '周易正義', list: true },
	shi: { book: '毛詩正義', list: true },
	zuo: { book: '春秋左傳正義', list: true },
	shiji: { book: '史記三家註', pages: Array.from({ length: 130 }, (_, i) => `史記三家註/卷${String(i + 1).padStart(3, '0')}`) }
};
const NAMES = { yi: ['周易正义', '周易正義'], shi: ['毛诗正义', '毛詩正義'], zuo: ['春秋左传正义', '春秋左傳正義'], shiji: ['史记三家注', '史記三家註'] };

async function get(url) {
	for (let k = 0; k < 6; k++) {
		const r = await fetch(url, { headers: { 'User-Agent': UA } });
		if (r.ok) return r.text();
		if (r.status === 404) return null;
		await sleep(15000 * (k + 1));
	}
	throw new Error(`failed: ${url}`);
}
async function pagesOf(part) {
	const src = SOURCES[part];
	if (src.pages) return src.pages;
	const out = [];
	let cont = '';
	for (;;) {
		const j = JSON.parse(await get(`https://zh.wikisource.org/w/api.php?action=query&list=allpages&aplimit=500&format=json&apprefix=${encodeURIComponent(src.book + '/')}${cont ? `&apcontinue=${encodeURIComponent(cont)}` : ''}`));
		out.push(...j.query.allpages.map((p) => p.title));
		cont = j.continue?.apcontinue;
		if (!cont) break;
		await sleep(3000);
	}
	return out;
}
const fileOf = (title) => path.join(CACHE, `${title.replace(/\//g, '__')}.wiki`);
async function fetchMissing(parts) {
	fs.mkdirSync(CACHE, { recursive: true });
	for (const part of parts) {
		// a part already in the cache is not listed again
		const have = fs.readdirSync(CACHE).filter((f) => f.startsWith(SOURCES[part].book + '__'));
		const titles = SOURCES[part].pages ?? (have.length ? have.map((f) => f.replace(/__/g, '/').replace(/\.wiki$/, '')) : await pagesOf(part));
		for (const t of titles) {
			if (fs.existsSync(fileOf(t))) continue;
			const text = await get(`https://zh.wikisource.org/w/index.php?action=raw&title=${encodeURIComponent(t)}`);
			if (text) fs.writeFileSync(fileOf(t), text);
			console.log('fetched', t);
			await sleep(3000);
		}
	}
}

// ------------------------------------------------------------------ wikitext → paragraphs

const NOTE_T = new Set(['*', '~', 'annotate']);
const DROP_T = new Set(['header', 'Header', 'gap', 'PD-old', 'Textquality', 'textquality']);

/** split a template's inside at top-level pipes */
function args(inner) {
	const out = [];
	let depth = 0;
	let cur = '';
	for (let i = 0; i < inner.length; i++) {
		const two = inner.slice(i, i + 2);
		if (two === '{{' || two === '[[') {
			depth++;
			cur += two;
			i++;
		} else if ((two === '}}' || two === ']]') && depth > 0) {
			depth--;
			cur += two;
			i++;
		} else if (inner[i] === '|' && depth === 0) {
			out.push(cur);
			cur = '';
		} else cur += inner[i];
	}
	out.push(cur);
	return out;
}

/** wikitext → runs of [kind, text]: 'j' the classic and its 傳, 'z' 注, 音義 and 疏 */
function runs(src, kind = 'j') {
	const out = [];
	const push = (k, t) => {
		if (!t) return;
		const last = out.at(-1);
		if (last && last[0] === k) last[1] += t;
		else out.push([k, t]);
	};
	let i = 0;
	while (i < src.length) {
		if (src.startsWith('{{', i) || src.startsWith('[[', i) || src.startsWith('-{', i)) {
			const open = src.slice(i, i + 2);
			const close = open === '{{' ? '}}' : open === '[[' ? ']]' : '}-';
			let depth = 0;
			let j = i;
			for (; j < src.length; j++) {
				if (src.startsWith('{{', j) || src.startsWith('[[', j) || src.startsWith('-{', j)) {
					depth++;
					j++;
				} else if (src.startsWith('}}', j) || src.startsWith(']]', j) || src.startsWith('}-', j)) {
					depth--;
					j++;
					if (depth === 0) break;
				}
			}
			const inner = src.slice(i + 2, j - 1);
			i = j + 1;
			if (open === '-{') {
				push(kind, inner.replace(/^[A-Za-z]+\|/, ''));
				continue;
			}
			const a = args(inner);
			if (open === '[[') {
				if (/^(File|Image|文件|Category|分類):/i.test(a[0])) continue;
				for (const r of runs(a.at(-1), kind)) push(...r);
				continue;
			}
			const name = a[0].trim();
			if (DROP_T.has(name) || name.startsWith('#')) continue;
			if (name === 'CBox') {
				push('z', `〔${a[1]}〕`);
				continue;
			}
			const body = a.length > 1 ? a.at(-1) : '';
			for (const r of runs(body, NOTE_T.has(name) ? 'z' : kind)) push(...r);
			continue;
		}
		const next = [src.indexOf('{{', i), src.indexOf('[[', i), src.indexOf('-{', i)].filter((x) => x >= 0);
		const end = next.length ? Math.min(...next) : src.length;
		push(kind, src.slice(i, end));
		i = end;
	}
	return out;
}

/** a page as headings and paragraphs; each paragraph is runs of [kind, text] */
function parsePage(wiki) {
	const paras = [];
	let heading = '';
	for (const line of wiki.replace(/<[^>]+>/g, '').split('\n')) {
		const h = line.match(/^=+\s*(.+?)\s*=+\s*$/);
		if (h) {
			heading = runs(h[1]).map((r) => r[1]).join('').trim();
			continue;
		}
		if (!line.trim() || line.startsWith('{{header') || line.startsWith('{{Header')) continue;
		let rs = [];
		// （…） inside the classic's text is a note (毛詩: 傳, 箋 and 音義 in parentheses)
		for (const [k, t0] of runs(line)) {
			const t = t0.replace(/[\s　]+/g, '');
			if (k !== 'j') rs.push([k, t]);
			else for (const piece of t.split(/(（[^（）]*）)/)) if (piece) rs.push([piece.startsWith('（') ? 'z' : 'j', piece]);
		}
		rs = rs.filter(([, t]) => t).reduce((a, r) => (a.length && a.at(-1)[0] === r[0] ? (a.at(-1)[1] += r[1]) : a.push([...r]), a), []);
		// 【疏】 and [疏] paragraphs are commentary throughout
		if (rs[0] && /^[【\[]疏[】\]]/.test(rs[0][1])) rs = rs.map(([, t]) => ['z', t]);
		if (rs.length) paras.push({ h: heading, runs: rs });
	}
	return paras;
}

// ------------------------------------------------------------------ matching

const PUNCT = /[，。、；：？！「」『』《》〈〉（）〔〕【】\[\]○·…—\s\d]/;
const key = (s) => [...s].filter((c) => !PUNCT.test(c)).map(normChar).join('');

function loadPart(part) {
	const book = SOURCES[part].book;
	const files = fs.readdirSync(CACHE).filter((f) => f.startsWith(book + '__')).sort((a, b) => a.localeCompare(b, 'zh'));
	return files.map((f) => {
		const id = f.replace(/\.wiki$/, '').split('__')[1];
		const paras = parsePage(fs.readFileSync(path.join(CACHE, f), 'utf8'));
		// the keyed text of the page, and for each key character where it stands
		// two keys: the classic's own words alone (so that a quotation is found across the notes set
		// into it), and everything (錢 quotes 注 and 疏 as often)
		const keyed = (only) => {
			let k = '';
			const at = [];
			paras.forEach((p, pi) => {
				let off = 0;
				for (const [kind, t] of p.runs)
					for (const c of t) {
						if (!PUNCT.test(c) && (!only || kind === only)) {
							k += normChar(c);
							at.push([pi, off]);
						}
						off++;
					}
			});
			return { k, at };
		};
		return { id, paras, all: keyed(null), jing: keyed('j') };
	});
}

/** the pieces of a quotation worth looking for: 管錐編 elides with …… and joins with ； */
function pieces(lemma) {
	return lemma
		.split(/……|…|；|。/)
		.map(key)
		.filter((x) => x.length >= 3)
		.sort((a, b) => b.length - a.length);
}

function locate(pages, lemma, prefer) {
	const ps = pieces(lemma);
	const order = prefer ? [...pages.filter((p) => prefer(p)), ...pages.filter((p) => !prefer(p))] : pages;
	for (const piece of ps.slice(0, 3)) {
		// the longest stretch first, cut to 14 characters (the classic's text and 錢's quotation differ in small words)
		for (const len of [Math.min(14, piece.length), Math.min(8, piece.length), Math.min(5, piece.length)]) {
			for (let s = 0; s + len <= piece.length; s += Math.max(1, Math.floor(len / 2))) {
				const want = piece.slice(s, s + len);
				for (const which of ['jing', 'all'])
					for (const pg of order) {
						const K = pg[which];
						const i = K.k.indexOf(want);
						if (i >= 0) {
							const a = Math.max(0, i - s);
							return { pg, K, i: a, len: Math.min(piece.length, K.k.length - a), piece };
						}
					}
			}
			if (len <= 5) break;
		}
	}
	return null;
}

/** what a 則 title tells about which page it reads */
function preferFor(part, title) {
	const t = title.replace(/（[一二三四五六七八九十]+）$/, '');
	if (part === 'yi') return (pg) => pg.id.replace(/^\d+/, '') === t || (t.startsWith('繫辭') && /^0[78]\./.test(pg.id)) || (t.startsWith('説卦') && /^09/.test(pg.id));
	if (part === 'shi') return (pg) => pg.paras.some((p) => p.h.includes(t));
	if (part === 'zuo') return (pg) => pg.paras.some((p) => p.h.includes(t));
	if (part === 'shiji') return (pg) => (pg.paras[0]?.h ?? '').startsWith(t);
	return null;
}

/** an excerpt of the page around a hit: the paragraph, and the classic's own words before it when the hit is in a 疏 */
function excerpt(pg, K, hitAt, hitEnd) {
	const [pi, off] = K.at[hitAt];
	const [pe, offE] = K.at[Math.min(hitEnd, K.at.length - 1)];
	const out = [];
	const from = Math.max(0, pg.paras[pi].runs.every(([k]) => k === 'z') ? pi - 1 : pi);
	for (let k = from; k <= Math.max(pi, pe) && k <= from + 3; k++) out.push({ i: k, runs: pg.paras[k].runs });
	// trim very long paragraphs to a window around the hit
	const MAX = 420;
	const trimmed = out.map((p) => {
		const text = p.runs.map((r) => r[1]).join('');
		let a = 0;
		let b = text.length;
		if (text.length > MAX) {
			const centre = p.i === pi ? off : p.i === pe ? offE : 0;
			a = Math.max(0, centre - 120);
			b = Math.min(text.length, a + MAX);
		}
		const rs = [];
		let pos = 0;
		for (const [k, t] of p.runs) {
			const s = Math.max(a, pos);
			const e = Math.min(b, pos + t.length);
			if (e > s) rs.push([k, t.slice(s - pos, e - pos)]);
			pos += t.length;
		}
		return { i: p.i, a, runs: rs, cutA: a > 0, cutB: b < text.length };
	});
	const hit = { p: pi, start: off, endP: pe, end: offE + 1 };
	return { paras: trimmed, hit, h: pg.paras[pi].h };
}

// ------------------------------------------------------------------ main

async function main() {
	const contents = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/guanzhui/contents.json'), 'utf8'));
	const lemmas = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/guanzhui/lemmas.json'), 'utf8'));
	if (!process.argv.includes('--offline')) await fetchMissing(Object.keys(SOURCES));
	const appText = (id) => {
		const f = path.join(ROOT, 'static/data/text', `${id}.json`);
		return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
	};
	const out = { lemmas: {}, base: {} };
	const passages = {};
	let found = 0;
	let linked = 0;
	const missed = [];
	for (const part of Object.keys(SOURCES)) {
		const pages = loadPart(part);
		passages[part] = {};
		for (const e of contents.entries.filter((x) => x.part === part)) {
			const chId = `guanzhui-${e.n}`;
			const prefer = preferFor(part, e.title.t);
			const first = pages.find((pg) => prefer?.(pg));
			for (const lm of lemmas[chId] ?? []) {
				const hit = locate(pages, lm.t, prefer);
				if (!hit) {
					missed.push(`${chId} ${lm.t.slice(0, 20)}`);
					continue;
				}
				found++;
				const ex = excerpt(hit.pg, hit.K, hit.i, hit.i + hit.len - 1);
				const loc = { page: hit.pg.id, h: ex.h, p: ex.hit.p };
				// a passage of a chapter read in this app: link to the sentence
				const app = part === 'zuo' ? `chunqiu-${Number(hit.pg.id.replace(/\D/g, ''))}` : part === 'shiji' ? `shiji-${Number(hit.pg.id.replace(/\D/g, ''))}` : null;
				const ch = app && appText(app);
				if (ch) {
					const want = hit.piece.slice(0, 8);
					const seg = ch.segs.find((s) => key(s.j.s).includes(want) || key(s.d.s).includes(want)) ?? ch.segs.find((s) => key(s.j.s).includes(want.slice(0, 5)));
					if (seg) {
						loc.app = `${app}/${seg.id}`;
						linked++;
					}
				}
				out.lemmas[lm.id] = loc;
				passages[part][lm.id] = {
					h: { t: ex.h, s: toSimplified(ex.h) },
					paras: ex.paras.map((p) => ({ i: p.i, cutA: p.cutA || undefined, cutB: p.cutB || undefined, runs: p.runs.map(([k, t]) => [k, t, toSimplified(t)]) })),
					hit: [ex.hit.p, ex.hit.start - (ex.paras.find((p) => p.i === ex.hit.p)?.a ?? 0), ex.hit.endP, ex.hit.end - (ex.paras.find((p) => p.i === ex.hit.endP)?.a ?? 0)],
					page: hit.pg.id,
					...(loc.app ? { app: loc.app } : {})
				};
			}
			const b = out.lemmas[(lemmas[chId] ?? [])[0]?.id] ?? (first ? { page: first.id, h: first.paras[0]?.h ?? '' } : null);
			if (b) out.base[chId] = { page: b.page, h: b.h, ...(b.app ? { app: b.app.split('/')[0] } : {}) };
		}
		const file = path.join(ROOT, 'static/data/guanzhui', `jing-${part}.json`);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		const base = Object.fromEntries(
			contents.entries
				.filter((x) => x.part === part && out.base[`guanzhui-${x.n}`])
				.map((x) => {
					const b = out.base[`guanzhui-${x.n}`];
					return [`guanzhui-${x.n}`, { h: { t: b.h, s: toSimplified(b.h) }, page: b.page, ...(b.app ? { app: b.app } : {}) }];
				})
		);
		fs.writeFileSync(file, JSON.stringify({ book: { s: NAMES[part][0], t: NAMES[part][1] }, base, passages: passages[part] }));
		console.log(`wrote static/data/guanzhui/jing-${part}.json ${Math.round(fs.statSync(file).size / 1024)}k`);
	}
	fs.writeFileSync(path.join(ROOT, 'data/guanzhui/jingwen.json'), JSON.stringify(out, null, '\t') + '\n');
	const total = Object.values(lemmas).reduce((n, l) => n + l.length, 0);
	console.log(`經文: ${found} of ${total} quotations found, ${linked} linked to chapters read here`);
	if (missed.length) console.log('not found:\n  ' + missed.join('\n  '));
}

main();
