<script lang="ts">
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import MedoraReportPage from '$lib/component/own/local/private/medora/reports/MedoraReportPage.svelte';
	import { medoraReportCatalog } from '$lib/tool/medora/medora-report-catalog.util';
	import { m } from '$lib/paraglide/messages';
	import type { ClientReportExportColumn } from '$lib/tool/inventory/report-export-client.util';
	import { formatReportDateOnlyCell } from '$lib/tool/medora/medora-report-format.util';

	type Mode = 'expired' | 'expiringSoon';
	let mode = $state<Mode>('expired');
	const daysSoon = 30;

	type Row = {
		storeId: number;
		storeName: string | null;
		itemId: number;
		itemName: string | null;
		batchNo: string;
		expiryDate: string | null;
		qty: string;
	};

	function appendSearchParams(sp: URLSearchParams, _limit: number) {
		sp.set('mode', mode);
		if (mode === 'expiringSoon') sp.set('daysSoon', String(daysSoon));
	}

	function mapRows(raw: Record<string, unknown>[]): Row[] {
		return raw.map((r) => ({
			storeId: Number(r.storeId),
			storeName: (r.storeName as string) ?? null,
			itemId: Number(r.itemId),
			itemName: (r.itemName as string) ?? null,
			batchNo: String(r.batchNo ?? ''),
			expiryDate: (r.expiryDate as string) ?? null,
			qty: String(r.qty ?? r.quantity ?? '0')
		}));
	}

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
			id: 'batchNo',
			header: m.inv_stock_col_batch(),
			field: 'batchNo',
			filterable: true,
			format: (_v, row) => row.batchNo || '—'
		},
		{
			id: 'expiryDate',
			header: m.inv_stock_col_expiry(),
			field: 'expiryDate',
			filterable: true
		},
		{
			id: 'qty',
			header: 'Qty',
			field: 'qty',
			filterable: true,
			format: (_v, row) => (row.qty ?? '').trim() || '—'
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
		{
			key: 'batchNo',
			header: m.inv_stock_col_batch(),
			format: (r) => r.batchNo ?? ''
		},
		{
			key: 'expiryDate',
			header: m.inv_stock_col_expiry(),
			format: (r) => formatReportDateOnlyCell(r.expiryDate)
		},
		{ key: 'qty', header: 'Qty', format: (r) => (r.qty ?? '').trim() }
	];

	const exportSubtitle = $derived(
		mode === 'expired'
			? 'Expired'
			: `Expiring soon (${daysSoon} days)`
	);

	const catalog = $derived(medoraReportCatalog('inventory/expired'));
</script>

<MedoraReportPage
	title={catalog?.title ?? 'Expired / expiring lots'}
	description={catalog?.description ?? m.report_desc_inv_expired()}
	apiPathSuffix="inventory/expired"
	analytics={catalog?.analytics}
	columns={columns as MenziesTableColumn<Record<string, unknown>>[]}
	exportColumns={
		exportColumns as ClientReportExportColumn<Record<string, unknown>>[]
	}
	exportSubtitle={exportSubtitle}
	enableColumnFilters={true}
	previewLimit={200}
	{appendSearchParams}
	reloadWhen={mode}
	mapRows={mapRows as (raw: Record<string, unknown>[]) => Record<string, unknown>[]}
>
	{#snippet tableToolbar()}
		<div class="join">
			<WashButton
				type="button"
				className="join-item btn-sm {mode === 'expired'
					? 'btn-primary'
					: 'btn-outline'}"
				onClick={() => {
					mode = 'expired';
				}}
			>
				{m.home_inv_dashboard_expired()}
			</WashButton>
			<WashButton
				type="button"
				className="join-item btn-sm {mode === 'expiringSoon'
					? 'btn-primary'
					: 'btn-outline'}"
				onClick={() => {
					mode = 'expiringSoon';
				}}
			>
				{m.home_inv_dashboard_expiring_soon()} ({daysSoon})
			</WashButton>
		</div>
	{/snippet}
</MedoraReportPage>