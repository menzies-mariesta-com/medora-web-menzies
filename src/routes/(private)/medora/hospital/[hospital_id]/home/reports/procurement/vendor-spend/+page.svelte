<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'supplierName', header: 'supplierName', field: 'supplierName' },
		{ id: 'lineCount', header: 'lineCount', field: 'lineCount' },
		{ id: 'spend', header: 'spend', field: 'spend' }
	];
</script>

<MedoraReportListPage apiPathSuffix="procurement/vendor-spend" {columns} />
