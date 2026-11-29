import { type RequestEvent } from '@sveltejs/kit';
import { and, count, eq, gte, lt, sql, sum } from 'drizzle-orm';
import { ensureDb } from '$lib/server/db';
import * as table from '$lib/server/db/schema';
import {
	BillingStatusTaggingEnum,
	StatusEnum
} from '$lib/model/enum/db-link';
import { ensureCanAccessHospital } from '$lib/server/medora/ensure-can-access-hospital.server';
import { MAX_REPORT_EXPORT_ROWS } from '$lib/server/medora/inventory/reports/report-export.server';

function reportLimit(raw?: number): number {
	if (raw == null || !Number.isFinite(raw) || raw < 1) return 500;
	return Math.min(raw, MAX_REPORT_EXPORT_ROWS);
}

function dateRangeOn(
	col: typeof table.opBillingTable.updatedAt,
	dateFrom?: string,
	dateTo?: string
) {
	let clause;
	const from = dateFrom?.trim();
	const to = dateTo?.trim();
	if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
		clause = and(clause, gte(col, `${from}T00:00:00.000Z`));
	}
	if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
		const end = new Date(`${to}T00:00:00.000Z`);
		end.setUTCDate(end.getUTCDate() + 1);
		clause = and(clause, lt(col, end.toISOString()));
	}
	return clause;
}

export async function listBranchSummaryReport(
	event: RequestEvent,
	input: {
		hospitalId: string;
		dateFrom?: string;
		dateTo?: string;
		limit?: number;
	}
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();

	const opRevenue = await db
		.select({
			branchName: table.hospitalBranchTable.name,
			revenue: sum(table.opBillingTable.totalAmount)
		})
		.from(table.opBillingTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.opBillingTable.branchId, table.hospitalBranchTable.id)
		)
		.where(
			and(
				eq(table.opBillingTable.hospitalId, input.hospitalId),
				eq(table.opBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
				dateRangeOn(
					table.opBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(table.hospitalBranchTable.name);

	const ipRevenue = await db
		.select({
			branchName: table.hospitalBranchTable.name,
			revenue: sum(table.ipBillingTable.totalAmount)
		})
		.from(table.ipBillingTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.ipBillingTable.branchId, table.hospitalBranchTable.id)
		)
		.where(
			and(
				eq(table.ipBillingTable.hospitalId, input.hospitalId),
				eq(table.ipBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
				dateRangeOn(
					table.ipBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(table.hospitalBranchTable.name);

	const dcCost = await db
		.select({
			branchName: table.hospitalBranchTable.name,
			cost: sql<string>`sum(${table.invDepartmentConsumptionLineTable.quantity} * coalesce(${table.invDepartmentConsumptionLineTable.empSalePrice}, 0))`
		})
		.from(table.invDepartmentConsumptionLineTable)
		.innerJoin(
			table.invDepartmentConsumptionTable,
			eq(
				table.invDepartmentConsumptionLineTable.consumptionId,
				table.invDepartmentConsumptionTable.id
			)
		)
		.innerJoin(
			table.storeTable,
			eq(table.invDepartmentConsumptionTable.storeId, table.storeTable.id)
		)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.storeTable.branchId, table.hospitalBranchTable.id)
		)
		.where(
			and(
				eq(table.invDepartmentConsumptionTable.hospitalId, input.hospitalId),
				dateRangeOn(
					table.invDepartmentConsumptionTable.createdAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(table.hospitalBranchTable.name);

	const merged = new Map<
		string,
		{ branchName: string; revenue: number; dcCost: number }
	>();
	for (const r of [...opRevenue, ...ipRevenue]) {
		const name = r.branchName ?? '—';
		const prev = merged.get(name) ?? {
			branchName: name,
			revenue: 0,
			dcCost: 0
		};
		prev.revenue += Number(r.revenue ?? 0);
		merged.set(name, prev);
	}
	for (const r of dcCost) {
		const name = r.branchName ?? '—';
		const prev = merged.get(name) ?? {
			branchName: name,
			revenue: 0,
			dcCost: 0
		};
		prev.dcCost += Number(r.cost ?? 0);
		merged.set(name, prev);
	}

	return [...merged.values()]
		.map((r) => ({
			branchName: r.branchName,
			revenue: r.revenue.toFixed(2),
			dcCost: r.dcCost.toFixed(2),
			margin: (r.revenue - r.dcCost).toFixed(2)
		}))
		.slice(0, limit);
}

export async function listIpCensusRevenueReport(
	event: RequestEvent,
	input: {
		hospitalId: string;
		dateFrom?: string;
		dateTo?: string;
		limit?: number;
	}
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();

	const admissions = await db
		.select({
			branchName: table.hospitalBranchTable.name,
			admissionCount: count()
		})
		.from(table.ipdAdmissionTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.ipdAdmissionTable.branchId, table.hospitalBranchTable.id)
		)
		.where(
			and(
				eq(table.ipdAdmissionTable.hospitalId, input.hospitalId),
				dateRangeOn(
					table.ipdAdmissionTable.admittedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(table.hospitalBranchTable.name);

	const revenue = await db
		.select({
			branchName: table.hospitalBranchTable.name,
			revenue: sum(table.ipBillingTable.totalAmount)
		})
		.from(table.ipBillingTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.ipBillingTable.branchId, table.hospitalBranchTable.id)
		)
		.where(
			and(
				eq(table.ipBillingTable.hospitalId, input.hospitalId),
				eq(table.ipBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
				dateRangeOn(
					table.ipBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(table.hospitalBranchTable.name);

	const byBranch = new Map<
		string,
		{ branchName: string; admissions: number; revenue: number }
	>();
	for (const r of admissions) {
		const name = r.branchName ?? '—';
		byBranch.set(name, {
			branchName: name,
			admissions: Number(r.admissionCount ?? 0),
			revenue: 0
		});
	}
	for (const r of revenue) {
		const name = r.branchName ?? '—';
		const prev = byBranch.get(name) ?? {
			branchName: name,
			admissions: 0,
			revenue: 0
		};
		prev.revenue += Number(r.revenue ?? 0);
		byBranch.set(name, prev);
	}
	return [...byBranch.values()]
		.map((r) => ({
			...r,
			revenue: r.revenue.toFixed(2),
			revenuePerAdmission:
				r.admissions > 0
					? (r.revenue / r.admissions).toFixed(2)
					: '0.00'
		}))
		.slice(0, limit);
}