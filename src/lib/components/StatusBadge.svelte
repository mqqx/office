<script lang="ts">
	import { STATUS_LABELS, type Status } from '#lib/invoice.ts';

	let { status, overdue = false }: { status: Status; overdue?: boolean } = $props();
</script>

<span class="badge {overdue ? 'overdue' : status}">
	{overdue ? 'Überfällig' : STATUS_LABELS[status]}
</span>
