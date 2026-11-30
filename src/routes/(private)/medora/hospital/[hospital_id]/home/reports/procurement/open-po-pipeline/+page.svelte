<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'poNo', header: 'poNo', field: 'poNo' },
		{ id: 'storeName', header: 'storeName', field: 'storeName' },
		{ id: 'totalAmount', header: 'totalAmount', field: 'totalAmount' },
		{ id: 'createdAt', header: 'createdAt', field: 'createdAt' }
	];
</script>

<MedoraReportListPage apiPathSuffix="procurement/open-po-pipeline" {columns} />
