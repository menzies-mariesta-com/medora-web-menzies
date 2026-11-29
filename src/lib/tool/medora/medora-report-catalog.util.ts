import { m } from '$lib/paraglide/messages';
import type { ReportAnalyticsConfig } from '$lib/tool/medora/medora-report-analytics.util';

export type MedoraReportCatalogEntry = {
	title: string;
	description: string;
	dateFilters?: boolean;
	branchFilter?: boolean;
	enableColumnFilters?: boolean;
	analytics?: ReportAnalyticsConfig;
};

const catalog: Record<string, MedoraReportCatalogEntry> = {
	'billing/daily-revenue': {
		title: 'Daily revenue',
		description: m.report_desc_daily_revenue(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: [
				'closedAt',
				'branchName',
				'billKind',
				'doctorName',
				'patientName'
			],
			measures: ['totalAmount', 'linesSubtotal', 'discountAmount'],
			defaultDimension: 'closedAt',
			defaultMeasure: 'totalAmount',
			pivotColDimension: 'billKind',
			preferLineForTimeDimensions: true
		}
	},
	'billing/revenue-by-category': {
		title: 'Revenue by category',
		description: m.report_desc_revenue_by_category(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: ['categoryName'],
			measures: ['revenue'],
			defaultDimension: 'categoryName',
			defaultMeasure: 'revenue'
		}
	},
	'billing/discount-analysis': {
		title: 'Discount analysis',
		description: m.report_desc_discount_analysis(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: ['branchName', 'billKind', 'closedAt'],
			measures: ['discountAmount', 'totalAmount'],
			defaultDimension: 'branchName',
			defaultMeasure: 'discountAmount',
			pivotColDimension: 'billKind',
			preferLineForTimeDimensions: true
		}
	},
	'billing/open-bills': {
		title: 'Open bills',
		description: m.report_desc_open_bills(),
		branchFilter: true,
		analytics: {
			dimensions: ['branchName', 'billKind', 'doctorName', 'patientName'],
			measures: ['totalAmount'],
			defaultDimension: 'branchName',
			defaultMeasure: 'totalAmount',
			pivotColDimension: 'billKind'
		}
	},
	'billing/collections-aging': {
		title: 'Collections aging',
		description: m.report_desc_collections_aging(),
		branchFilter: true,
		analytics: {
			dimensions: ['agingBucket', 'branchName'],
			measures: ['outstanding'],
			defaultDimension: 'agingBucket',
			defaultMeasure: 'outstanding',
			pivotColDimension: 'branchName'
		}
	},
	'billing/revenue-by-department': {
		title: 'Revenue by department',
		description: m.report_desc_revenue_by_department(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: ['departmentName'],
			measures: ['revenue'],
			defaultDimension: 'departmentName',
			defaultMeasure: 'revenue'
		}
	},
	'billing/ip-financial-snapshot': {
		title: 'IP financial snapshot',
		description: m.report_desc_ip_financial_snapshot(),
		branchFilter: true,
		analytics: {
			dimensions: ['branchName'],
			measures: ['openBillTotal', 'advanceDeposits', 'estimatedBalance'],
			defaultDimension: 'branchName',
			defaultMeasure: 'estimatedBalance'
		}
	},
	'inventory/stock-valuation': {
		title: 'Stock valuation',
		description: m.report_desc_stock_valuation(),
		enableColumnFilters: true,
		analytics: {
			dimensions: ['storeName', 'itemName'],
			measures: ['valuation', 'qty'],
			defaultDimension: 'storeName',
			defaultMeasure: 'valuation',
			pivotColDimension: 'itemName'
		}
	},
	'inventory/grn-po-variance': {
		title: 'GRN vs PO variance',
		description: m.report_desc_grn_po_variance(),
		enableColumnFilters: true,
		analytics: {
			dimensions: ['itemName', 'poNo'],
			measures: ['qtyVariance', 'priceVariance', 'grnQty'],
			defaultDimension: 'itemName',
			defaultMeasure: 'qtyVariance',
			pivotColDimension: 'poNo'
		}
	},
	'inventory/movement': {
		title: 'Movement',
		description: m.report_desc_inv_movement(),
		analytics: {
			dimensions: ['kind', 'storeName', 'itemName'],
			measures: ['qty', 'lineAmount'],
			defaultDimension: 'kind',
			defaultMeasure: 'lineAmount',
			pivotColDimension: 'storeName'
		}
	},
	'inventory/low-stock': {
		title: 'Low stock',
		description: m.report_desc_inv_low_stock(),
		enableColumnFilters: true,
		analytics: {
			dimensions: ['storeName', 'itemName'],
			measures: ['qty', 'minQty'],
			defaultDimension: 'storeName',
			defaultMeasure: 'qty'
		}
	},
	'inventory/department-consumption': {
		title: 'Department consumption',
		description: m.report_desc_inv_department_consumption(),
		analytics: {
			dimensions: ['storeName', 'itemName', 'createdAt'],
			measures: ['lineAmount', 'qty'],
			defaultDimension: 'storeName',
			defaultMeasure: 'lineAmount',
			pivotColDimension: 'itemName',
			preferLineForTimeDimensions: true
		}
	},
	'inventory/expired': {
		title: 'Expired / expiring lots',
		description: m.report_desc_inv_expired(),
		enableColumnFilters: true,
		analytics: {
			dimensions: ['storeName', 'itemName', 'expiryDate'],
			measures: ['qty'],
			defaultDimension: 'storeName',
			defaultMeasure: 'qty',
			pivotColDimension: 'itemName',
			preferLineForTimeDimensions: true
		}
	},
	'procurement/open-po-pipeline': {
		title: 'Open PO pipeline',
		description: m.report_desc_open_po_pipeline(),
		analytics: {
			dimensions: ['storeName', 'createdAt'],
			measures: ['totalAmount'],
			defaultDimension: 'storeName',
			defaultMeasure: 'totalAmount',
			preferLineForTimeDimensions: true
		}
	},
	'procurement/vendor-spend': {
		title: 'Vendor spend',
		description: m.report_desc_vendor_spend(),
		dateFilters: true,
		analytics: {
			dimensions: ['supplierName'],
			measures: ['spend'],
			defaultDimension: 'supplierName',
			defaultMeasure: 'spend'
		}
	},
	'management/branch-summary': {
		title: 'Branch summary',
		description: m.report_desc_branch_summary(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: ['branchName'],
			measures: ['revenue', 'dcCost', 'margin'],
			defaultDimension: 'branchName',
			defaultMeasure: 'revenue'
		}
	},
	'management/ip-census-revenue': {
		title: 'IP census and revenue',
		description: m.report_desc_ip_census_revenue(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: ['branchName'],
			measures: ['admissions', 'revenue', 'revenuePerAdmission'],
			defaultDimension: 'branchName',
			defaultMeasure: 'revenue'
		}
	},
	'audit/unbilled-services': {
		title: 'Unbilled services',
		description: m.report_desc_unbilled_services(),
		branchFilter: true,
		analytics: {
			dimensions: ['consultantName', 'serviceName', 'patientName'],
			measures: ['amount'],
			defaultDimension: 'consultantName',
			defaultMeasure: 'amount'
		}
	},
	'audit/discount-audit': {
		title: 'Discount audit',
		description: m.report_desc_discount_audit(),
		branchFilter: true,
		analytics: {
			dimensions: ['billKind'],
			measures: ['discountAmount', 'totalAmount'],
			defaultDimension: 'billKind',
			defaultMeasure: 'discountAmount'
		}
	},
	'clinical/revenue-by-doctor': {
		title: 'Revenue by doctor',
		description: m.report_desc_revenue_by_doctor(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: ['doctorName'],
			measures: ['revenue'],
			defaultDimension: 'doctorName',
			defaultMeasure: 'revenue'
		}
	},
	'clinical/patient-activity': {
		title: 'Patient activity',
		description: m.report_desc_patient_activity(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: ['activityType', 'doctorName', 'visitTypeName', 'branchName'],
			measures: ['activityCount'],
			defaultDimension: 'doctorName',
			defaultMeasure: 'activityCount'
		}
	},
	'clinical/cpoe-activity-by-doctor': {
		title: 'CPOE activity by doctor',
		description: m.report_desc_cpoe_activity_by_doctor(),
		dateFilters: true,
		branchFilter: true,
		analytics: {
			dimensions: ['doctorName'],
			measures: ['orderLines', 'prescriptionNotes', 'totalCpoeActions'],
			defaultDimension: 'doctorName',
			defaultMeasure: 'totalCpoeActions'
		}
	}
};

export function medoraReportCatalog(
	apiPathSuffix: string
): MedoraReportCatalogEntry | null {
	return catalog[apiPathSuffix] ?? null;
}