<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'branchName', header: 'branchName', field: 'branchName' },
		{ id: 'revenue', header: 'revenue', field: 'revenue' },
		{ id: 'dcCost', header: 'dcCost', field: 'dcCost' },
		{ id: 'margin', header: 'margin', field: 'margin' }
	];
</script>

<MedoraReportListPage apiPathSuffix="management/branch-summary" {columns} />
