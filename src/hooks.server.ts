import { dev } from '$app/env';
import {
	CF_ACCESS_AUD,
	CF_ACCESS_TEAM_DOMAIN,
	DEV_USER,
	ME_TOKEN,
	RECEIVABLES_TOKEN
} from '$app/env/private';
import { db } from '#lib/server/app.ts';
import { cloudflareAccessVerifier } from '#lib/server/auth.ts';
import { today } from '#lib/days.ts';
import { dashboard } from '#lib/server/dashboard.ts';
import { internalCaller } from '#lib/server/internal.ts';
import { receivables } from '#lib/server/receivables.ts';
import { error } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

const verify =
	CF_ACCESS_TEAM_DOMAIN && CF_ACCESS_AUD
		? cloudflareAccessVerifier(CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD)
		: null;

export const init: ServerInit = () => {
	// Creates and migrates the database right away, so the nightly backup finds it from day one
	db();
	if (!verify && !dev) {
		// Fail closed: without Access configured there is nobody the app could let in
		console.error(
			'CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD are not set; every request will be refused'
		);
	}
};

export const handle: Handle = async ({ event, resolve }) => {
	if (event.url.pathname === '/healthz') return new Response('ok');

	// wealth reads what is still owed, container to container, past Access (D33)
	if (event.url.pathname === '/api/receivables') {
		if (event.request.method !== 'GET' || !internalCaller(event.request, RECEIVABLES_TOKEN))
			return new Response('Not found', { status: 404 });
		return Response.json(receivables(db()), { headers: { 'cache-control': 'no-store' } });
	}

	// me shows what is owed and overdue the same way (D38)
	if (event.url.pathname === '/api/dashboard') {
		if (event.request.method !== 'GET' || !internalCaller(event.request, ME_TOKEN))
			return new Response('Not found', { status: 404 });
		return Response.json(dashboard(db(), today()), { headers: { 'cache-control': 'no-store' } });
	}

	if (verify) {
		const token =
			event.request.headers.get('cf-access-jwt-assertion') ?? event.cookies.get('CF_Authorization');
		const email = await verify(token);
		if (!email) error(403, 'Nicht über Cloudflare Access angemeldet');
		event.locals.user = email;
	} else if (dev && DEV_USER) {
		event.locals.user = DEV_USER;
	} else {
		error(403, 'Anmeldung ist nicht eingerichtet');
	}

	const theme = event.cookies.get('theme');
	event.locals.theme = theme === 'light' || theme === 'dark' ? theme : 'system';

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%office.theme%', event.locals.theme)
	});
	// The headers the CSP (vite.config.ts) leaves out
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'same-origin');
	return response;
};
