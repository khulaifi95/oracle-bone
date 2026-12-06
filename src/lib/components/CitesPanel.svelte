<script lang="ts">
	// 引書: the books a 則 of 管錐編 names, and how often; each opens where it is first named.
	import { app } from '#lib/state.svelte.js';
	import { reading } from '#lib/reading.svelte.js';

	const s = app.settings;
	const t = $derived(s.script === 't');
	const zh = (a: string, b: string) => (t ? b : a);
	type Cite = { t: string; s: string; count: number; first: string };
	const cites = $derived(((reading.chapter?.stats?.cites as Cite[] | undefined) ?? []).filter((c) => c.t.length > 0));
	const total = $derived(cites.reduce((n, c) => n + c.count, 0));
</script>

<div class="cites">
	{#if cites.length}
		<p class="lead">{zh(`本则称引书名 ${cites.length} 种，共 ${total} 次。点书名到首次出现处。`, `本則稱引書名 ${cites.length} 種，共 ${total} 次。點書名到首次出現處。`)}</p>
		<div class="list">
			{#each cites as c (c.t)}
				<button onclick={() => app.goto(c.first)} style="--w:{Math.min(1, c.count / (cites[0]?.count || 1))}">《{t ? c.t : c.s}》<i>{c.count}</i></button>
			{/each}
		</div>
	{:else if reading.chapter?.segs[0]?.k === 'missing'}
		<p class="lead">{zh('全文导入后，此处列出本则所引各书。', '全文導入後，此處列出本則所引各書。')}</p>
	{:else}
		<p class="lead">{zh('本则未称引书名。', '本則未稱引書名。')}</p>
	{/if}
</div>

<style>
	.cites {
		padding: 10px;
		overflow-y: auto;
		height: 100%;
	}
	.lead {
		font-size: 13.5px;
		color: var(--ink-soft);
		margin: 0 0 10px;
	}
	.list {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
	}
	button {
		border: 1px solid var(--panel-edge);
		background: color-mix(in srgb, var(--guan) calc(var(--w) * 18%), var(--paper));
		border-radius: 3px;
		padding: 2px 7px;
		cursor: pointer;
		font-size: 14px;
		font-family: var(--text-font);
	}
	button:hover {
		border-color: var(--guan);
		color: var(--guan);
	}
	i {
		font-style: normal;
		font-size: 11px;
		color: var(--ink-soft);
		margin-left: 3px;
	}
</style>
