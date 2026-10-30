import { timingSafeEqual } from 'node:crypto';

/**
 * Whether a request may read the endpoints other apps on the host call (D33): it carries the
 * shared token, and it did not come through Cloudflare, so it reached the container over the
 * host's docker network. Without a token configured nothing may.
 */
export function internalCaller(request: Request, token: string | undefined): boolean {
	if (!token) return false;
	// Cloudflare adds this to every request it forwards; another container's call has none
	if (request.headers.has('cf-connecting-ip')) return false;
	const given = Buffer.from(request.headers.get('authorization') ?? '');
	const wanted = Buffer.from(`Bearer ${token}`);
	return given.length === wanted.length && timingSafeEqual(given, wanted);
}
