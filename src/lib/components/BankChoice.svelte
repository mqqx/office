<script lang="ts">
	import { isSelected, type BankSelection } from '#lib/banks.ts';

	let {
		banks,
		selection
	}: { banks: { label: string; iban: string; bank: string }[]; selection: BankSelection } =
		$props();
</script>

{#if banks.length}
	<fieldset>
		<legend>Bankverbindungen auf der Rechnung</legend>
		{#each banks as bank (bank.iban)}
			<label class="inline">
				<input
					type="checkbox"
					name="bank"
					value={bank.iban}
					defaultChecked={isSelected(selection, bank.iban)}
				/>
				<span>{bank.label} <span class="muted">· {bank.bank} · {bank.iban}</span></span>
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
