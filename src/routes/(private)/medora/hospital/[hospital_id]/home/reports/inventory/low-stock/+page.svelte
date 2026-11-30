<script lang="ts">
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import MedoraReportPage from '$lib/component/own/local/private/medora/reports/MedoraReportPage.svelte';
	import { medoraReportCatalog } from '$lib/tool/medora/medora-report-catalog.util';
	import { m } from '$lib/paraglide/messages';
	import type { ClientReportExportColumn } from '$lib/tool/inventory/report-export-client.util';

	type Row = {
		storeId: number;
		storeName: string | null;
		itemId: number;
		itemName: string | null;
		qty: string;
		minQty: string;
	};

	const columns: MenziesTableColumn<Row>[] = [
		{
			id: 'storeId',
			header: m.inv_common_store(),
			field: 'storeName',
			filterable: true,
			filterType: 'select',
			filterMasterKey: 'store',
			filterEmptyLabel: m.inv_report_filter_store_all(),
			format: (_v, row) => row.storeName ?? '—'
		},
		{
			id: 'itemName',
			header: 'Item',
			field: 'itemName',
			filterable: true,
			format: (_v, row) => row.itemName ?? '—'
		},
		{
			id: 'qty',
			header: 'Qty',
			field: 'qty',
			filterable: true,
			format: (_v, row) => (row.qty ?? '').trim() || '—'
		},
		{
			id: 'minQty',
			header: 'Min qty',
			field: 'minQty',
			filterable: true,
			format: (_v, row) => (row.minQty ?? '').trim() || '—'
		}
	];

	const exportColumns: ClientReportExportColumn<Row>[] = [
		{
			key: 'storeName',
			header: m.inv_common_store(),
			format: (r) => r.storeName ?? ''
		},
		{
			key: 'itemName',
			header: m.inv_common_item(),
			format: (r) => r.itemName ?? ''
		},
		{ key: 'qty', header: 'On hand', format: (r) => (r.qty ?? '').trim() },
		{
			key: 'minQty',
			header: 'Min qty',
			format: (r) => (r.minQty ?? '').trim()
		}
	];

	function mapRows(raw: Record<string, unknown>[]): Row[] {
		return raw.map((r) => ({
			storeId: Number(r.storeId),
			storeName: (r.storeName as string) ?? null,
			itemId: Number(r.itemId),
			itemName: (r.itemName as string) ?? null,
			qty: String(r.qty ?? r.quantity ?? '0'),
			minQty: String(r.minQty ?? '0')
		}));
	}
</script>

<MedoraReportPage
	title="Low stock"
	description={m.report_desc_inv_low_stock()}
	apiPathSuffix="inventory/low-stock"
	columns={columns as MenziesTableColumn<Record<string, unknown>>[]}
	exportColumns={
		exportColumns as ClientReportExportColumn<Record<string, unknown>>[]
	}
	enableColumnFilters={true}
	mapRows={mapRows as (raw: Record<string, unknown>[]) => Record<string, unknown>[]}
	analytics={medoraReportCatalog('inventory/low-stock')?.analytics}
/>