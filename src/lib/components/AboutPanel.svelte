<script lang="ts">
	// 凡例: how to read the marks, and where every text comes from.
	import { app } from '#lib/state.svelte.js';
	import { reading } from '#lib/reading.svelte.js';
	import { entryName } from '#lib/guan.js';

	const t = $derived(app.settings.script === 't');
	const book = $derived(reading.book);
	const eds = $derived(reading.editions ? Object.values(reading.editions) : []);
	const read = (x: { s: string; t: string } | undefined) => (x ? (t ? x.t : x.s) : '');
	const firstNote = $derived(book?.notes[0]);
	const zh = (a: string, b: string) => (t ? b : a);
	const bookWide = $derived(reading.guanMarks?.books[reading.bookId] ?? []);
	const gzName = (id: string | null) => {
		const e = id ? reading.guanMarks?.entries[id] : null;
		return e ? entryName(e, t) : '';
	};
</script>

<div class="about">
	<h3>{t ? '凡例' : '凡例'}</h3>
	{#if reading.commentary}
	<ul class="legend">
		<li><span class="m tq">乾</span>{zh('各段开头所引经文：左侧朱线，点击在“经文”栏对照原书', '各段開頭所引經文：左側朱線，點擊在「經文」欄對照原書')}</li>
		<li><span class="lab zd">{zh('增订四', '增訂四')}</span>{zh('作者后来的增订，三联本已排入各则；此处低一格另起，前标增订次第', '作者後來的增訂，三聯本已排入各則；此處低一格另起，前標增訂次第')}</li>
		<li><span class="lab fnl">{zh('原注', '原注')}</span>{zh('原书页下的外文出处，正文只留色点，点击在左栏展开', '原書頁下的外文出處，正文只留色點，點擊在左欄展開')}</li>
		<li><span class="m w">Aufheben</span>{zh('外文横置，如直排书中的西文', '外文橫置，如直排書中的西文')}</li>
	</ul>
	<p class="small">{read(book?.notesLead)}</p>
	<h3>{zh('本书', '本書')}</h3>
	<section>
		<p class="small">{read(book?.data)}</p>
		<p class="small">{reading.guanLocal ? zh('本机已导入全文。', '本機已導入全文。') : zh('本机尚未导入全文：现只显示各则题目与目次所列各题。', '本機尚未導入全文：現只顯示各則題目與目次所列各題。')}</p>
		<p class="small">{zh('下方“则”栏右起依次是周易、毛诗、左传、史记四种；朱色各则论及本应用所读的篇章，点开可见各题所论之处。', '下方「則」欄右起依次是周易、毛詩、左傳、史記四種；朱色各則論及本應用所讀的篇章，點開可見各題所論之處。')}</p>
	</section>
	{:else}
	<ul class="legend">
		<li><span class="m tp">{book?.legend.person[t ? 0 : 1]}</span>{t ? '人名：左側直線' : '人名：左侧直线'}</li>
		<li><span class="m tl">{book?.legend.place[t ? 0 : 1]}</span>{t ? '地名：左側虛線' : '地名：左侧虚线'}</li>
		<li><span class="m v">己</span>{t ? '兩本異文：字旁橙色短豎，點擊查看；楔形表示他本此處多字' : '两本异文：字旁橙色短竖，点击查看；楔形表示他本此处多字'}</li>
		<li><span class="m r">之</span>{t ? `${reading.editions?.d.short ?? ''}錄文缺字，據${reading.editions?.j.short ?? ''}補` : `${reading.editions?.d.short ?? ''}录文缺字，据${reading.editions?.j.short ?? ''}补`}</li>
		<li><span class="m qb">玄</span>{t ? '缺筆避諱：殿本刻作缺末筆，避康熙、乾隆名諱' : '缺笔避讳：殿本刻作缺末笔，避康熙、乾隆名讳'}</li>
		<li><span class="m del">而</span>{t ? `點校本刪去之字（${reading.editions?.j.short ?? ''}）` : `点校本删去之字（${reading.editions?.j.short ?? ''}）`}</li>
		<li><span class="m add">也</span>{t ? '點校本補字，懸停可見' : '点校本补字，悬停可见'}</li>
		{#if firstNote}<li><span class="lab">{t ? firstNote.t : firstNote.s}</span>{t ? '雙行小注，點擊在左欄展開' : '双行小注，点击在左栏展开'}</li>{/if}
		{#if book?.jingzhuan}<li><span class="lab jz">{t ? '經' : '经'}</span>{t ? '經、傳各以陰文標起；點「經」字看三傳' : '经、传各以阴文标起；点“经”字看三传'}</li>{/if}
		{#if book?.subheadings}<li><span class="lab src">江表傳</span>{t ? '裴注所引之書；「注」欄可按書檢看' : '裴注所引之书；“注”栏可按书检看'}</li>{/if}
	</ul>
	<p class="small">{read(book?.calendar.note)}</p>
	{#if reading.guanMarks}
		<h3>{zh('管锥', '管錐')}</h3>
		<p class="small">
			<span class="yin">管</span>{zh('钱锺书《管锥编》第一册论及之处：朱印标在所论文句上方，印下是该则的题目，点击在“管锥”栏展开；空心印是该则开头所引的经文。上方“管锥”可关闭。', '錢鍾書《管錐編》第一冊論及之處：朱印標在所論文句上方，印下是該則的題目，點擊在「管錐」欄展開；空心印是該則開頭所引的經文。上方「管錐」可關閉。')}
		</p>
		{#each [...new Set(bookWide.map((m) => m.entry))] as id (id)}
			<p class="small"><b>{gzName(id)}</b>{zh('论全书', '論全書')}：{bookWide.filter((m) => m.entry === id && m.kw).map((m) => (t ? m.kw!.t : m.kw!.s)).join('、')}</p>
		{/each}
	{/if}
	{/if}

	<h3>{t ? '版本' : '版本'}</h3>
	{#each eds as e (e.id)}
		<section>
			<b>{t ? e.t : e.name}</b> <span class="small">{e.date}</span>
			<p>{e.full}</p>
			<p class="small">{e.layout.desc}</p>
			<p class="small">{t ? '錄文' : '录文'}：<a href={e.source.url} target="_blank" rel="noreferrer">{e.source.name}</a>（{e.source.licence}）。{e.source.basis}</p>
		</section>
	{/each}

	{#if !reading.commentary}
	<h3>{t ? '對讀與地圖' : '对读与地图'}</h3>
	<section>
		<p class="small">{read(book?.parallels.sources)}</p>
		<p class="small">
			{t ? '底圖據' : '底图据'} <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>{read(book?.map?.about)}
		</p>
		<p class="small">{read(book?.data)}</p>
	</section>
	{/if}
	<h3>{t ? '操作' : '操作'}</h3>
	<p class="small">
		{t
			? '卷軸：滾輪或拖動捲軸左右移動。線裝：← → 鍵或滾輪翻葉。點擊人名、地名、小注、異文，左欄顯示詳情；點擊時間軸上的事件跳至該段。'
			: '卷轴：滚轮或拖动卷轴左右移动。线装：← → 键或滚轮翻叶。点击人名、地名、小注、异文，左栏显示详情；点击时间轴上的事件跳至该段。'}
	</p>
</div>

<style>
	.m.tq {
		border-left: 2px solid var(--quote-line);
		padding-left: 3px;
	}
	.m.w {
		font-family: Georgia, serif;
		font-size: 12px;
	}
	.lab.zd {
		background: var(--n-zd) !important;
	}
	.lab.fnl {
		background: #5b6b7a !important;
	}
	.yin {
		display: inline-block;
		width: 17px;
		height: 17px;
		line-height: 17px;
		text-align: center;
		font-size: 11px;
		color: #fff;
		background: var(--guan);
		border-radius: 2px;
		margin-right: 5px;
	}
	.about {
		padding: 10px 12px;
		overflow-y: auto;
		height: 100%;
		font-size: 14.5px;
		line-height: 1.7;
	}
	h3 {
		font-size: 14.5px;
		letter-spacing: 0.3em;
		color: var(--accent);
		margin: 14px 0 6px;
	}
	h3:first-child {
		margin-top: 0;
	}
	section {
		background: var(--paper);
		border: 1px solid var(--panel-edge);
		border-radius: 4px;
		padding: 6px 10px;
		margin-bottom: 8px;
	}
	p {
		margin: 4px 0;
	}
	.small {
		font-size: 13px;
		color: var(--ink-note);
	}
	a {
		color: var(--place-line);
	}
	.legend {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.lab.jz {
		background: var(--ink);
	}
	.lab.src {
		background: none;
		color: var(--n-pei);
		border: 1px solid var(--n-pei);
	}
	.legend li {
		display: flex;
		gap: 10px;
		align-items: center;
		padding: 2px 0;
	}
	.m {
		position: relative;
		display: inline-block;
		width: 3.2em;
		text-align: center;
		font-size: 15px;
	}
	.m.tp {
		border-left: 1.5px solid var(--name-line);
	}
	.m.tl {
		border-left: 1.5px dashed var(--place-line);
	}
	.m.v::after {
		content: '';
		position: absolute;
		right: 0.8em;
		top: 20%;
		bottom: 20%;
		width: 3px;
		border-radius: 2px;
		background: var(--var-dot);
	}
	.m.r {
		text-decoration: underline dotted var(--ink-soft);
	}
	.m.qb::before {
		content: '';
		position: absolute;
		right: 1em;
		bottom: 2px;
		width: 5px;
		height: 5px;
		border-right: 1.5px solid var(--var-dot);
		border-bottom: 1.5px solid var(--var-dot);
	}
	.m.del {
		color: var(--ink-soft);
	}
	.m.add::after {
		content: '⁺';
		color: var(--accent);
	}
	.lab {
		width: 3.2em;
		text-align: center;
		background: var(--ink-note);
		color: var(--paper);
		font-size: 12px;
		border-radius: 2px;
	}
</style>
