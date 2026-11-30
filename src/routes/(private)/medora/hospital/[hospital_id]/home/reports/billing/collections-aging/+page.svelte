<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';


	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'billNo', header: 'billNo', field: 'billNo' },
		{ id: 'branchName', header: 'branchName', field: 'branchName' },
		{ id: 'outstanding', header: 'outstanding', field: 'outstanding' },
		{ id: 'ageDays', header: 'ageDays', field: 'ageDays' },
		{ id: 'agingBucket', header: 'agingBucket', field: 'agingBucket' }
	];
</script>

<MedoraReportListPage apiPathSuffix="billing/collections-aging" {columns} />
