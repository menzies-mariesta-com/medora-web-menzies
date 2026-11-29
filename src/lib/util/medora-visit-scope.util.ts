import { parseUuid } from '$lib/util/id.util';

/** Prefer URL scope; fall back to VisitState while layout syncs ?visitId=. */
export function visitIdStrFromUrlOrState(
	urlVisitId: string | null | undefined,
	stateVisitId: string | null | undefined
): string {
	const fromUrl = (urlVisitId ?? '').trim();
	if (fromUrl) return fromUrl;
	return (stateVisitId ?? '').trim();
}

export function parsedVisitIdFromUrlOrState(
	urlVisitId: string | null | undefined,
	stateVisitId: string | null | undefined
): string {
	return parseUuid(visitIdStrFromUrlOrState(urlVisitId, stateVisitId)) ?? '';
}