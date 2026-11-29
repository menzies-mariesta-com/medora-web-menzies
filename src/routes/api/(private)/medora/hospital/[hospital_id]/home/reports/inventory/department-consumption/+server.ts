import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseMenziesTableColumnFilters } from '$lib/tool/menzies/menzies-table-query.util';
import { listInventoryMovement } from '$lib/server/medora/inventory/stock-reports.server';

export const GET: RequestHandler = async (event) => {
	const hospitalId = event.params.hospital_id;
	const sp = event.url.searchParams;
	const storeIdStr = sp.get('storeId');
	const itemIdStr = sp.get('itemId');
	const limitStr = sp.get('limit');
	const storeId =
		storeIdStr != null && storeIdStr !== ''
			? Number(storeIdStr)
			: undefined;
	const itemId =
		itemIdStr != null && itemIdStr !== ''
			? Number(itemIdStr)
			: undefined;
	const limit =
		limitStr != null && limitStr !== ''
			? Number(limitStr)
			: undefined;

	const rows = await listInventoryMovement(event, {
		hospitalId,
		storeId:
			typeof storeId === 'number' && Number.isFinite(storeId)
				? storeId
				: undefined,
		itemId:
			typeof itemId === 'number' && Number.isFinite(itemId)
				? itemId
				: undefined,
		kind: 'DCONSUME',
		dateFrom: sp.get('dateFrom') ?? undefined,
		dateTo: sp.get('dateTo') ?? undefined,
		columnFilters: parseMenziesTableColumnFilters(sp),
		limit:
			typeof limit === 'number' && Number.isFinite(limit)
				? limit
				: undefined
	});

	return json(rows);
};