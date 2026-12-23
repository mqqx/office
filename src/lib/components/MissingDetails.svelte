<script lang="ts">
	import type { Missing } from '#lib/einvoice.ts';

	let { format, missing, clientId }: { format: string; missing: Missing[]; clientId: number } =
		$props();

	const groups = $derived(
		[
			{ name: 'Einstellungen', href: '/settings', where: 'settings' },
			{ name: 'Kunde', href: `/clients/${clientId}`, where: 'client' }
		]
			.map((g) => ({
				...g,
				labels: missing.filter((m) => m.where === g.where).map((m) => m.label)
			}))
			.filter((g) => g.labels.length)
	);
</script>

<p class="muted">
	Für {format} fehlt:
	{#each groups as group, i (group.where)}
		{i ? ' · ' : ''}<a href={group.href}>{group.name}</a> ({group.labels.join(', ')})
	{/each}
</p>

<style>
	p {
		font-size: 0.85rem;
		margin: 1rem 0 0;
	}
</style>
