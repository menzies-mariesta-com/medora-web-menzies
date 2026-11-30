import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
import type { ClientReportExportColumn } from '$lib/tool/inventory/report-export-client.util';

export const DEFAULT_REPORT_PREVIEW_LIMIT = 5000;
export const DEFAULT_REPORT_EXPORT_LIMIT = 10_000;
/** html2canvas PDF rasterization degrades above this; CSV/XLSX are not capped. */
export const REPORT_PDF_PRINT_MAX_ROWS = 400;

export function isIsoDateRangeInvalid(from: string, to: string): boolean {
	const f = from.trim();
	const t = to.trim();
	if (!f || !t) return false;
	return f > t;
}

export function medoraReportExportColumnsFromTable<
	T extends Record<string, unknown>
>(columns: MenziesTableColumn<T>[]): ClientReportExportColumn<T>[] {
	return columns.map((c) => {
		const key = String(c.field ?? c.id);
		const header = typeof c.header === 'string' ? c.header : String(c.id);
		const formatFn = c.format;
		return {
			key: key as keyof T & string,
			header,
			...(formatFn
				? {
						format: (row: T) =>
							formatFn(row[key as keyof T], row)
					}
				: {})
		};
	});
}