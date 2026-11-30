import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';

export type ReportAnalyticsConfig = {
	dimensions: string[];
	measures: string[];
	defaultDimension?: string;
	defaultMeasure?: string;
	/** Optional second dimension for pivot columns. */
	pivotColDimension?: string;
	/** Prefer line chart when the selected dimension is a date/time field. */
	preferLineForTimeDimensions?: boolean;
};

export type ReportTimeSeriesPoint = {
	label: string;
	value: number;
	at: Date;
};

const MEASURE_FIELDS = new Set([
	'totalAmount',
	'linesSubtotal',
	'discountAmount',
	'revenue',
	'outstanding',
	'spend',
	'valuation',
	'unitCost',
	'qty',
	'poQty',
	'grnQty',
	'qtyVariance',
	'priceVariance',
	'poPrice',
	'grnPrice',
	'openBillTotal',
	'advanceDeposits',
	'estimatedBalance',
	'amount',
	'dcCost',
	'margin',
	'revenuePerAdmission',
	'admissions',
	'lineCount',
	'empSalePrice',
	'lineAmount',
	'ageDays',
	'minQty',
	'orderLines',
	'prescriptionNotes',
	'totalCpoeActions',
	'activityCount'
]);

const TIME_DIMENSION_SUFFIXES = ['At', 'Date', 'On'] as const;

export function isReportTimeDimension(field: string): boolean {
	if (!field.trim()) return false;
	return TIME_DIMENSION_SUFFIXES.some((s) => field.endsWith(s));
}

function parseReportDayInstant(raw: unknown): Date | null {
	if (raw == null) return null;
	const s = String(raw).trim();
	if (!s) return null;
	const day = s.length >= 10 ? s.slice(0, 10) : s;
	const d = new Date(`${day}T00:00:00.000Z`);
	return Number.isFinite(d.getTime()) ? d : null;
}

function reportDayKey(raw: unknown): string {
	const d = parseReportDayInstant(raw);
	return d ? d.toISOString().slice(0, 10) : '—';
}

export function isReportMeasureField(field: string): boolean {
	return MEASURE_FIELDS.has(field);
}

export function inferReportAnalytics(
	columns: MenziesTableColumn<Record<string, unknown>>[]
): ReportAnalyticsConfig {
	const fields = columns.map((c) => String(c.field ?? c.id));
	const measures = fields.filter((f) => isReportMeasureField(f));
	const dimensions = fields.filter((f) => !isReportMeasureField(f));
	return {
		dimensions,
		measures,
		defaultDimension: dimensions[0],
		defaultMeasure: measures[0]
	};
}

export function measureNumeric(row: Record<string, unknown>, field: string): number {
	const n = Number(String(row[field] ?? '').trim());
	return Number.isFinite(n) ? n : 0;
}

/** Single-dimension bar series (label → sum). */
export function aggregateReportByDimension(
	rows: Record<string, unknown>[],
	dimensionField: string,
	measureField: string,
	limit = 24
): { label: string; value: number }[] {
	const totals = new Map<string, number>();
	for (const row of rows) {
		const label = String(row[dimensionField] ?? '—').trim() || '—';
		totals.set(label, (totals.get(label) ?? 0) + measureNumeric(row, measureField));
	}
	return [...totals.entries()]
		.map(([label, value]) => ({ label, value }))
		.sort((a, b) => b.value - a.value)
		.slice(0, limit);
}

/** Day-bucket time series for line charts (ascending). */
export function aggregateReportByTimeDay(
	rows: Record<string, unknown>[],
	timeField: string,
	measureField: string,
	limit = 60
): ReportTimeSeriesPoint[] {
	const totals = new Map<string, number>();
	const dates = new Map<string, Date>();
	for (const row of rows) {
		const day = reportDayKey(row[timeField]);
		totals.set(day, (totals.get(day) ?? 0) + measureNumeric(row, measureField));
		const at = parseReportDayInstant(row[timeField]);
		if (at && day !== '—') dates.set(day, at);
	}
	return [...totals.entries()]
		.map(([label, value]) => ({
			label,
			value,
			at: dates.get(label) ?? new Date(`${label}T00:00:00.000Z`)
		}))
		.filter((p) => p.label !== '—' && Number.isFinite(p.at.getTime()))
		.sort((a, b) => a.at.getTime() - b.at.getTime())
		.slice(-limit);
}

export type PivotCell = { rows: string[]; cols: string[]; values: number[][] };

/** Row × col pivot with summed measure (sparse → 0). */
export function buildReportPivot(
	rows: Record<string, unknown>[],
	rowField: string,
	colField: string | null,
	measureField: string,
	maxRows = 20,
	maxCols = 12
): PivotCell {
	const rowLabels: string[] = [];
	const colLabels: string[] = [];
	const rowIndex = new Map<string, number>();
	const colIndex = new Map<string, number>();
	const values: number[][] = [];

	function rowKey(row: Record<string, unknown>): string {
		return String(row[rowField] ?? '—').trim() || '—';
	}
	function colKey(row: Record<string, unknown>): string {
		if (!colField) return 'Total';
		return String(row[colField] ?? '—').trim() || '—';
	}

	for (const row of rows) {
		const r = rowKey(row);
		const c = colKey(row);
		if (!rowIndex.has(r)) {
			if (rowLabels.length >= maxRows) continue;
			rowIndex.set(r, rowLabels.length);
			rowLabels.push(r);
			values.push([]);
		}
		if (!colIndex.has(c)) {
			if (colLabels.length >= maxCols) continue;
			colIndex.set(c, colLabels.length);
			colLabels.push(c);
			for (const line of values) {
				while (line.length < colLabels.length) line.push(0);
			}
		}
		const ri = rowIndex.get(r)!;
		const ci = colIndex.get(c)!;
		const line = values[ri]!;
		while (line.length <= ci) line.push(0);
		line[ci] += measureNumeric(row, measureField);
	}
	for (const line of values) {
		while (line.length < colLabels.length) line.push(0);
	}
	return { rows: rowLabels, cols: colLabels, values };
}