import type { PageServerLoad } from './$types';
import { redirectLegacyInventoryReportPage } from '$lib/server/medora/nav/legacy-inventory-report-redirect.server';

export const load: PageServerLoad = ({ params, url }) => {
	const hospitalId = params.hospital_id;
	if (!hospitalId) return {};
	redirectLegacyInventoryReportPage(hospitalId, url.pathname, url.search);
};