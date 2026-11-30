<script lang="ts">
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import LMedoraReportDateFilterCard from '$lib/component/own/local/private/medora/reports/LMedoraReportDateFilterCard.svelte';
	import MedoraReportPage from '$lib/component/own/local/private/medora/reports/MedoraReportPage.svelte';
	import { medoraReportCatalog } from '$lib/tool/medora/medora-report-catalog.util';
	import { m } from '$lib/paraglide/messages';
	import {
		trimInventoryNumericDisplay,
		trimMetricQtyDisplay
	} from '$lib/tool/inventory/format-line-item-metric-tile-value.util';
	import type { ClientReportExportColumn } from '$lib/tool/inventory/report-export-client.util';
	import {
		formatReportInstantCell
	} from '$lib/tool/medora/medora-report-format.util';
	import { isIsoDateRangeInvalid } from '$lib/tool/medora/medora-report-export.util';

	type Row = {
		refNo: string | null;
		storeId: number;
		storeName: string | null;
		itemId: number;
		itemName: string | null;
		batchNo: string | null;
		qty: string;
		empSalePrice: string | null;
		lineAmount: string | null;
		createdAt: string | null;
	};

	let filterDateFrom = $state('');
	let filterDateTo = $state('');

	const dateRangeInvalid = $derived(
		isIsoDateRangeInvalid(filterDateFrom, filterDateTo)
	);

	function appendSearchParams(sp: URLSearchParams, _limit: number) {
		if (filterDateFrom.trim()) sp.set('dateFrom', filterDateFrom.trim());
		if (filterDateTo.trim()) sp.set('dateTo', filterDateTo.trim());
	}

	function mapRows(raw: Record<string, unknown>[]): Row[] {
		return raw.map((r) => ({
			refNo: (r.refNo as string) ?? null,
			storeId: Number(r.storeId),
			storeName: (r.storeName as string) ?? null,
			itemId: Number(r.itemId),
			itemName: (r.itemName as string) ?? null,
			batchNo: (r.batchNo as string) ?? null,
			qty: String(r.qty ?? r.quantity ?? '0'),
			empSalePrice: (r.empSalePrice as string) ?? null,
			lineAmount: (r.lineAmount as string) ?? null,
			createdAt: (r.createdAt as string) ?? null
		}));
	}

	const columns: MenziesTableColumn<Row>[] = [
		{
			id: 'refNo',
			header: 'Ref no',
			field: 'refNo',
			filterable: true,
			format: (_v, row) => row.refNo ?? '—'
		},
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
			format: (_v, row) => row.batchNo ?? '—'
		},
		{
			id: 'qty',
			header: 'Qty',
			field: 'qty',
			filterable: true,
			format: (_v, row) => trimMetricQtyDisplay(row.qty) || '—'
		},
		{
			id: 'empSalePrice',
			header: m.inv_stock_col_emp_sale_price(),
			field: 'empSalePrice',
			format: (_v, row) => {
				const t =
					row.empSalePrice != null
						? String(row.empSalePrice).trim()
						: '';
				return t ? trimInventoryNumericDisplay(t, 4) : '—';
			}
		},
		{
			id: 'lineAmount',
			header: m.inv_report_col_line_amount(),
			field: 'lineAmount',
			format: (_v, row) => {
				const t =
					row.lineAmount != null
						? String(row.lineAmount).trim()
						: '';
				return t ? trimInventoryNumericDisplay(t, 4) : '—';
			}
		},
		{
			id: 'createdAt',
			header: 'Created at',
			field: 'createdAt',
			filterable: true
		}
	];

	const exportColumns: ClientReportExportColumn<Row>[] = [
		{ key: 'refNo', header: 'Ref no', format: (r) => r.refNo ?? '' },
		{
			key: 'storeName',
			header: m.inv_common_store(),
			format: (r) => r.storeName ?? ''
		},
		{ key: 'itemName', header: 'Item', format: (r) => r.itemName ?? '' },
		{
			key: 'batchNo',
			header: m.inv_stock_col_batch(),
			format: (r) => r.batchNo ?? ''
		},
		{
			key: 'qty',
			header: 'Qty',
			format: (r) => trimMetricQtyDisplay(r.qty) || ''
		},
		{
			key: 'empSalePrice',
			header: m.inv_stock_col_emp_sale_price(),
			format: (r) => {
				const t =
					r.empSalePrice != null
						? String(r.empSalePrice).trim()
						: '';
				return t ? trimInventoryNumericDisplay(t, 4) : '';
			}
		},
		{
			key: 'lineAmount',
			header: m.inv_report_col_line_amount(),
			format: (r) => {
				const t =
					r.lineAmount != null ? String(r.lineAmount).trim() : '';
				return t ? trimInventoryNumericDisplay(t, 4) : '';
			}
		},
		{
			key: 'createdAt',
			header: 'Created at',
			format: (r) => formatReportInstantCell(r.createdAt)
		}
	];

	const exportSubtitle = $derived.by(() => {
		const parts: string[] = [];
		if (filterDateFrom) parts.push(`From: ${filterDateFrom}`);
		if (filterDateTo) parts.push(`To: ${filterDateTo}`);
		return parts.join(' · ');
	});

	const reloadWhen = $derived(`${filterDateFrom}|${filterDateTo}`);
</script>

<MedoraReportPage
	title={m.inv_reports_department_consumption()}
	description={m.report_desc_inv_department_consumption()}
	apiPathSuffix="inventory/department-consumption"
	columns={columns as MenziesTableColumn<Record<string, unknown>>[]}
	exportColumns={
		exportColumns as ClientReportExportColumn<Record<string, unknown>>[]
	}
	exportSubtitle={exportSubtitle}
	exportDisabled={dateRangeInvalid}
	loadBlocked={dateRangeInvalid}
	enableColumnFilters={true}
	{appendSearchParams}
	reloadWhen={reloadWhen}
	mapRows={mapRows as (raw: Record<string, unknown>[]) => Record<string, unknown>[]}
	analytics={medoraReportCatalog('inventory/department-consumption')?.analytics}
>
	{#snippet filters()}
		<LMedoraReportDateFilterCard
			bind:dateFrom={filterDateFrom}
			bind:dateTo={filterDateTo}
		/>
	{/snippet}
</MedoraReportPage>