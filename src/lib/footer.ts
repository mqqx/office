/** What the footer of an invoice and its timesheet can show, in this order: the sender, then page numbers */
export const FOOTER_FIELDS = ['name', 'address', 'taxId', 'email', 'website', 'pages'] as const;
export type FooterField = (typeof FOOTER_FIELDS)[number];

/** Which fields a footer shows; null shows them all, as invoices did before the choice existed */
export type FooterSelection = FooterField[] | null;

export const FOOTER_LABELS: Record<FooterField, string> = {
	name: 'Name',
	address: 'Anschrift',
	taxId: 'Steuernummer',
	email: 'E-Mail',
	website: 'Website',
	pages: 'Seitenzahlen'
};

export const isFooterField = (value: unknown): value is FooterField =>
	FOOTER_FIELDS.includes(value as FooterField);

export const showsInFooter = (selection: FooterSelection, field: FooterField) =>
	selection === null || selection.includes(field);

/** The footer as a URL parameter, e.g. `name,pages`; empty for none */
export const footerParam = (selection: FooterField[]) => selection.join(',');

/** A footer chosen for one download; undefined without the parameter, so the invoice's own applies */
export function parseFooterParam(value: string | null): FooterField[] | undefined {
	if (value === null) return undefined;
	return value.split(',').filter(isFooterField);
}

interface Sender {
	name: string;
	address: string[];
	taxIdLabel: string;
	taxId: string;
	email?: string;
	website?: string;
}

/**
 * Each field's text as the footer prints it; fields the sender has no value for are left out.
 * Page numbers only show from two pages on, and their text is worked out by the template.
 */
export function footerValues(sender: Sender): Partial<Record<FooterField, string>> {
	const values: Partial<Record<FooterField, string>> = {
		name: sender.name,
		address: sender.address.join(', '),
		taxId: `${sender.taxIdLabel} ${sender.taxId}`.trim(),
		email: sender.email,
		website: sender.website,
		pages: 'Seite 1 von 2, ab zwei Seiten'
	};
	return Object.fromEntries(Object.entries(values).filter(([, v]) => v));
}

/** The sender's details in the footer, in order, as far as chosen and filled in */
export const footerLine = (sender: Sender, selection: FooterSelection): string[] => {
	const values = footerValues(sender);
	return FOOTER_FIELDS.filter((f) => f !== 'pages' && showsInFooter(selection, f) && values[f]).map(
		(f) => values[f]!
	);
};
