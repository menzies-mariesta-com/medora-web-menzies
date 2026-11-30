<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'billKind', header: 'billKind', field: 'billKind' },
		{ id: 'billNo', header: 'billNo', field: 'billNo' },
		{ id: 'branchName', header: 'branchName', field: 'branchName' },
		{ id: 'closedAt', header: 'closedAt', field: 'closedAt' },
		{ id: 'discountAmount', header: 'discountAmount', field: 'discountAmount' },
		{ id: 'totalAmount', header: 'totalAmount', field: 'totalAmount' }
	];
</script>

<MedoraReportListPage apiPathSuffix="billing/discount-analysis" {columns} />
