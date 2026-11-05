import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	// The release stamps its version and commit into the build (ops/release.sh); a local build says "dev"
	define: {
		__APP_VERSION__: JSON.stringify(process.env.APP_VERSION || 'dev'),
		__APP_REVISION__: JSON.stringify(process.env.APP_REVISION || '')
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// Everything from the app itself, SvelteKit's own inline start-up script by nonce
			// (docs/decisions.md D19). Styles allow inline: Svelte sets style attributes
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					// The one inline handler: Svelte renders onload="this.__e=event" on the PDF
					// preview's frame, so a load before hydration isn't lost
					'script-src': [
						'self',
						'unsafe-hashes',
						'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I='
					],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					'font-src': ['self'],
					'connect-src': ['self'],
					// The invoice page previews its own PDF in a frame
					'frame-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['self']
				}
			}
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
