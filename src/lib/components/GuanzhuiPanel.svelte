<script lang="ts">
	// 管錐: what 錢鍾書's 管錐編 says about the chapter being read. Its entries on the chapter, the
	// keywords whose passages carry a seal in the margin, and the entry's own words when its text has
	// been imported on this computer.
	import { app } from '#lib/state.svelte.js';
	import { reading } from '#lib/reading.svelte.js';
	import { loadGuanzhui } from '#lib/data.js';
	import { entryName, punctuated } from '#lib/guan.js';
	import type { Chapter, GuanMark } from '#lib/types.js';

	const s = app.settings;
	const t = $derived(s.script === 't');
	const zh = (a: string, b: string) => (t ? b : a);
	const M = $derived(reading.guanMarks);
	const gz = $derived(reading.catalog?.books.guanzhui ?? null);

	/** the entries marked in this chapter, in the order their first mark comes */
	const here = $derived.by(() => {
		const out = new Map<string, { id: string; marks: GuanMark[] }>();
		for (const m of reading.marks) {
			const id = m.entry ?? m.ref ?? '';
			const x = out.get(id) ?? { id, marks: [] };
			x.marks.push(m);
			out.set(id, x);
		}
		for (const m of M?.headings[reading.chapter?.id ?? ''] ?? []) {
			const id = m.entry ?? '';
			const x = out.get(id) ?? { id, marks: [] };
			x.marks.push(m);
			out.set(id, x);
		}
		return [...out.values()];
	});
	/** entries on the whole book (shown in every chapter) */
	const bookWide = $derived(M?.books[reading.bookId] ?? []);
	const entryOf = (id: string) => M?.entries[id] ?? null;
	const elsewhereOf = (id: string) => M?.elsewhere.find((e) => e.id === id) ?? null;
	const nameOf = (id: string) => {
		const e = entryOf(id);
		if (e) return entryName(e, t);
		const x = elsewhereOf(id);
		return x ? (t ? x.title.t : x.title.s) : id;
	};

	const sel = $derived(app.guan && (entryOf(app.guan) || elsewhereOf(app.guan)) ? app.guan : (here[0]?.id ?? null));

	// the chosen entry's text, when it has been imported here
	let text = $state<Chapter | null>(null);
	$effect(() => {
		const id = sel;
		text = null;
		const info = id ? gz?.chapters.find((c) => c.id === id) : null;
		if (!info) return;
		loadGuanzhui(info, info.court ?? '').then((ch) => {
			if (sel === id) text = ch.stats?.missing ? null : ch;
		});
	});
	/** the paragraphs to show: the section quoting the passage being read, or the entry's opening */
	const preview = $derived.by(() => {
		const ch = text;
		if (!ch || !sel) return [];
		const quote = reading.marks.find((m) => m.entry === sel && m.quote && m.seg === app.seg)?.quote ?? reading.marks.find((m) => m.entry === sel && m.quote)?.quote;
		const para = quote ? Number(quote.split('.')[1]) : 1;
		const segs = ch.segs.filter((x) => x.para === para);
		return [{ para, text: segs.map((x) => punctuated(x.d, t)).join('') }];
	});

	function goto(m: GuanMark) {
		if (m.seg) app.goto(m.seg);
	}
	function readEntry(id: string) {
		const para = preview[0]?.para;
		reading.open(id, para && text ? `${text.juan}.${para}.1` : null);
	}
</script>

<div class="guan">
	{#if !M}
		<p class="empty">{zh('管锥编的资料未载入。', '管錐編的資料未載入。')}</p>
	{:else}
		<p class="lead">
			{zh('钱锺书《管锥编》论及本篇之处。正文上方的朱印「管」标出所论的文句，印下是该则的题目；空心印是该则引用的经文。', '錢鍾書《管錐編》論及本篇之處。正文上方的朱印「管」標出所論的文句，印下是該則的題目；空心印是該則引用的經文。')}
		</p>
		{#if !here.length}
			<p class="empty">{zh('第一册未有专论本篇的一则。', '第一冊未有專論本篇的一則。')}</p>
		{/if}
		{#each here as x (x.id)}
			{@const e = entryOf(x.id)}
			{@const other = elsewhereOf(x.id)}
			<section class:on={x.id === sel}>
				<button class="title" onclick={() => (app.guan = x.id)}>
					<span class="yin">管</span>{nameOf(x.id)}
					{#if other}<small>{zh(`第${'一二三四'[other.vol - 1]}册`, `第${'一二三四'[other.vol - 1]}冊`)}</small>{/if}
				</button>
				<ul class="kws">
					{#each x.marks.filter((m) => m.kw) as m, k (k)}
						<li><button onclick={() => goto(m)} disabled={!m.seg}>{t ? m.kw!.t : m.kw!.s}</button></li>
					{/each}
					{#if x.marks.some((m) => m.quote)}
						<li class="q">{zh(`另引本篇经文 ${x.marks.filter((m) => m.quote).length} 处`, `另引本篇經文 ${x.marks.filter((m) => m.quote).length} 處`)}</li>
					{/if}
				</ul>
				{#if x.id === sel}
					{#if e}
						<p class="all">
							{zh('本则各题：', '本則各題：')}{e.topics.map((tp) => (t ? tp.kw.t : tp.kw.s)).join('　')}
						</p>
						{#if text}
							{#each preview as p (p.para)}
								<blockquote>{p.text}</blockquote>
							{/each}
							<div class="acts">
								<button onclick={() => (app.guanWide = x.id)}>{zh('展开全则', '展開全則')}</button>
								<button onclick={() => readEntry(x.id)}>{zh('在管锥编中读', '在管錐編中讀')}</button>
							</div>
						{:else}
							<p class="note">
								{reading.guanLocal
									? zh('载入中……', '載入中……')
									: zh('全文未导入：在本机执行 npm run guanzhui，指向自己的管锥编 PDF，此处即显示钱氏原文。', '全文未導入：在本機執行 npm run guanzhui，指向自己的管錐編 PDF，此處即顯示錢氏原文。')}
							</p>
							<div class="acts"><button onclick={() => reading.open(x.id)}>{zh('在管锥编中看本则', '在管錐編中看本則')}</button></div>
						{/if}
					{:else if other}
						<p class="note">{zh(`此则在《管锥编》第${'一二三四'[other.vol - 1]}册，现只有第一册，故只列题目。`, `此則在《管錐編》第${'一二三四'[other.vol - 1]}冊，現只有第一冊，故只列題目。`)}</p>
					{/if}
				{/if}
			</section>
		{/each}
		{#if bookWide.length}
			<h4>{zh('论及全书', '論及全書')}</h4>
			{#each [...new Set(bookWide.map((m) => m.entry ?? ''))] as id (id)}
				<section class:on={id === sel}>
					<button class="title" onclick={() => (app.guan = id)}><span class="yin">管</span>{nameOf(id)}</button>
					<ul class="kws">
						{#each bookWide.filter((m) => m.entry === id && m.kw) as m, k (k)}<li><span>{t ? m.kw!.t : m.kw!.s}</span></li>{/each}
					</ul>
					{#if id === sel && text}
						{#each preview as p (p.para)}<blockquote>{p.text}</blockquote>{/each}
						<div class="acts">
							<button onclick={() => (app.guanWide = id)}>{zh('展开全则', '展開全則')}</button>
							<button onclick={() => readEntry(id)}>{zh('在管锥编中读', '在管錐編中讀')}</button>
						</div>
					{/if}
				</section>
			{/each}
		{/if}
	{/if}
</div>

<style>
	.guan {
		padding: 10px;
		overflow-y: auto;
		height: 100%;
	}
	.lead,
	.empty,
	.note {
		font-size: 13.5px;
		color: var(--ink-soft);
		line-height: 1.7;
		margin: 4px 0 10px;
	}
	section {
		background: var(--paper);
		border: 1px solid var(--panel-edge);
		border-radius: 4px;
		padding: 8px 10px;
		margin-bottom: 10px;
	}
	section.on {
		border-color: var(--guan);
		box-shadow: 0 0 0 1px var(--guan);
	}
	.title {
		display: flex;
		align-items: center;
		gap: 8px;
		border: none;
		background: none;
		padding: 0;
		font-size: 16px;
		font-weight: 600;
		color: var(--ink);
		cursor: pointer;
		font-family: var(--font);
		text-align: left;
	}
	.title small {
		font-weight: 400;
		font-size: 12px;
		color: var(--ink-soft);
	}
	.yin {
		flex: none;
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
	.kws {
		list-style: none;
		margin: 6px 0 0 28px;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 4px 6px;
	}
	.kws button,
	.kws span {
		border: 1px solid color-mix(in srgb, var(--guan) 40%, transparent);
		color: var(--guan);
		background: none;
		border-radius: 3px;
		padding: 1px 6px;
		font-size: 13.5px;
		cursor: pointer;
		font-family: var(--font);
	}
	.kws span {
		cursor: default;
	}
	.kws button:disabled {
		cursor: default;
		opacity: 0.8;
	}
	.kws .q {
		font-size: 12.5px;
		color: var(--ink-soft);
		align-self: center;
	}
	.all {
		font-size: 13px;
		color: var(--ink-note);
		margin: 8px 0 4px;
		line-height: 1.7;
	}
	blockquote {
		margin: 8px 0;
		padding: 6px 10px;
		border-left: 3px solid var(--guan);
		background: var(--panel);
		font-family: var(--text-font);
		font-size: 15px;
		line-height: 1.9;
		max-height: 340px;
		overflow-y: auto;
		color: var(--ink);
	}
	.acts {
		display: flex;
		gap: 6px;
		margin-top: 6px;
	}
	.acts button {
		border: 1px solid var(--panel-edge);
		background: var(--panel-2);
		border-radius: 3px;
		padding: 3px 9px;
		cursor: pointer;
		font-size: 13px;
		font-family: var(--font);
	}
	.acts button:hover {
		border-color: var(--guan);
		color: var(--guan);
	}
	h4 {
		margin: 14px 0 6px;
		font-size: 14px;
		color: var(--ink);
		letter-spacing: 0.1em;
	}
</style>
