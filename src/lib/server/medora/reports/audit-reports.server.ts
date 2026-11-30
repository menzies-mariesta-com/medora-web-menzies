import { type RequestEvent } from '@sveltejs/kit';
import { and, eq, gt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { ensureDb } from '$lib/server/db';
import * as table from '$lib/server/db/schema';
import {
	coalesceDoctorName,
	sqlPersonDisplayName
} from '$lib/server/medora/reports/report-person-sql.server';

const visitDoctorStaff = alias(table.staffTable, 'unbilled_visit_doctor');
const consultantStaff = alias(table.staffTable, 'unbilled_consultant');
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

/** Nursing-complete service order lines with no matching closed bill line. */
export async function listUnbilledServicesReport(
	event: RequestEvent,
	input: { hospitalId: string; limit?: number }
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);

	return ensureDb()
		.select({
			visitId: table.serviceOrderTable.visitId,
			patientCode: table.patientTable.code,
			patientName: sqlPersonDisplayName(
				table.patientTable.firstName,
				table.patientTable.middleName,
				table.patientTable.lastName
			),
			consultantName: coalesceDoctorName(
				sqlPersonDisplayName(
					consultantStaff.firstName,
					consultantStaff.middleName,
					consultantStaff.lastName
				),
				sqlPersonDisplayName(
					visitDoctorStaff.firstName,
					visitDoctorStaff.middleName,
					visitDoctorStaff.lastName
				)
			),
			serviceName: table.serviceItemTable.serviceName,
			orderNo: table.serviceOrderTable.orderNo,
			amount: table.serviceOrderDetailTable.serviceAmount,
			completedAt: table.serviceOrderDetailTable.nursingCompleteTime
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
			table.serviceItemTable,
			eq(table.serviceOrderDetailTable.serviceId, table.serviceItemTable.id)
		)
		.innerJoin(
			table.patientVisitTable,
			eq(table.serviceOrderTable.visitId, table.patientVisitTable.id)
		)
		.innerJoin(
			table.patientTable,
			eq(table.patientVisitTable.patientId, table.patientTable.id)
		)
		.leftJoin(
			consultantStaff,
			eq(
				table.serviceOrderDetailTable.advisingDoctorId,
				consultantStaff.id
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
				sql`${table.serviceOrderDetailTable.nursingCompleteTime} is not null`,
				sql`not exists (
					select 1 from op_billing_line obl
					inner join op_billing ob on ob.id = obl.op_billing_id
					where obl.service_order_detail_id = ${table.serviceOrderDetailTable.id}
					and ob.status_tagging_id = ${BillingStatusTaggingEnum.CLOSED}
				)`
			)
		)
		.limit(limit);
}

export async function listDiscountAuditReport(
	event: RequestEvent,
	input: { hospitalId: string; limit?: number }
) {
	await ensureCanAccessHospital(event, input.hospitalId);
	const limit = reportLimit(input.limit);

	const op = await ensureDb()
		.select({
			billKind: sql<string>`'OP'`,
			billNo: table.opBillingTable.billNo,
			discountAmount: table.opBillingTable.discountAmount,
			discountedAt: table.opBillingTable.discountedAt,
			totalAmount: table.opBillingTable.totalAmount
		})
		.from(table.opBillingTable)
		.where(
			and(
				eq(table.opBillingTable.hospitalId, input.hospitalId),
				gt(table.opBillingTable.discountAmount, '0')
			)
		)
		.limit(limit);

	const ip = await ensureDb()
		.select({
			billKind: sql<string>`'IP'`,
			billNo: table.ipBillingTable.billNo,
			discountAmount: table.ipBillingTable.discountAmount,
			discountedAt: table.ipBillingTable.discountedAt,
			totalAmount: table.ipBillingTable.totalAmount
		})
		.from(table.ipBillingTable)
		.where(
			and(
				eq(table.ipBillingTable.hospitalId, input.hospitalId),
				gt(table.ipBillingTable.discountAmount, '0')
			)
		)
		.limit(limit);

	return [...op, ...ip].slice(0, limit);
}