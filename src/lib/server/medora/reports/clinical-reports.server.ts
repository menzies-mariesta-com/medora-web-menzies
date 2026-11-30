import { type RequestEvent } from '@sveltejs/kit';
import { and, count, eq, gte, isNotNull, lt, sql, sum } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { ensureDb } from '$lib/server/db';
import * as table from '$lib/server/db/schema';
import {
	BillingStatusTaggingEnum,
	StatusEnum
} from '$lib/model/enum/db-link';
import { ensureCanAccessHospital } from '$lib/server/medora/ensure-can-access-hospital.server';
import { MAX_REPORT_EXPORT_ROWS } from '$lib/server/medora/inventory/reports/report-export.server';
import { parseUtcInstant } from '$lib/util/utc-instant.util';
import {
	coalesceDoctorName,
	sqlPersonDisplayName
} from '$lib/server/medora/reports/report-person-sql.server';

const visitDoctorStaff = alias(table.staffTable, 'clinical_visit_doctor');
const admitDoctorStaff = alias(table.staffTable, 'clinical_admit_doctor');
const orderDoctorStaff = alias(table.staffTable, 'clinical_order_doctor');
const rxDoctorStaff = alias(table.staffTable, 'clinical_rx_doctor');

function reportLimit(raw?: number): number {
	if (raw == null || !Number.isFinite(raw) || raw < 1) return 500;
	return Math.min(raw, MAX_REPORT_EXPORT_ROWS);
}

function branchClause(
	column:
		| typeof table.opBillingTable.branchId
		| typeof table.patientVisitTable.branchId,
	branchId?: string
): SQL | undefined {
	if (!branchId?.trim()) return undefined;
	return eq(column, branchId.trim());
}

function closedBillDateRange(
	updatedAtCol:
		| typeof table.opBillingTable.updatedAt
		| typeof table.patientVisitTable.createdAt,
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

/** Closed bill line revenue grouped by attending doctor (OP visit / IP admitting). */
export async function listRevenueByDoctorReport(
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
			doctorName: sqlPersonDisplayName(
				visitDoctorStaff.firstName,
				visitDoctorStaff.middleName,
				visitDoctorStaff.lastName
			),
			revenue: sum(table.opBillingLineTable.lineTotal)
		})
		.from(table.opBillingLineTable)
		.innerJoin(
			table.opBillingTable,
			eq(table.opBillingLineTable.opBillingId, table.opBillingTable.id)
		)
		.innerJoin(
			table.patientVisitTable,
			eq(table.opBillingTable.visitId, table.patientVisitTable.id)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
		)
		.where(
			and(
				eq(table.opBillingTable.hospitalId, input.hospitalId),
				eq(
					table.opBillingTable.statusTaggingId,
					BillingStatusTaggingEnum.CLOSED
				),
				branchClause(table.opBillingTable.branchId, input.branchId),
				closedBillDateRange(
					table.opBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(
			visitDoctorStaff.firstName,
			visitDoctorStaff.middleName,
			visitDoctorStaff.lastName
		);

	const ip = await db
		.select({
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
			revenue: sum(table.ipBillingLineTable.lineTotal)
		})
		.from(table.ipBillingLineTable)
		.innerJoin(
			table.ipBillingTable,
			eq(table.ipBillingLineTable.ipBillingId, table.ipBillingTable.id)
		)
		.innerJoin(
			table.patientVisitTable,
			eq(table.ipBillingTable.visitId, table.patientVisitTable.id)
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
				eq(
					table.ipBillingTable.statusTaggingId,
					BillingStatusTaggingEnum.CLOSED
				),
				branchClause(table.ipBillingTable.branchId, input.branchId),
				closedBillDateRange(
					table.ipBillingTable.updatedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(
			admitDoctorStaff.firstName,
			admitDoctorStaff.middleName,
			admitDoctorStaff.lastName,
			visitDoctorStaff.firstName,
			visitDoctorStaff.middleName,
			visitDoctorStaff.lastName
		);

	const totals = new Map<string, number>();
	const labelFor = (name: string | null) =>
		(name?.trim() && name.trim() !== '—' ? name.trim() : null) ?? 'Unassigned';

	for (const row of [...op, ...ip]) {
		const label = labelFor(String(row.doctorName ?? ''));
		const add = Number(row.revenue ?? 0);
		totals.set(label, (totals.get(label) ?? 0) + (Number.isFinite(add) ? add : 0));
	}

	return [...totals.entries()]
		.map(([doctorName, revenue]) => ({
			doctorName,
			revenue: revenue.toFixed(2)
		}))
		.sort((a, b) => Number(b.revenue) - Number(a.revenue))
		.slice(0, limit);
}

/** Admissions, discharges, and outpatient visits (activity feed). */
export async function listPatientActivityReport(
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
	const perKind = Math.ceil(limit / 3);

	const admissionRows = await db
		.select({
			activityType: sql<string>`'admission'`,
			occurredAt: table.ipdAdmissionTable.admittedAt,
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
			visitTypeName: table.visitTypeTable.name,
			branchName: table.hospitalBranchTable.name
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
			eq(table.ipdAdmissionTable.branchId, table.hospitalBranchTable.id)
		)
		.leftJoin(
			table.visitTypeTable,
			eq(table.patientVisitTable.visitTypeId, table.visitTypeTable.id)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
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
				eq(table.ipdAdmissionTable.hospitalId, input.hospitalId),
				eq(table.ipdAdmissionTable.statusId, StatusEnum.ACTIVE),
				branchClause(table.ipdAdmissionTable.branchId, input.branchId),
				closedBillDateRange(
					table.ipdAdmissionTable.admittedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.orderBy(sql`${table.ipdAdmissionTable.admittedAt} desc`)
		.limit(perKind);

	const dischargeRows = await db
		.select({
			activityType: sql<string>`'discharge'`,
			occurredAt: table.ipdAdmissionTable.dischargedAt,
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
			visitTypeName: table.visitTypeTable.name,
			branchName: table.hospitalBranchTable.name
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
			eq(table.ipdAdmissionTable.branchId, table.hospitalBranchTable.id)
		)
		.leftJoin(
			table.visitTypeTable,
			eq(table.patientVisitTable.visitTypeId, table.visitTypeTable.id)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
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
				eq(table.ipdAdmissionTable.hospitalId, input.hospitalId),
				eq(table.ipdAdmissionTable.statusId, StatusEnum.ACTIVE),
				isNotNull(table.ipdAdmissionTable.dischargedAt),
				branchClause(table.ipdAdmissionTable.branchId, input.branchId),
				closedBillDateRange(
					table.ipdAdmissionTable.dischargedAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.orderBy(sql`${table.ipdAdmissionTable.dischargedAt} desc`)
		.limit(perKind);

	const visitRows = await db
		.select({
			activityType: sql<string>`'op_visit'`,
			occurredAt: table.patientVisitTable.createdAt,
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
			visitTypeName: table.visitTypeTable.name,
			branchName: table.hospitalBranchTable.name
		})
		.from(table.patientVisitTable)
		.innerJoin(
			table.patientTable,
			eq(table.patientVisitTable.patientId, table.patientTable.id)
		)
		.innerJoin(
			table.hospitalBranchTable,
			eq(table.patientVisitTable.branchId, table.hospitalBranchTable.id)
		)
		.leftJoin(
			table.visitTypeTable,
			eq(table.patientVisitTable.visitTypeId, table.visitTypeTable.id)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
		)
		.where(
			and(
				eq(table.patientVisitTable.hospitalId, input.hospitalId),
				eq(table.patientVisitTable.statusId, StatusEnum.ACTIVE),
				branchClause(table.patientVisitTable.branchId, input.branchId),
				closedBillDateRange(
					table.patientVisitTable.createdAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.orderBy(sql`${table.patientVisitTable.createdAt} desc`)
		.limit(perKind);

	const merged = [...admissionRows, ...dischargeRows, ...visitRows]
		.map((row) => ({ ...row, activityCount: 1 }))
		.sort(
			(a, b) => parseUtcInstant(b.occurredAt) - parseUtcInstant(a.occurredAt)
		);
	return merged.slice(0, limit);
}

/** Service order lines and CPOE prescription notes per doctor. */
export async function listCpoeActivityByDoctorReport(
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

	const orderLines = await db
		.select({
			doctorName: coalesceDoctorName(
				sqlPersonDisplayName(
					orderDoctorStaff.firstName,
					orderDoctorStaff.middleName,
					orderDoctorStaff.lastName
				),
				sqlPersonDisplayName(
					visitDoctorStaff.firstName,
					visitDoctorStaff.middleName,
					visitDoctorStaff.lastName
				)
			),
			lineCount: count()
		})
		.from(table.serviceOrderDetailTable)
		.innerJoin(
			table.serviceOrderTable,
			eq(
				table.serviceOrderDetailTable.serviceOrderId,
				table.serviceOrderTable.id
			)
		)
		.innerJoin(
			table.patientVisitTable,
			eq(table.serviceOrderTable.visitId, table.patientVisitTable.id)
		)
		.leftJoin(
			orderDoctorStaff,
			eq(
				table.serviceOrderDetailTable.advisingDoctorId,
				orderDoctorStaff.id
			)
		)
		.leftJoin(
			visitDoctorStaff,
			eq(table.patientVisitTable.doctorId, visitDoctorStaff.id)
		)
		.where(
			and(
				eq(table.patientVisitTable.hospitalId, input.hospitalId),
				eq(table.serviceOrderDetailTable.statusId, StatusEnum.ACTIVE),
				branchClause(table.patientVisitTable.branchId, input.branchId),
				closedBillDateRange(
					table.serviceOrderDetailTable.createdAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(
			orderDoctorStaff.firstName,
			orderDoctorStaff.middleName,
			orderDoctorStaff.lastName,
			visitDoctorStaff.firstName,
			visitDoctorStaff.middleName,
			visitDoctorStaff.lastName
		);

	const rxNotes = await db
		.select({
			doctorName: sqlPersonDisplayName(
				rxDoctorStaff.firstName,
				rxDoctorStaff.middleName,
				rxDoctorStaff.lastName
			),
			noteCount: count()
		})
		.from(table.cpoePrescriptionNoteTable)
		.innerJoin(
			table.patientVisitTable,
			eq(table.cpoePrescriptionNoteTable.visitId, table.patientVisitTable.id)
		)
		.leftJoin(
			rxDoctorStaff,
			eq(table.cpoePrescriptionNoteTable.doctorId, rxDoctorStaff.id)
		)
		.where(
			and(
				eq(table.patientVisitTable.hospitalId, input.hospitalId),
				eq(table.cpoePrescriptionNoteTable.statusId, StatusEnum.ACTIVE),
				branchClause(table.patientVisitTable.branchId, input.branchId),
				closedBillDateRange(
					table.cpoePrescriptionNoteTable.createdAt,
					input.dateFrom,
					input.dateTo
				)
			)
		)
		.groupBy(
			rxDoctorStaff.firstName,
			rxDoctorStaff.middleName,
			rxDoctorStaff.lastName
		);

	type Acc = {
		doctorName: string;
		orderLines: number;
		prescriptionNotes: number;
	};
	const byDoctor = new Map<string, Acc>();
	const keyFor = (name: string | null) =>
		(name?.trim() && name.trim() !== '—' ? name.trim() : null) ?? 'Unassigned';

	for (const row of orderLines) {
		const key = keyFor(String(row.doctorName ?? ''));
		const prev = byDoctor.get(key) ?? {
			doctorName: key,
			orderLines: 0,
			prescriptionNotes: 0
		};
		prev.orderLines += Number(row.lineCount ?? 0);
		byDoctor.set(key, prev);
	}
	for (const row of rxNotes) {
		const key = keyFor(String(row.doctorName ?? ''));
		const prev = byDoctor.get(key) ?? {
			doctorName: key,
			orderLines: 0,
			prescriptionNotes: 0
		};
		prev.prescriptionNotes += Number(row.noteCount ?? 0);
		byDoctor.set(key, prev);
	}

	return [...byDoctor.values()]
		.map((r) => ({
			...r,
			totalCpoeActions: r.orderLines + r.prescriptionNotes
		}))
		.sort((a, b) => b.totalCpoeActions - a.totalCpoeActions)
		.slice(0, limit);
}