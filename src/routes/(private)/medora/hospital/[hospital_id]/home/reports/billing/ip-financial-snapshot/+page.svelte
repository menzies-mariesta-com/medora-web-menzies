<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'patientCode', header: 'patientCode', field: 'patientCode' },
		{ id: 'branchName', header: 'branchName', field: 'branchName' },
		{ id: 'admittedAt', header: 'admittedAt', field: 'admittedAt' },
		{ id: 'openBillTotal', header: 'openBillTotal', field: 'openBillTotal' },
		{ id: 'advanceDeposits', header: 'advanceDeposits', field: 'advanceDeposits' },
		{ id: 'estimatedBalance', header: 'estimatedBalance', field: 'estimatedBalance' }
	];
</script>

<MedoraReportListPage apiPathSuffix="billing/ip-financial-snapshot" {columns} />
