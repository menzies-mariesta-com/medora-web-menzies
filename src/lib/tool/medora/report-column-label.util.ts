/** Friendly table headers for report list columns (shared across Report module). */
const REPORT_COLUMN_LABELS: Record<string, string> = {
	billKind: 'Type',
	billNo: 'Bill no.',
	branchName: 'Branch',
	closedAt: 'Closed at',
	linesSubtotal: 'Subtotal',
	discountAmount: 'Discount',
	totalAmount: 'Net total',
	updatedAt: 'Updated at',
	visitId: 'Visit',
	categoryName: 'Category',
	revenue: 'Revenue',
	departmentName: 'Department',
	outstanding: 'Outstanding',
	ageDays: 'Age (days)',
	agingBucket: 'Aging bucket',
	admissionId: 'Admission',
	patientCode: 'Patient code',
	patientName: 'Patient name',
	doctorName: 'Doctor',
	consultantName: 'Consultant',
	visitTypeName: 'Visit type',
	activityType: 'Activity',
	occurredAt: 'When',
	orderLines: 'Order lines',
	prescriptionNotes: 'Prescription notes',
	totalCpoeActions: 'Total CPOE actions',
	activityCount: 'Activities',
	admittedAt: 'Admitted at',
	openBillTotal: 'Open bill total',
	advanceDeposits: 'Advances',
	estimatedBalance: 'Est. balance',
	storeName: 'Store',
	itemName: 'Item',
	batchNo: 'Batch',
	qty: 'Qty',
	unitCost: 'Unit cost',
	valuation: 'Valuation',
	grnRef: 'GRN ref.',
	poNo: 'PO no.',
	poQty: 'PO qty',
	grnQty: 'GRN qty',
	poPrice: 'PO price',
	grnPrice: 'GRN price',
	statusTaggingId: 'Status',
	createdAt: 'Created at',
	supplierName: 'Supplier',
	lineCount: 'Lines',
	spend: 'Spend',
	dcCost: 'DC cost',
	margin: 'Margin',
	admissions: 'Admissions',
	revenuePerAdmission: 'Revenue / admission',
	serviceName: 'Service',
	orderNo: 'Order no.',
	amount: 'Amount',
	completedAt: 'Completed at',
	discountedAt: 'Discounted at',
	qtyVariance: 'Qty variance',
	priceVariance: 'Price variance'
};

function humanizeCamel(field: string): string {
	const spaced = field
		.replace(/([A-Z])/g, ' $1')
		.replace(/_/g, ' ')
		.trim();
	return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Use explicit header when friendly; otherwise map field id to label. */
export function reportColumnHeader(
	field: string,
	header: string | number | undefined
): string {
	if (typeof header === 'string') {
		const h = header.trim();
		if (h && h !== field && !/^[a-z]+([A-Z][a-z0-9]*)+$/.test(h)) {
			return h;
		}
	}
	return REPORT_COLUMN_LABELS[field] ?? humanizeCamel(field);
}