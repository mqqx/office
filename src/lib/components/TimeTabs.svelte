<script lang="ts">
	import { page } from '$app/state';

	const TABS = [
		{ href: '/time', label: 'Erfassen' },
		{ href: '/time/stats', label: 'Auswertung' }
	];
</script>

<nav>
	{#each TABS as tab (tab.href)}
		<a href={tab.href} aria-current={page.url.pathname === tab.href ? 'page' : undefined}
			>{tab.label}</a
		>
	{/each}
</nav>

<style>
	nav {
		display: flex;
		border: 1px solid var(--line);
		border-radius: 6px;
		overflow: hidden;
	}
	a {
		padding: 0.35rem 0.85rem;
		text-decoration: none;
		color: var(--muted);
		background: var(--surface);
	}
	a[aria-current='page'] {
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 600;
	}
</style>
