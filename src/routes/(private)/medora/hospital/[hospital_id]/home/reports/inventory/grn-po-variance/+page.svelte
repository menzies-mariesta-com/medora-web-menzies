<script lang="ts">
	import MedoraReportListPage from '$lib/component/own/local/private/medora/reports/MedoraReportListPage.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';

	const columns: MenziesTableColumn<Record<string, unknown>>[] = [
		{ id: 'grnRef', field: 'grnRef', filterable: true },
		{ id: 'poNo', field: 'poNo', filterable: true },
		{ id: 'itemName', field: 'itemName', filterable: true },
		{ id: 'poQty', field: 'poQty' },
		{ id: 'grnQty', field: 'grnQty' },
		{ id: 'qtyVariance', field: 'qtyVariance' },
		{ id: 'poPrice', field: 'poPrice' },
		{ id: 'grnPrice', field: 'grnPrice' },
		{ id: 'priceVariance', field: 'priceVariance' }
	];
</script>

<MedoraReportListPage apiPathSuffix="inventory/grn-po-variance" {columns} />