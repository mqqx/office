import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => (value ? value : undefined);

export const variables = defineEnvVars({
	DATA_DIR: {
		description: 'Directory for the SQLite database',
		schema: (value) => value || './data'
	},
	TYPST_ROOT: {
		description: 'Directory holding invoice/ and fonts/ for rendering PDFs',
		schema: (value) => value || '.'
	},
	TYPST_BIN: {
		description: 'Path of the typst binary',
		schema: (value) => value || 'typst'
	},
	CF_ACCESS_TEAM_DOMAIN: {
		description: 'Cloudflare Access team domain, e.g. example.cloudflareaccess.com',
		schema: optional
	},
	CF_ACCESS_AUD: {
		description: 'Application Audience (AUD) tag of the Cloudflare Access application',
		schema: optional
	},
	GITLAB_URL: {
		description: 'GitLab instance whose activity is drafted into time entries',
		schema: (value) => value || 'https://gitlab.com'
	},
	GITLAB_TOKEN: {
		description: 'GitLab personal access token with read_api and read_user, for time suggestions',
		schema: optional
	},
	ANTHROPIC_API_KEY: {
		description:
			'Claude API key, to word GitLab suggestions in German; without it they keep commit titles',
		schema: optional
	},
	RECEIVABLES_TOKEN: {
		description:
			'Shared with wealth, which reads /api/receivables over the docker network; unset turns it off',
		schema: optional
	},
	ME_TOKEN: {
		description:
			'Bearer token me sends for /api/dashboard over the docker network; unset turns it off',
		schema: optional
	},
	DEV_USER: {
		description: 'Email to act as when running `vite dev` without Cloudflare Access',
		schema: optional
	}
});
