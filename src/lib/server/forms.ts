import { parseAmount } from '#lib/money.ts';

/** Reading form fields: trimmed text, null for empty, numbers in German or plain notation */
export const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
export const optionalText = (form: FormData, key: string) => text(form, key) || null;
export const amount = (form: FormData, key: string) => parseAmount(text(form, key));
export const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
export const isMonth = (value: string | null): value is string =>
	!!value && /^\d{4}-\d{2}$/.test(value);
