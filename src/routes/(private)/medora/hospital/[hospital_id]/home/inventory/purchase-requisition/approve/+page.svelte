<script lang="ts">
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';

	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashCard from '$lib/component/wash/card/WashCard.svelte';
	import WashCardBody from '$lib/component/wash/card/body/WashCardBody.svelte';
	import WashCardBodyTitle from '$lib/component/wash/card/body/title/WashCardBodyTitle.svelte';
	import WashTooltip from '$lib/component/wash/tooltip/WashTooltip.svelte';
	import LucideArrowLeft from '$lib/component/own/library/lucide/LucideArrowLeft.svelte';
	import LucideX from '$lib/component/own/library/lucide/LucideX.svelte';
	import MenziesTable, {
		type MenziesTableColumn
	} from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import InventoryTableTextCell from '$lib/component/own/local/private/medora/inventory/InventoryTableTextCell.svelte';
	import { TableEnum } from '$lib/model/enum/table.enum';
	import { m } from '$lib/paraglide/messages';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import { toastError, toastLine } from '$lib/util/toast-copy.util';
	import {
		InvApprovalActionEnum,
		InvPrStatusTaggingEnum
	} from '$lib/model/enum/db-link';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import { medoraHospitalPageUrl } from '$lib/model/enum/routes.enum';
	import {
		formatPurchaseQtyCellWithIssueEquivalent,
		itemUnitMastersResponseToCatalog
	} from '$lib/tool/inventory/format-line-item-metric-tile-value.util';
	import { userFacingDetailFromResponse } from '$lib/util/user-facing-error.util';
	import { canApprovePr } from '$lib/tool/inventory/pr-workflow.util';

	const toastService = new ToastService();

	const hospitalId = $derived(
		typeof page.params.hospital_id === 'string'
			? page.params.hospital_id
			: ''
	);
	const prId = $derived(page.url.searchParams.get('prId') ?? '');

	const prListPath = $derived(
		medoraHospitalPageUrl(
			hospitalId,
			'/medora/home/inventory/purchase-requisition' as any
		)
	);

	type PrLine = {
		id: number;
		itemId: number;
		quantity: string;
		requestedQuantity?: string | null;
		unitId: number;
		itemName?: string | null;
		qtyRemaining?: string | null;
		itemUnitMasterId?: number | null;
		itemUnitMasterConversion?: string | null;
		pendingPrPurchaseQty?: string | null;
		pendingPoPurchaseQty?: string | null;
	};

	type LogRow = {
		id: number;
		level: number;
		action: number;
		remarks: string | null;
		approvedBy: string;
		approvedByName?: string | null;
		createdAt: string;
	};

	type PrDetail = {
		id: string;
		fromStoreId: number;
		toStoreId: number;
		fromStoreName?: string | null;
		toStoreName?: string | null;
		statusTaggingId: number;
		statusName?: string | null;
		currentLevel: number;
		remarks: string | null;
		lines: PrLine[];
	};

	let detail = $state<PrDetail | null>(null);
	let loading = $state(false);
	let remarks = $state('');
	/** Editable approved quantity per line when PR is pending (defaults to requested). */
	let lineApprovedQtyDraft = $state<Record<number, string>>({});
	let iumCatalogById = $state(new Map());

	function actionLabel(a: number): string {
		if (a === InvApprovalActionEnum.APPROVED)
			return m.inv_approval_action_approved();
		if (a === InvApprovalActionEnum.REJECTED)
			return m.inv_approval_action_rejected();
		return String(a);
	}

	function lineRequestedQty(ln: PrLine): string {
		return String(ln.requestedQuantity ?? ln.quantity).trim();
	}

	function syncApprovedDrafts(d: PrDetail) {
		const next: Record<number, string> = {};
		for (const ln of d.lines) {
			next[ln.id] = String(ln.quantity);
		}
		lineApprovedQtyDraft = next;
	}

	async function load(opts?: {
		signal?: AbortSignal;
		isCancelled?: () => boolean;
	}) {
		if (!hospitalId || !prId) return;
		loading = true;
		try {
			const init = { method: 'GET' as const, signal: opts?.signal };
			const [res, iumRes] = await Promise.all([
				fetch(
					`/api/medora/hospital/${hospitalId}/home/inventory/purchase-requisition?id=${encodeURIComponent(prId)}`,
					init
				),
				fetch(
					`/api/medora/hospital/${hospitalId}/home/inventory-setup/item-master?mode=itemUnitMasters`,
					init
				)
			]);
			if (opts?.isCancelled?.()) return;
			if (iumRes.ok) {
				const iumRows = (await iumRes.json()) as {
					id: number;
					purchaseConversionFactor?: string | number | null;
					issueConversionFactor?: string | number | null;
					issueUnitName?: string | null;
				}[];
				iumCatalogById = itemUnitMastersResponseToCatalog(iumRows);
			} else {
				iumCatalogById = new Map();
			}
			if (opts?.isCancelled?.()) return;
			if (!res.ok) throw new Error(String(res.status));
			const j = (await res.json()) as PrDetail | null;
			if (opts?.isCancelled?.()) return;
			detail = j;
			if (j) syncApprovedDrafts(j);
		} catch (e) {
			if (e instanceof DOMException && e.name === 'AbortError') return;
			if (opts?.isCancelled?.()) return;
			toastError(
				toastService,
				m.entity_purchase_requisition(),
				m.toast_action_loaded_failed(),
				e
			);
		} finally {
			if (!opts?.isCancelled?.()) loading = false;
		}
	}

	function buildLineAdjustments():
		| { lineId: number; quantity: string }[]
		| undefined {
		if (!detail) return undefined;
		const adj: { lineId: number; quantity: string }[] = [];
		for (const ln of detail.lines) {
			const requested = lineRequestedQty(ln);
			const approved = (lineApprovedQtyDraft[ln.id] ?? '').trim();
			if (approved && approved !== requested) {
				adj.push({ lineId: ln.id, quantity: approved });
			}
		}
		return adj.length ? adj : undefined;
	}

	function prAllowsLineClose(): boolean {
		if (!detail) return false;
		// Demand close is not allowed for cancelled PR.
		return (
			detail.statusTaggingId !== InvPrStatusTaggingEnum.CANCELLED
		);
	}

	function isLineClosable(line: PrLine): boolean {
		const rem = Number(line.qtyRemaining);
		if (!Number.isFinite(rem)) return false;
		return rem > 0;
	}

	async function closeLine(lineId: number) {
		if (!hospitalId || !prId) return;
		if (!confirm(m.inv_pr_close_line_confirm())) return;
		loading = true;
		try {
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/inventory/purchase-requisition/close-line`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ prId, lineId })
				}
			);
			if (!res.ok) {
				const t = await userFacingDetailFromResponse(res);
				toastService.addToast(
					'Action failed',
					StatusColorEnum.ERROR, t
				);
				return;
			}
			const j = (await res.json()) as PrDetail;
			detail = j;
			syncApprovedDrafts(j);
			toastService.addSuccessToast(m.inv_pr_close_line_success());
		} catch (e) {
			toastService.addErrorToast('Action failed', e);
		} finally {
			loading = false;
		}
	}

	async function act(action: number) {
		if (!hospitalId || !prId) return;
		loading = true;
		try {
			const lineAdjustments =
				action === InvApprovalActionEnum.APPROVED
					? buildLineAdjustments()
					: undefined;
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/inventory/purchase-requisition/approve`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						prId,
						action,
						remarks: remarks.trim() || null,
						...(lineAdjustments ? { lineAdjustments } : {})
					})
				}
			);
			if (!res.ok) {
				const t = await userFacingDetailFromResponse(res);
				toastService.addToast(
					toastLine(
						m.entity_purchase_requisition(),
						m.toast_action_failed()
					),
					StatusColorEnum.ERROR, t
				);
				return;
			}
			const j = (await res.json()) as PrDetail;
			detail = j;
			syncApprovedDrafts(j);
			remarks = '';
		} catch (e) {
			toastError(
				toastService,
				m.entity_purchase_requisition(),
				m.toast_action_failed(),
				e
			);
		} finally {
			loading = false;
		}
	}

	async function resubmit() {
		if (!hospitalId || !prId) return;
		loading = true;
		try {
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/inventory/purchase-requisition/resubmit`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ prId })
				}
			);
			if (!res.ok) {
				const t = await userFacingDetailFromResponse(res);
				toastService.addToast(
					toastLine(
						m.entity_purchase_requisition(),
						m.toast_action_failed()
					),
					StatusColorEnum.ERROR, t
				);
				return;
			}
			const j = (await res.json()) as PrDetail;
			detail = j;
			syncApprovedDrafts(j);
		} catch (e) {
			toastError(
				toastService,
				m.entity_purchase_requisition(),
				m.toast_action_failed(),
				e
			);
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void prId;
		void hospitalId;
		let cancelled = false;
		const ac = new AbortController();
		void load({ signal: ac.signal, isCancelled: () => cancelled });
		return () => {
			cancelled = true;
			ac.abort();
		};
	});

	const lineColumns = $derived.by((): MenziesTableColumn<PrLine>[] => {
		const cat = iumCatalogById;
		const pending =
			detail != null && canApprovePr(detail.statusTaggingId);
		const requestedCol: MenziesTableColumn<PrLine> = {
			id: 'requestedQty',
			header: m.inv_pr_line_requested_qty(),
			field: 'requestedQuantity',
			widthClass: 'w-32',
			format: (_v, row) =>
				formatPurchaseQtyCellWithIssueEquivalent(
					{
						quantity: lineRequestedQty(row),
						itemUnitMasterId: row.itemUnitMasterId,
						iumList: []
					},
					cat
				)
		};
		const pendingPrCol: MenziesTableColumn<PrLine> = {
			id: 'pendingPrPurchaseQty',
			header: m.inv_pr_line_metric_pending_pr_qty(),
			field: 'pendingPrPurchaseQty',
			widthClass: 'w-36',
			format: (_v, row) => {
				const raw = row.pendingPrPurchaseQty;
				if (raw == null || String(raw).trim() === '') return '—';
				return formatPurchaseQtyCellWithIssueEquivalent(
					{
						quantity: String(raw).trim(),
						itemUnitMasterId: row.itemUnitMasterId,
						iumList: []
					},
					cat
				);
			}
		};
		const pendingPoCol: MenziesTableColumn<PrLine> = {
			id: 'pendingPoPurchaseQty',
			header: m.inv_po_line_metric_pending_po_qty(),
			field: 'pendingPoPurchaseQty',
			widthClass: 'w-36',
			format: (_v, row) => {
				const raw = row.pendingPoPurchaseQty;
				if (raw == null || String(raw).trim() === '') return '—';
				return formatPurchaseQtyCellWithIssueEquivalent(
					{
						quantity: String(raw).trim(),
						itemUnitMasterId: row.itemUnitMasterId,
						iumList: []
					},
					cat
				);
			}
		};
		const approvedCol: MenziesTableColumn<PrLine> = pending
			? {
					id: 'approvedQty',
					header: m.inv_pr_approve_approved_qty(),
					field: 'quantity',
					widthClass: 'w-36',
					cellComponentGetter: (row) => ({
						component: InventoryTableTextCell,
						props: {
							value:
								lineApprovedQtyDraft[row.id] ?? String(row.quantity),
							onValueChange: (v: string) => {
								lineApprovedQtyDraft[row.id] = v;
								lineApprovedQtyDraft = { ...lineApprovedQtyDraft };
							}
						}
					})
				}
			: {
					id: 'approvedQty',
					header: m.inv_pr_approve_approved_qty(),
					field: 'quantity',
					widthClass: 'w-36',
					format: (_v, row) =>
						formatPurchaseQtyCellWithIssueEquivalent(
							{
								quantity: String(row.quantity).trim(),
								itemUnitMasterId: row.itemUnitMasterId,
								iumList: []
							},
							cat
						)
				};
		return [
			{
				id: 'itemName',
				header: m.inv_common_item(),
				field: 'itemName',
				format: (_v, row) => row.itemName ?? '—'
			},
			{
				id: 'conversion',
				header: m.inv_pr_line_select_conversion(),
				field: 'itemUnitMasterConversion',
				widthClass: 'min-w-[10rem]',
				format: (_v, row) =>
					row.itemUnitMasterConversion?.trim() || '—'
			},
			requestedCol,
			pendingPrCol,
			pendingPoCol,
			approvedCol,
			{
				id: 'qtyRemaining',
				header: m.inv_pr_line_open_for_po(),
				field: 'qtyRemaining',
				widthClass: 'w-36',
				format: (_v, row) => {
					const q = row.qtyRemaining;
					if (q == null || String(q).trim() === '') return '—';
					return formatPurchaseQtyCellWithIssueEquivalent(
						{
							quantity: String(q).trim(),
							itemUnitMasterId: row.itemUnitMasterId,
							iumList: []
						},
						cat
					);
				}
			}
		];
	});
</script>

<WashCard>
	<WashCardBody>
		<div class="mb-4 flex items-center gap-2">
			<WashTooltip
				tooltipText={m.inv_common_back_to_list()}
				className="tooltip-ghost"
			>
				<WashButton
					type="button"
					className="btn-xs btn-ghost btn-square"
					onClick={() => void goto(resolve(prListPath as any))}
				>
					<LucideArrowLeft className="size-4" />
				</WashButton>
			</WashTooltip>
			<WashCardBodyTitle className="mb-0">
				{m.inv_page_pr_approve_title()}
			</WashCardBodyTitle>
		</div>
		{#if !prId}
			<p class="text-sm text-base-content/70">
				{m.inv_pr_approve_need_prId()}
			</p>
		{:else if loading && !detail}
			<WashDataLoading />
		{:else if detail}
			<div class="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
				<div class="space-y-2 rounded-lg bg-base-200 p-4 text-sm">
					<div class="flex flex-col gap-1">
						<div
							class="flex justify-between border-b border-base-300 pb-1"
						>
							<span class="opacity-70">From store:</span>
							<strong class="text-right font-medium"
								>{detail.fromStoreName ?? '—'}</strong
							>
						</div>
						<div
							class="flex justify-between border-b border-base-300 pb-1"
						>
							<span class="opacity-70">To store:</span>
							<strong class="text-right font-medium"
								>{detail.toStoreName ?? '—'}</strong
							>
						</div>
						<div
							class="flex justify-between border-b border-base-300 pb-1"
						>
							<span class="opacity-70">{m.status()}:</span>
							<strong class="text-right font-medium text-primary"
								>{detail.statusName ?? '—'}</strong
							>
						</div>
						<div class="flex justify-between pb-1">
							<span class="opacity-70">{m.inv_common_level()}:</span>
							<strong class="text-right font-medium"
								>{detail.currentLevel}</strong
							>
						</div>
					</div>
					{#if detail.remarks}
						<div class="mt-3 rounded bg-base-100 p-2 text-xs">
							<span class="opacity-70">{m.inv_common_remarks()}:</span
							>
							{detail.remarks}
						</div>
					{/if}
				</div>
				<div class="flex flex-col justify-end space-y-4">
					<label for="a11y-page-45ea17">{m.inv_common_remarks()}</label>
					<textarea
						class="textarea textarea-bordered h-[88px] w-full resize-none"
						bind:value={remarks}
						placeholder="Optional approval remarks..."
					 id="a11y-page-45ea17"></textarea>
				</div>
			</div>

			{#if canApprovePr(detail.statusTaggingId)}
				<div
					class="mb-6 rounded-lg border border-base-200 bg-base-100/50 p-4"
				>
					<div class="flex flex-wrap gap-2">
						<WashButton
							className="btn-primary"
							disabled={loading}
							onClick={() => act(InvApprovalActionEnum.APPROVED)}
						>
							{m.inv_btn_approve()}
						</WashButton>
						<WashButton
							className="btn-error btn-outline"
							disabled={loading}
							onClick={() => act(InvApprovalActionEnum.REJECTED)}
						>
							{m.inv_btn_reject()}
						</WashButton>
					</div>
				</div>
			{:else if detail.statusTaggingId === InvPrStatusTaggingEnum.REJECTED}
				<div class="mb-6">
					<WashButton
						className="btn-outline btn-primary"
						disabled={loading}
						onClick={() => resubmit()}
					>
						{m.inv_pr_resubmit()}
					</WashButton>
				</div>
			{/if}

			<div class="mt-4 mb-3 space-y-1">
				<h2 class="text-lg font-semibold text-base-content/90">
					{m.inv_pr_approve_lines()}
				</h2>
			</div>
			<div class={TableEnum.HEIGHT}>
				<MenziesTable
					columns={lineColumns}
					rows={detail.lines}
					isLoading={loading}
					showRowActions={true}
					actionsVariant="none"
					showRefreshButton={false}
					emptyMessage={m.inv_pr_approve_lines_empty()}
				>
					{#snippet rowActions(row)}
						<div class="flex flex-col items-center gap-1">
							{#if prAllowsLineClose() && isLineClosable(row)}
								<WashTooltip
									tooltipText={m.inv_pr_close_line()}
									className="tooltip-warning"
								>
									<WashButton
										className="btn-xs btn-ghost btn-square btn-warning"
										disabled={loading}
										onClick={() => void closeLine(row.id)}
									>
										<LucideX className="size-3.5" />
									</WashButton>
								</WashTooltip>
							{/if}
						</div>
					{/snippet}
				</MenziesTable>
			</div>
		{/if}
	</WashCardBody>
</WashCard>
