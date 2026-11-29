<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import { untrack } from 'svelte';
	import LucideDownload from '$lib/component/own/library/lucide/LucideDownload.svelte';
	import MenziesTable, {
		type MenziesTableColumn
	} from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import WashAlert from '$lib/component/wash/alert/WashAlert.svelte';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashDatePicker from '$lib/component/wash/datepicker/WashDatePicker.svelte';
	import MedoraReportExportDialog from './MedoraReportExportDialog.svelte';
	import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';
	import LMedoraReportBranchFilter from './LMedoraReportBranchFilter.svelte';
	import WashCard from '$lib/component/wash/card/WashCard.svelte';
	import WashCardBody from '$lib/component/wash/card/body/WashCardBody.svelte';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import { TableEnum } from '$lib/model/enum/table.enum';
	import { m } from '$lib/paraglide/messages';
	import type { ClientReportExportColumn } from '$lib/tool/inventory/report-export-client.util';
	import { appendMenziesTableColumnFilters } from '$lib/tool/menzies/menzies-table-query.util';
	import {
		DEFAULT_REPORT_EXPORT_LIMIT,
		DEFAULT_REPORT_PREVIEW_LIMIT,
		medoraReportExportColumnsFromTable
	} from '$lib/tool/medora/medora-report-export.util';
	import {
		inferReportAnalytics,
		type ReportAnalyticsConfig
	} from '$lib/tool/medora/medora-report-analytics.util';
	import { defaultReportColumnFormat } from '$lib/tool/medora/medora-report-format.util';
	import { reportColumnHeader } from '$lib/tool/medora/report-column-label.util';
	import { formatMoneyAmount } from '$lib/util/number-display.util';
	import {
		throwUserFacingHttpError,
		toUserFacingErrorDetail
	} from '$lib/util/user-facing-error.util';

	let {
		title,
		description = '',
		apiPathSuffix,
		columns,
		exportColumns,
		dateFilters = false,
		branchFilter = false,
		enableColumnFilters = false,
		queryParams = $bindable<Record<string, string>>({}),
		exportSubtitle = '',
		exportDisabled = false,
		loadBlocked = false,
		previewLimit = DEFAULT_REPORT_PREVIEW_LIMIT,
		exportLimitMax = DEFAULT_REPORT_EXPORT_LIMIT,
		mapRows,
		appendSearchParams,
		filters,
		tableToolbar,
		reloadWhen,
		analytics
	}: {
		title: string;
		description?: string;
		/** Path after `/api/medora/hospital/{id}/home/reports/` */
		apiPathSuffix: string;
		columns: MenziesTableColumn<Record<string, unknown>>[];
		exportColumns?: ClientReportExportColumn<Record<string, unknown>>[];
		dateFilters?: boolean;
		branchFilter?: boolean;
		enableColumnFilters?: boolean;
		queryParams?: Record<string, string>;
		exportSubtitle?: string;
		exportDisabled?: boolean;
		/** When true, skip loading (e.g. invalid date range). */
		loadBlocked?: boolean;
		previewLimit?: number;
		exportLimitMax?: number;
		mapRows?: (
			raw: Record<string, unknown>[]
		) => Record<string, unknown>[];
		appendSearchParams?: (
			sp: URLSearchParams,
			limit: number
		) => void;
		filters?: Snippet;
		/** Optional controls beside the page export button (not in MenziesTable). */
		tableToolbar?: Snippet;
		/** When this value changes, preview data reloads (e.g. report mode toggles). */
		reloadWhen?: unknown;
		analytics?: ReportAnalyticsConfig;
	} = $props();

	let reportView = $state<'overview' | 'detail'>('detail');

	type ReportDashboardComponent = typeof import('./MedoraReportDashboard.svelte').default;
	let ReportDashboard = $state<ReportDashboardComponent | null>(null);

	$effect(() => {
		if (!browser) return;
		let cancelled = false;
		void import('./MedoraReportDashboard.svelte').then((mod) => {
			if (!cancelled) {
				ReportDashboard = mod.default as ReportDashboardComponent;
			}
		});
		return () => {
			cancelled = true;
		};
	});

	const hospitalId = $derived(
		typeof page.params.hospital_id === 'string'
			? page.params.hospital_id
			: ''
	);

	const apiBase = $derived(
		hospitalId
			? `/api/medora/hospital/${hospitalId}/home/reports/${apiPathSuffix}`
			: ''
	);

	let rows = $state<Record<string, unknown>[]>([]);
	let loading = $state(false);
	let errorMessage = $state('');
	let filterDateFrom = $state('');
	let filterDateTo = $state('');
	let columnFilters = $state<Record<string, string>>({});
	let filterDebounceTimeout: ReturnType<typeof setTimeout> | null = null;
	let exportDialogOpen = $state(false);
	let branchId = $state('');

	const SUMMARY_FIELDS: { field: string; label: string }[] = [
		{ field: 'totalAmount', label: 'Net total' },
		{ field: 'revenue', label: 'Revenue' },
		{ field: 'spend', label: 'Spend' },
		{ field: 'valuation', label: 'Valuation' },
		{ field: 'outstanding', label: 'Outstanding' }
	];

	function buildApiUrl(limit = previewLimit): string {
		const sp = new URLSearchParams();
		sp.set('limit', String(limit));
		if (filterDateFrom.trim()) sp.set('dateFrom', filterDateFrom.trim());
		if (filterDateTo.trim()) sp.set('dateTo', filterDateTo.trim());
		for (const [k, v] of Object.entries(queryParams)) {
			if (v?.trim()) sp.set(k, v.trim());
		}
		if (branchFilter && branchId.trim()) {
			sp.set('branchId', branchId.trim());
		}
		if (enableColumnFilters) {
			appendMenziesTableColumnFilters(sp, columnFilters);
		}
		appendSearchParams?.(sp, limit);
		return `${apiBase}?${sp.toString()}`;
	}

	async function load(opts?: {
		signal?: AbortSignal;
		isCancelled?: () => boolean;
	}) {
		if (!apiBase) return;
		if (loadBlocked) {
			rows = [];
			return;
		}
		loading = true;
		errorMessage = '';
		try {
			const res = await fetch(buildApiUrl(), {
				method: 'GET',
				cache: 'no-store',
				signal: opts?.signal
			});
			if (opts?.isCancelled?.()) return;
			if (!res.ok) await throwUserFacingHttpError(res);
			const raw = (await res.json()) as Record<string, unknown>[];
			rows = mapRows ? mapRows(raw) : raw;
		} catch (e) {
			if (e instanceof DOMException && e.name === 'AbortError') return;
			if (opts?.isCancelled?.()) return;
			console.error(e);
			errorMessage =
				toUserFacingErrorDetail(e) ?? m.error_load_failed();
			rows = [];
		} finally {
			if (!opts?.isCancelled?.()) loading = false;
		}
	}

	async function fetchExportRows(
		limit: number
	): Promise<Record<string, unknown>[]> {
		const res = await fetch(buildApiUrl(limit), {
			method: 'GET',
			cache: 'no-store'
		});
		if (!res.ok) await throwUserFacingHttpError(res);
		const raw = (await res.json()) as Record<string, unknown>[];
		return mapRows ? mapRows(raw) : raw;
	}

	$effect(() => {
		void hospitalId;
		void filterDateFrom;
		void filterDateTo;
		void queryParams;
		void branchId;
		void loadBlocked;
		void reloadWhen;
		let cancelled = false;
		const ac = new AbortController();
		untrack(() => {
			void load({ signal: ac.signal, isCancelled: () => cancelled });
		});
		return () => {
			cancelled = true;
			ac.abort();
		};
	});

	const tableColumns = $derived(
		columns.map((c) => {
			const field = String(c.field ?? c.id);
			const header = reportColumnHeader(
				field,
				typeof c.header === 'string' ? c.header : undefined
			);
			return {
				...c,
				header,
				format: c.format ?? defaultReportColumnFormat(field)
			};
		})
	);

	const previewSummary = $derived.by(() => {
		if (rows.length === 0) return null;
		for (const { field, label } of SUMMARY_FIELDS) {
			if (!(field in (rows[0] as object))) continue;
			let sum = 0;
			let any = false;
			for (const row of rows) {
				const n = Number(String(row[field] ?? '').trim());
				if (Number.isFinite(n)) {
					sum += n;
					any = true;
				}
			}
			if (any) return { label, amount: formatMoneyAmount(sum) };
		}
		return null;
	});

	const resolvedExportSubtitle = $derived.by(() => {
		const parts: string[] = [];
		if (exportSubtitle.trim()) parts.push(exportSubtitle.trim());
		if (filterDateFrom.trim())
			parts.push(`${m.inv_report_filter_date_from()}: ${filterDateFrom}`);
		if (filterDateTo.trim())
			parts.push(`${m.inv_report_filter_date_to()}: ${filterDateTo}`);
		if (branchFilter && branchId.trim()) parts.push(`${m.report_filter_branch()}: ${branchId}`);
		return parts.join(' · ');
	});

	const resolvedExportColumns = $derived(
		exportColumns ??
			medoraReportExportColumnsFromTable(
				tableColumns as MenziesTableColumn<Record<string, unknown>>[]
			)
	);

	const exportBusy = $derived(
		exportDisabled || loading || resolvedExportColumns.length === 0
	);

	const resolvedAnalytics = $derived(
		analytics ?? inferReportAnalytics(columns)
	);
	const showAnalytics = $derived(
		resolvedAnalytics.dimensions.length > 0 &&
			resolvedAnalytics.measures.length > 0
	);
</script>

<WashCard className="mb-4">
	<WashCardBody>
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0 flex-1">
				<h1 class="text-lg font-semibold">{title}</h1>
				{#if description.trim()}
					<p class="mt-1 text-sm opacity-80">{description}</p>
				{/if}
			</div>
			<div class="flex shrink-0 flex-col items-end gap-1 text-sm">
				<span class="badge badge-ghost badge-sm">
					{m.report_preview_rows({ count: rows.length })}
				</span>
				{#if previewSummary}
					<span class="text-xs opacity-80">
						{m.report_preview_total({
							label: previewSummary.label,
							amount: previewSummary.amount
						})}
					</span>
				{/if}
			</div>
		</div>
	</WashCardBody>
</WashCard>

{#if filters}
	{@render filters()}
{:else if dateFilters || branchFilter}
	<div class="mb-4 flex flex-wrap items-end gap-4">
		{#if dateFilters}
			<div>
				<label class="text-xs opacity-80" for="report-date-from">{m.inv_report_filter_date_from()}</label>
				<WashDatePicker
					id="report-date-from"
					className="mt-1 w-full min-w-[10rem]"
					size="sm"
					bind:value={filterDateFrom}
					max={filterDateTo.trim() || undefined}
					aria-label={m.inv_report_filter_date_from()}
				/>
			</div>
			<div>
				<label class="text-xs opacity-80" for="report-date-to">{m.inv_report_filter_date_to()}</label>
				<WashDatePicker
					id="report-date-to"
					className="mt-1 w-full min-w-[10rem]"
					size="sm"
					bind:value={filterDateTo}
					min={filterDateFrom.trim() || undefined}
					aria-label={m.inv_report_filter_date_to()}
				/>
			</div>
		{/if}
		{#if branchFilter && hospitalId}
			<LMedoraReportBranchFilter {hospitalId} bind:branchId />
		{/if}
	</div>
{/if}

{#if !loading && !errorMessage && rows.length === 0}
	<div class="mb-3">
		<WashAlert
			type={StatusColorEnum.INFO}
			message={m.report_empty_preview()}
			detail={m.report_empty_hint()}
		/>
	</div>
{/if}

{#if errorMessage}
	<div class="mb-3">
		<WashAlert
			type={StatusColorEnum.ERROR}
			message={m.error_load_failed()}
			detail={errorMessage}
		/>
	</div>
{/if}

<div class="mb-2 flex flex-wrap items-center justify-between gap-2">
	<div class="flex flex-wrap items-center gap-2">
		{#if showAnalytics}
			<div class="join" role="tablist">
				<button
					type="button"
					role="tab"
					class="join-item btn btn-sm {reportView === 'overview'
						? 'btn-primary'
						: 'btn-outline'}"
					aria-selected={reportView === 'overview'}
					onclick={() => {
						reportView = 'overview';
					}}
				>
					{m.report_view_overview()}
				</button>
				<button
					type="button"
					role="tab"
					class="join-item btn btn-sm {reportView === 'detail'
						? 'btn-primary'
						: 'btn-outline'}"
					aria-selected={reportView === 'detail'}
					onclick={() => {
						reportView = 'detail';
					}}
				>
					{m.report_view_detail()}
				</button>
			</div>
		{/if}
		{#if tableToolbar}
			{@render tableToolbar()}
		{/if}
	</div>
	<WashButton
		type="button"
		className="btn-outline btn-sm"
		disabled={exportBusy}
		aria-haspopup="dialog"
		onClick={() => {
			exportDialogOpen = true;
		}}
	>
		<LucideDownload className="mr-1 size-4" />
		{m.report_export_open()}
	</WashButton>
</div>

{#if showAnalytics && reportView === 'overview'}
	{#if ReportDashboard}
		{#key apiPathSuffix}
			<ReportDashboard
				{rows}
				columns={tableColumns}
				config={resolvedAnalytics}
				{loading}
			/>
		{/key}
	{:else}
		<WashCard className="mb-4">
			<WashCardBody>
				<WashDataLoading label={m.loading()} />
			</WashCardBody>
		</WashCard>
	{/if}
{:else}
<div class={TableEnum.HEIGHT}>
	<MenziesTable
		title=""
		description=""
		columns={tableColumns}
		{rows}
		masterFilterHospitalId={hospitalId}
		isLoading={loading}
		showRefreshButton={true}
		enableExport={false}
		enableColumnFilters={enableColumnFilters}
		bind:columnFilters
		on:refresh={() => void load()}
		on:filtersChange={(event) => {
			if (!enableColumnFilters) return;
			if (filterDebounceTimeout) clearTimeout(filterDebounceTimeout);
			columnFilters = event.detail.filters;
			filterDebounceTimeout = setTimeout(() => void load(), 350);
		}}
	/>
</div>
{/if}

<MedoraReportExportDialog
	bind:open={exportDialogOpen}
	{title}
	subtitle={resolvedExportSubtitle}
	columns={resolvedExportColumns}
	previewRowCount={rows.length}
	getPreviewRows={() => rows.map((row) => ({ ...row }))}
	fetchFullRows={fetchExportRows}
	disabled={exportDisabled}
	{exportLimitMax}
/>