import { describe, expect, it } from 'vitest';
import { internalCaller } from './internal.ts';

const TOKEN = 'test-token-0000000000000000';
const request = (headers: Record<string, string>) =>
	new Request('http://office:3000/api/receivables', { headers });

describe('internalCaller', () => {
	it('shouldLetIn_whenTheTokenMatchesAndTheCallIsLocal', () => {
		expect(internalCaller(request({ authorization: `Bearer ${TOKEN}` }), TOKEN)).toBe(true);
	});

	it('shouldRefuse_whenTheTokenIsWrongOrMissing', () => {
		expect(internalCaller(request({ authorization: 'Bearer nope' }), TOKEN)).toBe(false);
		expect(internalCaller(request({}), TOKEN)).toBe(false);
	});

	it('shouldRefuse_whenTheCallCameThroughCloudflare', () => {
		const viaEdge = request({ authorization: `Bearer ${TOKEN}`, 'cf-connecting-ip': '192.0.2.1' });
		expect(internalCaller(viaEdge, TOKEN)).toBe(false);
	});

	it('shouldRefuseEveryone_whenNoTokenIsConfigured', () => {
		expect(internalCaller(request({ authorization: 'Bearer ' }), undefined)).toBe(false);
	});
});
