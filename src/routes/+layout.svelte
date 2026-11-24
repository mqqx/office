<script lang="ts">
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const NAV = [
		{ href: '/', label: 'Übersicht' },
		{ href: '/time', label: 'Zeiten' },
		{ href: '/invoices', label: 'Rechnungen' },
		{ href: '/accounting', label: 'Buchhaltung' },
		{ href: '/clients', label: 'Kunden' },
		{ href: '/settings', label: 'Einstellungen' }
	];
	const current = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);

	const THEMES = ['system', 'light', 'dark'] as const;
	const THEME_LABELS = { system: 'Auto', light: 'Hell', dark: 'Dunkel' };

	// The server stamps the remembered choice onto <html>, so the first paint is already right
	// svelte-ignore state_referenced_locally
	let theme = $state<(typeof THEMES)[number]>(data.theme);

	const VERSION = __APP_VERSION__ === 'dev' ? 'dev' : `v${__APP_VERSION__}`;
	const RELEASE_URL =
		__APP_VERSION__ === 'dev'
			? undefined
			: `https://github.com/mqqx/office/releases/tag/v${__APP_VERSION__}`;

	function cycleTheme() {
		theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
		document.documentElement.dataset.theme = theme;
		document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
	}
</script>

<svelte:head>
	<title>Office</title>
</svelte:head>

<header>
	<a class="brand" href="/">Office</a>
	<nav>
		{#each NAV as item (item.href)}
			<a href={item.href} aria-current={current(item.href) ? 'page' : undefined}>{item.label}</a>
		{/each}
	</nav>
	<button class="secondary theme" onclick={cycleTheme} title="Darstellung wechseln">
		{THEME_LABELS[theme]}
	</button>
</header>

<!-- The time page's editor and month list use the whole width: activities are long -->
<main class:wide={page.url.pathname === '/time'}>
	{#if !data.hasIssuer && page.url.pathname !== '/settings'}
		<p class="notice">
			Noch keine Absenderdaten: <a href="/settings">in den Einstellungen eintragen</a>, bevor du
			Rechnungen erstellst.
		</p>
	{/if}
	{@render children()}
</main>

<!-- Which release runs: small and out of the way, below the content -->
<footer class:wide={page.url.pathname === '/time'}>
	<a href={RELEASE_URL} title={__APP_REVISION__ ? `Commit ${__APP_REVISION__}` : undefined}>
		{VERSION}
	</a>
</footer>

<style>
	:global(:root) {
		--bg: #f6f7f9;
		--surface: #ffffff;
		--text: #111827;
		--muted: #6b7280;
		--line: #e2e5ea;
		--accent: #1f4e79;
		--accent-soft: #e6eef6;
		--ok: #1f7a4d;
		--ok-soft: #e3f3ea;
		--warn: #8a5a00;
		--warn-soft: #fdf3d8;
		--bad: #b42318;
		--bad-soft: #fde8e6;
		--gutter: clamp(1rem, 3vw, 2.5rem);
		color-scheme: light;
	}
	/* Dark when the system asks for it, unless switched to light; or when switched to dark */
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) {
			--bg: #121417;
			--surface: #1b1e22;
			--text: #e8eaed;
			--muted: #9aa0a8;
			--line: #2e3238;
			--accent: #8ab8e6;
			--accent-soft: #1f2a36;
			--ok: #6fcf9c;
			--ok-soft: #1b3027;
			--warn: #f0c35a;
			--warn-soft: #3a3215;
			--bad: #f28b82;
			--bad-soft: #3b1f1d;
			color-scheme: dark;
		}
	}
	:global(:root[data-theme='dark']) {
		--bg: #121417;
		--surface: #1b1e22;
		--text: #e8eaed;
		--muted: #9aa0a8;
		--line: #2e3238;
		--accent: #8ab8e6;
		--accent-soft: #1f2a36;
		--ok: #6fcf9c;
		--ok-soft: #1b3027;
		--warn: #f0c35a;
		--warn-soft: #3a3215;
		--bad: #f28b82;
		--bad-soft: #3b1f1d;
		color-scheme: dark;
	}
	:global(*) {
		box-sizing: border-box;
	}
	/* A column, so the footer sits at the bottom edge on short pages (app.html's wrapper is display: contents) */
	:global(body) {
		display: flex;
		flex-direction: column;
		min-height: 100vh;
		margin: 0;
		background: var(--bg);
		color: var(--text);
		font:
			15px/1.45 system-ui,
			-apple-system,
			'Segoe UI',
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	:global(a) {
		color: var(--accent);
	}
	:global(h1) {
		font-size: 1.5rem;
		margin: 0 0 1rem;
	}
	:global(h2) {
		font-size: 1.05rem;
		margin: 1.75rem 0 0.6rem;
	}
	:global(input, select, textarea, button) {
		font: inherit;
		color: inherit;
	}
	:global(input, select, textarea) {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 6px;
		padding: 0.35rem 0.5rem;
		min-width: 0;
		width: 100%;
	}
	:global(input[type='checkbox']) {
		width: auto;
	}
	:global(textarea) {
		resize: vertical;
	}
	:global(button, .button) {
		background: var(--accent);
		color: var(--surface);
		border: 1px solid transparent;
		border-radius: 6px;
		padding: 0.4rem 0.85rem;
		cursor: pointer;
		text-decoration: none;
		display: inline-block;
		white-space: nowrap;
	}
	:global(button.secondary, .button.secondary) {
		background: transparent;
		color: var(--accent);
		border-color: var(--line);
	}
	:global(button.danger) {
		background: transparent;
		color: var(--bad);
		border-color: var(--line);
	}
	:global(.card) {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 10px;
		padding: 1.1rem 1.25rem;
	}
	:global(.muted) {
		color: var(--muted);
	}
	:global(.error) {
		color: var(--bad);
	}
	:global(.num) {
		text-align: right;
		white-space: nowrap;
	}
	:global(table) {
		width: 100%;
		border-collapse: collapse;
	}
	:global(th) {
		text-align: left;
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted);
		font-weight: 600;
		padding: 0.4rem 0.5rem;
		border-bottom: 1px solid var(--line);
	}
	:global(td) {
		padding: 0.5rem;
		border-bottom: 1px solid var(--line);
		vertical-align: top;
	}
	:global(.table-wrap) {
		overflow-x: auto;
	}
	:global(.badge) {
		display: inline-block;
		font-size: 0.75rem;
		font-weight: 600;
		padding: 0.1rem 0.5rem;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent);
	}
	:global(.badge.paid) {
		background: var(--ok-soft);
		color: var(--ok);
	}
	:global(.badge.overdue, .badge.cancelled) {
		background: var(--bad-soft);
		color: var(--bad);
	}
	:global(.badge.draft) {
		background: var(--warn-soft);
		color: var(--warn);
	}
	:global(label) {
		display: grid;
		gap: 0.25rem;
		font-size: 0.9rem;
	}
	:global(label.inline) {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	:global(.fields) {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		gap: 0.85rem;
	}
	:global(.actions) {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 1rem;
	}
	header {
		display: flex;
		align-items: center;
		gap: 1.25rem;
		padding: 0.75rem var(--gutter);
		background: var(--surface);
		border-bottom: 1px solid var(--line);
		flex-wrap: wrap;
	}
	.brand {
		font-weight: 700;
		text-decoration: none;
		color: var(--text);
		font-size: 1.1rem;
	}
	nav {
		display: flex;
		gap: 0.25rem;
		flex: 1;
		flex-wrap: wrap;
	}
	nav a {
		text-decoration: none;
		color: var(--muted);
		padding: 0.3rem 0.6rem;
		border-radius: 6px;
	}
	nav a[aria-current='page'] {
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 600;
	}
	.theme {
		padding: 0.25rem 0.6rem;
		font-size: 0.85rem;
	}
	main {
		flex: 1;
		width: 100%;
		max-width: 68rem;
		margin: 0 auto;
		padding: 1.5rem var(--gutter) 3rem;
	}
	main.wide,
	footer.wide {
		max-width: none;
	}
	footer {
		width: 100%;
		max-width: 68rem;
		margin: 0 auto;
		padding: 0 var(--gutter) 0.75rem;
		text-align: right;
		font-size: 11px;
	}
	footer a {
		color: var(--muted);
		opacity: 0.6;
		text-decoration: none;
	}
	footer a[href]:hover,
	footer a[href]:focus-visible {
		opacity: 1;
		text-decoration: underline;
	}
	.notice {
		background: var(--warn-soft);
		color: var(--warn);
		padding: 0.6rem 0.9rem;
		border-radius: 8px;
		margin: 0 0 1.25rem;
	}
	.notice a {
		color: inherit;
	}
</style>
