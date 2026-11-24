<script lang="ts">
	import DayEditor from '#lib/components/DayEditor.svelte';
	import TimeTabs from '#lib/components/TimeTabs.svelte';
	import {
		addDays,
		formatDay,
		formatMonth,
		formatWeekday,
		isoWeek,
		monthPeriod
	} from '#lib/days.ts';
	import { formatBreak, formatTime } from '#lib/duration.ts';
	import { weekTotals, type WeekTotal } from '#lib/stats.ts';
	import { dayLines, dayWarnings } from '#lib/worktime.ts';
	import type { TimeEntry } from '#lib/server/time.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const dayEntries = $derived(data.entries.filter((e) => e.day === data.day));
	// A fresh editor whenever the day or its saved entries change; a failed save keeps the old one
	const editorKey = $derived(`${data.day}|${dayEntries.map((e) => e.id).join(',')}`);

	const days = $derived(Map.groupBy(data.entries, (e) => e.day) as Map<string, TimeEntry[]>);
	const sum = (list: TimeEntry[]) => list.reduce((s, e) => s + e.hours, 0);
	const byClient = $derived.by(() => {
		const sums = new Map<string, number>();
		for (const e of data.entries) {
			const key = e.topic ? `${e.clientName} · ${e.topic}` : e.clientName;
			sums.set(key, (sums.get(key) ?? 0) + e.hours);
		}
		return [...sums].sort((a, b) => b[1] - a[1]);
	});
	const weeks = $derived(weekTotals(data.month, data.entries));
	// Newest week and day first, so the latest days sit right under the editor; a day keeps its time order
	const weekDays = $derived(
		weeks
			.filter((w) => w.hours)
			.toReversed()
			.map((total) => ({
				total,
				days: [...days].filter(([day]) => isoWeek(day).week === total.week).toReversed()
			}))
	);
	const shortDay = (day: string) => `${day.slice(8)}.${day.slice(5, 7)}.`;
	// Monday to Friday of the week, as far as they fall in the month
	const workweek = (day: string) => {
		const { from, to } = monthPeriod(data.month);
		const { monday } = isoWeek(day);
		const friday = addDays(monday, 4);
		return `${shortDay(monday < from ? from : monday)}–${shortDay(friday > to ? to : friday)}`;
	};
	const workdaysTitle = ({ workdays, off }: WeekTotal) =>
		[
			`${workdays} ${workdays === 1 ? 'Arbeitstag' : 'Arbeitstage'}`,
			...off.map(
				(h) => `${h.day.slice(8)}.${h.day.slice(5, 7)}. ${h.name}${h.regional ? ' (Bayern)' : ''}`
			)
		].join(' · ');
</script>

<div class="head">
	<h1>Zeiten</h1>
	<TimeTabs />
</div>

{#if data.clients.length}
	{#key editorKey}
		<DayEditor
			day={data.day}
			today={data.today}
			clients={data.clients}
			entries={dayEntries}
			copyFrom={data.copyFrom}
			topics={data.suggestions.topics}
			descriptions={data.suggestions.descriptions}
			defaultClientId={data.suggestions.lastClientId}
			submitted={form?.day === data.day ? (form?.rows ?? null) : null}
			problem={form?.day === data.day ? (form?.problem ?? null) : null}
			saved={form?.day === data.day && !!form?.saved}
			canSuggest={data.canSuggest}
		/>
	{/key}
{:else}
	<p class="card muted"><a href="/clients/new">Lege zuerst einen Kunden an.</a></p>
{/if}

<div class="months">
	<a class="button secondary" href="?month={data.previous}" aria-label="Vormonat">‹</a>
	<h2>{formatMonth(data.month)}</h2>
	<a class="button secondary" href="?month={data.next}" aria-label="Folgemonat">›</a>
	<ul class="weeks" aria-label="Stunden je Kalenderwoche">
		{#each weeks as total (total.week)}
			<li class:muted={!total.hours}>
				{#if total.hours}<a href="#kw-{total.week}">KW {total.week}</a>{:else}KW {total.week}{/if}
				<strong>{total.hours ? formatTime(total.hours) : '–'}</strong>
				{@render workdays(total)}
			</li>
		{/each}
	</ul>
</div>

{#snippet workdays(total: WeekTotal)}
	<span
		class="workdays"
		class:regional={total.off.some((h) => h.regional)}
		title={workdaysTitle(total)}
	>
		/{total.workdays}
	</span>
{/snippet}

{#if data.entries.length}
	<div class="card table-wrap">
		<table>
			<thead>
				<tr><th>Zeit</th><th>Thema</th><th>Tätigkeit</th><th class="num">Dauer</th><th></th></tr>
			</thead>
			<tbody>
				{#each weekDays as { total, days: weekList }, i (total.week)}
					{#if i}<tr class="gap"><td colspan="5"></td></tr>{/if}
					<tr class="week" id="kw-{total.week}">
						<td colspan="3">
							KW {total.week}<span class="range">{workweek(weekList[0][0])}</span>
						</td>
						<td class="num">
							<strong>{formatTime(total.hours)}</strong>
							{@render workdays(total)}
						</td>
						<td></td>
					</tr>
					{#each weekList as [day, list] (day)}
						{@const warnings = dayWarnings(list)}
						<tr class="day" class:current={day === data.day}>
							<td colspan="3">
								<a href="?day={day}">{formatWeekday(day)} {formatDay(day)}</a>
								{#if day !== data.day && list.some((e) => !e.invoiceId && !e.billedOutside)}
									<a class="edit" href="?day={day}">bearbeiten</a>
								{/if}
								{#if warnings.length}
									<span class="warn">⚠ {warnings.join(' ')}</span>
								{/if}
							</td>
							<td class="num"><strong>{formatTime(sum(list))}</strong></td>
							<td></td>
						</tr>
						{#each dayLines(list) as line (line.key)}
							{#if line.kind === 'client'}
								<tr class="client">
									<td colspan="3">{line.clientName}</td>
									<td class="num">{formatTime(line.hours)}</td>
									<td></td>
								</tr>
							{:else if line.kind === 'break'}
								<tr class="break">
									<td colspan="5">
										{formatBreak(line.minutes)}
									</td>
								</tr>
							{:else}
								{@const entry = line.entry}
								<tr>
									<td class="nowrap muted">{entry.start ? `${entry.start}–${entry.end}` : ''}</td>
									<td class="nowrap muted">{entry.topic ?? ''}</td>
									<td>{entry.description}</td>
									<td class="num">{formatTime(entry.hours)}</td>
									<td class="num">
										{#if entry.invoiceId}
											<a class="badge paid" href="/invoices/{entry.invoiceId}">
												{entry.invoiceNumber}
											</a>
										{:else if entry.billedOutside}
											<span class="badge paid" title="Außerhalb der App abgerechnet">extern</span>
										{/if}
									</td>
								</tr>
							{/if}
						{/each}
					{/each}
				{/each}
			</tbody>
			<tfoot>
				{#each byClient as [name, hours] (name)}
					<tr class="muted">
						<td colspan="3">{name}</td><td class="num">{formatTime(hours)}</td><td></td>
					</tr>
				{/each}
				<tr>
					<td colspan="3"><strong>Summe</strong></td>
					<td class="num"><strong>{formatTime(sum(data.entries))}</strong></td><td></td>
				</tr>
			</tfoot>
		</table>
	</div>
{:else}
	<p class="muted">Keine Zeiten in diesem Monat.</p>
{/if}

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0;
	}
	.months {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin: 1.75rem 0 0.6rem;
	}
	.months h2 {
		margin: 0;
		min-width: 9rem;
		text-align: center;
	}
	.weeks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1.25rem;
		margin: 0 0 0 auto;
		padding: 0;
		list-style: none;
		font-size: 0.9rem;
		color: var(--muted);
	}
	.weeks a {
		color: inherit;
	}
	.weeks strong {
		margin-left: 0.25rem;
		color: var(--text);
	}
	.weeks .muted strong {
		color: inherit;
		font-weight: 400;
	}
	.workdays {
		margin-left: 0.15rem;
		padding: 0 0.15rem;
		font-size: 0.8rem;
		cursor: help;
	}
	/* A Bavarian holiday doesn't hold everywhere, so its week gets a striped underline */
	.workdays.regional {
		padding-bottom: 2px;
		background: repeating-linear-gradient(-45deg, var(--muted) 0 1.5px, transparent 1.5px 3px)
			bottom / 100% 3px no-repeat;
	}
	/* A solid band, so a new week stands out from the grey day rows at a glance */
	.week td {
		padding: 0.45rem 0.5rem;
		border-bottom: none;
		background: var(--accent);
		color: var(--surface);
		font-weight: 700;
	}
	.week .range,
	.week .workdays {
		opacity: 0.8;
	}
	.week .workdays.regional {
		background-image: repeating-linear-gradient(
			-45deg,
			currentColor 0 1.5px,
			transparent 1.5px 3px
		);
	}
	.range {
		margin-left: 0.6rem;
		font-weight: 400;
		font-size: 0.85rem;
	}
	.gap td {
		padding: 0.6rem 0 0;
		border-bottom: none;
	}
	.day td {
		background: var(--bg);
		font-weight: 600;
	}
	.day a {
		color: var(--text);
		text-decoration: none;
	}
	.edit {
		margin-left: 0.75rem;
		font-weight: 400;
		font-size: 0.85rem;
	}
	.day a.edit {
		color: var(--accent);
	}
	.warn {
		margin-left: 0.75rem;
		font-weight: 400;
		font-size: 0.85rem;
		color: var(--warn);
	}
	.client td {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
		padding-top: 0.6rem;
		padding-bottom: 0.25rem;
	}
	.break td {
		padding: 0.15rem 0.5rem;
		font-size: 0.8rem;
		color: var(--muted);
		background: repeating-linear-gradient(-45deg, transparent 0 6px, var(--line) 6px 7px);
	}
	.day.current td {
		background: var(--accent-soft);
	}
	.nowrap {
		white-space: nowrap;
	}
	tfoot td {
		border-bottom: none;
	}
</style>
