<script lang="ts">
	// 則 strip: 管錐編 has no dates of its own, so the bar under the text shows the 212 則 of 第一冊
	// instead, read right to left like the text: the four classics, the 則 being read, and in seal red
	// the 則 that discuss chapters read in this app.
	import { app } from '#lib/state.svelte.js';
	import { reading } from '#lib/reading.svelte.js';

	const s = app.settings;
	const t = $derived(s.script === 't');
	const zh = (a: string, b: string) => (t ? b : a);
	let W = $state(1000);
	const PAD = 24;
	const chapters = $derived(reading.book?.chapters ?? []);
	const parts = $derived(reading.book?.parts ?? []);
	const GAP = 14; // between parts
	const step = $derived(chapters.length ? (W - 2 * PAD - GAP * (parts.length - 1)) / chapters.length : 0);
	const partIndex = $derived(new Map(parts.map((p, i) => [p.id, i])));
	/** the right edge of a 則's bar */
	const X = (k: number, part: string) => W - PAD - k * step - (partIndex.get(part) ?? 0) * GAP;
	const anchored = $derived(new Set(Object.keys(reading.guanMarks?.entries ?? {})));
	const cur = $derived(reading.chapter?.id ?? '');
	const info = $derived(reading.info);
	let hover = $state<string | null>(null);
	const shown = $derived(chapters.find((c) => c.id === (hover ?? cur)) ?? null);
	const partName = (id: string) => {
		const p = parts.find((x) => x.id === id);
		return p ? (t ? p.t : p.s) : '';
	};
	/** where the 則 discusses chapters read here: their names */
	const discusses = $derived.by(() => {
		const e = shown ? reading.guanMarks?.entries[shown.id] : null;
		if (!e) return [];
		const ids = [...new Set(e.topics.flatMap((tp) => tp.at))];
		return ids.map((id) => {
			const b = reading.catalog?.books[id.split('-')[0]];
			const c = b?.chapters.find((x) => x.id === id);
			return { id, name: b && c ? `${t ? b.t : b.title}·${t ? c.t : c.title}` : id };
		});
	});
</script>

<div class="strip" bind:clientWidth={W}>
	<svg width={W} height="74" role="img" aria-label={zh('则', '則')}>
		{#each parts as p (p.id)}
			{@const list = chapters.filter((c) => c.court === p.id)}
			{@const first = chapters.indexOf(list[0])}
			{@const x0 = X(first, p.id)}
			{@const x1 = X(first + list.length, p.id)}
			<line x1={x1} x2={x0} y1="20" y2="20" class="part" />
			<text x={x0} y="14" class="part-name">{t ? p.t : p.s}<tspan class="n"> {list.length}{zh('则', '則')}</tspan></text>
		{/each}
		{#each chapters as c, k (c.id)}
			{@const x = X(k + 1, c.court ?? '')}
			<rect
				{x}
				y={c.id === cur ? 26 : 32}
				width={Math.max(1.5, step - 1.2)}
				height={c.id === cur ? 40 : 28}
				class:anc={anchored.has(c.id)}
				class:cur={c.id === cur}
				class:hov={c.id === hover}
				role="button"
				tabindex="-1"
				onmouseenter={() => (hover = c.id)}
				onmouseleave={() => (hover = null)}
				onclick={() => reading.open(c.id)}
				onkeydown={() => {}}
			><title>{partName(c.court ?? '')} {c.n} {t ? c.t : c.title}</title></rect>
		{/each}
	</svg>
	{#if shown}
		<div class="now">
			<span class="where">{partName(shown.court ?? '')} {shown.n}</span>
			<b>{t ? shown.t : shown.title}</b>
			<span class="kw">{(shown.kw ?? []).map((k) => (t ? k.t : k.s)).join('　')}</span>
			{#if discusses.length}
				<span class="disc">{zh('论及', '論及')}{#each discusses as d (d.id)}<button onclick={() => reading.open(d.id)}>{d.name}</button>{/each}</span>
			{/if}
		</div>
	{/if}
	{#if info && !hover}<div class="page">{zh('三联本第', '三聯本第')} {info.stats?.page} {zh('页', '頁')}</div>{/if}
</div>

<style>
	.strip {
		--ink-soft: var(--chrome-soft);
		position: relative;
		height: 120px;
		background: var(--chrome);
		color: var(--chrome-ink);
		border-top: 2px solid var(--accent);
		overflow: hidden;
	}
	svg {
		display: block;
		margin-top: 6px;
	}
	.part {
		stroke: var(--chrome-soft);
	}
	.part-name {
		font-size: 12px;
		fill: var(--chrome-ink);
		text-anchor: end;
		letter-spacing: 0.1em;
	}
	.part-name .n {
		fill: var(--chrome-soft);
		font-size: 10px;
	}
	rect {
		fill: var(--chrome-soft);
		opacity: 0.45;
		cursor: pointer;
	}
	rect.anc {
		fill: var(--guan);
		opacity: 0.95;
	}
	rect.hov {
		opacity: 1;
		fill: var(--chrome-ink);
	}
	rect.cur {
		fill: var(--gold);
		opacity: 1;
	}
	.now {
		position: absolute;
		left: 24px;
		right: 24px;
		bottom: 10px;
		display: flex;
		gap: 10px;
		align-items: baseline;
		font-size: 13px;
		white-space: nowrap;
		overflow: hidden;
		direction: rtl;
		justify-content: flex-start;
	}
	.now > * {
		direction: ltr;
	}
	.where {
		color: var(--chrome-soft);
	}
	.now b {
		font-size: 16px;
		color: var(--gold);
		font-weight: 600;
	}
	.kw {
		color: var(--chrome-ink);
		opacity: 0.85;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.disc {
		color: var(--chrome-soft);
	}
	.disc button {
		background: none;
		border: 1px solid var(--guan);
		color: #f3b3a8;
		border-radius: 3px;
		margin-left: 6px;
		font-size: 12px;
		cursor: pointer;
		font-family: var(--font);
	}
	.page {
		position: absolute;
		top: 4px;
		left: 24px;
		font-size: 11px;
		color: var(--chrome-soft);
	}
</style>
