<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'visitId', header: 'visitId', field: 'visitId' },
		{ id: 'patientCode', field: 'patientCode' },
		{ id: 'patientName', field: 'patientName' },
		{ id: 'consultantName', field: 'consultantName' },
		{ id: 'serviceName', header: 'serviceName', field: 'serviceName' },
		{ id: 'orderNo', header: 'orderNo', field: 'orderNo' },
		{ id: 'amount', header: 'amount', field: 'amount' },
		{ id: 'completedAt', header: 'completedAt', field: 'completedAt' }
	];
</script>

<MedoraReportListPage apiPathSuffix="audit/unbilled-services" {columns} />
