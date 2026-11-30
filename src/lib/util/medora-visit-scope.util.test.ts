import { describe, expect, it } from 'vitest';
import {
	parsedVisitIdFromUrlOrState,
	visitIdStrFromUrlOrState
} from './medora-visit-scope.util';

const UUID = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';

describe('medora-visit-scope', () => {
	it('prefers URL visitId', () => {
		expect(
			visitIdStrFromUrlOrState(UUID, 'other-id')
		).toBe(UUID);
	});

	it('falls back to VisitState when URL empty', () => {
		expect(visitIdStrFromUrlOrState('', UUID)).toBe(UUID);
		expect(visitIdStrFromUrlOrState(null, UUID)).toBe(UUID);
	});

	it('parses UUID from fallback', () => {
		expect(
			parsedVisitIdFromUrlOrState(null, UUID)
		).toBe(UUID);
		expect(parsedVisitIdFromUrlOrState('', 'not-a-uuid')).toBe('');
	});
});