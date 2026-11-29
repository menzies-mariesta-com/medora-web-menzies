<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';

	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'billKind', field: 'billKind' },
		{ id: 'billNo', field: 'billNo' },
		{ id: 'patientCode', field: 'patientCode' },
		{ id: 'patientName', field: 'patientName' },
		{ id: 'doctorName', field: 'doctorName' },
		{ id: 'branchName', field: 'branchName' },
		{ id: 'closedAt', field: 'closedAt' },
		{ id: 'linesSubtotal', field: 'linesSubtotal' },
		{ id: 'discountAmount', field: 'discountAmount' },
		{ id: 'totalAmount', field: 'totalAmount' }
	];
</script>

<MedoraReportListPage apiPathSuffix="billing/daily-revenue" {columns} />