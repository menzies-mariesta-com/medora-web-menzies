import type { RequestHandler } from './$types';
import { redirectLegacyInventoryReportApi } from '$lib/server/medora/nav/legacy-inventory-report-redirect.server';

export const GET: RequestHandler = async ({ url }) => {
	redirectLegacyInventoryReportApi(url.pathname, url.search);
};