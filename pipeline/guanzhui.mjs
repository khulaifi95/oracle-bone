// Reads 錢鍾書《管錐編》第一冊 (三聯書店 2007, the text PDF a reader made of it) and writes
//   data/guanzhui/contents.json   the 目次: every 則 with its title, keywords and page (committed)
//   data/guanzhui/lemmas.json     for each section, the words of the classic it quotes first (committed:
//                                 these are the classic's words, which pipeline/jing.mjs looks up)
//   static/data-local/guanzhui/   the text itself, a file per part holding its 則 (NEVER committed: the book is
//                                 in copyright and this repository is public; see .gitignore)
//
//   npm run guanzhui -- ~/Documents/管锥编.pdf
//
// The PDF's text layer was typed in Word: 「」 are encoded as ‚‛, 『』 as ‘’, 《》 as †‡, 〈〉 as „‟
// and · as 〃, and a handful of characters came out wrong in every place they occur (聲 as 聱,
// 過 as 遍, 置 as 臵, 違 as 遏, 尋 as 尉). Both are put right here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { toSimplified } from './script.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_LOCAL = path.join(ROOT, 'static/data-local/guanzhui');
const OUT_DATA = path.join(ROOT, 'data/guanzhui');

/** the four parts of 第一冊, in order */
export const PARTS = [
	{ id: 'yi', t: '周易正義', s: '周易正义', count: 27 },
	{ id: 'shi', t: '毛詩正義', s: '毛诗正义', count: 60 },
	{ id: 'zuo', t: '左傳正義', s: '左传正义', count: 67 },
	{ id: 'shiji', t: '史記會注考證', s: '史记会注考证', count: 58 }
];
/** the PDF page (1-based) on which the body of the book begins and ends; book page = PDF page − 42 */
const BODY = [43, 667];
const TOC = [23, 42];
const PAGE_OFFSET = 42;

const NUM = '○一二三四五六七八九十';
/** 二七 → 27, 一○ → 10, 十 → 10 */
export function zhNum(s) {
	if (/^[○一二三四五六七八九]+$/.test(s)) return Number([...s].map((c) => NUM.indexOf(c)).join(''));
	const m = s.match(/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/);
	if (m) return (m[1] ? NUM.indexOf(m[1]) : 1) * 10 + (m[2] ? NUM.indexOf(m[2]) : 0);
	return NaN;
}

// ------------------------------------------------------------------ reading the PDF

/** Each page as lines of text, top to bottom, with their left and right edges and type size. */
async function readPages(file) {
	const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
	const pages = [];
	for (let p = 1; p <= doc.numPages; p++) {
		const tc = await (await doc.getPage(p)).getTextContent();
		const items = tc.items
			.filter((it) => it.str)
			.map((it) => ({
				s: it.str,
				x: it.transform[4],
				y: Math.round(it.transform[5]),
				w: it.width,
				size: Math.round(Math.hypot(it.transform[0], it.transform[1]))
			}));
		const lines = [];
		// note marks (①) are set small and raised: they join the line just below them
		const marks = items.filter((it) => it.size <= 7 && /^[①-⑳]$/.test(it.s.trim()));
		for (const it of items) {
			if (marks.includes(it)) continue;
			let L = lines.find((l) => Math.abs(l.y - it.y) <= 2);
			if (!L) lines.push((L = { y: it.y, items: [] }));
			L.items.push(it);
		}
		for (const L of lines) L.items.sort((a, b) => a.x - b.x);
		for (const m of marks) {
			const L = lines.filter((l) => l.y < m.y && m.y - l.y <= 10).sort((a, b) => b.y - a.y)[0];
			if (!L) continue;
			const mx = m.x;
			// the item the mark falls in, and the character after which it stands
			const k = L.items.findIndex((it) => mx >= it.x && mx <= it.x + it.w + 1);
			if (k < 0) {
				const after = L.items.filter((it) => it.x + it.w <= mx).length;
				L.items.splice(after, 0, { s: m.s.trim(), x: mx, y: L.y, w: 0, size: 10 });
			} else {
				const it = L.items[k];
				const chars = [...it.s];
				const at = Math.max(0, Math.min(chars.length, Math.round(((mx - it.x) / (it.w || 1)) * chars.length)));
				chars.splice(at, 0, m.s.trim());
				it.s = chars.join('');
			}
		}
		lines.sort((a, b) => b.y - a.y);
		pages.push(
			lines.map((L) => ({
				y: L.y,
				x: Math.round(L.items[0].x),
				end: Math.round(Math.max(...L.items.map((i) => i.x + i.w))),
				size: Math.max(...L.items.map((i) => i.size)),
				t: L.items.map((i) => i.s).join('')
			}))
		);
	}
	return pages;
}

// ------------------------------------------------------------------ cleaning the text

const LATIN = /[A-Za-zÀ-ɏ]/;
const isCJK = (c) => c != null && c.codePointAt(0) >= 0x2e80;

/** spaces between Chinese characters are justification, not text */
function squeeze(s) {
	const chars = [...s.replace(/[\s　]+/g, ' ')];
	return chars.filter((c, i) => c !== ' ' || !(isCJK(chars[i - 1]) || isCJK(chars[i + 1]) || i === 0 || i === chars.length - 1)).join('');
}

/** join two lines of one paragraph */
function joinLines(a, b) {
	if (!a) return b;
	const last = a.at(-1);
	const first = b[0];
	if (last === '-' && LATIN.test(a.at(-2) ?? '') && /[a-zà-ÿ]/.test(first)) return a.slice(0, -1) + b;
	if (/[A-Za-zÀ-ɏ0-9.,;:)’'!?]/.test(last) && /[A-Za-zÀ-ɏ(‘'"0-9]/.test(first)) return `${a} ${b}`;
	return a + b;
}

const MARKS = { '‚': '「', '‛': '」', '†': '《', '‡': '》', '„': '〈', '‟': '〉', '〃': '·' };
/** 遍 is nearly always 過 here; these are the words where it is 遍 itself */
const BIAN = ['普遍', '遍及', '遍地', '遍體', '遍歷', '周遍', '遍觀', '遍覽', '遍佈', '遍布', '遍野', '一遍', '數遍', '遍照', '遍滿', '徧'];
/** 尉 is 尋 except in titles of office and names */
const WEI_BEFORE = '校都縣衛太廷中清宣';
const WEI_AFTER = '繚佗他';

export function cleanText(s) {
	let out = '';
	const chars = [...s];
	chars.forEach((c, i) => {
		const prev = chars[i - 1] ?? '';
		const next = chars[i + 1] ?? '';
		if (MARKS[c]) out += MARKS[c];
		else if (c === '‘' || c === '’') out += LATIN.test(prev) && LATIN.test(next) ? '’' : c === '‘' ? '『' : '』';
		else if (c === '聱') out += '聲';
		else if (c === '臵') out += '置';
		else if (c === '遏') out += '違';
		else if (c === '遍') out += BIAN.some((w) => s.slice(Math.max(0, i - 1), i + 2).includes(w)) ? '遍' : '過';
		else if (c === '尉') out += WEI_BEFORE.includes(prev) || WEI_AFTER.includes(next) ? '尉' : '尋';
		else out += c;
	});
	return out;
}

// ------------------------------------------------------------------ the 目次

function readContents(pages) {
	const entries = [];
	let part = -1;
	let cur = null;
	for (let p = TOC[0]; p <= TOC[1]; p++) {
		for (const L of pages[p - 1]) {
			if (L.y > 565 || L.y < 50) continue;
			const t = squeeze(L.t);
			if (L.size === 12) {
				const k = PARTS.findIndex((x) => t.startsWith(x.s) || t.startsWith(x.t));
				if (k >= 0) part = k;
				continue;
			}
			if (part < 0) continue;
			const m = t.match(/^([○一二三四五六七八九十]+)\s*(.+?)\s*[·.…]{3,}\s*(\d+)$/);
			if (m && L.size >= 10) {
				cur = { part: PARTS[part].id, k: zhNum(m[1]), title: cleanText(m[2].replace(/\s/g, '')), page: Number(m[3]), kw: '' };
				entries.push(cur);
			} else if (cur && L.size === 8) cur.kw += cleanText(t);
		}
	}
	return entries.map((e, i) => ({
		n: i + 1,
		part: e.part,
		k: e.k,
		title: { t: e.title, s: toSimplified(e.title) },
		page: e.page,
		kw: e.kw
			.replace(/—\s+—/g, "——").split(/——/)
			.map((x) => x.trim())
			.filter(Boolean)
			.map((x) => ({ t: x, s: toSimplified(x) }))
	}));
}

// ------------------------------------------------------------------ the body

/**
 * The body as 則, each a list of paragraphs. A paragraph is { t, zd?, page }: zd names the 增訂
 * (一 to 四) when the paragraph is one of the author's later additions, set in a block of its own.
 */
function readBody(pages) {
	const ze = [];
	let cur = null;
	let para = null;
	let zd = null; // the 增訂 being read, while inside its block
	let prevShort = true;
	const notes = new Map(); // `${page}:${mark}` → text
	const flush = () => {
		if (para && para.t.trim()) cur?.paras.push(para);
		para = null;
	};
	for (let p = BODY[0]; p <= BODY[1]; p++) {
		const lines = pages[p - 1];
		const bookPage = p - PAGE_OFFSET;
		const body = lines.filter((L) => L.size === 10 && L.y < 565 && L.y > 50);
		// the page's left margin and right edge, from its full lines
		const xs = body.map((L) => L.x);
		const base = xs.length ? Math.min(...xs) : 71;
		const right = body.length ? Math.max(...body.map((L) => L.end)) : 360;
		let inNotes = false;
		let note = null;
		for (const L of lines) {
			if (L.y > 565) continue; // running head
			if (L.y < 50 && /^[－-]\s*\d+\s*[－-]$/.test(L.t.trim())) continue; // page number
			if (L.size >= 24) continue; // a part's title page
			if (L.size === 16) {
				const t = squeeze(L.t).replace(/\s/g, '');
				const m = t.match(/^([○一二三四五六七八九十]+)(.+)$/);
				if (m) {
					flush();
					zd = null;
					cur = { k: zhNum(m[1]), title: cleanText(m[2]), page: bookPage, paras: [] };
					ze.push(cur);
					prevShort = true;
				}
				continue;
			}
			if (/^—{5,}$/.test(L.t.trim())) {
				inNotes = true;
				continue;
			}
			if (inNotes) {
				const t = squeeze(L.t);
				const m = t.match(/^([①-⑳])\s*(.*)$/);
				if (m) {
					note = `${bookPage}:${m[1]}`;
					notes.set(note, m[2]);
				} else if (note) notes.set(note, joinLines(notes.get(note), t));
				continue;
			}
			if (!cur || L.size !== 10) continue;
			const t = squeeze(L.t);
			if (!t) continue;
			const d = L.x - base;
			const level = d < 8 ? 0 : d < 32 ? 1 : 2;
			const zdStart = t.match(/^【增訂([一二三四])】/);
			const short = L.end < right - 14;
			if (zdStart) {
				flush();
				zd = zdStart[1];
				para = { t: t.slice(zdStart[0].length), zd, page: bookPage };
			} else if (zd) {
				if (level === 0) {
					// back to the text the addition was set into
					flush();
					zd = null;
					para = { t, page: bookPage, cont: true };
				} else if (level === 2 || (level === 1 && prevShort)) {
					flush();
					if (level === 1) zd = null;
					para = zd ? { t, zd, page: bookPage } : { t, page: bookPage };
				} else para.t = joinLines(para.t, t);
			} else if (level >= 1 || !para) {
				flush();
				para = { t, page: bookPage };
			} else para.t = joinLines(para.t, t);
			// marks in this line refer to this page's notes
			para.marks ??= [];
			for (const mk of t.match(/[①-⑳]/g) ?? []) para.marks.push(`${bookPage}:${mk}`);
			prevShort = short;
		}
	}
	flush();
	return { ze, notes };
}

// ------------------------------------------------------------------ into the reader's shape

const BEFORE = new Set([...'「『《〈（［【']);
const AFTER = new Set([...'，。、；：？！」』》〉）］】…—·']);
const WEST = /[A-Za-zÀ-ɏ0-9 .,;:'’\-()!?&/"+=*%$#@\[\]]/;

/**
 * One paragraph as sentences, each in the reader's SegText shape: the characters, with
 * punctuation after (p) and before (q) them, note marks (n), and runs of Western text (w).
 */
function toSegments(text, noteIds) {
	const chars = [];
	let before = '';
	let pendingNotes = [];
	for (const c of text) {
		if (/[①-⑳]/.test(c)) {
			const id = noteIds.shift();
			if (!id) continue;
			if (chars.length) chars.at(-1).notes.push(id);
			else pendingNotes.push(id);
			continue;
		}
		if (BEFORE.has(c)) {
			before += c;
			continue;
		}
		if (AFTER.has(c) && chars.length) {
			chars.at(-1).after += c;
			continue;
		}
		chars.push({ c, before, after: '', notes: pendingNotes });
		before = '';
		pendingNotes = [];
	}
	// sentences end at 。！？ (with any closing marks after them)
	const sents = [];
	let start = 0;
	chars.forEach((ch, i) => {
		if (/[。！？]/.test(ch.after) && i - start >= 6) {
			sents.push(chars.slice(start, i + 1));
			start = i + 1;
		}
	});
	if (start < chars.length) sents.push(chars.slice(start));
	return sents.map((cs) => {
		const t = cs.map((x) => x.c).join('');
		const seg = { t, s: toSimplified(t) };
		const p = [];
		const q = [];
		const n = [];
		const w = [];
		cs.forEach((x, i) => {
			if (x.after) p.push([i, x.after]);
			if (x.before) q.push([i, x.before]);
			for (const id of x.notes) n.push([i, id]);
		});
		// Western runs: letters and what goes with them, between Chinese characters
		for (let i = 0; i < cs.length; ) {
			if (!WEST.test(cs[i].c)) {
				i++;
				continue;
			}
			let j = i;
			while (j < cs.length && WEST.test(cs[j].c) && (j === i || !cs[j - 1].after || cs[j - 1].after === '' )) j++;
			if (cs.slice(i, j).some((x) => LATIN.test(x.c))) w.push([i, j - i]);
			i = j;
		}
		if (p.length) seg.p = p;
		if (q.length) seg.q = q;
		if (n.length) seg.n = n;
		if (w.length) seg.w = w;
		return { text: cs, seg };
	});
}

/** the 《》 titles a stretch of the text names, and where */
function citesOf(segs) {
	const out = new Map();
	for (const sg of segs) {
		const { t, p = [], q = [] } = sg.d;
		const opens = q.filter(([, m]) => m.includes('《')).map(([i]) => i);
		for (const i of opens) {
			const close = p.find(([k, m]) => k >= i && m.includes('》'));
			if (!close) continue;
			const title = [...t].slice(i, close[0] + 1).join('');
			// 《書名·篇名》: count the book
			const book = title.split(/[·〈]/)[0];
			if (!book || book.length > 14) continue;
			const e = out.get(book) ?? { t: book, s: toSimplified(book), count: 0, first: sg.id };
			e.count++;
			out.set(book, e);
		}
	}
	return [...out.values()].sort((a, b) => b.count - a.count);
}

function buildChapter(entry, ze, notes) {
	const N = entry.n;
	const segs = [];
	const noteMap = {};
	const lemmas = [];
	let fn = 0;
	ze.paras.forEach((para, pi) => {
		const ids = (para.marks ?? []).map((key) => {
			const id = `f${++fn}`;
			const txt = cleanText(notes.get(key) ?? '');
			noteMap[id] = { parts: [{ k: 'fn', t: txt, s: txt }] };
			return id;
		});
		let text = cleanText(para.t);
		// the first paragraph of each part opens with the 則's own title: 第一、《論易之三名》：
		text = text.replace(/^第[一二三四五六七八九十]+、/, '');
		const sents = toSegments(text, ids);
		sents.forEach(({ seg }, k) => {
			const s = { id: `${N}.${pi + 1}.${k + 1}`, para: pi + 1, d: seg };
			if (para.zd) {
				s.k = 'zd';
				s.zd = para.zd;
			}
			segs.push(s);
		});
		// a section begins with the words of the classic it discusses, in 「」, sometimes after
		// the year they stand under or the text they come from (八年，「河魚大上」; 《繫辭》上：「…」)
		if (!para.zd && !para.cont && sents.length) {
			const first = segs.find((x) => x.id === `${N}.${pi + 1}.1`).d;
			const open = (first.q ?? []).find(([, m]) => m.includes('「'));
			const preMark = open ? (first.p ?? []).find(([i]) => i === open[0] - 1)?.[1] ?? '' : '';
			if (open && (open[0] === 0 || (open[0] <= 12 && /[：，]$/.test(preMark) && !(first.p ?? []).some(([i, m]) => i < open[0] - 1 && /[。；」]/.test(m))))) {
				// the 」 that closes it: count nested 「」 in the marks after it
				let depth = 0;
				let close = null;
				const marks = [...(first.q ?? []).map(([i, m]) => [i, m, 0]), ...(first.p ?? []).map(([i, m]) => [i, m, 1])].filter(([i]) => i >= open[0]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
				for (const [i, m] of marks) {
					for (const c of m) {
						if (c === '「') depth++;
						if (c === '」' && --depth === 0) close ??= i;
					}
					if (close != null) break;
				}
				const len = (close ?? [...first.t].length - 1) - open[0] + 1;
				const lemma = [...first.t].slice(open[0], open[0] + len).join('');
				if (len >= 2) {
					first.g = [[open[0], len, 'q', `${N}.${pi + 1}`]];
					lemmas.push({ id: `${N}.${pi + 1}`, t: lemma, s: toSimplified(lemma), ...(open[0] ? { pre: [...first.t].slice(0, open[0]).join('') } : {}) });
				}
			}
		}
	});
	const title = entry.title;
	return {
		chapter: {
			id: `guanzhui-${N}`,
			book: 'guanzhui',
			juan: N,
			title,
			heading: { d: title.t, j: title.t },
			header: entry.kw,
			segs,
			notes: { d: noteMap, j: noteMap },
			variants: [],
			mentions: {},
			stats: { part: entry.part, k: entry.k, page: entry.page, cites: citesOf(segs), chars: segs.reduce((n, s) => n + s.d.t.length, 0) }
		},
		lemmas
	};
}

// ------------------------------------------------------------------ main

async function main() {
	const file = process.argv[2];
	if (!file || !fs.existsSync(file)) {
		console.error('usage: npm run guanzhui -- <path to 管錐編 第一冊 PDF>');
		process.exit(1);
	}
	const pages = await readPages(file);
	const contents = readContents(pages);
	const { ze, notes } = readBody(pages);
	const want = PARTS.reduce((n, p) => n + p.count, 0);
	console.log(`目次: ${contents.length} 則 (expected ${want}); body: ${ze.length} 則, ${notes.size} notes`);
	if (contents.length !== want || ze.length !== want) {
		console.error('the 則 counted do not match: is this 第一冊 of the 三聯 2007 edition?');
		process.exitCode = 1;
	}
	fs.mkdirSync(OUT_LOCAL, { recursive: true });
	const byPart = Object.fromEntries(PARTS.map((p) => [p.id, {}]));
	fs.mkdirSync(OUT_DATA, { recursive: true });
	const allLemmas = {};
	let zdCount = 0;
	let paraCount = 0;
	contents.forEach((entry, i) => {
		const z = ze[i];
		if (!z) return;
		if (z.k !== entry.k) console.warn(`則 ${entry.n}: 目次 says ${entry.k} ${entry.title.t}, body has ${z.k} ${z.title}`);
		const { chapter, lemmas } = buildChapter(entry, z, notes);
		zdCount += z.paras.filter((p, k) => p.zd && !(z.paras[k - 1]?.zd === p.zd && !p.t.startsWith('【'))).length;
		paraCount += z.paras.length;
		allLemmas[chapter.id] = lemmas;
		byPart[entry.part][chapter.id] = chapter;
	});
	// one file per part, so that a whole book's worth of 則 is a handful of files
	for (const [part, chapters] of Object.entries(byPart)) fs.writeFileSync(path.join(OUT_LOCAL, `${part}.json`), JSON.stringify({ part, chapters }));
	fs.writeFileSync(path.join(OUT_LOCAL, 'index.json'), JSON.stringify({ imported: new Date().toISOString(), count: ze.length }));
	fs.writeFileSync(path.join(OUT_DATA, 'contents.json'), JSON.stringify({ parts: PARTS, entries: contents }, null, '\t') + '\n');
	fs.writeFileSync(path.join(OUT_DATA, 'lemmas.json'), JSON.stringify(allLemmas, null, '\t') + '\n');
	const nLemmas = Object.values(allLemmas).reduce((n, l) => n + l.length, 0);
	console.log(`paragraphs ${paraCount}, 增訂 paragraphs ${zdCount}, sections opening with the classic's words ${nLemmas}`);
	console.log(`wrote ${path.relative(ROOT, OUT_LOCAL)}/ (local only) and data/guanzhui/contents.json, lemmas.json`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
