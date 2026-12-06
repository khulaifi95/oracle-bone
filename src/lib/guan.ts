// 管錐編 in the margins: where its seals stand over the columns of a laid-out chapter.
import type { Layout } from './layout';
import { columnOf } from './layout';
import type { Ed, GuanMark, ST } from './types';

export interface Seal {
	/** the column the seal stands over, and for a passage the column where it ends */
	col: number;
	end?: number;
	/** the entries it opens: guanzhui-N, or the id of an entry in a later 冊 */
	entries: string[];
	kws: ST[];
	seg?: string;
	/** only sections that quote the passage, no keyword of the entry's own */
	quote: boolean;
}

export function sealsFor(layout: Layout, marks: GuanMark[], headings: GuanMark[], ed: Ed): Seal[] {
	const byCol = new Map<number, Seal>();
	const add = (col: number, m: GuanMark, end?: number) => {
		const id = m.entry ?? m.ref ?? '';
		let s = byCol.get(col);
		if (!s) byCol.set(col, (s = { col, entries: [], kws: [], seg: m.seg, quote: true }));
		if (!s.entries.includes(id)) s.entries.push(id);
		if (m.kw && !s.kws.some((k) => k.s === m.kw!.s)) s.kws.push(m.kw);
		if (!m.quote) s.quote = false;
		if (end != null && end > col) s.end = Math.max(s.end ?? 0, end);
	};
	for (const m of marks) {
		if (m.note) {
			const col = layout.cols.findIndex((c) => c.cells.some((x) => x.note === m.note));
			if (col >= 0) add(col, m);
			continue;
		}
		if (!m.seg) continue;
		const i = m.i ? (m.i[ed] >= 0 ? m.i[ed] : 0) : 0;
		const col = columnOf(layout, m.seg, i);
		if (col == null) continue;
		const end = m.to ? layout.segCol.get(m.to) : undefined;
		// a quotation already marked by the entry's own seal adds nothing
		add(col, m, end);
	}
	// an entry on the whole of a 卷 stands over its heading
	const title = layout.cols.findLastIndex((c, k) => c.kind === 'title' && k < 12);
	if (title >= 0) for (const m of headings) add(title, m);
	return [...byCol.values()].sort((a, b) => a.col - b.col);
}

/** the label of a seal: its first keyword, or the number of entries quoting the passage */
export function sealLabel(s: Seal, t: boolean): string {
	if (s.kws.length) return (t ? s.kws[0].t : s.kws[0].s).replace(/[「」“”]/g, '');
	return '';
}

/** a segment's text with its punctuation put back, for reading in a panel */
export function punctuated(st: { s: string; t: string; p?: [number, string][]; q?: [number, string][] }, t: boolean): string {
	const after = new Map(st.p ?? []);
	const before = new Map(st.q ?? []);
	let out = '';
	[...(t ? st.t : st.s)].forEach((c, i) => {
		out += (before.get(i) ?? '') + c + (after.get(i) ?? '');
	});
	return out;
}

const PART_SHORT: Record<string, [string, string]> = { yi: ['周易', '周易'], shi: ['毛诗', '毛詩'], zuo: ['左传', '左傳'], shiji: ['史记', '史記'] };
const NUM = '○一二三四五六七八九';
/** 史記 五 項羽本紀: how an entry of 管錐編 is named */
export function entryName(e: { part: string; k: number; title: { s: string; t: string } }, t: boolean): string {
	const no = [...String(e.k)].map((d) => NUM[Number(d)]).join('');
	return `${PART_SHORT[e.part]?.[t ? 1 : 0] ?? ''} ${no} ${t ? e.title.t : e.title.s}`;
}
