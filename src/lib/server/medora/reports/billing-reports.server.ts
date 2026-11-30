import { type RequestEvent } from '@sveltejs/kit';
import { and, eq, gt, gte, lt, sql, sum, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { ensureDb } from '$lib/server/db';
import * as table from '$lib/server/db/schema';
import {
	BillingStatusTaggingEnum,
	IpdAdmissionStatusEnum,
	StatusEnum
} from '$lib/model/enum/db-link';
import { ensureCanAccessHospital } from '$lib/server/medora/ensure-can-access-hospital.server';
import { MAX_REPORT_EXPORT_ROWS } from '$lib/server/medora/inventory/reports/report-export.server';
import { parseUtcInstant } from '$lib/util/utc-instant.util';
import {
	coalesceDoctorName,
	sqlPersonDisplayName
} from '$lib/server/medora/reports/report-person-sql.server';

const visitDoctorStaff = alias(table.staffTable, 'report_visit_doctor');
const admitDoctorStaff = alias(table.staffTable, 'report_admit_doctor');

function reportLimit(raw?: number): number {
	if (raw == null || !Number.isFinite(raw) || raw < 1) return 500;
	return Math.min(raw, MAX_REPORT_EXPORT_ROWS);
}

function branchClause(
	column: typeof table.opBillingTable.branchId,
	branchId?: string
): SQL | undefined {
	if (!branchId?.trim()) return undefined;
	return eq(column, branchId.trim());
}

function closedBillDateRange(
	updatedAtCol: typeof table.opBillingTable.updatedAt,
	dateFrom?: string,
	dateTo?: string
): SQL | undefined {
	const from = dateFrom?.trim();
	const to = dateTo?.trim();
	let clause: SQL | undefined;
	if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
		clause = and(clause, gte(updatedAtCol, `${from}T00:00:00.000Z`));
	}
	if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
		const end = new Date(`${to}T00:00:00.000Z`);
		end.setUTCDate(end.getUTCDate() + 1);
		clause = and(clause, lt(updatedAtCol, end.toISOString()));
	}
	return clause;
}

export async function listDailyRevenueReport(
	event: RequestEvent,
	input: {
		hospitalId: string;
		branchId?: string;
		dateFrom?: string;
		dateTo?: string;
		limit?: number;
	}
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();
	const baseOp = and(
		eq(table.opBillingTable.hospitalId, input.hospitalId),
		eq(table.opBillingTable.statusId, StatusEnum.ACTIVE),
		eq(table.opBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
		branchClause(table.opBillingTable.branchId, input.branchId),
		closedBillDateRange(
			table.opBillingTable.updatedAt,
			input.dateFrom,
			input.dateTo
		)
	);
	const opRows = await db
		.select({
			billKind: sql<string>`'OP'`,
			billNo: table.opBillingTable.billNo,
			branchId: table.opBillingTable.branchId,
			branchName: table.hospitalBranchTable.name,
			patientCode: table.patientTable.code,
			patientName: sqlPersonDisplayName(
				table.patientTable.firstName,
				table.patientTable.middleName,
				table.patientTable.lastName
			),
			doctorName: sqlPersonDisplayName(
				visitDoctorStaff.firstName,
				visitDoctorStaff.middleName,
				visitDoctorStaff.lastName
			),
			closedAt: table.opBillingTable.updatedAt,
			linesSubtotal: table.opBillingTable.linesSubtotal,
			discountAmount: table.opBillingTable.discountAmount,
			totalAmount: table.opBillingTable.totalAmount
		})
		.from(table.opBillingTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.opBillingTable.branchId, table.hospitalBranchTable.id)
		)
		.innerJoin(
			table.patientVisitTable,
			eq(table.opBillingTable.visitId, table.patientVisitTable.id)
		)
		.innerJoin(
			table.patientTable,
			eq(table.patientVisitTable.patientId, table.patientTable.id)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
		)
		.where(baseOp)
		.orderBy(sql`${table.opBillingTable.updatedAt} desc`)
		.limit(limit);

	const baseIp = and(
		eq(table.ipBillingTable.hospitalId, input.hospitalId),
		eq(table.ipBillingTable.statusId, StatusEnum.ACTIVE),
		eq(table.ipBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
		branchClause(table.ipBillingTable.branchId, input.branchId),
		closedBillDateRange(
			table.ipBillingTable.updatedAt,
			input.dateFrom,
			input.dateTo
		)
	);
	const ipRows = await db
		.select({
			billKind: sql<string>`'IP'`,
			billNo: table.ipBillingTable.billNo,
			branchId: table.ipBillingTable.branchId,
			branchName: table.hospitalBranchTable.name,
			patientCode: table.patientTable.code,
			patientName: sqlPersonDisplayName(
				table.patientTable.firstName,
				table.patientTable.middleName,
				table.patientTable.lastName
			),
			doctorName: coalesceDoctorName(
				sqlPersonDisplayName(
					admitDoctorStaff.firstName,
					admitDoctorStaff.middleName,
					admitDoctorStaff.lastName
				),
				sqlPersonDisplayName(
					visitDoctorStaff.firstName,
					visitDoctorStaff.middleName,
					visitDoctorStaff.lastName
				)
			),
			closedAt: table.ipBillingTable.updatedAt,
			linesSubtotal: table.ipBillingTable.linesSubtotal,
			discountAmount: table.ipBillingTable.discountAmount,
			totalAmount: table.ipBillingTable.totalAmount
		})
		.from(table.ipBillingTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.ipBillingTable.branchId, table.hospitalBranchTable.id)
		)
		.innerJoin(
			table.patientVisitTable,
			eq(table.ipBillingTable.visitId, table.patientVisitTable.id)
		)
		.innerJoin(
			table.patientTable,
			eq(table.patientVisitTable.patientId, table.patientTable.id)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
		)
		.leftJoin(
			table.ipdAdmissionTable,
			eq(table.ipBillingTable.admissionId, table.ipdAdmissionTable.id)
		)
		.leftJoin(
			admitDoctorStaff,
			eq(
				table.ipdAdmissionTable.admittingDoctorId,
				admitDoctorStaff.id
			)
		)
		.where(baseIp)
		.orderBy(sql`${table.ipBillingTable.updatedAt} desc`)
		.limit(limit);

	const merged = [...opRows, ...ipRows].sort(
		(a, b) =>
			parseUtcInstant(b.closedAt) - parseUtcInstant(a.closedAt)
	);
	return merged.slice(0, limit);
}

export async function listRevenueByCategoryReport(
	event: RequestEvent,
	input: {
		hospitalId: string;
		branchId?: string;
		dateFrom?: string;
		dateTo?: string;
		limit?: number;
	}
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();

	const opLines = await db
		.select({
			categoryName: sql<string>`coalesce(${table.categoryTable.categoryName}, ${table.opBillingLineTable.subCategoryNameSnapshot}, 'Uncategorized')`,
			lineTotal: table.opBillingLineTable.lineTotal
		})
		.from(table.opBillingLineTable)
		.innerJoin(
			table.opBillingTable,
			eq(table.opBillingLineTable.opBillingId, table.opBillingTable.id)
		)
		.leftJoin(
			table.subCategoryTable,
			eq(table.opBillingLineTable.subCategoryId, table.subCategoryTable.id)
		)
		.leftJoin(
			table.categoryTable,
			eq(table.subCategoryTable.categoryId, table.categoryTable.id)
		)
		.where(
			and(
				eq(table.opBillingTable.hospitalId, input.hospitalId),
				eq(table.opBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
				branchClause(table.opBillingTable.branchId, input.branchId),
				closedBillDateRange(
					table.opBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		);

	const ipLines = await db
		.select({
			categoryName: sql<string>`coalesce(${table.categoryTable.categoryName}, ${table.ipBillingLineTable.subCategoryNameSnapshot}, 'Uncategorized')`,
			lineTotal: table.ipBillingLineTable.lineTotal
		})
		.from(table.ipBillingLineTable)
		.innerJoin(
			table.ipBillingTable,
			eq(table.ipBillingLineTable.ipBillingId, table.ipBillingTable.id)
		)
		.leftJoin(
			table.subCategoryTable,
			eq(table.ipBillingLineTable.subCategoryId, table.subCategoryTable.id)
		)
		.leftJoin(
			table.categoryTable,
			eq(table.subCategoryTable.categoryId, table.categoryTable.id)
		)
		.where(
			and(
				eq(table.ipBillingTable.hospitalId, input.hospitalId),
				eq(table.ipBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
				branchClause(table.ipBillingTable.branchId, input.branchId),
				closedBillDateRange(
					table.ipBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		);

	const totals = new Map<string, number>();
	for (const row of [...opLines, ...ipLines]) {
		const name = String(row.categoryName ?? 'Uncategorized');
		const add = Number(row.lineTotal ?? 0);
		totals.set(name, (totals.get(name) ?? 0) + (Number.isFinite(add) ? add : 0));
	}
	return [...totals.entries()]
		.map(([categoryName, revenue]) => ({
			categoryName,
			revenue: revenue.toFixed(2)
		}))
		.sort((a, b) => Number(b.revenue) - Number(a.revenue))
		.slice(0, limit);
}

export async function listDiscountAnalysisReport(
	event: RequestEvent,
	input: {
		hospitalId: string;
		branchId?: string;
		dateFrom?: string;
		dateTo?: string;
		limit?: number;
	}
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();

	const op = await db
		.select({
			billKind: sql<string>`'OP'`,
			billNo: table.opBillingTable.billNo,
			branchName: table.hospitalBranchTable.name,
			closedAt: table.opBillingTable.updatedAt,
			discountAmount: table.opBillingTable.discountAmount,
			totalAmount: table.opBillingTable.totalAmount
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
				gt(table.opBillingTable.discountAmount, '0'),
				branchClause(table.opBillingTable.branchId, input.branchId),
				closedBillDateRange(
					table.opBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.limit(limit);

	const ip = await db
		.select({
			billKind: sql<string>`'IP'`,
			billNo: table.ipBillingTable.billNo,
			branchName: table.hospitalBranchTable.name,
			closedAt: table.ipBillingTable.updatedAt,
			discountAmount: table.ipBillingTable.discountAmount,
			totalAmount: table.ipBillingTable.totalAmount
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
				gt(table.ipBillingTable.discountAmount, '0'),
				branchClause(table.ipBillingTable.branchId, input.branchId),
				closedBillDateRange(
					table.ipBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.limit(limit);

	return [...op, ...ip]
		.sort((a, b) => parseUtcInstant(b.closedAt) - parseUtcInstant(a.closedAt))
		.slice(0, limit);
}

export async function listOpenBillsReport(
	event: RequestEvent,
	input: {
		hospitalId: string;
		branchId?: string;
		limit?: number;
	}
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();

	const op = await db
		.select({
			billKind: sql<string>`'OP'`,
			billNo: table.opBillingTable.billNo,
			visitId: table.opBillingTable.visitId,
			patientCode: table.patientTable.code,
			patientName: sqlPersonDisplayName(
				table.patientTable.firstName,
				table.patientTable.middleName,
				table.patientTable.lastName
			),
			doctorName: sqlPersonDisplayName(
				visitDoctorStaff.firstName,
				visitDoctorStaff.middleName,
				visitDoctorStaff.lastName
			),
			branchName: table.hospitalBranchTable.name,
			totalAmount: table.opBillingTable.totalAmount,
			updatedAt: table.opBillingTable.updatedAt
		})
		.from(table.opBillingTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.opBillingTable.branchId, table.hospitalBranchTable.id)
		)
		.innerJoin(
			table.patientVisitTable,
			eq(table.opBillingTable.visitId, table.patientVisitTable.id)
		)
		.innerJoin(
			table.patientTable,
			eq(table.patientVisitTable.patientId, table.patientTable.id)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
		)
		.where(
			and(
				eq(table.opBillingTable.hospitalId, input.hospitalId),
				eq(table.opBillingTable.statusId, StatusEnum.ACTIVE),
				eq(table.opBillingTable.statusTaggingId, BillingStatusTaggingEnum.OPEN),
				branchClause(table.opBillingTable.branchId, input.branchId)
			)
		)
		.limit(limit);

	const ip = await db
		.select({
			billKind: sql<string>`'IP'`,
			billNo: table.ipBillingTable.billNo,
			visitId: table.ipBillingTable.visitId,
			patientCode: table.patientTable.code,
			patientName: sqlPersonDisplayName(
				table.patientTable.firstName,
				table.patientTable.middleName,
				table.patientTable.lastName
			),
			doctorName: coalesceDoctorName(
				sqlPersonDisplayName(
					admitDoctorStaff.firstName,
					admitDoctorStaff.middleName,
					admitDoctorStaff.lastName
				),
				sqlPersonDisplayName(
					visitDoctorStaff.firstName,
					visitDoctorStaff.middleName,
					visitDoctorStaff.lastName
				)
			),
			branchName: table.hospitalBranchTable.name,
			totalAmount: table.ipBillingTable.totalAmount,
			updatedAt: table.ipBillingTable.updatedAt
		})
		.from(table.ipBillingTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.ipBillingTable.branchId, table.hospitalBranchTable.id)
		)
		.innerJoin(
			table.patientVisitTable,
			eq(table.ipBillingTable.visitId, table.patientVisitTable.id)
		)
		.innerJoin(
			table.patientTable,
			eq(table.patientVisitTable.patientId, table.patientTable.id)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
		)
		.leftJoin(
			table.ipdAdmissionTable,
			eq(table.ipBillingTable.admissionId, table.ipdAdmissionTable.id)
		)
		.leftJoin(
			admitDoctorStaff,
			eq(
				table.ipdAdmissionTable.admittingDoctorId,
				admitDoctorStaff.id
			)
		)
		.where(
			and(
				eq(table.ipBillingTable.hospitalId, input.hospitalId),
				eq(table.ipBillingTable.statusId, StatusEnum.ACTIVE),
				eq(table.ipBillingTable.statusTaggingId, BillingStatusTaggingEnum.OPEN),
				branchClause(table.ipBillingTable.branchId, input.branchId)
			)
		)
		.limit(limit);

	return [...op, ...ip].slice(0, limit);
}

export async function listCollectionsAgingReport(
	event: RequestEvent,
	input: { hospitalId: string; branchId?: string; limit?: number }
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();

	const openIp = await db
		.select({
			billNo: table.ipBillingTable.billNo,
			branchName: table.hospitalBranchTable.name,
			totalAmount: table.ipBillingTable.totalAmount,
			amountPaid: table.ipBillingTable.amountPaid,
			advanceAppliedAmount: table.ipBillingTable.advanceAppliedAmount,
			updatedAt: table.ipBillingTable.updatedAt,
			admissionId: table.ipBillingTable.admissionId
		})
		.from(table.ipBillingTable)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.ipBillingTable.branchId, table.hospitalBranchTable.id)
		)
		.where(
			and(
				eq(table.ipBillingTable.hospitalId, input.hospitalId),
				eq(table.ipBillingTable.statusTaggingId, BillingStatusTaggingEnum.OPEN),
				branchClause(table.ipBillingTable.branchId, input.branchId)
			)
		)
		.limit(limit);

	return openIp.map((r) => {
		const total = Number(r.totalAmount ?? 0);
		const paid = Number(r.amountPaid ?? 0);
		const advance = Number(r.advanceAppliedAmount ?? 0);
		const outstanding = Math.max(0, total - paid - advance);
		const ageMs = Date.now() - parseUtcInstant(r.updatedAt);
		const ageDays = Math.floor(ageMs / 86_400_000);
		let bucket = '0-30';
		if (ageDays > 90) bucket = '90+';
		else if (ageDays > 60) bucket = '61-90';
		else if (ageDays > 30) bucket = '31-60';
		return {
			billNo: r.billNo,
			branchName: r.branchName,
			outstanding: outstanding.toFixed(2),
			ageDays,
			agingBucket: bucket,
			admissionId: r.admissionId
		};
	});
}

export async function listRevenueByDepartmentReport(
	event: RequestEvent,
	input: {
		hospitalId: string;
		branchId?: string;
		dateFrom?: string;
		dateTo?: string;
		limit?: number;
	}
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();

	const op = await db
		.select({
			departmentName: sql<string>`coalesce(${table.opBillingLineTable.subCategoryNameSnapshot}, 'Unassigned')`,
			lineTotal: table.opBillingLineTable.lineTotal
		})
		.from(table.opBillingLineTable)
		.innerJoin(
			table.opBillingTable,
			eq(table.opBillingLineTable.opBillingId, table.opBillingTable.id)
		)
		.where(
			and(
				eq(table.opBillingTable.hospitalId, input.hospitalId),
				eq(table.opBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
				branchClause(table.opBillingTable.branchId, input.branchId),
				closedBillDateRange(
					table.opBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		);

	const ip = await db
		.select({
			departmentName: sql<string>`coalesce(${table.ipBillingLineTable.subCategoryNameSnapshot}, 'Unassigned')`,
			lineTotal: table.ipBillingLineTable.lineTotal
		})
		.from(table.ipBillingLineTable)
		.innerJoin(
			table.ipBillingTable,
			eq(table.ipBillingLineTable.ipBillingId, table.ipBillingTable.id)
		)
		.where(
			and(
				eq(table.ipBillingTable.hospitalId, input.hospitalId),
				eq(table.ipBillingTable.statusTaggingId, BillingStatusTaggingEnum.CLOSED),
				branchClause(table.ipBillingTable.branchId, input.branchId),
				closedBillDateRange(
					table.ipBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		);

	const totals = new Map<string, number>();
	for (const row of [...op, ...ip]) {
		const name = String(row.departmentName ?? 'Unassigned');
		const add = Number(row.lineTotal ?? 0);
		totals.set(name, (totals.get(name) ?? 0) + add);
	}
	return [...totals.entries()]
		.map(([departmentName, revenue]) => ({
			departmentName,
			revenue: revenue.toFixed(2)
		}))
		.sort((a, b) => Number(b.revenue) - Number(a.revenue))
		.slice(0, limit);
}

export async function listIpFinancialSnapshotReport(
	event: RequestEvent,
	input: { hospitalId: string; branchId?: string; limit?: number }
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	const db = ensureDb();

	const admissions = await db
		.select({
			admissionId: table.ipdAdmissionTable.id,
			visitId: table.ipdAdmissionTable.visitId,
			patientCode: table.patientTable.code,
			branchName: table.hospitalBranchTable.name,
			admittedAt: table.ipdAdmissionTable.admittedAt
		})
		.from(table.ipdAdmissionTable)
		.innerJoin(
			table.patientVisitTable,
			eq(table.ipdAdmissionTable.visitId, table.patientVisitTable.id)
		)
		.innerJoin(
			table.patientTable,
			eq(table.patientVisitTable.patientId, table.patientTable.id)
		)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.patientVisitTable.branchId, table.hospitalBranchTable.id)
		)
		.where(
			and(
				eq(table.ipdAdmissionTable.hospitalId, input.hospitalId),
				eq(table.ipdAdmissionTable.statusId, StatusEnum.ACTIVE),
				eq(
					table.ipdAdmissionTable.admissionStatus,
					IpdAdmissionStatusEnum.ADMITTED
				),
				branchClause(table.patientVisitTable.branchId, input.branchId)
			)
		)
		.limit(limit);

	const out = [];
	for (const adm of admissions) {
		const [bill] = await db
			.select({
				totalAmount: table.ipBillingTable.totalAmount,
				amountPaid: table.ipBillingTable.amountPaid,
				advanceAppliedAmount: table.ipBillingTable.advanceAppliedAmount
			})
			.from(table.ipBillingTable)
			.where(
				and(
					eq(table.ipBillingTable.admissionId, adm.admissionId),
					eq(table.ipBillingTable.statusTaggingId, BillingStatusTaggingEnum.OPEN)
				)
			)
			.limit(1);

		const [adv] = await db
			.select({
				total: sum(table.ipAdvanceDepositTable.amount)
			})
			.from(table.ipAdvanceDepositTable)
			.where(
				and(
					eq(table.ipAdvanceDepositTable.admissionId, adm.admissionId),
					eq(table.ipAdvanceDepositTable.statusId, StatusEnum.ACTIVE)
				)
			);

		const openTotal = Number(bill?.totalAmount ?? 0);
		const advances = Number(adv?.total ?? 0);
		const estimatedBalance = Math.max(0, openTotal - advances);
		out.push({
			admissionId: adm.admissionId,
			patientCode: adm.patientCode,
			branchName: adm.branchName,
			admittedAt: adm.admittedAt,
			openBillTotal: openTotal.toFixed(2),
			advanceDeposits: advances.toFixed(2),
			estimatedBalance: estimatedBalance.toFixed(2)
		});
	}
	return out;
}