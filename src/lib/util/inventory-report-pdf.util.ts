import { jsPDF } from 'jspdf';

export type InventoryReportPdfColumn = {
	header: string;
	/** Return display cell text. */
	cell: (row: Record<string, unknown>) => string;
};

function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/**
 * Simple tabular PDF for inventory reports (client-side rasterization).
 */
export function buildInventoryReportTableHtml(params: {
	title: string;
	subtitle?: string;
	columns: InventoryReportPdfColumn[];
	rows: Record<string, unknown>[];
}): string {
	const { title, subtitle, columns, rows } = params;
	const head = columns
		.map((c) => `<th>${escapeHtml(c.header)}</th>`)
		.join('');
	const body = rows
		.map(
			(row) =>
				`<tr>${columns.map((c) => `<td>${escapeHtml(c.cell(row))}</td>`).join('')}</tr>`
		)
		.join('');
	const sub = subtitle
		? `<p class="sub">${escapeHtml(subtitle)}</p>`
		: '';
	return `<!DOCTYPE html><html data-jspdf-format="a4" data-jspdf-orientation="portrait" data-capture-width-px="794"><head><meta charset="utf-8"/><style>
body{font-family:system-ui,sans-serif;font-size:11px;padding:16px;color:#111}
h1{font-size:16px;margin:0 0 8px}
.sub{font-size:10px;color:#444;margin:0 0 12px}
table{border-collapse:collapse;width:100%}
th,td{border:1px solid #ccc;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#f3f4f6;font-weight:600}
tr:nth-child(even){background:#fafafa}
</style></head><body>
<h1>${escapeHtml(title)}</h1>${sub}
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
</body></html>`;
}

const MARGIN_MM = 12;
const LINE_MM = 3.6;

/** Vector PDF (no html2canvas) — reliable inside modals and for large row counts. */
export function downloadInventoryReportPdf(params: {
	filename: string;
	title: string;
	subtitle?: string;
	columns: InventoryReportPdfColumn[];
	rows: Record<string, unknown>[];
}): void {
	const { columns, rows, title, subtitle, filename } = params;
	if (columns.length === 0) return;

	const landscape = columns.length > 5;
	const pdf = new jsPDF({
		orientation: landscape ? 'landscape' : 'portrait',
		unit: 'mm',
		format: 'a4'
	});

	const pageHeight = pdf.internal.pageSize.getHeight();
	const pageWidth = pdf.internal.pageSize.getWidth();
	const usableWidth = pageWidth - MARGIN_MM * 2;
	const colWidth = usableWidth / columns.length;

	let y = MARGIN_MM;

	pdf.setFontSize(14);
	pdf.setFont('helvetica', 'bold');
	pdf.text(title, MARGIN_MM, y);
	y += 7;

	if (subtitle?.trim()) {
		pdf.setFontSize(9);
		pdf.setFont('helvetica', 'normal');
		const subLines = pdf.splitTextToSize(subtitle.trim(), usableWidth);
		pdf.text(subLines, MARGIN_MM, y);
		y += subLines.length * LINE_MM + 2;
	}

	pdf.setFontSize(8);
	pdf.setFont('helvetica', 'bold');
	const headerBlockH = drawTableRow(pdf, columns, null, y, colWidth, true);
	y += headerBlockH + 1;

	pdf.setFont('helvetica', 'normal');
	pdf.setFontSize(7);

	for (const row of rows) {
		const rowH = measureTableRow(pdf, columns, row, colWidth, false);
		if (y + rowH > pageHeight - MARGIN_MM) {
			pdf.addPage();
			y = MARGIN_MM;
			pdf.setFontSize(8);
			pdf.setFont('helvetica', 'bold');
			y += drawTableRow(pdf, columns, null, y, colWidth, true) + 1;
			pdf.setFont('helvetica', 'normal');
			pdf.setFontSize(7);
		}
		y += drawTableRow(pdf, columns, row, y, colWidth, false);
	}

	const safe = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
	pdf.save(safe.replace(/[^\w.-]+/g, '_'));
}

function cellLines(
	pdf: jsPDF,
	text: string,
	maxWidth: number
): string[] {
	const t = text.replace(/\s+/g, ' ').trim();
	if (!t) return [''];
	return pdf.splitTextToSize(t, Math.max(4, maxWidth - 1));
}

function measureTableRow(
	pdf: jsPDF,
	columns: InventoryReportPdfColumn[],
	row: Record<string, unknown> | null,
	colWidth: number,
	isHeader: boolean
): number {
	let maxLines = 1;
	for (let i = 0; i < columns.length; i++) {
		const col = columns[i]!;
		const text = isHeader ? col.header : col.cell(row ?? {});
		const lines = cellLines(pdf, text, colWidth);
		maxLines = Math.max(maxLines, lines.length);
	}
	return maxLines * LINE_MM + 2;
}

function drawTableRow(
	pdf: jsPDF,
	columns: InventoryReportPdfColumn[],
	row: Record<string, unknown> | null,
	y: number,
	colWidth: number,
	isHeader: boolean
): number {
	const rowH = measureTableRow(pdf, columns, row, colWidth, isHeader);
	let x = MARGIN_MM;
	for (let i = 0; i < columns.length; i++) {
		const col = columns[i]!;
		const text = isHeader ? col.header : col.cell(row ?? {});
		const lines = cellLines(pdf, text, colWidth);
		pdf.text(lines, x + 0.5, y + LINE_MM);
		pdf.setDrawColor(200);
		pdf.rect(x, y, colWidth, rowH);
		x += colWidth;
	}
	return rowH;
}