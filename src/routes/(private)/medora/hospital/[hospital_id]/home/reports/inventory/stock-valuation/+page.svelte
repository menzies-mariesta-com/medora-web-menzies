<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import { m } from '$lib/paraglide/messages';

	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{
			id: 'storeName',
			field: 'storeName',
			filterable: true,
			filterType: 'select',
			filterMasterKey: 'store',
			filterEmptyLabel: m.inv_report_filter_store_all()
		},
		{ id: 'itemName', field: 'itemName', filterable: true },
		{ id: 'batchNo', field: 'batchNo', filterable: true },
		{ id: 'qty', field: 'qty', filterable: true },
		{ id: 'unitCost', field: 'unitCost' },
		{ id: 'valuation', field: 'valuation' }
	];
</script>

<MedoraReportListPage apiPathSuffix="inventory/stock-valuation" {columns} />