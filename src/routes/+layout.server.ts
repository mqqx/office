import { db } from '#lib/server/app.ts';
import { getIssuer } from '#lib/server/settings.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	user: locals.user,
	theme: locals.theme,
	hasIssuer: getIssuer(db()) !== null
});
