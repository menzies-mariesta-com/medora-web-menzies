<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';

	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'doctorName', field: 'doctorName' },
		{ id: 'revenue', field: 'revenue' }
	];
</script>

<MedoraReportListPage
	apiPathSuffix="clinical/revenue-by-doctor"
	{columns}
	dateFilters
	branchFilter
/>