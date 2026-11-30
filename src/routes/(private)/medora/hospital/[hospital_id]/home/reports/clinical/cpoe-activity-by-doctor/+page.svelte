<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';

	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'doctorName', field: 'doctorName' },
		{ id: 'orderLines', field: 'orderLines' },
		{ id: 'prescriptionNotes', field: 'prescriptionNotes' },
		{ id: 'totalCpoeActions', field: 'totalCpoeActions' }
	];
</script>

<MedoraReportListPage
	apiPathSuffix="clinical/cpoe-activity-by-doctor"
	{columns}
	dateFilters
	branchFilter
/>