<script lang="ts">
	import {
		FOOTER_FIELDS,
		FOOTER_LABELS,
		showsInFooter,
		type FooterField,
		type FooterSelection
	} from '#lib/footer.ts';

	let {
		values,
		selection,
		legend = 'Fußzeile von Rechnung und Tätigkeitsnachweis'
	}: {
		values: Partial<Record<FooterField, string>>;
		selection: FooterSelection;
		legend?: string;
	} = $props();

	const offered = $derived(FOOTER_FIELDS.filter((f) => values[f]));
</script>

{#if offered.length}
	<fieldset>
		<legend>{legend}</legend>
		{#each offered as field (field)}
			<label class="inline">
				<input
					type="checkbox"
					name="footer"
					value={field}
					defaultChecked={showsInFooter(selection, field)}
				/>
				<span>{FOOTER_LABELS[field]} <span class="muted">· {values[field]}</span></span>
			</label>
		{/each}
	</fieldset>
{/if}

<style>
	fieldset {
		border: none;
		padding: 0;
		margin: 0.85rem 0 0;
		display: grid;
		gap: 0.35rem;
	}
	legend {
		font-size: 0.9rem;
		padding: 0;
		margin-bottom: 0.35rem;
	}
</style>
