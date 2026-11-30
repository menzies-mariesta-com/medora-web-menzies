<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'branchName', header: 'branchName', field: 'branchName' },
		{ id: 'admissions', header: 'admissions', field: 'admissions' },
		{ id: 'revenue', header: 'revenue', field: 'revenue' },
		{ id: 'revenuePerAdmission', header: 'revenuePerAdmission', field: 'revenuePerAdmission' }
	];
</script>

<MedoraReportListPage apiPathSuffix="management/ip-census-revenue" {columns} />
