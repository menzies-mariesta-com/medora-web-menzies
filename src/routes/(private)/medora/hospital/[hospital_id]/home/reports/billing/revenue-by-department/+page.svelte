<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'departmentName', header: 'departmentName', field: 'departmentName' },
		{ id: 'revenue', header: 'revenue', field: 'revenue' }
	];
</script>

<MedoraReportListPage apiPathSuffix="billing/revenue-by-department" {columns} />
