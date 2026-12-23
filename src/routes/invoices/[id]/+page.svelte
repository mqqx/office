<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { untrack } from 'svelte';
	import BankChoice from '#lib/components/BankChoice.svelte';
	import FooterChoice from '#lib/components/FooterChoice.svelte';
	import MissingDetails from '#lib/components/MissingDetails.svelte';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { formatDay, formatMonth, monthOf } from '#lib/days.ts';
	import { missingForZugferd } from '#lib/einvoice.ts';
	import {
		FOOTER_FIELDS,
		footerParam,
		isFooterField,
		showsInFooter,
		type FooterSelection
	} from '#lib/footer.ts';
	import { resolveItems, TAX_LABELS, TAXES, totals, type Item, type Tax } from '#lib/invoice.ts';
	import { formatEuro, formatHours, parseAmount } from '#lib/money.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const invoice = $derived(data.invoice);
	const draft = $derived(invoice.status === 'draft');
	const hours = $derived(data.time.reduce((sum, e) => sum + e.hours, 0));

	/** Rows as typed: amounts stay text until saved, so "57,75" can be entered as it reads */
	type Row = Omit<Item, 'quantity' | 'price'> & { quantity: string; price: string };
	const de = (n: number) => String(n).replace('.', ',');
	const toRows = (items: Item[]): Row[] =>
		items.map((i) => ({
			...i,
			detail: i.detail ?? '',
			quantity: de(i.quantity),
			price: de(i.price)
		}));

	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(toRows(data.invoice.items));
	// svelte-ignore state_referenced_locally
	let tax = $state<Tax>(data.invoice.tax);
	// svelte-ignore state_referenced_locally
	let vatRate = $state(de(data.invoice.vatRate));

	// What is typed stays as typed: the rows only start over when another invoice opens
	// (e.g. after copying for the next month), never from a save coming back
	// svelte-ignore state_referenced_locally
	let loadedId = data.invoice.id;
	$effect.pre(() => {
		if (data.invoice.id === loadedId) return;
		loadedId = data.invoice.id;
		rows = toRows(data.invoice.items);
		tax = data.invoice.tax;
		vatRate = de(data.invoice.vatRate);
		lastPeriod = periodOf(data.invoice.periodFrom, data.invoice.periodTo);
		sheetFooter = chosenFooter(data.invoice.footer);
		sheetTimes = data.client.timesheetTimes;
		previewSheet = false;
	});

	/**
	 * An issued invoice's timesheet can be downloaded with another footer and with or without
	 * start and end: the choice applies to that download only and is not saved, the invoice's PDF
	 * stays as issued (D35)
	 */
	const chosenFooter = (selection: FooterSelection) =>
		FOOTER_FIELDS.filter((f) => showsInFooter(selection, f));
	// svelte-ignore state_referenced_locally
	let sheetFooter = $state(chosenFooter(data.invoice.footer));
	// svelte-ignore state_referenced_locally
	let sheetTimes = $state(data.client.timesheetTimes);
	let previewSheet = $state(false);
	const sheetQuery = $derived(`footer=${footerParam(sheetFooter)}&times=${sheetTimes ? 1 : 0}`);
	function sheetChanged(e: Event) {
		const { name } = e.target as HTMLInputElement;
		if (name !== 'footer' && name !== 'times') return;
		const form = new FormData(e.currentTarget as HTMLFormElement);
		sheetFooter = form.getAll('footer').filter(isFooterField);
		sheetTimes = form.has('times');
		previewSheet = true;
	}

	/**
	 * Autosave: a draft saves itself shortly after the last change, without reloading the page,
	 * so nothing typed meanwhile is lost. Only a changed period reloads the page data, because
	 * that changes which tracked hours the invoice counts.
	 */
	const AUTOSAVE_DELAY_MS = 600;
	let formElement = $state<HTMLFormElement>();
	let saveState = $state<'saved' | 'pending' | 'saving' | 'failed'>('saved');
	let problem = $state<string | null>(null);
	let saves = $state(0);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let saving = false;
	let saveAgain = false;
	const periodOf = (from: unknown, to: unknown) => `${from ?? ''}|${to ?? ''}`;
	// svelte-ignore state_referenced_locally
	let lastPeriod = periodOf(data.invoice.periodFrom, data.invoice.periodTo);

	function changed() {
		saveState = 'pending';
		clearTimeout(timer);
		timer = setTimeout(save, AUTOSAVE_DELAY_MS);
	}

	function post(body: FormData, keepalive = false) {
		return fetch('?/save', {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' },
			keepalive
		});
	}

	async function save() {
		timer = undefined;
		if (!formElement) return;
		// One save at a time; a change during a save is saved right after it
		if (saving) {
			saveAgain = true;
			return;
		}
		saving = true;
		saveState = 'saving';
		const body = new FormData(formElement);
		const period = periodOf(body.get('periodFrom'), body.get('periodTo'));
		try {
			const result = deserialize(await (await post(body)).text());
			if (result.type === 'success') {
				problem = null;
				saveState = 'saved';
				saves++;
				if (period !== lastPeriod) {
					lastPeriod = period;
					await invalidateAll();
				}
			} else {
				problem =
					result.type === 'failure'
						? String(result.data?.problem ?? 'Speichern fehlgeschlagen.')
						: 'Speichern fehlgeschlagen.';
				saveState = 'failed';
			}
		} catch {
			problem = 'Keine Verbindung, die letzten Änderungen sind noch nicht gespeichert.';
			saveState = 'failed';
		} finally {
			saving = false;
			if (saveAgain) {
				saveAgain = false;
				void save();
			}
		}
	}

	/** Sends a change still waiting for its delay, e.g. when leaving the page */
	function flush() {
		if (!timer || !formElement) return;
		clearTimeout(timer);
		timer = undefined;
		void post(new FormData(formElement), true);
	}
	beforeNavigate(flush);

	/**
	 * The preview loads each new PDF in a hidden frame and only shows it once it is there,
	 * so the old one stays in view instead of flashing white while the new one is set.
	 */
	const previewUrl = $derived(
		previewSheet && !draft
			? `/invoices/${data.invoice.id}/timesheet?${sheetQuery}#view=FitH`
			: `/invoices/${data.invoice.id}/pdf?v=${data.version}.${saves}#view=FitH`
	);
	// svelte-ignore state_referenced_locally
	let frames = $state([previewUrl, '']);
	let front = $state(0);
	$effect(() => {
		const next = previewUrl;
		untrack(() => {
			if (frames[front] !== next) frames[1 - front] = next;
		});
	});
	function frameLoaded(i: number) {
		if (i !== front && frames[i]) front = i;
	}

	const items = $derived(
		rows.map((r) => ({
			...r,
			detail: r.detail || undefined,
			quantity: parseAmount(r.quantity) ?? 0,
			price: parseAmount(r.price) ?? 0
		}))
	);
	const sums = $derived(totals(resolveItems(items, hours), tax, parseAmount(vatRate) ?? 0));

	const addRow = (fromTime = false) =>
		rows.push({
			description: fromTime ? 'Softwareentwicklung' : '',
			detail: '',
			quantity: fromTime ? '0' : '1',
			unit: fromTime ? 'Std.' : 'Pauschale',
			price: fromTime && data.client.hourlyRate ? de(data.client.hourlyRate) : '',
			fromTime: fromTime || undefined
		});

	const titleHint = $derived(
		invoice.periodFrom ? `Rechnung ${formatMonth(monthOf(invoice.periodFrom))}` : 'Rechnung'
	);
	const missing = $derived(data.issuer ? missingForZugferd(data.issuer, data.client, tax) : []);
	const overdue = $derived(invoice.status === 'issued' && data.due < data.today);
	const keep = () => {
		// Issuing or deleting saves the form itself; a waiting autosave would only race it
		clearTimeout(timer);
		timer = undefined;
		return ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
	};
</script>

<svelte:window onbeforeunload={flush} />

<div class="head">
	<div>
		<a class="muted back" href="/invoices">← Rechnungen</a>
		<h1>
			{invoice.number ? `Rechnung ${invoice.number}` : 'Rechnungsentwurf'}
			<StatusBadge status={invoice.status} {overdue} />
		</h1>
		<p class="muted">
			<a href="/clients/{data.client.id}">{data.client.name}</a> · Kundennr. {data.client.number}
		</p>
	</div>
	<div class="amount">{formatEuro(draft ? sums.gross : invoice.gross)}</div>
</div>

<div class="layout">
	<section>
		{#if draft}
			<!-- Fields take the saved values only as their start (defaultValue), so a save coming
			     back never overwrites what is being typed; another invoice gets a fresh form -->
			{#key invoice.id}
				<form
					id="draft"
					class="card"
					method="POST"
					action="?/save"
					use:enhance={keep}
					bind:this={formElement}
					oninput={changed}
					onchange={changed}
				>
					<div class="fields dates">
						<label>
							Rechnungsdatum <input type="date" name="date" defaultValue={invoice.date} required />
						</label>
						<label class="from">
							Leistung von <input
								type="date"
								name="periodFrom"
								defaultValue={invoice.periodFrom ?? ''}
							/>
						</label>
						<label>
							Leistung bis <input
								type="date"
								name="periodTo"
								defaultValue={invoice.periodTo ?? ''}
							/>
						</label>
					</div>
					<label class="wide">
						Titel
						<input name="title" defaultValue={invoice.title ?? ''} placeholder={titleHint} />
					</label>

					<h2>Positionen</h2>
					<div class="items">
						{#each rows as row, i (i)}
							<div class="item">
								<div class="item-text">
									<input
										bind:value={row.description}
										placeholder="Beschreibung"
										aria-label="Beschreibung"
									/>
									<input
										bind:value={row.detail}
										placeholder="Zweite Zeile, z. B. Monat 1 von 24"
										aria-label="Zweite Zeile"
										class="detail"
									/>
									<label class="inline small muted">
										<input type="checkbox" bind:checked={row.fromTime} /> Menge = erfasste Stunden im
										Zeitraum
									</label>
								</div>
								<label class="small">
									Menge
									{#if row.fromTime}
										<input value={formatHours(hours)} disabled />
									{:else}
										<input bind:value={row.quantity} inputmode="decimal" />
									{/if}
								</label>
								<label class="small">Einheit <input bind:value={row.unit} /></label>
								<label class="small">
									Preis (€) <input bind:value={row.price} inputmode="decimal" />
								</label>
								<div class="num line-total">
									{formatEuro(resolveItems([items[i]], hours)[0].quantity * items[i].price)}
								</div>
								<button
									type="button"
									class="danger remove"
									onclick={() => {
										rows.splice(i, 1);
										changed();
									}}
									aria-label="Position entfernen"
								>
									×
								</button>
							</div>
						{/each}
					</div>
					<div class="actions">
						<button
							type="button"
							class="secondary"
							onclick={() => {
								addRow();
								changed();
							}}
						>
							+ Position
						</button>
						<button
							type="button"
							class="secondary"
							onclick={() => {
								addRow(true);
								changed();
							}}
						>
							+ Stunden
						</button>
					</div>
					<input type="hidden" name="items" value={JSON.stringify(items)} />

					<dl class="sums">
						<dt>Netto</dt>
						<dd>{formatEuro(sums.net)}</dd>
						{#if tax === 'vat'}<dt>USt {vatRate} %</dt>
							<dd>{formatEuro(sums.vat)}</dd>{/if}
						<dt><strong>Gesamt</strong></dt>
						<dd><strong>{formatEuro(sums.gross)}</strong></dd>
					</dl>

					<h2>Steuer und Zahlung</h2>
					<div class="fields">
						<label>
							Umsatzsteuer
							<select name="tax" bind:value={tax}>
								{#each TAXES as t (t)}<option value={t}>{TAX_LABELS[t]}</option>{/each}
							</select>
						</label>
						{#if tax === 'vat'}
							<label>
								Steuersatz (%) <input name="vatRate" bind:value={vatRate} inputmode="decimal" />
							</label>
						{:else}
							<input type="hidden" name="vatRate" value={vatRate} />
						{/if}
						<label>
							Zahlungsziel (Tage) <input
								type="number"
								min="0"
								name="dueDays"
								defaultValue={invoice.dueDays}
							/>
						</label>
					</div>
					<label class="inline wide">
						<input
							type="checkbox"
							name="attachTimesheet"
							defaultChecked={invoice.attachTimesheet}
						/>
						Tätigkeitsnachweis anhängen (wenn Stunden abgerechnet werden)
					</label>
					<BankChoice banks={data.banks} selection={invoice.banks} />
					<FooterChoice values={data.footer} selection={invoice.footer} />

					<details>
						<summary>Texte anpassen</summary>
						<label class="wide">
							Einleitung
							<textarea
								name="intro"
								rows="3"
								placeholder="Sehr geehrte Damen und Herren, hiermit stelle ich Ihnen folgende Leistungen in Rechnung:"
								defaultValue={invoice.intro ?? ''}></textarea>
						</label>
						<label class="wide">
							Hinweis unter den Summen
							<textarea name="note" rows="2" defaultValue={invoice.note ?? ''}></textarea>
						</label>
					</details>

					{#if data.time.length}
						<h2>Erfasste Stunden im Zeitraum</h2>
						<p class="muted small">
							{formatHours(hours)} Std. in {data.time.length} Einträgen ·
							<a href="/invoices/{invoice.id}/timesheet" target="_blank">Stundennachweis ansehen</a>
						</p>
					{/if}

					{#if missing.length}
						<MissingDetails format="ZUGFeRD" {missing} clientId={data.client.id} />
					{/if}
					{#if problem ?? form?.problem}<p class="error">{problem ?? form?.problem}</p>{/if}
					<div class="actions">
						<button
							class="secondary"
							formaction="?/issue"
							onclick={(e) => {
								if (
									!confirm(
										'Rechnung ausstellen? Sie bekommt die nächste Nummer und lässt sich danach nicht mehr ändern.'
									)
								)
									e.preventDefault();
							}}
						>
							Ausstellen
						</button>
						<button
							class="danger"
							formaction="?/delete"
							formnovalidate
							onclick={(e) => {
								if (!confirm('Entwurf löschen?')) e.preventDefault();
							}}
						>
							Löschen
						</button>
						<span class="muted saved" aria-live="polite">
							{saveState === 'saved'
								? 'Alle Änderungen gespeichert'
								: saveState === 'failed'
									? 'Nicht gespeichert'
									: 'Speichert …'}
						</span>
					</div>
				</form>
			{/key}
		{:else}
			<div class="card">
				<dl class="facts">
					<dt>Rechnungsdatum</dt>
					<dd>{formatDay(invoice.date)}</dd>
					{#if invoice.periodFrom && invoice.periodTo}
						<dt>Leistungszeitraum</dt>
						<dd>{formatDay(invoice.periodFrom)} – {formatDay(invoice.periodTo)}</dd>
					{/if}
					<dt>Fällig</dt>
					<dd>{formatDay(data.due)}</dd>
					<dt>Netto</dt>
					<dd>{formatEuro(invoice.net)}</dd>
					<dt>Gesamt</dt>
					<dd><strong>{formatEuro(invoice.gross)}</strong></dd>
					{#if invoice.paidOn}<dt>Bezahlt am</dt>
						<dd>{formatDay(invoice.paidOn)}</dd>{/if}
				</dl>

				{#if form?.issued}<p class="ok">Ausgestellt. Das PDF ist gespeichert und bleibt so.</p>{/if}

				{#if data.hasTimesheet}
					<form class="sheet" onchange={sheetChanged} onsubmit={(e) => e.preventDefault()}>
						<FooterChoice
							values={data.footer}
							selection={invoice.footer}
							legend="Fußzeile des Stundennachweises (nur für den Download)"
						/>
						<label class="inline">
							<input type="checkbox" name="times" defaultChecked={data.client.timesheetTimes} />
							Uhrzeiten von–bis zeigen, wo erfasst
						</label>
						<label class="inline">
							<input type="checkbox" bind:checked={previewSheet} />
							Stundennachweis in der Vorschau zeigen
						</label>
						<a
							class="button secondary"
							href="/invoices/{invoice.id}/timesheet?download&{sheetQuery}"
						>
							Stundennachweis herunterladen
						</a>
					</form>
				{/if}

				{#if data.missingForXrechnung?.length}
					<MissingDetails
						format="XRechnung"
						missing={data.missingForXrechnung}
						clientId={data.client.id}
					/>
				{/if}
				<div class="actions">
					<a class="button" href="/invoices/{invoice.id}/pdf?download">PDF herunterladen</a>
					{#if data.missingForXrechnung?.length === 0}
						<a class="button secondary" href="/invoices/{invoice.id}/xrechnung">
							XRechnung herunterladen
						</a>
					{/if}
					{#if invoice.status === 'issued'}
						<form method="POST" action="?/paid" class="paid" use:enhance>
							<input type="date" name="paidOn" value={data.today} aria-label="Bezahlt am" />
							<button class="secondary">Als bezahlt markieren</button>
						</form>
					{:else if invoice.status === 'paid'}
						<form method="POST" action="?/unpaid" use:enhance>
							<button class="secondary">Doch nicht bezahlt</button>
						</form>
					{/if}
					<form method="POST" action="?/duplicate">
						<button class="secondary" title="Neuer Entwurf mit Folgezeitraum">
							Für Folgemonat kopieren
						</button>
					</form>
					{#if invoice.status === 'issued'}
						<form
							method="POST"
							action="?/cancel"
							use:enhance={({ cancel }) => {
								if (
									!confirm(
										'Rechnung stornieren? Die Nummer bleibt vergeben, abgerechnete Stunden werden wieder frei.'
									)
								)
									cancel();
							}}
						>
							<button class="danger">Stornieren</button>
						</form>
					{/if}
				</div>
			</div>
		{/if}
	</section>

	<section class="preview">
		<div class="frames">
			{#each frames as src, i (i)}
				{#if src}
					<iframe
						title="PDF-Vorschau"
						{src}
						class:back={i !== front}
						aria-hidden={i !== front}
						onload={() => frameLoaded(i)}
					></iframe>
				{/if}
			{/each}
		</div>
	</section>
</div>

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0.25rem 0 0.2rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		flex-wrap: wrap;
	}
	.head p {
		margin: 0;
	}
	.back {
		text-decoration: none;
		font-size: 0.85rem;
	}
	.amount {
		font-size: 1.6rem;
		font-weight: 700;
		white-space: nowrap;
	}
	/* Editor und Vorschau nebeneinander brauchen mehr als die übliche Seitenbreite,
	   sonst schneidet Chromes PDF-Viewer seine Werkzeugleiste ab */
	:global(main:has(.layout)) {
		max-width: 100rem;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 1.25rem;
		align-items: start;
	}
	@media (max-width: 80rem) {
		.layout {
			grid-template-columns: 1fr;
		}
	}
	.preview {
		position: sticky;
		top: 1rem;
	}
	.frames {
		position: relative;
		aspect-ratio: 210 / 297;
	}
	iframe {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: #fff;
	}
	iframe.back {
		visibility: hidden;
	}
	.sheet {
		display: grid;
		justify-items: start;
		gap: 0.6rem;
		margin-bottom: 1rem;
	}
	.wide {
		margin-top: 0.85rem;
	}
	.small {
		font-size: 0.8rem;
	}
	/* Rechnungsdatum allein, der Leistungszeitraum von–bis darunter */
	.dates {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.from {
		grid-column: 1;
	}
	.items {
		display: grid;
		gap: 0.75rem;
	}
	.item {
		display: grid;
		grid-template-columns: 5rem 5.5rem 6.5rem 1fr auto;
		gap: 0.5rem;
		align-items: end;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid var(--line);
	}
	.item-text {
		grid-column: 1 / -1;
		display: grid;
		gap: 0.35rem;
	}
	.detail {
		font-size: 0.85rem;
	}
	.line-total {
		padding-bottom: 0.4rem;
		font-weight: 600;
	}
	.remove {
		padding: 0.35rem 0.6rem;
	}
	.sums,
	.facts {
		display: grid;
		grid-template-columns: auto auto;
		gap: 0.3rem 1.5rem;
		margin: 1rem 0 0;
	}
	.sums {
		justify-content: end;
	}
	.facts {
		justify-content: start;
		margin: 0;
	}
	dt {
		color: var(--muted);
	}
	.sums dd {
		text-align: right;
	}
	dd {
		margin: 0;
	}
	details {
		margin-top: 1rem;
	}
	summary {
		cursor: pointer;
		color: var(--accent);
	}
	.paid {
		display: flex;
		gap: 0.5rem;
	}
	.paid input {
		width: auto;
	}
	.saved {
		align-self: center;
	}
	.ok {
		color: var(--ok);
	}
</style>
