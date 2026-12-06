<script lang="ts">
	// 經文: in 管錐編, the passage of the classic each section opens by quoting, with its 注 and 疏,
	// and a way into the chapter when the passage is one read in this app.
	import { app } from '#lib/state.svelte.js';
	import { reading } from '#lib/reading.svelte.js';
	import { loadJing } from '#lib/data.js';
	import type { JingPassage, ST } from '#lib/types.js';

	const s = app.settings;
	const t = $derived(s.script === 't');
	const zh = (a: string, b: string) => (t ? b : a);
	const ch = $derived(reading.chapter);
	const part = $derived(reading.info?.court ?? '');

	let jing = $state<{ book: ST; base: Record<string, { h: ST; page: string; app?: string }>; passages: Record<string, JingPassage> } | null>(null);
	$effect(() => {
		const p = part;
		jing = null;
		if (p) loadJing(p).then((x) => p === part && (jing = x));
	});

	/** the sections of this 則 that open with the classic's words */
	const lemmas = $derived.by(() => {
		const out: { id: string; seg: string; para: number; text: string }[] = [];
		for (const sg of ch?.segs ?? [])
			for (const [i, len, type, ref] of sg.d.g ?? [])
				if (type === 'q') out.push({ id: ref, seg: sg.id, para: sg.para, text: [...(t ? sg.d.t : sg.d.s)].slice(i, i + len).join('') });
		return out;
	});
	/** the section being read: the one chosen, or the last to begin at or before the current sentence */
	const current = $derived.by(() => {
		if (app.lemma && lemmas.some((l) => l.id === app.lemma)) return app.lemma;
		const para = ch?.segs.find((x) => x.id === app.seg)?.para ?? 1;
		let best: string | null = lemmas[0]?.id ?? null;
		for (const l of lemmas) if (l.para <= para) best = l.id;
		return best;
	});
	const passage = $derived(current ? (jing?.passages[current] ?? null) : null);
	const base = $derived(ch ? (jing?.base[ch.id] ?? null) : null);

	/** a paragraph of the passage as pieces, the quotation marked */
	function pieces(p: JingPassage['paras'][number], hit: JingPassage['hit']) {
		const [p0, s0, p1, e1] = hit;
		const from = p.i === p0 ? s0 : p.i > p0 && p.i <= p1 ? 0 : -1;
		const to = p.i === p1 ? e1 : p.i < p1 && p.i >= p0 ? Infinity : -1;
		const out: { k: 'j' | 'z'; text: string; hit: boolean }[] = [];
		let pos = 0;
		for (const [k, tt, ss] of p.runs) {
			const str = t ? tt : ss;
			const chars = [...str];
			const a = Math.max(0, Math.min(chars.length, from - pos));
			const b = Math.max(0, Math.min(chars.length, to - pos));
			if (from < 0 || b <= a) out.push({ k, text: str, hit: false });
			else {
				if (a > 0) out.push({ k, text: chars.slice(0, a).join(''), hit: false });
				out.push({ k, text: chars.slice(a, b).join(''), hit: true });
				if (b < chars.length) out.push({ k, text: chars.slice(b).join(''), hit: false });
			}
			pos += chars.length;
		}
		return out;
	}
	function pick(id: string, seg: string) {
		app.lemma = id;
		app.goto(seg);
	}
	function openApp(ref: string) {
		const [chId, seg] = ref.split('/');
		reading.open(chId, seg ?? null).then(() => seg && requestAnimationFrame(() => app.goto(seg)));
	}
	const appName = (ref: string) => {
		const chId = ref.split('/')[0];
		const b = reading.catalog?.books[chId.split('-')[0]];
		const c = b?.chapters.find((x) => x.id === chId);
		return b && c ? `${t ? b.t : b.title}·${t ? c.t : c.title}` : chId;
	};
</script>

<div class="jing">
	{#if jing}
		<p class="src">
			{t ? jing.book.t : jing.book.s}{#if base}　<b>{t ? base.h.t : base.h.s}</b>{/if}
			{#if base?.app}<button class="open" onclick={() => openApp(base.app!)}>{zh('在史读中读', '在史讀中讀')} {appName(base.app)}</button>{/if}
		</p>
	{/if}
	{#if lemmas.length}
		<ol class="lemmas">
			{#each lemmas as l (l.id)}
				<li class:on={l.id === current}>
					<button onclick={() => pick(l.id, l.seg)}>「{l.text.length > 26 ? l.text.slice(0, 26) + '……' : l.text}」</button>
				</li>
			{/each}
		</ol>
	{:else if ch?.segs[0]?.k === 'missing'}
		<p class="empty">{zh('全文导入后，此处列出本则各段所引经文，并对照原书。', '全文導入後，此處列出本則各段所引經文，並對照原書。')}</p>
	{:else}
		<p class="empty">{zh('本则段首未检出所引经文。', '本則段首未檢出所引經文。')}</p>
	{/if}

	{#if current}
		{#if passage}
			<section>
				<h3>{t ? passage.h.t : passage.h.s}</h3>
				{#each passage.paras as p (p.i)}
					<p>
						{#if p.cutA}…{/if}{#each pieces(p, passage.hit) as x, k (k)}<span class={x.k} class:hit={x.hit}>{x.text}</span>{/each}{#if p.cutB}…{/if}
					</p>
				{/each}
				{#if passage.app}
					<button class="open" onclick={() => openApp(passage.app!)}>{zh('在史读中读此处', '在史讀中讀此處')}：{appName(passage.app)}</button>
				{/if}
			</section>
		{:else if jing}
			<p class="empty">{zh('原书中未找到这几句：多半是钱氏引他书起段，或文字与今本有出入。', '原書中未找到這幾句：多半是錢氏引他書起段，或文字與今本有出入。')}</p>
		{/if}
	{/if}
	<p class="foot">{zh('经文、注、疏据维基文库录文，与钱氏所据本偶有异文。朱色是本段所引的话。', '經文、注、疏據維基文庫錄文，與錢氏所據本偶有異文。朱色是本段所引的話。')}</p>
</div>

<style>
	.jing {
		padding: 10px;
		overflow-y: auto;
		height: 100%;
	}
	.src {
		font-size: 14px;
		color: var(--ink-soft);
		margin: 0 0 8px;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 6px;
	}
	.src b {
		color: var(--ink);
	}
	.lemmas {
		margin: 0 0 10px;
		padding-left: 22px;
		font-size: 14px;
	}
	.lemmas li {
		margin: 2px 0;
		color: var(--ink-soft);
	}
	.lemmas button {
		border: none;
		background: none;
		padding: 1px 2px;
		text-align: left;
		cursor: pointer;
		font-family: var(--text-font);
		font-size: 14.5px;
		color: var(--ink-note);
		line-height: 1.5;
	}
	.lemmas li.on button {
		color: var(--guan);
		font-weight: 600;
	}
	section {
		background: var(--paper);
		border: 1px solid var(--panel-edge);
		border-radius: 4px;
		padding: 8px 10px;
	}
	h3 {
		margin: 0 0 6px;
		font-size: 13px;
		color: var(--ink-soft);
		font-weight: 400;
		letter-spacing: 0.1em;
	}
	section p {
		margin: 6px 0;
		line-height: 1.9;
		font-size: 15.5px;
		font-family: var(--text-font);
	}
	.z {
		font-size: 13px;
		color: var(--ink-note);
	}
	.hit {
		color: var(--guan);
		background: var(--accent-soft);
	}
	.open {
		border: 1px solid var(--panel-edge);
		background: var(--panel-2);
		border-radius: 3px;
		padding: 2px 8px;
		cursor: pointer;
		font-size: 13px;
		font-family: var(--font);
		margin-top: 4px;
	}
	.open:hover {
		color: var(--guan);
		border-color: var(--guan);
	}
	.empty,
	.foot {
		font-size: 13px;
		color: var(--ink-soft);
		line-height: 1.7;
	}
</style>
