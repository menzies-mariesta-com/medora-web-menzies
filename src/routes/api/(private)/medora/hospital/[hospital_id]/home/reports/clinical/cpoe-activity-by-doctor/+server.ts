import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listCpoeActivityByDoctorReport } from '$lib/server/medora/reports/clinical-reports.server';

export const GET: RequestHandler = async (event) => {
	const hospitalId = event.params.hospital_id;
	const sp = event.url.searchParams;
	const limitStr = sp.get('limit');
	const limit = limitStr != null && limitStr !== '' ? Number(limitStr) : undefined;

	const rows = await listCpoeActivityByDoctorReport(event, {
		hospitalId,
		branchId: sp.get('branchId') ?? undefined,
		dateFrom: sp.get('dateFrom') ?? undefined,
		dateTo: sp.get('dateTo') ?? undefined,
		limit: typeof limit === 'number' && Number.isFinite(limit) ? limit : undefined
	});

	return json(rows);
};