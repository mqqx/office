<script lang="ts">
	import { enhance } from '$app/forms';
	import { COUNTRIES } from '#lib/countries.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const issuer = $derived(data.issuer);
	const bank = (i: number) => issuer?.bank[i];
</script>

<h1>Einstellungen</h1>

<form
	class="card"
	method="POST"
	use:enhance={() =>
		({ update }) =>
			update({ reset: false })}
>
	<h2 class="first">Absender</h2>
	<p class="muted">Kopf, Fußzeile und Zahlungsdaten jeder Rechnung.</p>
	<div class="fields">
		<label>Firma <input name="name" value={issuer?.name ?? ''} required /></label>
		<label>
			Bezeichnung Steuer-ID
			<input name="taxIdLabel" value={issuer?.taxIdLabel ?? 'EIN (US)'} />
		</label>
		<label>Steuer-ID <input name="taxId" value={issuer?.taxId ?? ''} required /></label>
		<label>E-Mail <input name="email" type="email" value={issuer?.email ?? ''} /></label>
		<label>Website <input name="website" value={issuer?.website ?? ''} /></label>
		<label>Unterschrift <input name="signature" value={issuer?.signature ?? ''} /></label>
	</div>
	<label class="address">
		Anschrift (eine Zeile pro Zeile)
		<textarea name="address" rows="4">{issuer?.address.join('\n') ?? ''}</textarea>
	</label>

	<h2>E-Rechnung</h2>
	<p class="muted">
		Absender in ZUGFeRD und XRechnung; auf dem PDF steht weiter die Anschrift von oben.
	</p>
	<div class="fields">
		<label>Straße <input name="street" value={issuer?.street ?? ''} /></label>
		<label>PLZ <input name="postcode" value={issuer?.postcode ?? ''} /></label>
		<label>Ort <input name="city" value={issuer?.city ?? ''} /></label>
		<label>
			Land
			<select name="country">
				<option value="">–</option>
				{#each COUNTRIES as { code, name } (code)}
					<option value={code} selected={issuer?.country === code}>{name}</option>
				{/each}
			</select>
		</label>
		<label>Telefon <input name="phone" type="tel" value={issuer?.phone ?? ''} /></label>
	</div>

	{#each [0, 1, 2, 3] as i (i)}
		<h2>{i === 0 ? 'Bankverbindung' : `${i + 1}. Bankverbindung (optional)`}</h2>
		<div class="fields">
			<label>
				Überschrift
				<input
					name="bank{i}.label"
					value={bank(i)?.label ?? (i === 0 ? 'Bevorzugt' : 'Alternativ')}
				/>
			</label>
			<label>Kontoinhaber <input name="bank{i}.holder" value={bank(i)?.holder ?? ''} /></label>
			<label>IBAN <input name="bank{i}.iban" value={bank(i)?.iban ?? ''} /></label>
			<label>BIC <input name="bank{i}.bic" value={bank(i)?.bic ?? ''} /></label>
			<label>Bank <input name="bank{i}.bank" value={bank(i)?.bank ?? ''} /></label>
		</div>
	{/each}

	<h2>Rechnungsnummern</h2>
	<div class="fields">
		<label>
			Nächste Rechnungsnummer
			<input name="nextNumber" value={data.nextNumber} inputmode="numeric" pattern="\d+" required />
		</label>
	</div>
	<p class="muted">Wird beim Ausstellen vergeben und danach automatisch hochgezählt.</p>

	{#if form?.problem}<p class="error">{form.problem}</p>{/if}
	<div class="actions">
		<button>Speichern</button>
		{#if form?.saved}<span class="muted saved">Gespeichert.</span>{/if}
	</div>
</form>

<style>
	form {
		max-width: 52rem;
	}
	.first {
		margin-top: 0;
	}
	.address {
		margin-top: 0.85rem;
	}
	.saved {
		align-self: center;
	}
</style>
