import { redirect } from '@sveltejs/kit';
import { medoraHospitalPageUrl } from '$lib/model/enum/routes.enum';

/** 302 legacy `/home/inventory/reports/*` page loads to `/home/reports/inventory/*`. */
export function redirectLegacyInventoryReportPage(
	hospitalId: string,
	pathname: string,
	search: string
): never {
	const marker = '/home/inventory/reports';
	const idx = pathname.indexOf(marker);
	const suffix = idx >= 0 ? pathname.slice(idx + marker.length) : '';
	const logical =
		suffix === '' || suffix === '/'
			? '/medora/home/reports/inventory/low-stock'
			: `/medora/home/reports/inventory${suffix}`;
	throw redirect(
		302,
		`${medoraHospitalPageUrl(hospitalId, logical)}${search}`
	);
}

/** 302 legacy inventory report API GET to `/home/reports/inventory/*`. */
export function redirectLegacyInventoryReportApi(
	pathname: string,
	search: string
): never {
	const next = pathname.replace(
		'/home/inventory/reports/',
		'/home/reports/inventory/'
	);
	throw redirect(302, `${next}${search}`);
}