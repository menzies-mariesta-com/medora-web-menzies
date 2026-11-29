<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'billKind', header: 'billKind', field: 'billKind' },
		{ id: 'billNo', header: 'billNo', field: 'billNo' },
		{ id: 'discountAmount', header: 'discountAmount', field: 'discountAmount' },
		{ id: 'discountedAt', header: 'discountedAt', field: 'discountedAt' },
		{ id: 'totalAmount', header: 'totalAmount', field: 'totalAmount' }
	];
</script>

<MedoraReportListPage apiPathSuffix="audit/discount-audit" {columns} />
