/** Shared GET query shape for hospital report APIs. */
export type MedoraReportListQuery = {
	dateFrom?: string;
	dateTo?: string;
	branchId?: string;
	limit?: number;
};