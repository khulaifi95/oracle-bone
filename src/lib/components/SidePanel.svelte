<script lang="ts">
	// The left column: the context layers for the current passage.
	import { app, type Panel } from '#lib/state.svelte.js';
	import MapPanel from './MapPanel.svelte';
	import PeoplePanel from './PeoplePanel.svelte';
	import ParallelPanel from './ParallelPanel.svelte';
	import VariantsPanel from './VariantsPanel.svelte';
	import NotePanel from './NotePanel.svelte';
	import SanzhuanPanel from './SanzhuanPanel.svelte';
	import { reading } from '#lib/reading.svelte.js';
	import AboutPanel from './AboutPanel.svelte';
	import GuanzhuiPanel from './GuanzhuiPanel.svelte';
	import JingwenPanel from './JingwenPanel.svelte';
	import CitesPanel from './CitesPanel.svelte';

	const s = app.settings;
	const t = $derived(s.script === 't');
	const ALL: { id: Panel; s: string; t: string }[] = [
		{ id: 'map', s: '舆图', t: '輿圖' },
		{ id: 'people', s: '人物', t: '人物' },
		{ id: 'parallel', s: '对读', t: '對讀' },
		{ id: 'sanzhuan', s: '三传', t: '三傳' },
		{ id: 'variants', s: '校勘', t: '校勘' },
		{ id: 'note', s: '注', t: '注' },
		{ id: 'guan', s: '管锥', t: '管錐' },
		{ id: 'about', s: '凡例', t: '凡例' }
	];
	// 管錐編 has no map, people or editions of its own: its tabs are the classic it reads and the books it names
	const GUAN: { id: Panel; s: string; t: string }[] = [
		{ id: 'jingwen', s: '经文', t: '經文' },
		{ id: 'cites', s: '引书', t: '引書' },
		{ id: 'note', s: '原注', t: '原注' },
		{ id: 'about', s: '凡例', t: '凡例' }
	];
	// 三傳 only for the 春秋; 管錐 where 管錐編 is loaded and its marks are shown
	const TABS = $derived(
		reading.commentary
			? GUAN
			: ALL.filter((x) => (x.id !== 'sanzhuan' || reading.book?.jingzhuan) && (x.id !== 'guan' || (reading.guanMarks && s.guan)))
	);
	const panel = $derived(TABS.some((x) => x.id === s.panel) ? s.panel : TABS[0].id);
	function pick(id: Panel) {
		s.panel = id;
		app.save();
	}
</script>

<aside class="side">
	<nav>
		{#each TABS as tab (tab.id)}
			<button class:on={panel === tab.id} onclick={() => pick(tab.id)}>{t ? tab.t : tab.s}</button>
		{/each}
	</nav>
	<div class="body">
		{#if panel === 'map'}{#if app.mapWide}<div class="placeholder">{t ? '輿圖已展開於右側' : '舆图已展开于右侧'}</div>{:else}<MapPanel />{/if}
		{:else if panel === 'people'}<PeoplePanel />
		{:else if panel === 'parallel'}{#if app.parallelWide}<div class="placeholder">{t ? '對讀已展開於右側' : '对读已展开于右侧'}</div>{:else}<ParallelPanel />{/if}
		{:else if panel === 'variants'}<VariantsPanel />
		{:else if panel === 'note'}<NotePanel />
		{:else if panel === 'sanzhuan'}<SanzhuanPanel />
		{:else if panel === 'guan'}<GuanzhuiPanel />
		{:else if panel === 'jingwen'}<JingwenPanel />
		{:else if panel === 'cites'}<CitesPanel />
		{:else}<AboutPanel />{/if}
	</div>
</aside>

<style>
	.side {
		display: flex;
		flex-direction: column;
		min-height: 0;
		background: var(--panel);
		border-right: 3px solid var(--chrome);
	}
	nav {
		display: flex;
		background: var(--panel-2);
		border-bottom: 1px solid var(--panel-edge);
	}
	nav button {
		flex: 1;
		border: none;
		background: none;
		padding: 10px 0 8px;
		cursor: pointer;
		font-size: 16px;
		letter-spacing: 0.1em;
		white-space: nowrap;
		color: var(--ink-note);
		border-bottom: 3px solid transparent;
	}
	nav button:hover {
		color: var(--ink);
	}
	nav button.on {
		color: var(--accent);
		background: var(--panel);
		border-bottom-color: var(--accent);
		font-weight: 700;
	}
	.body {
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}
	.placeholder {
		padding: 20px;
		color: var(--ink-soft);
		font-size: 13px;
	}
</style>
