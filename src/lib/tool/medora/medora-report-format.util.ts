import { trimInventoryNumericDisplay } from '$lib/tool/inventory/format-line-item-metric-tile-value.util';
import {
	formatMoneyAmount,
	NUMBER_DISPLAY_EMPTY
} from '$lib/util/number-display.util';
import { parseUtcInstant } from '$lib/util/utc-instant.util';

const MONEY_FIELDS = new Set([
	'linesSubtotal',
	'discountAmount',
	'totalAmount',
	'revenue',
	'outstanding',
	'spend',
	'unitCost',
	'valuation',
	'poPrice',
	'grnPrice',
	'empSalePrice',
	'lineAmount',
	'openBillTotal',
	'advanceDeposits',
	'estimatedBalance',
	'amount',
	'dcCost',
	'margin',
	'revenuePerAdmission'
]);

const QTY_FIELDS = new Set(['qty', 'poQty', 'grnQty', 'minQty']);

const INSTANT_FIELDS = new Set([
	'closedAt',
	'createdAt',
	'updatedAt',
	'completedAt',
	'discountedAt',
	'admittedAt',
	'occurredAt'
]);

const DATE_FIELDS = new Set(['expiryDate']);

export function formatReportCell(
	field: string,
	value: unknown
): string {
	if (value == null || value === '') return NUMBER_DISPLAY_EMPTY;
	if (MONEY_FIELDS.has(field)) {
		const t = String(value).trim();
		if (!t) return NUMBER_DISPLAY_EMPTY;
		return formatMoneyAmount(t);
	}
	if (QTY_FIELDS.has(field)) {
		const t = String(value).trim();
		return t ? trimInventoryNumericDisplay(t, 4) : NUMBER_DISPLAY_EMPTY;
	}
	if (INSTANT_FIELDS.has(field)) {
		return formatReportInstantCell(value);
	}
	if (field === 'activityType') {
		const raw = String(value).trim();
		if (raw === 'admission') return 'Admission';
		if (raw === 'discharge') return 'Discharge';
		if (raw === 'op_visit') return 'Outpatient visit';
		return raw || NUMBER_DISPLAY_EMPTY;
	}
	if (DATE_FIELDS.has(field)) {
		return formatReportDateOnlyCell(value);
	}
	if (field === 'qtyVariance' || field === 'priceVariance') {
		const n = Number(String(value).trim());
		if (!Number.isFinite(n)) return String(value);
		const formatted = trimInventoryNumericDisplay(String(n), 4);
		if (n > 0) return `+${formatted}`;
		return formatted;
	}
	return String(value);
}

export function formatReportInstantCell(value: unknown): string {
	if (value == null || value === '') return NUMBER_DISPLAY_EMPTY;
	const t = parseUtcInstant(String(value));
	if (!Number.isFinite(t)) return String(value).trim() || NUMBER_DISPLAY_EMPTY;
	return new Date(t).toLocaleString();
}

/** Calendar date columns (e.g. batch expiry). */
export function formatReportDateOnlyCell(value: unknown): string {
	if (value == null || value === '') return NUMBER_DISPLAY_EMPTY;
	const s = String(value).trim();
	if (!s) return NUMBER_DISPLAY_EMPTY;
	const day = /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : s;
	const t = parseUtcInstant(day.includes('T') ? day : `${day}T00:00:00`);
	if (!Number.isFinite(t)) return s;
	return new Date(t).toLocaleDateString();
}

export function defaultReportColumnFormat(field: string) {
	return (value: unknown) => formatReportCell(field, value);
}