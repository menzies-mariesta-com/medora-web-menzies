<script lang="ts">
import { VisitState } from '$lib/state/visit.state.svelte';
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';
import { visitIdStrFromUrlOrState } from '$lib/util/medora-visit-scope.util';

	import { parseUuid } from '$lib/util/id.util';
	import { page } from '$app/state';
	import WashAlert from '$lib/component/wash/alert/WashAlert.svelte';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import MenziesTableIconAction from '$lib/component/own/library/menzies/table/MenziesTableIconAction.svelte';
	import LucideCircleCheck from '$lib/component/own/library/lucide/LucideCircleCheck.svelte';
	import LucidePrinter from '$lib/component/own/library/lucide/LucidePrinter.svelte';
	import MenziesTable, {
		type MenziesTableColumn
	} from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import { AppEnum } from '$lib/model/enum/app.enum';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import { StatusEnum } from '$lib/model/enum/db-link';
	import type {
		ServiceItemListRow,
		ServiceOrderDetailListRow,
		ServiceOrderListRow
	} from '$lib/model/type/medora/ui-rows.type';
	import { TableEnum } from '$lib/model/enum/table.enum';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import { formatMoneyAmount } from '$lib/util/number-display.util';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { DocumentTypeId } from '$lib/model/constant/document-type-id.constant';
	import {
		buildVisitServiceLinesTableHtml
	} from '$lib/util/document-placeholder.util';
	import {
		buildPrintHtmlFromDocumentMasterBootstrap,
		fetchDocumentPrintBootstrap,
		printFromDocumentMasterBootstrap
	} from '$lib/util/document-master-print.util.svelte';
	import {
		htmlStringToPdfBlob,
		uploadPatientAttachmentPdf
	} from '$lib/util/html-to-pdf.util';
	import { persistEmrPrintPdf } from '$lib/util/emr-print-persist.util';
	import { fetchVisitServiceLinePrintRows } from '$lib/util/visit-service-lines-print.util';
	import { printByFromPage } from '$lib/tool/emr/document-master-client-print.util';
	import PrintDocumentTemplatePicker from '$lib/component/own/library/menzies/PrintDocumentTemplatePicker.svelte';

	type NursingCompleteRow = {
		id: number;
		orderNo: string | null;
		orderDate: string | null;
		statusId: number | null;
		serviceName: string;
		serviceCode: string | null;
		serviceAmount: string | null;
		serviceTaxAmount: string | null;
		serviceUnit: number | null;
		lineTotal: number;
		nursingCompleteTime: string | null;
		instruction: string | null;
		isUrgent: boolean | null;
	};

	const visitIdStr = $derived(
		visitIdStrFromUrlOrState(
			page.url.searchParams.get('visitId'),
			VisitState.visitId
		)
	);
	const visitId = $derived(parseUuid(visitIdStr) ?? '');
	const hospitalId = $derived(
		typeof page.params.hospital_id === 'string' &&
			page.params.hospital_id
			? page.params.hospital_id
			: undefined
	);

	let visit = $state<{
		patientId: string;
		hospitalId: string;
		branchId: string;
		visitNo: string | null;
	} | null>(null);
	let rows = $state<NursingCompleteRow[]>([]);
	let isLoading = $state(false);
	let currentPage = $state(1);
	let pageSizeStr = $state(`${AppEnum.DEFAULT_PAGE_SIZE_FOR_TABLE}`);
	let totalRows = $state(0);
	/** Cache key of the last *completed* read; set after success so an aborted read retries. */
	let lastFetchKey: string | null = null;
	let lastLoadedVisitKey = '';
	let tableFilters = $state<Record<string, string>>({
		status: String(StatusEnum.ACTIVE)
	});
	let filterDebounceTimeout: ReturnType<typeof setTimeout> | null =
		null;
	let initialized: boolean = $state(false);
	let isPrinting = $state(false);
	let selectedPrintDocumentId = $state<number | null>(null);
	let nursingIncompleteCount = $state(0);
	let isBatchCompleting = $state(false);
	let serviceItems = $state<ServiceItemListRow[]>([]);
	const toastService = new ToastService();
	const lifeCycleUtil = new LifeCycleUtil();

	const printByName = $derived(printByFromPage(page));

	const canPrintNursing = $derived(
		!isPrinting && Boolean(visitId && visit && hospitalId)
	);

	const pageSizeNumber = $derived(
		Number(pageSizeStr) || AppEnum.DEFAULT_PAGE_SIZE_FOR_TABLE
	);

	const canCompleteNextBatch = $derived(
		Boolean(
			visitId &&
			visit &&
			hospitalId &&
			nursingIncompleteCount > 0 &&
			!isBatchCompleting
		)
	);

	const subtotal = $derived(
		rows.reduce((sum, row) => sum + parseAmount(row.serviceAmount), 0)
	);
	const totalTax = $derived(
		rows.reduce(
			(sum, row) => sum + parseAmount(row.serviceTaxAmount),
			0
		)
	);
	const grandTotal = $derived(
		rows.reduce((sum, row) => sum + row.lineTotal, 0)
	);

	function parseAmount(value: string | null | undefined): number {
		const num = Number(value ?? 0);
		return Number.isFinite(num) ? num : 0;
	}

	function formatDate(value: string | null | undefined): string {
		if (!value) return '—';
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return '—';
		return date.toLocaleDateString();
	}

	function formatDateTime(value: string | null | undefined): string {
		if (!value) return '—';
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return '—';
		return date.toLocaleString();
	}

	function statusFilterDetailStatusId(): number | undefined {
		const statusId = tableFilters.status
			? Number(tableFilters.status)
			: undefined;
		return statusId != null && Number.isFinite(statusId)
			? statusId
			: undefined;
	}

	async function refreshNursingIncompleteCount() {
		if (!visitId || !hospitalId) {
			nursingIncompleteCount = 0;
			return;
		}
		try {
			const qs = new URLSearchParams({
				mode: 'nursingIncomplete.count',
				visitId: String(visitId)
			});
			const statusId = statusFilterDetailStatusId();
			if (statusId != null) qs.set('statusId', String(statusId));
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/nursing-complete?${qs.toString()}`
			);
			if (!res.ok) throw new Error(`Count failed (${res.status})`);
			nursingIncompleteCount = await res.json();
		} catch {
			nursingIncompleteCount = 0;
		}
	}

	async function fetchNursingComplete(options?: {
		force?: boolean;
		signal?: AbortSignal;
		isCancelled?: () => boolean;
	}) {
		if (!visitId || !hospitalId) {
			visit = null;
			rows = [];
			nursingIncompleteCount = 0;
			return;
		}

		const pageSize = Number(pageSizeStr) || 10;
		const requestKey = JSON.stringify({
			visitId,
			hospitalId,
			page: currentPage,
			pageSize,
			status: tableFilters.status ?? ''
		});

		if (!options?.force && requestKey === lastFetchKey) {
			return;
		}

		isLoading = true;
		const fetchInit = options?.signal
			? { signal: options.signal }
			: undefined;
		try {
			const visitRes = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/nursing-complete?mode=visit.get&visitId=${visitId}`,
				fetchInit
			);
			if (options?.isCancelled?.()) return;
			if (!visitRes.ok)
				throw new Error(`Visit load failed (${visitRes.status})`);
			const currentVisit = await visitRes.json();
			if (options?.isCancelled?.()) return;
			if (!currentVisit) {
				visit = null;
				rows = [];
				nursingIncompleteCount = 0;
				totalRows = 0;
				return;
			}

			visit = {
				patientId: currentVisit.patientId,
				hospitalId: currentVisit.hospitalId,
				branchId: currentVisit.branchId,
				visitNo: currentVisit.visitNo ?? null
			};

			const ordersRes = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/nursing-complete?mode=serviceOrder.list&visitId=${visitId}`,
				fetchInit
			);
			if (options?.isCancelled?.()) return;
			if (!ordersRes.ok)
				throw new Error(`Orders load failed (${ordersRes.status})`);
			const orders = await ordersRes.json();
			if (options?.isCancelled?.()) return;
			if (orders.length === 0) {
				rows = [];
				totalRows = 0;
				await refreshNursingIncompleteCount();
				return;
			}

			const orderIds = (orders as { id: number }[]).map((o) => o.id);
			const pageSize = Number(pageSizeStr) || 10;
			const statusId = tableFilters.status
				? Number(tableFilters.status)
				: undefined;
			const detailQs = new URLSearchParams({
				mode: 'orderDetail.paginated',
				page: String(currentPage),
				pageSize: String(pageSize)
			});
			for (const id of orderIds)
				detailQs.append('serviceOrderIds', String(id));
			if (statusId != null && Number.isFinite(statusId))
				detailQs.set('statusId', String(statusId));
			const detailsRes = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/nursing-complete?${detailQs.toString()}`,
				fetchInit
			);
			if (options?.isCancelled?.()) return;
			if (!detailsRes.ok)
				throw new Error(`Details load failed (${detailsRes.status})`);
			const detailsResult = await detailsRes.json();
			if (options?.isCancelled?.()) return;
			const details = detailsResult.data;
			totalRows = detailsResult.total;
			if (serviceItems.length === 0) {
				const docsRes = await fetch(
					`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/order?mode=serviceItem.paginated&page=1&pageSize=1000`,
					fetchInit
				);
				if (options?.isCancelled?.()) return;
				if (docsRes.ok) {
					const paged = await docsRes.json();
					if (options?.isCancelled?.()) return;
					serviceItems = Array.isArray(paged?.data) ? paged.data : [];
				}
			}

			const serviceById: Record<number, ServiceItemListRow> = {};
			for (const service of serviceItems) {
				serviceById[service.id] = service;
			}

			const orderById: Record<number, ServiceOrderListRow> = {};
			for (const order of orders) {
				orderById[order.id] = order;
			}

			if (options?.isCancelled?.()) return;
			rows = details.map((detail: ServiceOrderDetailListRow) => {
				const service = serviceById[detail.serviceId];
				const order = orderById[detail.serviceOrderId];
				const amount = parseAmount(detail.serviceAmount);
				const tax = parseAmount(detail.serviceTaxAmount);
				const unit = Number(detail.serviceUnit ?? 1);
				const multiplier =
					Number.isFinite(unit) && unit > 0 ? unit : 1;

				return {
					id: detail.id,
					orderNo: order?.orderNo ?? null,
					orderDate: order?.orderDate ?? null,
					statusId: detail.statusId ?? null,
					serviceName:
						service?.serviceName ?? `Service #${detail.serviceId}`,
					serviceCode: service?.serviceCode ?? null,
					serviceAmount: detail.serviceAmount,
					serviceTaxAmount: detail.serviceTaxAmount,
					serviceUnit: detail.serviceUnit ?? null,
					lineTotal: (amount + tax) * multiplier,
					nursingCompleteTime: detail.nursingCompleteTime ?? null,
					instruction: detail.instruction ?? null,
					isUrgent: detail.isUrgent ?? null
				};
			});
			initialized = true;
			if (options?.isCancelled?.()) return;
			await refreshNursingIncompleteCount();
			lastFetchKey = requestKey;
		} catch (error) {
			if (options?.isCancelled?.()) return;
			if (error instanceof DOMException && error.name === 'AbortError') {
				return;
			}
			console.error('Failed to load nursing complete rows', error);
			rows = [];
			totalRows = 0;
			nursingIncompleteCount = 0;
		} finally {
			if (!options?.isCancelled?.()) isLoading = false;
		}
	}

	let mounted = $state(false);

	lifeCycleUtil.onMount(() => {
		mounted = true;
	});

	$effect(() => {
		if (!mounted) return;

		if (visitId && hospitalId) {
			const visitKey = `${visitId}:${hospitalId}`;
			if (lastLoadedVisitKey === visitKey) {
				return;
			}
			let cancelled = false;
			const ac = new AbortController();
			void (async () => {
				await fetchNursingComplete({
					signal: ac.signal,
					isCancelled: () => cancelled
				});
				// Only a finished load counts: a superseded attempt aborts before this.
				if (!cancelled) lastLoadedVisitKey = visitKey;
			})();
			return () => {
				cancelled = true;
				ac.abort();
			};
		} else {
			lastLoadedVisitKey = '';
			visit = null;
			rows = [];
		}
	});

	lifeCycleUtil.onDestroy(() => {
		mounted = false;
		if (filterDebounceTimeout) clearTimeout(filterDebounceTimeout);
	});

	const statusFilterOptions = [
		{ label: 'Active', value: String(StatusEnum.ACTIVE) },
		{ label: 'Inactive', value: String(StatusEnum.INACTIVE) }
	];

	const columns: MenziesTableColumn<NursingCompleteRow>[] = [
		{
			id: 'orderNo',
			header: 'Order No',
			widthClass: 'w-44 min-w-[11rem]',
			filterable: false
		},
		{
			id: 'orderDate',
			header: 'Order Date',
			widthClass: 'w-32 min-w-[8rem]',
			filterable: false,
			format: (value) => formatDate(value as string | null)
		},
		{
			id: 'status',
			header: 'Status',
			widthClass: 'w-28 min-w-[7rem]',
			filterable: true,
			filterType: 'select',
			filterOptions: statusFilterOptions,
			defaultFilterValue: String(StatusEnum.ACTIVE),
			format: (_value, row) =>
				row.statusId === StatusEnum.ACTIVE
					? 'Active'
					: row.statusId === StatusEnum.INACTIVE
						? 'Inactive'
						: `Status ${row.statusId ?? 'Unknown'}`
		},
		{
			id: 'serviceName',
			header: 'Service Item',
			widthClass: 'w-56 min-w-[14rem]',
			filterable: false,
			format: (_value, row) =>
				row.serviceCode
					? `${row.serviceName} (${row.serviceCode})`
					: row.serviceName
		},
		{
			id: 'serviceAmount',
			header: 'Amount',
			widthClass: 'w-28 min-w-[7rem]',
			filterable: false,
			format: (value) =>
				formatMoneyAmount(parseAmount(value as string | null))
		},
		{
			id: 'serviceTaxAmount',
			header: 'Tax',
			widthClass: 'w-24 min-w-[6rem]',
			filterable: false,
			format: (value) =>
				formatMoneyAmount(parseAmount(value as string | null))
		},
		{
			id: 'serviceUnit',
			header: 'Unit',
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (value) => value ?? 1
		},
		{
			id: 'lineTotal',
			header: 'Total',
			widthClass: 'w-28 min-w-[7rem]',
			filterable: false,
			format: (value) => formatMoneyAmount(Number(value ?? 0))
		},
		{
			id: 'nursingCompleteTime',
			header: 'Nursing Complete Time',
			widthClass: 'w-56 min-w-[14rem]',
			filterable: false,
			format: (value) => formatDateTime(value as string | null)
		},
		{
			id: 'isUrgent',
			header: 'Urgent',
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (value) => ((value as boolean | null) ? 'Yes' : 'No')
		},
		{
			id: 'instruction',
			header: 'Instruction',
			widthClass: 'w-56 min-w-[14rem]',
			filterable: false,
			format: (value) =>
				(value as string | null | undefined)?.trim() || '—'
		}
	];

	async function printNursingComplete() {
		if (!visitId || !visit || !hospitalId) {
			toastService.addToast(
				'Select a visit to print.',
				StatusColorEnum.WARNING
			);
			return;
		}

		isPrinting = true;
		try {
			const bootstrap = await fetchDocumentPrintBootstrap(hospitalId, {
				documentTypeId: DocumentTypeId.NURSING_COMPLETE_PRINT,
				documentId: selectedPrintDocumentId
			});
			if (!bootstrap.document?.documentText) {
				toastService.addToast(
					'Print template not found. Run DB seed or create document code NURSING_COMPLETE_PRINT.',
					StatusColorEnum.ERROR
				);
				return;
			}

			const visitFullRes = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/nursing-complete?mode=visit.get&visitId=${visitId}`
			);
			if (!visitFullRes.ok)
				throw new Error(`Visit load failed (${visitFullRes.status})`);
			const visitFull = await visitFullRes.json();
			const patientId = visitFull?.patient?.id;
			if (!visitFull || !patientId) {
				toastService.addToast(
					'Visit or patient data missing.',
					StatusColorEnum.ERROR
				);
				return;
			}

			const printRows = await fetchVisitServiceLinePrintRows({
				visitId,
				hospitalId
			});
			const tableHtml = buildVisitServiceLinesTableHtml(printRows);
			const printOpts = {
				visit: visitFull,
				printBy: printByName,
				extraPlaceholders: {
					'{{visit_service_lines_table}}': tableHtml
				},
				iframeId: 'nursing-complete-print-iframe'
			};

			await printFromDocumentMasterBootstrap(bootstrap, printOpts);

			try {
				const htmlPdf = buildPrintHtmlFromDocumentMasterBootstrap(
					bootstrap,
					printOpts,
					'browser'
				);
				const blob = await htmlStringToPdfBlob(htmlPdf);
				const safeBase =
					`nursing-complete-${visit.visitNo || visitId}-${Date.now()}`
						.replace(/[^\w.-]+/g, '_')
						.slice(0, 120);
				const url = await uploadPatientAttachmentPdf(
					blob,
					`${safeBase}.pdf`
				);
				await persistEmrPrintPdf({
					hospitalId,
					patientId,
					visitId,
					documentId: bootstrap.document!.id,
					fileUrl: url,
					attachmentDescription: `Nursing complete print (visit ${visit.visitNo ?? visitId})`
				});
				toastService.addToast(
					'PDF saved to patient attachments and tagged.',
					StatusColorEnum.SUCCESS
				);
			} catch (saveErr) {
				console.error('Nursing print PDF save failed', saveErr);
				toastService.addToast(
					'Printed, but saving PDF to the patient record failed.',
					StatusColorEnum.WARNING
				);
			}
		} catch (err) {
			console.error('Nursing print failed', err);
			toastService.addToast(
				'Failed to prepare print',
				StatusColorEnum.ERROR
			);
		} finally {
			isPrinting = false;
		}
	}

	async function handleComplete(row: NursingCompleteRow) {
		try {
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/nursing-complete`,
				{
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						mode: 'nursingComplete.mark',
						id: row.id
					})
				}
			);
			if (!res.ok) throw new Error(`Mark failed (${res.status})`);
			toastService.addToast(
				'Nursing complete time marked',
				StatusColorEnum.SUCCESS
			);
			await fetchNursingComplete({ force: true });
		} catch (error) {
			console.error('Failed to mark nursing complete', error);
			toastService.addToast(
				'Failed to mark complete',
				StatusColorEnum.ERROR
			);
		}
	}

	async function handleCompleteNextBatch() {
		if (!visitId || !hospitalId || nursingIncompleteCount === 0)
			return;
		isBatchCompleting = true;
		try {
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/nursing-complete`,
				{
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						mode: 'nursingComplete.markBatch',
						visitId,
						batchSize: pageSizeNumber,
						statusId: statusFilterDetailStatusId()
					})
				}
			);
			if (!res.ok) throw new Error(`Batch failed (${res.status})`);
			const { markedCount, remainingIncompleteCount } =
				await res.json();
			if (markedCount === 0) {
				toastService.addToast(
					'No lines could be marked complete.',
					StatusColorEnum.WARNING
				);
			} else if (remainingIncompleteCount > 0) {
				toastService.addToast(
					`Marked ${markedCount} complete (${remainingIncompleteCount} still incomplete — use Complete next batch again).`,
					StatusColorEnum.SUCCESS
				);
			} else {
				toastService.addToast(
					`Marked ${markedCount} complete. All filtered lines are done.`,
					StatusColorEnum.SUCCESS
				);
			}
			nursingIncompleteCount = remainingIncompleteCount;
			await fetchNursingComplete({ force: true });
		} catch (error) {
			console.error('Failed batch nursing complete', error);
			toastService.addToast(
				'Failed to complete batch',
				StatusColorEnum.ERROR
			);
		} finally {
			isBatchCompleting = false;
		}
	}
</script>

<div class="relative flex flex-col gap-4">
	{#if isPrinting}
		<div
			class="print-loading-overlay"
			role="status"
			aria-live="polite"
			aria-label="Preparing print and save"
		>
			<WashDataLoading  label="Preparing print and PDF…"  />
		</div>
	{/if}
	{#if !visitId}
		<WashAlert
			type={StatusColorEnum.INFO}
			message="Choose a visit using the=&quot;Choose Visit&quot; button above to view nursing complete items."
			className="z-0"
		/>
	{:else if !visit && !isLoading}
		<WashAlert
			type={StatusColorEnum.WARNING}
			message="Visit not found."
		/>
	{:else if !visit}
		<WashAlert
			type={StatusColorEnum.WARNING}
			message="Visit not found."
		/>
	{:else}
		<div class={TableEnum.HEIGHT}>
			<MenziesTable
				title="Nursing Complete"
				description={`Service items and charges for this visit${visit.visitNo ? ` (Visit: ${visit.visitNo})` : ''}`}
				{rows}
				{columns}
				{isLoading}
				bind:pageSize={pageSizeStr}
				bind:currentPage
				totalRowCount={totalRows}
				showRefreshButton={true}
				refreshTooltip="Refresh data"
				emptyMessage="No service items found for this visit yet."
				showRowActions={true}
				actionsHeader="Actions"
				actionsVariant="none"
				enableColumnFilters={true}
				columnFilters={tableFilters}
				on:refresh={() => fetchNursingComplete({ force: true })}
				on:pageSizeChange={() => {
					if (!initialized) return;
					currentPage = 1;
					fetchNursingComplete();
				}}
				on:pageChange={() => {
					if (!initialized) return;
					fetchNursingComplete();
				}}
				on:filtersChange={(event) => {
					if (filterDebounceTimeout) {
						clearTimeout(filterDebounceTimeout);
					}
					tableFilters = event.detail.filters;
					if (!initialized) return;
					currentPage = 1;
					filterDebounceTimeout = setTimeout(() => {
						fetchNursingComplete();
					}, 350);
				}}
			>
				{#snippet headerActions()}
					<div class="flex flex-wrap items-center gap-2 text-sm">
						{#if hospitalId}
							<PrintDocumentTemplatePicker
								{hospitalId}
								documentTypeId={DocumentTypeId.NURSING_COMPLETE_PRINT}
								bind:selectedDocumentId={selectedPrintDocumentId}
							/>
						{/if}
						<span class="rounded bg-base-200 px-2 py-1"
							>Subtotal: {formatMoneyAmount(subtotal)}</span
						>
						<span class="rounded bg-base-200 px-2 py-1"
							>Tax: {formatMoneyAmount(totalTax)}</span
						>
						<span class="rounded bg-primary/20 px-2 py-1 font-semibold"
							>Grand Total: {formatMoneyAmount(grandTotal)}</span
						>
						<WashButton
							className="btn-outline btn-sm"
							onClick={printNursingComplete}
							disabled={!canPrintNursing}
						>
							<LucidePrinter className="mr-1 size-4" />
							Print
						</WashButton>
						{#if nursingIncompleteCount > 1}
							<WashButton
								className="btn-primary btn-sm"
								onClick={handleCompleteNextBatch}
								disabled={!canCompleteNextBatch}
							>
								<LucideCircleCheck className="mr-1 size-4" />
								Complete next batch (up to {pageSizeNumber})
							</WashButton>
						{/if}
					</div>
				{/snippet}
				{#snippet rowActions(row, rowIndex)}
					{@const typedRow = row as NursingCompleteRow}
					{#if typedRow.nursingCompleteTime}
						<span class="badge badge-sm badge-success">Completed</span>
					{:else}
						<MenziesTableIconAction
							tooltipText="Complete"
							color="primary"
							onClick={() => handleComplete(typedRow)}
						>
							{#snippet icon()}
								<LucideCircleCheck className="size-4" />
							{/snippet}
						</MenziesTableIconAction>
					{/if}
				{/snippet}
			</MenziesTable>
		</div>
	{/if}
</div>

<style>
	.print-loading-overlay {
		position: fixed;
		inset: 0;
		z-index: 9990;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(0, 0, 0, 0.4);
		backdrop-filter: blur(2px);
	}
</style>
