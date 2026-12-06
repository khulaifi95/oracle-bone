<script lang="ts">
	// A 則 of 管錐編 opened over the chapter it discusses, as a scroll of its own.
	import { app } from '#lib/state.svelte.js';
	import { reading } from '#lib/reading.svelte.js';
	import { loadGuanzhui } from '#lib/data.js';
	import { entryName } from '#lib/guan.js';
	import type { Chapter } from '#lib/types.js';
	import Scroll from './Scroll.svelte';

	const s = app.settings;
	const t = $derived(s.script === 't');
	const zh = (a: string, b: string) => (t ? b : a);
	const gz = $derived(reading.catalog?.books.guanzhui ?? null);
	const id = $derived(app.guanWide);
	let ch = $state<Chapter | null>(null);
	$effect(() => {
		const want = id;
		ch = null;
		const info = want ? gz?.chapters.find((c) => c.id === want) : null;
		if (info) loadGuanzhui(info, info.court ?? '').then((x) => want === app.guanWide && (ch = x));
	});
	const entry = $derived(id ? reading.guanMarks?.entries[id] : null);
	const name = $derived(entry ? entryName(entry, t) : (gz?.chapters.find((c) => c.id === id)?.t ?? ''));
	const extra = $derived({
		punct: 'full' as const,
		markKinds: ['fn'],
		labels: { fn: zh('原注', '原注') },
		zdLabel: (zd: string) => zh(`增订${zd}`, `增訂${zd}`),
		bookTitle: zh('管锥编', '管錐編'),
		juanZh: '',
		headingNo: '',
		notesMode: 'inline' as const,
		notes: { ...s.notes, fn: true },
		jz: undefined
	});
	/** in the pane, the classic's words a section quotes bring the reader to that passage */
	function onclick(e: MouseEvent) {
		const el = (e.target as HTMLElement).closest<HTMLElement>('.c');
		const ref = el?.dataset.tag === 'q' ? el.dataset.ref : null;
		if (!ref) return;
		const m = reading.marks.find((x) => x.quote === ref);
		if (m?.seg) app.goto(m.seg);
	}
	function close() {
		app.guanWide = null;
	}
	function read() {
		const target = id;
		app.guanWide = null;
		if (target) reading.open(target);
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

<div class="wide">
	<header>
		<span class="yin">管</span>
		<b>{name}</b>
		<span class="kw">{(gz?.chapters.find((c) => c.id === id)?.kw ?? []).map((k) => (t ? k.t : k.s)).join('　')}</span>
		<button onclick={read}>{zh('在管锥编中读', '在管錐編中讀')}</button>
		<button onclick={close} aria-label={zh('收起', '收起')}>✕</button>
	</header>
	<div class="body">
		{#if ch}
			{#key ch.id}
				<Scroll chapter={ch} ed="d" id="guan" {extra} title={zh('管锥编', '管錐編')} {onclick} />
			{/key}
		{:else}
			<p class="msg">{zh('展卷中……', '展卷中……')}</p>
		{/if}
	</div>
</div>

<style>
	.wide {
		height: 100%;
		display: grid;
		grid-template-rows: auto 1fr;
		background: var(--stage);
	}
	header {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 12px;
		background: var(--panel-2);
		border-bottom: 1px solid var(--panel-edge);
		white-space: nowrap;
		overflow: hidden;
	}
	.yin {
		width: 20px;
		height: 20px;
		line-height: 20px;
		text-align: center;
		font-size: 13px;
		color: var(--paper);
		background: var(--guan);
		border-radius: 2px;
		font-family: var(--font-song);
	}
	b {
		font-size: 16px;
	}
	.kw {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--ink-soft);
		font-size: 13px;
	}
	header button {
		border: 1px solid var(--panel-edge);
		background: var(--paper);
		border-radius: 3px;
		padding: 2px 9px;
		cursor: pointer;
		font-family: var(--font);
	}
	.body {
		min-height: 0;
		position: relative;
	}
	.msg {
		color: var(--chrome-ink);
		text-align: center;
		margin-top: 40px;
	}
</style>
