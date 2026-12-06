// Lays a chapter out on a grid of vertical columns, the way a block-printed page is cut:
// main text one character per cell, commentary as 雙行小注 (two half-width sub-columns),
// and optional punctuation either as 句讀 marks beside characters or as cells of its own.
import type { Chapter, Ed, NoteKind, Script, Segment } from './types';
import type { JingZhuan, NotesMode, Punct } from './state.svelte';

export interface Cell {
	/** top, in rows */
	y: number;
	/** height, in rows */
	h: number;
	/** 2: full width; 0: right half; 1: left half */
	x: 0 | 1 | 2;
	ch: string;
	/** m: main text, n: note text, l: note label (陰文), p: punctuation, h: heading, k: note mark, j: 經/傳 mark (陰文), w: Western words set sideways */
	k: 'm' | 'n' | 'l' | 'p' | 'h' | 'k' | 'j' | 'w';
	seg?: string;
	i?: number;
	tag?: 'p' | 'l' | 'q';
	/** 管錐編: in one of the author's additions (增訂) */
	zd?: boolean;
	ref?: string;
	tagStart?: boolean;
	tagEnd?: boolean;
	v?: string;
	vk?: string;
	vgap?: string;
	r?: boolean;
	/** 缺筆 taboo form */
	qb?: boolean;
	del?: boolean;
	add?: string;
	mark?: '。' | '、';
	note?: string;
	nk?: NoteKind;
	/** for a note mark: the commentaries in the note */
	kinds?: NoteKind[];
}

export interface Column {
	cells: Cell[];
	/** first segment that starts in this column */
	seg?: string;
	/** segment active at the column's top */
	segAt?: string;
	kind?: 'title' | 'sub' | 'text';
}

export interface Layout {
	cols: Column[];
	segCol: Map<string, number>;
	rows: number;
}

export interface LayoutOptions {
	ed: Ed;
	script: Script;
	punct: Punct;
	notes: Record<NoteKind, boolean>;
	/** each commentary's name as cut in 陰文 */
	labels: Record<NoteKind, string>;
	notesMode: NotesMode;
	/** 春秋: 經 and 傳 together, or one of them */
	jz?: JingZhuan;
	rows: number;
	/** height of a note character, in rows */
	noteH: number;
	/** book form starts with 卷首 lines */
	frontMatter: boolean;
	bookTitle: string;
	juanZh: string;
	/** the number after the chapter title: 第七 */
	headingNo: string;
	/** commentaries always reduced to marks (管錐編's footnotes, in Western languages) */
	markKinds?: string[];
	/** the name of an addition, cut in 陰文 before it: 增訂四 */
	zdLabel?: (zd: string) => string;
}

const VERTICAL: Record<string, string> = {
	'，': '︐', '。': '︒', '、': '︑', '：': '︓', '；': '︔', '！': '︕', '？': '︖', '「': '﹁', '」': '﹂', '『': '﹃', '』': '﹄',
	'《': '︽', '》': '︾', '〈': '︿', '〉': '﹀', '（': '︵', '）': '︶', '…': '︙', '—': '︱', '·': '・'
};
const FULL_STOP = /[。！？]/;
const PAUSE = /[，、；：]/;

export function layoutChapter(ch: Chapter, o: LayoutOptions): Layout {
	const R = o.rows;
	const cols: Column[] = [];
	const segCol = new Map<string, number>();
	let col: Column = { cells: [], kind: 'text' };
	let y = 0;
	let currentSeg: string | undefined;
	/** rows left empty at the top of each column: an addition (增訂) is set one lower than the text */
	let indent = 0;

	const newCol = (kind: Column['kind'] = 'text') => {
		if (col.cells.length || col.kind !== 'text') cols.push(col);
		col = { cells: [], kind, segAt: currentSeg };
		y = kind === 'text' ? indent : 0;
	};
	const ensure = (h: number) => {
		if (y + h > R + 1e-6) newCol();
	};
	const place = (c: Omit<Cell, 'y'>) => {
		ensure(c.h);
		col.cells.push({ ...c, y } as Cell);
		y += c.h;
	};

	// 卷首: book title and juan, author lines, then the chapter heading.
	if (o.frontMatter) {
		col = { cells: [], kind: 'title' };
		[...`${o.bookTitle}${o.juanZh}`].forEach((c, k) => col.cells.push({ y: k, h: 1, x: 2, ch: c, k: 'h' }));
		cols.push(col);
		for (const line of ch.header) {
			const chars = [...(o.script === 's' ? line.s : line.t)];
			const start = Math.max(1, R - chars.length - 1);
			col = { cells: [], kind: 'title' };
			chars.forEach((c, k) => col.cells.push({ y: Math.min(start + k, R - 1), h: 1, x: 2, ch: c, k: 'h' }));
			cols.push(col);
		}
	}
	col = { cells: [], kind: 'text' };
	const heading = [...(o.script === 's' ? ch.title.s : ch.title.t) + o.headingNo];
	heading.forEach((c, k) => col.cells.push({ y: 1 + k, h: 1, x: 2, ch: c, k: 'h' }));
	// the text starts on the column after the heading, as in the printed book
	col.kind = 'title';
	cols.push(col);
	col = { cells: [], kind: 'text' };
	y = 0;

	const notesOf = (id: string) => ch.notes[o.ed][id];
	const label = (k: NoteKind) => o.labels[k] ?? k;

	const placeNote = (id: string, seg: string) => {
		const note = notesOf(id);
		if (!note) return;
		if (o.notesMode === 'mark' || note.parts.every((p) => o.markKinds?.includes(p.k))) {
			const kinds = [...new Set(note.parts.map((p) => p.k))].filter((k) => o.notes[k]);
			if (kinds.length) place({ h: 0.42, x: 2, ch: '', k: 'k', kinds, note: id, seg });
			return;
		}
		const chars: { ch: string; k: 'n' | 'l'; nk: NoteKind }[] = [];
		for (const part of note.parts) {
			if (!o.notes[part.k]) continue;
			for (const c of label(part.k)) chars.push({ ch: c, k: 'l', nk: part.k });
			for (const c of o.script === 's' ? part.s : part.t) chars.push({ ch: c, k: 'n', nk: part.k });
		}
		if (!chars.length) return;
		let rest = chars;
		while (rest.length) {
			let rowsFit = Math.floor((R - y) / o.noteH + 1e-6);
			if (rowsFit < 1) {
				newCol();
				rowsFit = Math.floor(R / o.noteH + 1e-6);
			}
			const k = Math.min(rowsFit, Math.ceil(rest.length / 2));
			const chunk = rest.slice(0, 2 * k);
			rest = rest.slice(2 * k);
			const right = Math.ceil(chunk.length / 2);
			chunk.forEach((c, n) => {
				const half = n < right ? 0 : 1;
				const row = half === 0 ? n : n - right;
				col.cells.push({ y: y + row * o.noteH, h: o.noteH, x: half, ch: c.ch, k: c.k, nk: c.nk, note: id, seg });
			});
			y += k * o.noteH;
		}
	};

	// where each of the lives in a 卷 begins (after the first, which the heading names)
	const subAt = new Map((ch.sub ?? []).slice(1).map((x) => [x.seg, o.script === 's' ? x.s : x.t]));
	const JZ = { jing: o.script === 's' ? '经' : '經', zhuan: o.script === 's' ? '传' : '傳' };

	let lastPara = -1;
	let lastJZ = '';
	for (const seg of ch.segs) {
		if (o.jz && o.jz !== 'all' && seg.k && seg.k !== o.jz) continue;
		const t = seg[o.ed];
		const text = [...(o.script === 's' ? t.s : t.t)];
		const sub = subAt.get(seg.id);
		const newIndent = seg.k === 'zd' ? 1 : 0;
		const paraStart = seg.para !== lastPara;
		if (paraStart) indent = newIndent;
		if (sub) {
			newCol('sub');
			[...sub].forEach((c, k) => col.cells.push({ y: 2 + k, h: 1, x: 2, ch: c, k: 'h' }));
			newCol();
		} else if (paraStart && lastPara !== -1) newCol();
		else if (paraStart && y < indent) y = indent;
		lastPara = seg.para;
		currentSeg = seg.id;
		if (!col.segAt) col.segAt = seg.id;
		// an addition begins with its name in 陰文
		if (seg.k === 'zd' && paraStart && seg.zd) {
			for (const c of o.zdLabel?.(seg.zd) ?? '') place({ h: 1, x: 2, ch: c, k: 'l', nk: 'zd', seg: seg.id });
			segCol.set(seg.id, cols.length);
			col.seg ??= seg.id;
		}
		// 經 and 傳 each begin with their name in 陰文, as the 注疏 editions print them
		if ((seg.k === 'jing' || seg.k === 'zhuan') && `${seg.k}${seg.y}` !== lastJZ) {
			lastJZ = `${seg.k}${seg.y}`;
			place({ h: 1, x: 2, ch: JZ[seg.k], k: 'j', seg: seg.id, nk: seg.k });
			segCol.set(seg.id, cols.length);
			col.seg ??= seg.id;
		}

		const after = new Map(t.p ?? []);
		const before = new Map(t.q ?? []);
		const notes = new Map<number, string[]>();
		for (const [i, id] of t.n ?? []) notes.set(i, [...(notes.get(i) ?? []), id]);
		const tagAt = new Map<number, [number, 'p' | 'l' | 'q', string]>();
		const westAt = new Map<number, number>();
		for (const [i, len] of t.w ?? []) westAt.set(i, len);
		const zd = seg.k === 'zd';
		for (const [i, len, type, ref] of t.g ?? []) tagAt.set(i, [len, type, ref]);
		const varAt = new Map<number, string>();
		const gapAt = new Map<number, string>();
		for (const [i, len, vid] of t.v ?? []) {
			if (len === 0) gapAt.set(Math.max(0, i - 1), vid);
			for (let k = 0; k < len; k++) varAt.set(i + k, vid);
		}
		const restored = new Set(t.x ?? []);
		const quebi = new Set(t.b ?? []);
		const dels = new Set<number>();
		const adds = new Map<number, string>();
		for (const [i, len, type, txt] of t.e ?? []) {
			if (type === 'del') for (let k = 0; k < Math.max(1, len); k++) dels.add(i + k);
			else adds.set(i, txt ?? '');
		}

		for (const id of notes.get(-1) ?? []) placeNote(id, seg.id);
		let tagLeft = 0;
		let tag: [number, 'p' | 'l' | 'q', string] | undefined;
		let westLeft = 0;
		text.forEach((c, i) => {
			if (westLeft > 0) {
				westLeft--;
				return;
			}
			if (westAt.has(i)) {
				// Western words: set sideways, as many words to a cell as fit what is left of the column
				const len = westAt.get(i)!;
				westLeft = len - 1;
				const words = text.slice(i, i + len).join('').split(/(?<= )/);
				const EM = 0.5; // a letter set sideways takes about half a row
				let piece = '';
				const flush = () => {
					if (!piece) return;
					const h = Math.max(0.6, piece.trimEnd().length * EM);
					ensure(h);
					if (!segCol.has(seg.id)) {
						segCol.set(seg.id, cols.length);
						col.seg ??= seg.id;
					}
					col.cells.push({ y, h, x: 2, ch: piece.trimEnd(), k: 'w', seg: seg.id, i, ...(zd ? { zd } : {}) });
					y += h;
					piece = '';
				};
				for (let word of words) {
					while (word) {
						const room = Math.floor((R - y) / EM) - piece.length;
						if (word.length <= room) {
							piece += word;
							word = '';
						} else if (piece) flush();
						else if (word.length * EM > R) {
							// one word longer than a column: break it
							const n = Math.max(1, Math.floor((R - y) / EM));
							piece = word.slice(0, n);
							word = word.slice(n);
							flush();
						} else newCol();
					}
				}
				flush();
				const end = i + len - 1;
				const p = after.get(end);
				if (o.punct === 'full' && p) for (const pc of p) place({ h: 0.5, x: 2, ch: VERTICAL[pc] ?? pc, k: 'p', seg: seg.id });
				for (let k = i; k <= end; k++) for (const id of notes.get(k) ?? []) placeNote(id, seg.id);
				return;
			}
			if (o.punct === 'full' && before.has(i)) for (const p of before.get(i)!) place({ h: 0.5, x: 2, ch: VERTICAL[p] ?? p, k: 'p', seg: seg.id });
			if (tagAt.has(i)) {
				tag = tagAt.get(i);
				tagLeft = tag![0];
			}
			ensure(1);
			if (!segCol.has(seg.id)) {
				segCol.set(seg.id, cols.length);
				col.seg ??= seg.id;
			}
			const p = after.get(i);
			const cell: Cell = { y, h: 1, x: 2, ch: c, k: 'm', seg: seg.id, i };
			if (zd) cell.zd = true;
			if (tagLeft > 0 && tag) {
				cell.tag = tag[1];
				cell.ref = tag[2];
				cell.tagStart = tagLeft === tag[0];
				cell.tagEnd = tagLeft === 1;
				tagLeft--;
			}
			const vid = varAt.get(i);
			if (vid) cell.v = vid;
			if (gapAt.has(i)) cell.vgap = gapAt.get(i);
			if (restored.has(i)) cell.r = true;
			if (quebi.has(i)) cell.qb = true;
			if (dels.has(i)) cell.del = true;
			if (adds.has(i)) cell.add = adds.get(i);
			if (o.punct === 'judou' && p) cell.mark = FULL_STOP.test(p) ? '。' : PAUSE.test(p) ? '、' : undefined;
			col.cells.push(cell);
			y += 1;
			if (o.punct === 'full' && p) for (const pc of p) place({ h: 0.5, x: 2, ch: VERTICAL[pc] ?? pc, k: 'p', seg: seg.id });
			for (const id of notes.get(i) ?? []) placeNote(id, seg.id);
		});
		if (!text.length) for (const [, id] of t.n ?? []) placeNote(id, seg.id);
	}
	if (col.cells.length) cols.push(col);
	return { cols, segCol, rows: R };
}

/** The segment shown at a column (for mapping a scroll position back to the text). */
export function segOfColumn(layout: Layout, i: number): string | undefined {
	for (let k = Math.min(i, layout.cols.length - 1); k >= 0; k--) {
		const c = layout.cols[k];
		const seg = c.cells.find((x) => x.seg)?.seg ?? c.segAt;
		if (seg) return seg;
	}
	return undefined;
}

export function segIndex(ch: Chapter): Map<string, Segment> {
	return new Map(ch.segs.map((s) => [s.id, s]));
}

/** the column where a character of a segment stands (for marks in the margin) */
export function columnOf(layout: Layout, seg: string, i = 0): number | null {
	const start = layout.segCol.get(seg);
	if (start == null) return null;
	for (let k = start; k < layout.cols.length; k++) {
		const cells = layout.cols[k].cells.filter((c) => c.seg === seg && c.i != null);
		if (cells.some((c) => c.i! >= i)) return k;
		if (k > start && !cells.length) break;
	}
	return start;
}
