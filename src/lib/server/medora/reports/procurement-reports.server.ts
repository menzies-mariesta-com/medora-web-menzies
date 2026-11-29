import { type RequestEvent } from '@sveltejs/kit';
import { and, eq, inArray, isNull, sql, sum } from 'drizzle-orm';
import { ensureDb } from '$lib/server/db';
import * as table from '$lib/server/db/schema';
import {
	InvPoStatusTaggingEnum,
	StatusEnum
} from '$lib/model/enum/db-link';
import { ensureHospitalInventoryAccess } from '$lib/server/medora/inventory/inventory-scope.server';
import { MAX_REPORT_EXPORT_ROWS } from '$lib/server/medora/inventory/reports/report-export.server';

function reportLimit(raw?: number): number {
	if (raw == null || !Number.isFinite(raw) || raw < 1) return 500;
	return Math.min(raw, MAX_REPORT_EXPORT_ROWS);
}

const OPEN_PO_STATUSES = [
	InvPoStatusTaggingEnum.DRAFT,
	InvPoStatusTaggingEnum.PENDING,
	InvPoStatusTaggingEnum.SENT_BACK,
	InvPoStatusTaggingEnum.APPROVED,
	InvPoStatusTaggingEnum.SENT_TO_SUPPLIER,
	InvPoStatusTaggingEnum.PARTIALLY_RECEIVED
] as const;

export async function listOpenPoPipelineReport(
	event: RequestEvent,
	input: { hospitalId: string; limit?: number }
) {
	await ensureHospitalInventoryAccess(event, input.hospitalId);
	const limit = reportLimit(input.limit);

	return ensureDb()
		.select({
			poNo: table.purchaseOrderTable.poNo,
			storeName: table.storeTable.storeName,
			statusTaggingId: table.purchaseOrderTable.statusTaggingId,
			totalAmount: table.purchaseOrderTable.totalAmount,
			createdAt: table.purchaseOrderTable.createdAt
		})
		.from(table.purchaseOrderTable)
		.innerJoin(
			table.storeTable,
			eq(table.purchaseOrderTable.storeId, table.storeTable.id)
		)
		.where(
			and(
				eq(table.purchaseOrderTable.hospitalId, input.hospitalId),
				isNull(table.purchaseOrderTable.deletedAt),
				inArray(table.purchaseOrderTable.statusTaggingId, [...OPEN_PO_STATUSES])
			)
		)
		.orderBy(sql`${table.purchaseOrderTable.createdAt} desc`)
		.limit(limit);
}

export async function listVendorSpendReport(
	event: RequestEvent,
	input: { hospitalId: string; dateFrom?: string; dateTo?: string; limit?: number }
) {
	await ensureHospitalInventoryAccess(event, input.hospitalId);
	const limit = reportLimit(input.limit);
	let where = and(
		eq(table.goodsReceiptNoteTable.hospitalId, input.hospitalId),
		isNull(table.goodsReceiptNoteTable.deletedAt)
	);
	const from = input.dateFrom?.trim();
	const to = input.dateTo?.trim();
	if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
		where = and(
			where,
			sql`${table.goodsReceiptNoteTable.receivedDate} >= ${from}`
		)!;
	}
	if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
		where = and(
			where,
			sql`${table.goodsReceiptNoteTable.receivedDate} <= ${to}`
		)!;
	}

	return ensureDb()
		.select({
			supplierName: table.supplierTable.name,
			lineCount: sql<number>`count(${table.goodsReceiptLineTable.id})::int`,
			spend: sum(table.goodsReceiptLineTable.purchasePrice)
		})
		.from(table.goodsReceiptLineTable)
		.innerJoin(
			table.goodsReceiptNoteTable,
			eq(table.goodsReceiptLineTable.grnId, table.goodsReceiptNoteTable.id)
		)
		.leftJoin(
			table.supplierTable,
			eq(table.goodsReceiptNoteTable.supplierId, table.supplierTable.id)
		)
		.where(where)
		.groupBy(table.supplierTable.name)
		.orderBy(sql`sum(${table.goodsReceiptLineTable.purchasePrice}) desc nulls last`)
		.limit(limit);
}