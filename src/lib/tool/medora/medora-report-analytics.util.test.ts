import { describe, expect, it } from 'vitest';
import {
	aggregateReportByDimension,
	aggregateReportByTimeDay,
	buildReportPivot,
	measureNumeric
} from './medora-report-analytics.util';

describe('medora-report-analytics', () => {
	it('sums measure by dimension', () => {
		const rows = [
			{ branch: 'A', totalAmount: '10' },
			{ branch: 'A', totalAmount: '5' },
			{ branch: 'B', totalAmount: '3' }
		];
		const out = aggregateReportByDimension(rows, 'branch', 'totalAmount');
		expect(out.find((x) => x.label === 'A')?.value).toBe(15);
		expect(out.find((x) => x.label === 'B')?.value).toBe(3);
	});

	it('buckets measures by calendar day', () => {
		const rows = [
			{ closedAt: '2026-01-01T10:00:00.000Z', totalAmount: '10' },
			{ closedAt: '2026-01-01T14:00:00.000Z', totalAmount: '5' },
			{ closedAt: '2026-01-02T09:00:00.000Z', totalAmount: '3' }
		];
		const out = aggregateReportByTimeDay(rows, 'closedAt', 'totalAmount');
		expect(out).toHaveLength(2);
		expect(out[0]?.value).toBe(15);
		expect(out[1]?.value).toBe(3);
	});

	it('builds pivot grid', () => {
		const rows = [
			{ branch: 'A', kind: 'OP', totalAmount: '10' },
			{ branch: 'A', kind: 'IP', totalAmount: '5' },
			{ branch: 'B', kind: 'OP', totalAmount: '3' }
		];
		const p = buildReportPivot(rows, 'branch', 'kind', 'totalAmount');
		expect(p.rows).toEqual(['A', 'B']);
		expect(p.cols.sort()).toEqual(['IP', 'OP']);
		expect(measureNumeric({ totalAmount: '1.5' }, 'totalAmount')).toBe(1.5);
	});
});