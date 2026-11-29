<script lang="ts">
import { VisitState } from '$lib/state/visit.state.svelte';
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';
import { visitIdStrFromUrlOrState } from '$lib/util/medora-visit-scope.util';

	import { parseUuid } from '$lib/util/id.util';
	import { page } from '$app/state';
	import WashCard from '$lib/component/wash/card/WashCard.svelte';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import LucidePrinter from '$lib/component/own/library/lucide/LucidePrinter.svelte';
	import LucideFileText from '$lib/component/own/library/lucide/LucideFileText.svelte';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import type { ClinicalDocumentRow } from '$lib/model/type/medora/document-print.type';
	import {
		buildVisitServiceLinesTableHtml,
		type VisitLike
	} from '$lib/util/document-placeholder.util';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { buildClinicalFormPrintHtml } from '$lib/util/clinical-form-print.util.svelte';
	import { printHtmlInIframe } from '$lib/util/document-master-print.util.svelte';
	import { persistEmrPrintPdf } from '$lib/util/emr-print-persist.util';
	import {
		htmlStringToPdfBlob,
		uploadPatientAttachmentPdf
	} from '$lib/util/html-to-pdf.util';
	import { fetchVisitServiceLinePrintRows } from '$lib/util/visit-service-lines-print.util';
	import { createActionLock } from '$lib/util/action-lock.util.svelte';
	import { m } from '$lib/paraglide/messages';
	import { ClinicalDocumentSectionEnum } from '$lib/model/enum/clinical-document-section.enum';
	import { printByFromPage } from '$lib/tool/emr/document-master-client-print.util';

	const toastService = new ToastService();
	const lifeCycleUtil = new LifeCycleUtil();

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
			: ''
	);
	let visit = $state<VisitLike | null>(null);
	let documents = $state<ClinicalDocumentRow[]>([]);
	let textPlaceholders = $state<Record<string, string>>({});
	let isLoading = $state(false);
	let isPrinting = $state(false);
	let savingDocumentId = $state<number | null>(null);
	const printLock = createActionLock();
	let lastLoadedVisitId = '';
	let serviceLinesTableHtml = $state('');

	const printByName = $derived(printByFromPage(page));

	const consentDocuments = $derived(
		documents.filter(
			(d) => d.clinicalSection === ClinicalDocumentSectionEnum.CONSENT
		)
	);
	const instructionDocuments = $derived(
		documents.filter(
			(d) =>
				d.clinicalSection === ClinicalDocumentSectionEnum.INSTRUCTION
		)
	);
	const formDocuments = $derived(
		documents.filter(
			(d) =>
				d.clinicalSection === ClinicalDocumentSectionEnum.FORM ||
				d.clinicalSection === ClinicalDocumentSectionEnum.CERTIFICATE
		)
	);

	const canAct = $derived(
		!isPrinting &&
			savingDocumentId == null &&
			!!visitId &&
			visit !== null
	);

	async function fetchAllData(opts?: {
		signal?: AbortSignal;
		isCancelled?: () => boolean;
	}) {
		isLoading = true;
		try {
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/clinical-document?mode=bootstrap&visitId=${visitId}`,
				{ signal: opts?.signal }
			);
			if (!res.ok) throw new Error(`Failed to load (${res.status})`);
			const payload = (await res.json()) as {
				visit?: VisitLike | null;
				documents?: ClinicalDocumentRow[];
				textPlaceholders?: Record<string, string>;
			};
			if (opts?.isCancelled?.()) return;

			if (visitId) visit = payload.visit ?? null;
			documents = Array.isArray(payload.documents)
				? payload.documents
				: [];
			textPlaceholders = payload.textPlaceholders ?? {};

			if (visitId && payload.visit?.hospitalId) {
				const printRows = await fetchVisitServiceLinePrintRows({
					visitId,
					hospitalId: payload.visit.hospitalId
				});
				if (opts?.isCancelled?.()) return;
				serviceLinesTableHtml =
					buildVisitServiceLinesTableHtml(printRows);
			} else {
				serviceLinesTableHtml = '';
			}
		} catch (err) {
			if (opts?.isCancelled?.()) return;
			if (err instanceof DOMException && err.name === 'AbortError') return;
			console.error('Failed to fetch data', err);
		} finally {
			if (!opts?.isCancelled?.()) isLoading = false;
		}
	}

	let mounted = $state(false);

	lifeCycleUtil.onMount(() => {
		mounted = true;
		fetchAllData();
	});

	$effect(() => {
		if (!mounted) return;

		if (visitId !== lastLoadedVisitId) {
			let cancelled = false;
			const ac = new AbortController();
			void (async () => {
				await fetchAllData({
					signal: ac.signal,
					isCancelled: () => cancelled
				});
				// Only a finished load counts: a superseded attempt aborts before this.
				if (!cancelled) lastLoadedVisitId = visitId;
			})();
			return () => {
				cancelled = true;
				ac.abort();
			};
		}
	});

	lifeCycleUtil.onDestroy(() => {
		mounted = false;
	});

	function buildPrintHtml(
		doc: ClinicalDocumentRow,
		variant: 'browser' | 'pdfRaster' = 'browser'
	) {
		return buildClinicalFormPrintHtml({
			doc,
			visit,
			textPlaceholders,
			printBy: printByName,
			serviceLinesTableHtml,
			variant
		});
	}

	async function printDocument(doc: ClinicalDocumentRow) {
		if (visitId && !visit) {
			toastService.addToast(
				'Visit data not loaded yet. Please wait.',
				StatusColorEnum.ERROR
			);
			return;
		}
		await printLock.run(async () => {
			isPrinting = true;
			try {
				const htmlBrowser = buildPrintHtml(doc, 'browser');
				await printHtmlInIframe(htmlBrowser, {
					iframeId: 'clinical-document-print-iframe'
				});
			} catch (err) {
				console.error('Print failed', err);
				toastService.addToast(
					'Failed to prepare document for print',
					StatusColorEnum.ERROR
				);
			} finally {
				isPrinting = false;
			}
		});
	}

	async function saveDocument(doc: ClinicalDocumentRow) {
		if (!visitId || !visit || !hospitalId) {
			toastService.addToast(
				'Select a visit to save.',
				StatusColorEnum.WARNING
			);
			return;
		}

		const patientId = visit.patient?.id;
		if (!patientId) {
			toastService.addToast(
				'Patient data missing.',
				StatusColorEnum.ERROR
			);
			return;
		}

		savingDocumentId = doc.id;
		try {
			const htmlPdf = buildPrintHtml(doc, 'browser');
			const blob = await htmlStringToPdfBlob(htmlPdf);
			const label =
				doc.documentNumber?.replace(/[^\w.-]+/g, '_').slice(0, 60) ||
				`clinical-form-${doc.id}`;
			const safeBase =
				`${label}-${visit.visitNo || visitId}-${Date.now()}`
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
				documentId: doc.id,
				fileUrl: url,
				attachmentDescription: `${doc.documentNumber ?? 'Clinical form'} (visit ${visit.visitNo ?? visitId})`
			});
			toastService.addToast(
				m.clinical_document_save_success(),
				StatusColorEnum.SUCCESS
			);
		} catch (err) {
			console.error('Clinical form save failed', err);
			toastService.addToast(
				m.clinical_document_save_failed(),
				StatusColorEnum.ERROR
			);
		} finally {
			savingDocumentId = null;
		}
	}

	function isSavingDoc(doc: ClinicalDocumentRow): boolean {
		return savingDocumentId === doc.id;
	}
</script>

{#snippet documentActions(
	doc: ClinicalDocumentRow,
	accentClass: string,
	accentTooltip: string
)}
	<div class="flex shrink-0 items-center gap-1">
		<WashButton
			type="button"
			
			className="btn-outline {accentClass}"
			onClick={() => saveDocument(doc)}
			disabled={!canAct}
			loading={isSavingDoc(doc)}
		>
			{m.save()}
		</WashButton>
		<div
			class="tooltip tooltip-left {accentTooltip}"
			data-tip={m.nursing_case_sheet_print()}
		>
			<button
				type="button"
				class="btn btn-ghost btn-sm btn-square {accentClass}"
				class:cursor-pointer={canAct}
				class:cursor-not-allowed={!canAct}
				onclick={() => printDocument(doc)}
				aria-label={m.nursing_case_sheet_print()}
				disabled={!canAct}
			>
				<LucidePrinter className="w-4 h-4" />
			</button>
		</div>
	</div>
{/snippet}

{#snippet documentList(
	docs: ClinicalDocumentRow[],
	emptyLabel: string,
	fallbackPrefix: string,
	accentClass: string,
	accentTooltip: string
)}
	<ul class="flex flex-col gap-0.5 p-2">
		{#if docs.length === 0}
			<li class="min-w-0 px-2 py-2">
				<span class="text-sm text-base-content/50">{emptyLabel}</span>
			</li>
		{:else}
			{#each docs as doc (doc.id)}
				{@const rowTitle =
					doc.documentNumber || `${fallbackPrefix} #${doc.id}`}
				<li class="min-w-0">
					<div
						class="flex min-w-0 w-full items-center gap-2 px-2 py-2"
					>
						<span
							class="min-w-0 flex-1 truncate text-sm"
							title={rowTitle}
						>
							{rowTitle}
						</span>
						{@render documentActions(doc, accentClass, accentTooltip)}
					</div>
				</li>
			{/each}
		{/if}
	</ul>
{/snippet}

{#snippet documentCard(
	heading: string,
	docs: ClinicalDocumentRow[],
	iconClass: string,
	emptyLabel: string,
	fallbackPrefix: string,
	accentClass: string,
	accentTooltip: string
)}
	<WashCard className="min-w-0 overflow-hidden bg-base-100">
		<div class="border-b border-base-300 p-4">
			<h3 class="flex items-center gap-2 text-lg font-semibold">
				<LucideFileText className="w-5 h-5 {iconClass}" />
				{heading}
			</h3>
			<p class="mt-1 text-sm text-base-content/60">
				{docs.length} document{docs.length !== 1 ? 's' : ''} available
			</p>
		</div>
		{@render documentList(
			docs,
			emptyLabel,
			fallbackPrefix,
			accentClass,
			accentTooltip
		)}
	</WashCard>
{/snippet}

<div class="relative flex min-w-0 flex-col gap-4 p-3 sm:p-4">
	{#if isPrinting}
		<div
			class="print-loading-overlay"
			role="status"
			aria-live="polite"
			aria-label="Preparing print"
		>
			<WashDataLoading  label="Preparing print…"  />
		</div>
	{/if}
	{#if !visitId}
		<WashCard className="min-w-0 p-6">
			<div class="text-center text-base-content/70">
				<LucideFileText
					className="w-12 h-12 mx-auto mb-4 opacity-50"
				/>
				<p>
					Please select a patient visit to view clinical documents.
				</p>
			</div>
		</WashCard>
	{:else}
		<div
			class="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
			class:opacity-60={isLoading}
			class:pointer-events-none={isLoading}
			aria-busy={isLoading}
		>
			{#if isLoading}
				<div
					class="no-print col-span-full flex items-center gap-2 text-sm text-base-content/70"
				>
					<WashDataLoading  label="Loading documents…" />
				</div>
			{/if}
			{@render documentCard(
				'Consent Forms',
				consentDocuments,
				'text-primary',
				'No consent forms available',
				'Consent',
				'text-primary',
				'tooltip-primary'
			)}
			{@render documentCard(
				'Instruction Forms',
				instructionDocuments,
				'text-info',
				'No instruction forms available',
				'Instruction',
				'text-info',
				'tooltip-info'
			)}
			{@render documentCard(
				'Forms',
				formDocuments,
				'text-success',
				'No forms available',
				'Form',
				'text-success',
				'tooltip-success'
			)}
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
