<script lang="ts">
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashCheckbox from '$lib/component/wash/checkbox/WashCheckbox.svelte';
	import WashDialog from '$lib/component/wash/dialog/WashDialog.svelte';
	import WashDialogFooter from '$lib/component/wash/dialog/WashDialogFooter.svelte';
	import type { MenziesTableExportFormat } from '$lib/model/type/menzies-table-export.type';
	import {
		clientExportColumnsToPdfColumns,
		downloadRowsAsCsv,
		downloadRowsAsPdf,
		downloadRowsAsXlsx,
		printRowsAsTable,
		type ClientReportExportColumn
	} from '$lib/tool/inventory/report-export-client.util';
	import {
		DEFAULT_REPORT_EXPORT_LIMIT,
		REPORT_PDF_PRINT_MAX_ROWS
	} from '$lib/tool/medora/medora-report-export.util';
	import { m } from '$lib/paraglide/messages';
	import { ToastService } from '$lib/service/toast.service.svelte';

	let {
		open = $bindable(false),
		title,
		subtitle = '',
		columns,
		previewRowCount = 0,
		getPreviewRows,
		fetchFullRows,
		disabled = false,
		exportLimitMax = DEFAULT_REPORT_EXPORT_LIMIT
	}: {
		open?: boolean;
		title: string;
		subtitle?: string;
		columns: ClientReportExportColumn<Record<string, unknown>>[];
		previewRowCount?: number;
		getPreviewRows: () => Record<string, unknown>[];
		fetchFullRows: (limit: number) => Promise<Record<string, unknown>[]>;
		disabled?: boolean;
		exportLimitMax?: number;
	} = $props();

	const toast = new ToastService();
	let exporting = $state(false);
	let exportingFormat = $state<MenziesTableExportFormat | null>(null);
	let dataScope = $state<'preview' | 'full'>('preview');
	let exportLimit = $state(String(DEFAULT_REPORT_EXPORT_LIMIT));
	let selectedKeys = $state<Record<string, boolean>>({});

	const stamp = $derived(new Date().toISOString().slice(0, 10));
	const filenameStem = $derived(title.replace(/\s+/g, '-').toLowerCase());
	const busy = $derived(disabled || exporting);

	const activeColumns = $derived(
		columns.filter((c) => selectedKeys[c.key] !== false)
	);

	const allSelected = $derived(
		columns.length > 0 &&
			columns.every((c) => selectedKeys[c.key] !== false)
	);

	function resetColumnSelection() {
		const next: Record<string, boolean> = {};
		for (const c of columns) next[c.key] = true;
		selectedKeys = next;
	}

	function close() {
		open = false;
	}

	$effect(() => {
		if (open) {
			dataScope = 'preview';
			exportLimit = String(DEFAULT_REPORT_EXPORT_LIMIT);
			resetColumnSelection();
		}
	});

	$effect(() => {
		void columns;
		if (open) resetColumnSelection();
	});

	function setAllColumns(on: boolean) {
		const next: Record<string, boolean> = {};
		for (const c of columns) next[c.key] = on;
		selectedKeys = next;
	}

	function parsedExportLimit(): number {
		const n = Number.parseInt(exportLimit.trim(), 10);
		if (!Number.isFinite(n) || n < 1) return DEFAULT_REPORT_EXPORT_LIMIT;
		return Math.min(n, exportLimitMax);
	}

	async function resolveRows(
		format: MenziesTableExportFormat
	): Promise<Record<string, unknown>[]> {
		if (dataScope === 'preview') return getPreviewRows();
		let limit = parsedExportLimit();
		if (format === 'print') {
			limit = Math.min(limit, REPORT_PDF_PRINT_MAX_ROWS);
		}
		return await fetchFullRows(limit);
	}

	async function runExport(format: MenziesTableExportFormat) {
		if (busy) return;
		if (activeColumns.length === 0) {
			toast.addErrorToast(m.report_export_no_columns(), new Error('no columns'));
			return;
		}
		exporting = true;
		exportingFormat = format;
		try {
			let rows = await resolveRows(format);
			if (
				format === 'print' &&
				rows.length >= REPORT_PDF_PRINT_MAX_ROWS &&
				dataScope === 'full' &&
				parsedExportLimit() > REPORT_PDF_PRINT_MAX_ROWS
			) {
				toast.addInfoToast(
					m.report_export_pdf_row_cap({ max: REPORT_PDF_PRINT_MAX_ROWS })
				);
			}
			if (format === 'print' && rows.length > REPORT_PDF_PRINT_MAX_ROWS) {
				rows = rows.slice(0, REPORT_PDF_PRINT_MAX_ROWS);
			}
			const pdfColumns = clientExportColumnsToPdfColumns(activeColumns);
			if (format === 'csv') {
				downloadRowsAsCsv(activeColumns, rows, `${filenameStem}-${stamp}`);
			} else if (format === 'xlsx') {
				await downloadRowsAsXlsx(
					activeColumns,
					rows,
					`${filenameStem}-${stamp}`,
					title
				);
			} else if (format === 'pdf') {
				await downloadRowsAsPdf({
					filename: `${filenameStem}-${stamp}.pdf`,
					title,
					subtitle: subtitle || undefined,
					columns: pdfColumns,
					rows
				});
			} else if (format === 'print') {
				printRowsAsTable({
					title,
					subtitle: subtitle || undefined,
					columns: pdfColumns,
					rows
				});
			}
			close();
		} catch (e) {
			const label =
				format === 'csv'
					? m.inv_report_export_csv()
					: format === 'xlsx'
						? m.inv_report_export_xlsx()
						: format === 'pdf'
							? m.inv_report_export_pdf()
							: m.inv_report_export_print();
			toast.addErrorToast(label, e);
		} finally {
			exporting = false;
			exportingFormat = null;
		}
	}

	function btnLoading(format: MenziesTableExportFormat): string {
		return exporting && exportingFormat === format ? 'loading' : '';
	}
</script>

<WashDialog
	open={open}
	onClose={close}
	title={m.report_export_dialog_title()}
	description={title}
	showDefaultClose={true}
>
	<div class="flex flex-col gap-4">
		<fieldset class="flex flex-col gap-2">
			<legend class="text-sm font-medium">{m.report_export_data_scope()}</legend>
			<label class="flex cursor-pointer items-center gap-2 text-sm">
				<input
					type="radio"
					name="report-export-scope"
					class="radio radio-sm"
					value="preview"
					bind:group={dataScope}
					disabled={busy}
				/>
				<span>
					{m.report_export_scope_preview({ count: previewRowCount })}
				</span>
			</label>
			<label class="flex cursor-pointer items-center gap-2 text-sm">
				<input
					type="radio"
					name="report-export-scope"
					class="radio radio-sm"
					value="full"
					bind:group={dataScope}
					disabled={busy}
				/>
				<span>{m.report_export_scope_full()}</span>
			</label>
			{#if dataScope === 'full'}
				<div class="ml-6">
					<label class="text-xs opacity-80" for="report-export-limit">
						{m.report_export_row_limit()}
					</label>
					<input
						id="report-export-limit"
						type="number"
						min="1"
						max={exportLimitMax}
						class="input input-sm mt-1 w-full max-w-[12rem]"
						bind:value={exportLimit}
						disabled={busy}
					/>
					<p class="mt-1 text-xs opacity-70">
						{m.report_export_row_limit_hint({ max: exportLimitMax })}
					</p>
				</div>
			{/if}
		</fieldset>

		{#if subtitle.trim()}
			<p class="text-sm opacity-80">{subtitle}</p>
		{/if}

		<fieldset class="flex flex-col gap-2">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<legend class="text-sm font-medium">{m.report_export_columns()}</legend>
				<div class="flex gap-2">
					<WashButton
						type="button"
						className="btn-ghost btn-xs"
						disabled={busy || allSelected}
						onClick={() => setAllColumns(true)}
					>
						{m.report_export_select_all()}
					</WashButton>
					<WashButton
						type="button"
						className="btn-ghost btn-xs"
						disabled={busy}
						onClick={() => setAllColumns(false)}
					>
						{m.report_export_select_none()}
					</WashButton>
				</div>
			</div>
			<ul class="max-h-48 overflow-auto rounded-box border border-base-300 p-2">
				{#each columns as col (col.key)}
					<li class="flex items-center gap-2 py-1">
						<WashCheckbox
							checked={selectedKeys[col.key] !== false}
							onCheckedChange={() => {
								const on = selectedKeys[col.key] !== false;
								selectedKeys = { ...selectedKeys, [col.key]: !on };
							}}
						/>
						<span class="text-sm">{col.header}</span>
					</li>
				{/each}
			</ul>
		</fieldset>
	</div>

	<WashDialogFooter className="flex-wrap gap-2">
		<WashButton
			type="button"
			className="btn-ghost btn-sm"
			disabled={busy}
			onClick={close}
		>
			{m.cancel()}
		</WashButton>
		<WashButton
			type="button"
			className="btn-outline btn-sm {btnLoading('csv')}"
			disabled={busy}
			onClick={() => void runExport('csv')}
		>
			{m.inv_report_export_csv()}
		</WashButton>
		<WashButton
			type="button"
			className="btn-outline btn-sm {btnLoading('xlsx')}"
			disabled={busy}
			onClick={() => void runExport('xlsx')}
		>
			{m.inv_report_export_xlsx()}
		</WashButton>
		<WashButton
			type="button"
			className="btn-outline btn-sm {btnLoading('pdf')}"
			disabled={busy}
			onClick={() => void runExport('pdf')}
		>
			{m.inv_report_export_pdf()}
		</WashButton>
		<WashButton
			type="button"
			className="btn-primary btn-sm {btnLoading('print')}"
			disabled={busy}
			onClick={() => void runExport('print')}
		>
			{m.inv_report_export_print()}
		</WashButton>
	</WashDialogFooter>
</WashDialog>