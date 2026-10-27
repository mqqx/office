/**
 * Which of the sender's bank accounts an invoice lists. Accounts are told apart by their
 * IBAN, so renaming or reordering them in the settings keeps every selection. `null` means
 * all accounts: the default, and what invoices and clients from before the choice existed get.
 */
export type BankSelection = string[] | null;

export const bankKey = (iban: string) => iban.replace(/\s/g, '').toUpperCase();

export function isSelected(selection: BankSelection, iban: string): boolean {
	return selection === null || selection.includes(bankKey(iban));
}

/** The accounts to print; one that was removed from the settings is simply left out */
export function selectBanks<T extends { iban: string }>(banks: T[], selection: BankSelection): T[] {
	const picked = banks.filter((bank) => isSelected(selection, bank.iban));
	return picked.length ? picked : banks;
}

/**
 * Reads the ticked accounts of a form. Ticking all of them stores `null`, so an account added
 * to the settings later shows up without revisiting every client.
 */
export function selectionFromForm(form: FormData, banks: { iban: string }[]): BankSelection {
	const ticked = form.getAll('bank').map((v) => bankKey(String(v)));
	const known = banks.map((b) => bankKey(b.iban));
	const picked = known.filter((key) => ticked.includes(key));
	return picked.length === known.length ? null : picked;
}

/** The first IBAN listed twice, since selections could not tell those accounts apart */
export function duplicateIban(banks: { iban: string }[]): string | null {
	const keys = banks.map((b) => bankKey(b.iban));
	return keys.find((key, i) => keys.indexOf(key) !== i) ?? null;
}
