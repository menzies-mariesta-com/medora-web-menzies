<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'billKind', header: 'billKind', field: 'billKind' },
		{ id: 'billNo', header: 'billNo', field: 'billNo' },
		{ id: 'patientCode', field: 'patientCode' },
		{ id: 'patientName', field: 'patientName' },
		{ id: 'doctorName', field: 'doctorName' },
		{ id: 'visitId', header: 'visitId', field: 'visitId' },
		{ id: 'branchName', header: 'branchName', field: 'branchName' },
		{ id: 'totalAmount', header: 'totalAmount', field: 'totalAmount' },
		{ id: 'updatedAt', header: 'updatedAt', field: 'updatedAt' }
	];
</script>

<MedoraReportListPage apiPathSuffix="billing/open-bills" {columns} />
