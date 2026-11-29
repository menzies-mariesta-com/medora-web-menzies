<script lang="ts">
import { VisitState } from '$lib/state/visit.state.svelte';
import { visitIdStrFromUrlOrState } from '$lib/util/medora-visit-scope.util';
	import { parseUuid } from '$lib/util/id.util';
	import { page } from '$app/state';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import WashAlert from '$lib/component/wash/alert/WashAlert.svelte';
	import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';
	import { dialogService } from '$lib/service/dialog.service.svelte';
	import { VitalRecordDialogState } from '$lib/state/vital-record-dialog.state.svelte';
	import LVitalRecordDialogContent from '$lib/component/own/local/private/medora/emr/LVitalRecordDialogContent.svelte';
	import type { PatientDiagnosisListRow } from '$lib/model/type/medora/ui-rows.type';
	import { DialogVariantEnum } from '$lib/model/enum/dialog.enum';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import MenziesTableEditDeleteActions from '$lib/component/own/library/menzies/table/MenziesTableEditDeleteActions.svelte';
	import {
		vitalTextClass,
		type VitalKey
	} from '$lib/config/vital.config';
	import { m } from '$lib/paraglide/messages';
	import { toastSuccess } from '$lib/util/toast-copy.util';
	import MenziesTable, {
		type MenziesTableColumn
	} from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import { TableEnum } from '$lib/model/enum/table.enum';
	import { AppEnum } from '$lib/model/enum/app.enum';
	import { StatusEnum } from '$lib/model/enum/db-link';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { TableRowEnum } from '$lib/model/enum/table-row.enum';
	import { formatMenziesTableDateTime } from '$lib/util/menzies-table-datetime.util';
	import { throwUserFacingHttpError } from '$lib/util/user-facing-error.util';
	import {
		isSupersededVisitFetch,
		shouldCommitNursingChartVisitLoad,
		type NursingChartVisitLoadOutcome
	} from '$lib/util/nursing-chart-visit-load.util';

	type PatientVitalWithVisit = PatientDiagnosisListRow & {
		visit?: { id: string; visitNo: string | null } | null;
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
	} | null>(null);
	let vitals = $state<PatientVitalWithVisit[]>([]);
	let currentPage = $state(1);
	let pageSizeStr = $state(`${AppEnum.DEFAULT_PAGE_SIZE_FOR_TABLE}`);
	let isLoadingVisit = $state(false);
	let isLoadingVitals = $state(false);
	let totalVitals = $state(0);
	let tableFilters = $state<Record<string, string>>({
		status: String(StatusEnum.ACTIVE)
	});
	let filterDebounceTimeout: ReturnType<typeof setTimeout> | null =
		null;
	let lastLoadedVisitKey = '';
	let lastHandledPageSize = $state(
		`${AppEnum.DEFAULT_PAGE_SIZE_FOR_TABLE}`
	);
	/** Cache key of the last *completed* vitals read; set after success so an aborted read retries. */
	let lastVitalsFetchKey = '';
	let mounted = $state(false);
	const toastService = new ToastService();
	const lifeCycleUtil = new LifeCycleUtil();

	function apiBase(): string {
		return hospitalId
			? `/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/vital`
			: '';
	}

	async function apiGet<T>(url: string, signal?: AbortSignal): Promise<T> {
		const res = await fetch(url, { signal });
		if (!res.ok) {
			const text = await res.text().catch(() => '');
			throw new Error(text || res.statusText);
		}
		return (await res.json()) as T;
	}

	lifeCycleUtil.onMount(() => {
		mounted = true;
	});

	lifeCycleUtil.onDestroy(() => {
		mounted = false;
		if (filterDebounceTimeout) clearTimeout(filterDebounceTimeout);
	});

	async function openRecordDialog() {
		if (!visit?.patientId || !visit?.hospitalId || !visitId) return;
		VitalRecordDialogState.patientId = visit.patientId;
		VitalRecordDialogState.hospitalId = visit.hospitalId;
		VitalRecordDialogState.visitId = visitId;
		VitalRecordDialogState.vitalId = null;
		try {
			const result = await dialogService.open<{ saved?: boolean }>({
				title: 'Record new vitals',
				component: LVitalRecordDialogContent,
				fullScreen: false,
				modalClassName:
					'max-w-7xl w-[95vw] max-h-[90vh] overflow-y-auto',
				onClose: () => {
					VitalRecordDialogState.patientId = null;
					VitalRecordDialogState.hospitalId = null;
					VitalRecordDialogState.visitId = null;
					VitalRecordDialogState.vitalId = null;
				}
			});
			if (
				result?.confirmed &&
				result.data?.saved &&
				visit?.patientId &&
				visit?.hospitalId
			) {
				await fetchVitals(visit.patientId, visit.hospitalId, {
					force: true
				});
			}
		} finally {
			VitalRecordDialogState.patientId = null;
			VitalRecordDialogState.hospitalId = null;
			VitalRecordDialogState.visitId = null;
			VitalRecordDialogState.vitalId = null;
		}
	}

	async function openEditDialog(v: PatientVitalWithVisit) {
		if (!v.patientId || !v.hospitalId || !v.visitId) return;
		VitalRecordDialogState.patientId = v.patientId;
		VitalRecordDialogState.hospitalId = v.hospitalId;
		VitalRecordDialogState.visitId = v.visitId;
		VitalRecordDialogState.vitalId = v.id;
		try {
			const result = await dialogService.open<{ saved?: boolean }>({
				title: 'Edit vitals',
				component: LVitalRecordDialogContent,
				fullScreen: false,
				modalClassName:
					'max-w-7xl w-[95vw] max-h-[90vh] overflow-y-auto',
				onClose: () => {
					VitalRecordDialogState.vitalId = null;
				}
			});
			if (
				result?.confirmed &&
				result.data?.saved &&
				visit?.patientId &&
				visit?.hospitalId
			) {
				await fetchVitals(visit.patientId, visit.hospitalId, {
					force: true
				});
			}
		} finally {
			VitalRecordDialogState.vitalId = null;
		}
	}

	async function handleDeleteVital(v: PatientVitalWithVisit) {
		const result = await dialogService.open({
			title: m.observation_emr_vital_inactivate_title(),
			message: m.observation_emr_vital_inactivate_message({
				date: formatMenziesTableDateTime(
					getVitalDisplayDate(v) ?? null,
					'–'
				)
			}),
			variant: DialogVariantEnum.CONFIRM
		});
		if (!result.confirmed) return;
		try {
			const base = apiBase();
			if (!base) throw new Error('Missing hospital context');
			const res = await fetch(`${base}?id=${v.id}`, {
				method: 'DELETE'
			});
			if (!res.ok)
				await throwUserFacingHttpError(res);
			toastSuccess(
				toastService,
				m.entity_patient_vital(),
				m.toast_action_inactivated()
			);
			if (visit?.patientId && visit?.hospitalId) {
				await fetchVitals(visit.patientId, visit.hospitalId, {
					force: true
				});
			}
		} catch (err) {
			toastService.addToast(
				(err instanceof Error
					? err.message
					: m.observation_emr_inactivate_failed()) as string,
				StatusColorEnum.ERROR
			);
		}
	}

	async function fetchVisit(opts?: {
		signal?: AbortSignal;
		isCancelled?: () => boolean;
	}): Promise<NursingChartVisitLoadOutcome> {
		if (!visitId || !hospitalId) return 'error';
		isLoadingVisit = true;
		try {
			const base = apiBase();
			if (!base) return 'error';
			const res = await apiGet<{
				data: { patientId: string; hospitalId: string } | null;
			}>(`${base}?action=visitBasics&visitId=${visitId}`, opts?.signal);
			if (opts?.isCancelled?.()) return 'aborted';
			if (!res.data) {
				visit = null;
				return 'not_found';
			}
			visit = res.data;
			return 'ok';
		} catch (err) {
			if (isSupersededVisitFetch(err, opts?.isCancelled)) return 'aborted';
			visit = null;
			return 'error';
		} finally {
			if (!opts?.isCancelled?.()) isLoadingVisit = false;
		}
	}

	async function fetchVitals(
		patientId: string,
		hospitalIdParam: string,
		options?: {
			force?: boolean;
			signal?: AbortSignal;
			isCancelled?: () => boolean;
		}
	) {
		const base = apiBase();
		if (!base) return;
		const pageSize = Number(pageSizeStr) || 10;
		const requestKey = JSON.stringify({
			patientId,
			hospitalIdParam,
			page: currentPage,
			pageSize,
			visitNo: tableFilters.visitNo?.trim() || '',
			status: tableFilters.status ?? ''
		});
		if (!options?.force && requestKey === lastVitalsFetchKey) {
			return;
		}
		isLoadingVitals = true;
		try {
			const statusIdStr = tableFilters.status?.trim() || '';
			const visitNo = tableFilters.visitNo?.trim() || '';
			const url = new URL(
				base,
				globalThis.location?.origin ?? 'http://local'
			);
			url.searchParams.set('patientId', patientId);
			url.searchParams.set('page', String(currentPage));
			url.searchParams.set('pageSize', String(pageSize));
			if (visitNo) url.searchParams.set('visitNo', visitNo);
			if (statusIdStr) url.searchParams.set('statusId', statusIdStr);

			const result = await apiGet<{
				data: PatientVitalWithVisit[];
				total: number;
			}>(url.pathname + url.search, options?.signal);
			if (options?.isCancelled?.()) return;
			vitals = result.data;
			totalVitals = result.total;
			lastVitalsFetchKey = requestKey;
		} catch (_err) {
			if (options?.isCancelled?.()) return;
			vitals = [];
			totalVitals = 0;
		} finally {
			if (!options?.isCancelled?.()) isLoadingVitals = false;
		}
	}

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
				const outcome = await fetchVisit({
					signal: ac.signal,
					isCancelled: () => cancelled
				});
				if (cancelled || outcome === 'aborted') return;
				if (outcome === 'ok' && visit) {
					await fetchVitals(visit.patientId, visit.hospitalId, {
						signal: ac.signal,
						isCancelled: () => cancelled
					});
				}
				if (
					!cancelled &&
					shouldCommitNursingChartVisitLoad(outcome)
				) {
					lastLoadedVisitKey = visitKey;
				}
			})();
			return () => {
				cancelled = true;
				ac.abort();
			};
		} else {
			lastLoadedVisitKey = '';
			visit = null;
			vitals = [];
		}
	});

	function formatVital(value: string | null | undefined): string {
		if (value == null || value === '') return '–';
		return String(value);
	}

	/** Prefer vitalDateTime (when vital was taken) over createdAt (when record was saved). */
	function getVitalDisplayDate(
		v: PatientVitalWithVisit
	): string | null | undefined {
		return v.vitalDateTime ?? v.createdAt;
	}

	const statusFilterOptions = [
		{ label: 'Active', value: String(StatusEnum.ACTIVE) },
		{ label: 'Inactive', value: String(StatusEnum.INACTIVE) }
	];

	const vitalColumns: MenziesTableColumn<PatientVitalWithVisit>[] = [
		{
			id: 'visitNo',
			header: 'Visit No',
			widthClass: TableRowEnum.VISIT_NO_WIDTH,
			filterable: true,
			format: (_value, row) => row.visit?.visitNo?.trim() || '–'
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
			id: 'date',
			header: 'Date',
			widthClass: 'w-36 min-w-[9rem] whitespace-nowrap',
			filterable: false,
			format: (_value, row) =>
				formatMenziesTableDateTime(
					getVitalDisplayDate(row) ?? null,
					'–'
				)
		},
		{
			id: 'height',
			header: 'Height (cm)',
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (_value, row) => formatVital(row.height)
		},
		{
			id: 'weight',
			header: 'Weight (kg)',
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (_value, row) => formatVital(row.weight)
		},
		{
			id: 'bmi',
			header: m.emr_vital_bmi(),
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (_value, row) => formatVital(row.bmi),
			cellClassGetter: (row) =>
				vitalTextClass(row.bmi, 'bmi' as VitalKey)
		},
		{
			id: 'bp',
			header: 'BP (mmHg)',
			widthClass: 'w-24 min-w-[6rem]',
			filterable: false,
			format: (_value, row) =>
				`${formatVital(row.bpSystolic)}/${formatVital(
					row.bpDiastolic
				)}`,
			cellClassGetter: (row) =>
				vitalTextClass(row.bpSystolic, 'bpSystolic' as VitalKey) ||
				vitalTextClass(row.bpDiastolic, 'bpDiastolic' as VitalKey)
		},
		{
			id: 'pulse',
			header: 'P (bpm)',
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (_value, row) => formatVital(row.pulse),
			cellClassGetter: (row) =>
				vitalTextClass(row.pulse, 'pulse' as VitalKey)
		},
		{
			id: 'temperature',
			header: 'T (°C)',
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (_value, row) => formatVital(row.temperature),
			cellClassGetter: (row) =>
				vitalTextClass(row.temperature, 'temperature' as VitalKey)
		},
		{
			id: 'spO2',
			header: 'SpO₂ (%)',
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (_value, row) => formatVital(row.spO2),
			cellClassGetter: (row) =>
				vitalTextClass(row.spO2, 'spO2' as VitalKey)
		},
		{
			id: 'respiration',
			header: 'R (/min)',
			widthClass: 'w-20 min-w-[5rem]',
			filterable: false,
			format: (_value, row) => formatVital(row.respiration),
			cellClassGetter: (row) =>
				vitalTextClass(row.respiration, 'respiration' as VitalKey)
		},
		{
			id: 'rbs',
			header: 'RBS (mg/dL)',
			widthClass: 'w-24 min-w-[6rem]',
			filterable: false,
			format: (_value, row) => formatVital(row.rbs),
			cellClassGetter: (row) =>
				vitalTextClass(row.rbs, 'rbs' as VitalKey)
		},
		{
			id: 'symptom',
			header: 'Symptom',
			widthClass: 'min-w-32',
			filterable: false,
			format: (_value, row) => formatVital(row.symptom),
			cellClass: 'max-w-48 truncate'
		}
	];
</script>

<svelte:head>
	<title>Vital</title>
</svelte:head>

<div class="flex flex-col gap-4">
	{#if !visitId}
		<WashAlert
			type={StatusColorEnum.INFO}
			message="Choose a visit using the 'Choose Visit' button above to record vitals."
			className="z-0"
		/>
	{:else if !visit && !isLoadingVisit}
		<WashAlert
			type={StatusColorEnum.WARNING}
			message="Visit not found."
		/>
	{:else if !visit}
		<WashDataLoading label="Loading visit…" className="min-h-32" />
	{:else}
		<div class={TableEnum.HEIGHT}>
			<MenziesTable
				title="Patient vitals (all visits)"
				showAddButton={true}
				addLabel="Record new vitals"
				onAdd={openRecordDialog}
				rows={vitals}
				columns={vitalColumns}
				isLoading={isLoadingVisit || isLoadingVitals}
				bind:pageSize={pageSizeStr}
				bind:currentPage
				totalRowCount={totalVitals}
				showRefreshButton={true}
				emptyMessage="No vitals recorded for this patient yet."
				showRowActions={true}
				actionsHeader="Actions"
				actionsVariant="none"
				enableColumnFilters={true}
				columnFilters={tableFilters}
				on:refresh={() => {
					if (visit?.patientId && visit?.hospitalId) {
						fetchVitals(visit.patientId, visit.hospitalId, {
							force: true
						});
					}
				}}
				on:pageSizeChange={() => {
					if (pageSizeStr === lastHandledPageSize) {
						return;
					}
					lastHandledPageSize = pageSizeStr;
					currentPage = 1;
					if (visit?.patientId && visit?.hospitalId) {
						fetchVitals(visit.patientId, visit.hospitalId);
					}
				}}
				on:pageChange={() => {
					if (visit?.patientId && visit?.hospitalId) {
						fetchVitals(visit.patientId, visit.hospitalId);
					}
				}}
				on:filtersChange={(event) => {
					if (filterDebounceTimeout) {
						clearTimeout(filterDebounceTimeout);
					}
					tableFilters = event.detail.filters;
					currentPage = 1;
					filterDebounceTimeout = setTimeout(() => {
						if (visit?.patientId && visit?.hospitalId) {
							fetchVitals(visit.patientId, visit.hospitalId);
						}
					}, 350);
				}}
			>
				{#snippet rowActions(row, rowIndex)}
					<MenziesTableEditDeleteActions
						onEdit={() => openEditDialog(row as PatientVitalWithVisit)}
						onDelete={() =>
							handleDeleteVital(row as PatientVitalWithVisit)}
					/>
				{/snippet}
			</MenziesTable>
		</div>
	{/if}
</div>
