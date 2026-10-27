import { db } from '#lib/server/app.ts';
import { listClients } from '#lib/server/clients.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ clients: listClients(db(), true) });
