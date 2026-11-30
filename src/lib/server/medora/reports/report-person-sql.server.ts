import { sql, type SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

/** concat_ws display name for staff or patient name columns. */
export function sqlPersonDisplayName(
	first: PgColumn,
	middle: PgColumn,
	last: PgColumn
): SQL<string> {
	return sql<string>`trim(concat_ws(' ', ${first}, ${middle}, ${last}))`;
}

export function coalesceDoctorName(
	primary: SQL<string>,
	fallback: SQL<string>
): SQL<string> {
	return sql<string>`coalesce(nullif(${primary}, ''), nullif(${fallback}, ''), '—')`;
}