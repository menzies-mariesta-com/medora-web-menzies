<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';

	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'activityType', field: 'activityType' },
		{ id: 'occurredAt', field: 'occurredAt' },
		{ id: 'patientCode', field: 'patientCode' },
		{ id: 'patientName', field: 'patientName' },
		{ id: 'doctorName', field: 'doctorName' },
		{ id: 'visitTypeName', field: 'visitTypeName' },
		{ id: 'branchName', field: 'branchName' }
	];
</script>

<MedoraReportListPage
	apiPathSuffix="clinical/patient-activity"
	{columns}
	dateFilters
	branchFilter
/>