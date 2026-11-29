import { describe, expect, it } from 'vitest';
import {
	formatReportCell,
	formatReportDateOnlyCell,
	formatReportInstantCell
} from '$lib/tool/medora/medora-report-format.util';

describe('medora-report-format', () => {
	it('formats UTC instants as locale datetimes, not numeric timestamps', () => {
		const raw = '2026-11-03 09:25:00';
		const out = formatReportInstantCell(raw);
		expect(out).not.toMatch(/^\d{1,3}(,\d{3})*$/);
		expect(formatReportCell('closedAt', raw)).toBe(out);
	});

	it('formats date-only expiry', () => {
		expect(formatReportDateOnlyCell('2026-12-31')).toMatch(/\d/);
		expect(formatReportCell('expiryDate', '2026-12-31')).toBe(
			formatReportDateOnlyCell('2026-12-31')
		);
	});
});