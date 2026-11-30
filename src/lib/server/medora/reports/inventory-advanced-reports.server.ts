import { type RequestEvent } from '@sveltejs/kit';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { ensureDb } from '$lib/server/db';
import * as table from '$lib/server/db/schema';
import { InvGrnStatusTaggingEnum } from '$lib/model/enum/db-link';
import { ensureHospitalInventoryAccess } from '$lib/server/medora/inventory/inventory-scope.server';
import { MAX_REPORT_EXPORT_ROWS } from '$lib/server/medora/inventory/reports/report-export.server';

function reportLimit(raw?: number): number {
	if (raw == null || !Number.isFinite(raw) || raw < 1) return 500;
	return Math.min(raw, MAX_REPORT_EXPORT_ROWS);
}

export async function listStockValuationReport(
	event: RequestEvent,
	input: { hospitalId: string; storeId?: number; limit?: number }
) {
	await ensureHospitalInventoryAccess(event, input.hospitalId);
	const limit = reportLimit(input.limit);

	let where = and(
		eq(table.invStockTable.hospitalId, input.hospitalId),
		isNull(table.invStockTable.deletedAt)
	);
	if (typeof input.storeId === 'number') {
		where = and(where, eq(table.invStockTable.storeId, input.storeId))!;
	}

	return ensureDb()
		.select({
			storeName: table.storeTable.storeName,
			itemName: table.itemMasterTable.itemName,
			batchNo: table.itemBatchTable.batchNo,
			qty: table.invStockTable.quantity,
			unitCost: table.goodsReceiptLineTable.purchasePrice,
			valuation: sql<string>`(coalesce(${table.invStockTable.quantity}, 0)::numeric * coalesce(${table.goodsReceiptLineTable.purchasePrice}, 0)::numeric)::text`
		})
		.from(table.invStockTable)
		.innerJoin(
			table.storeTable,
			eq(table.invStockTable.storeId, table.storeTable.id)
		)
		.innerJoin(
			table.itemMasterTable,
			eq(table.invStockTable.itemId, table.itemMasterTable.id)
		)
		.innerJoin(
			table.itemBatchTable,
			eq(table.invStockTable.batchId, table.itemBatchTable.id)
		)
		.leftJoin(
			table.goodsReceiptLineTable,
			eq(table.itemBatchTable.goodsReceiptLineId, table.goodsReceiptLineTable.id)
		)
		.where(where)
		.limit(limit);
}

export async function listGrnPoVarianceReport(
	event: RequestEvent,
	input: { hospitalId: string; limit?: number }
) {
	await ensureHospitalInventoryAccess(event, input.hospitalId);
	const limit = reportLimit(input.limit);

	return ensureDb()
		.select({
			grnRef: table.goodsReceiptNoteTable.invoiceNo,
			poNo: table.purchaseOrderTable.poNo,
			itemName: table.itemMasterTable.itemName,
			poQty: table.purchaseOrderLineTable.quantity,
			grnQty: table.goodsReceiptLineTable.purchasedQty,
			poPrice: table.purchaseOrderLineTable.unitPrice,
			grnPrice: table.goodsReceiptLineTable.purchasePrice,
			qtyVariance: sql<string>`(coalesce(${table.goodsReceiptLineTable.purchasedQty}, 0)::numeric - coalesce(${table.purchaseOrderLineTable.quantity}, 0)::numeric)::text`,
			priceVariance: sql<string>`(coalesce(${table.goodsReceiptLineTable.purchasePrice}, 0)::numeric - coalesce(${table.purchaseOrderLineTable.unitPrice}, 0)::numeric)::text`
		})
		.from(table.goodsReceiptLineTable)
		.innerJoin(
			table.goodsReceiptNoteTable,
			eq(table.goodsReceiptLineTable.grnId, table.goodsReceiptNoteTable.id)
		)
		.innerJoin(
			table.itemMasterTable,
			eq(table.goodsReceiptLineTable.itemId, table.itemMasterTable.id)
		)
		.leftJoin(
			table.purchaseOrderLineTable,
			eq(table.goodsReceiptLineTable.poLineId, table.purchaseOrderLineTable.id)
		)
		.leftJoin(
			table.purchaseOrderTable,
			eq(table.purchaseOrderLineTable.poId, table.purchaseOrderTable.id)
		)
		.where(
			and(
				eq(table.goodsReceiptNoteTable.hospitalId, input.hospitalId),
				eq(
					table.goodsReceiptNoteTable.statusTaggingId,
					InvGrnStatusTaggingEnum.POSTED
				),
				isNull(table.goodsReceiptNoteTable.deletedAt)
			)
		)
		.limit(limit);
}