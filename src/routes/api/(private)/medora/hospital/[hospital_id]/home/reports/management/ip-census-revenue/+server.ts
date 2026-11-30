import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listIpCensusRevenueReport } from '$lib/server/medora/reports/management-reports.server';

export const GET: RequestHandler = async (event) => {
	const hospitalId = event.params.hospital_id;
	const sp = event.url.searchParams;
	const limitStr = sp.get('limit');
	const limit = limitStr != null && limitStr !== '' ? Number(limitStr) : undefined;
	const branchId = sp.get('branchId') ?? undefined;
	const storeIdStr = sp.get('storeId');
	const storeId = storeIdStr != null && storeIdStr !== '' ? Number(storeIdStr) : undefined;

	const rows = await listIpCensusRevenueReport(event, {
		hospitalId,
		dateFrom: sp.get('dateFrom') ?? undefined,
		dateTo: sp.get('dateTo') ?? undefined,
		branchId: branchId || undefined,
		storeId: typeof storeId === 'number' && Number.isFinite(storeId) ? storeId : undefined,
		limit: typeof limit === 'number' && Number.isFinite(limit) ? limit : undefined
	});

	return json(rows);
};
