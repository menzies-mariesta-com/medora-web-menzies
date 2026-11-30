<script lang="ts">
import { VisitState } from '$lib/state/visit.state.svelte';
import { visitIdStrFromUrlOrState } from '$lib/util/medora-visit-scope.util';
	import { parseUuid } from '$lib/util/id.util';
	import { page } from '$app/state';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import WashAlert from '$lib/component/wash/alert/WashAlert.svelte';
	import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';
	import { dialogService } from '$lib/service/dialog.service.svelte';
	import { PatientAllergyDialogState } from '$lib/state/patient-allergy-dialog.state.svelte';
	import LPatientAllergyDialogContent from '$lib/component/own/local/private/medora/emr/LPatientAllergyDialogContent.svelte';
	type PatientAllergyWithRelations = any;
	import { DialogVariantEnum } from '$lib/model/enum/dialog.enum';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import MenziesTableEditDeleteActions from '$lib/component/own/library/menzies/table/MenziesTableEditDeleteActions.svelte';
	import MenziesTable, {
		type MenziesTableColumn
	} from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import { TableEnum } from '$lib/model/enum/table.enum';
	import { AppEnum } from '$lib/model/enum/app.enum';
	import { StatusEnum } from '$lib/model/enum/db-link';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { TableRowEnum } from '$lib/model/enum/table-row.enum';
	import { m } from '$lib/paraglide/messages';
	import { formatMenziesTableDateTime } from '$lib/util/menzies-table-datetime.util';
	import { toastSuccess } from '$lib/util/toast-copy.util';
	import {
		isSupersededVisitFetch,
		shouldCommitNursingChartVisitLoad,
		type NursingChartVisitLoadOutcome
	} from '$lib/util/nursing-chart-visit-load.util';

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
	let patientAllergies = $state<PatientAllergyWithRelations[]>([]);
	let currentPage = $state(1);
	let pageSizeStr = $state(`${AppEnum.DEFAULT_PAGE_SIZE_FOR_TABLE}`);
	let isLoadingVisit = $state(false);
	let isLoadingAllergies = $state(false);
	let totalAllergies = $state(0);
	let tableFilters = $state<Record<string, string>>({
		status: String(StatusEnum.ACTIVE)
	});
	let filterDebounceTimeout: ReturnType<typeof setTimeout> | null =
		null;
	let lastLoadedVisitKey = '';
	let lastHandledPageSize = $state(
		`${AppEnum.DEFAULT_PAGE_SIZE_FOR_TABLE}`
	);
	/** Cache key of the last *completed* allergies read; set after success so an aborted read retries. */
	let lastAllergiesFetchKey = '';
	let mounted = $state(false);
	const toastService = new ToastService();
	const lifeCycleUtil = new LifeCycleUtil();

	lifeCycleUtil.onMount(() => {
		mounted = true;
	});

	lifeCycleUtil.onDestroy(() => {
		mounted = false;
		if (filterDebounceTimeout) clearTimeout(filterDebounceTimeout);
	});

	async function openAddDialog() {
		if (!visit?.patientId || !visitId) return;
		const patientId = visit.patientId;
		const hospitalIdParam = visit.hospitalId;
		PatientAllergyDialogState.patientId = patientId;
		PatientAllergyDialogState.visitId = visitId;
		PatientAllergyDialogState.hospitalId =
			hospitalIdParam ?? hospitalId ?? null;
		PatientAllergyDialogState.patientAllergyId = null;
		PatientAllergyDialogState.emrMutationViaNursingWorkbench = true;
		PatientAllergyDialogState.onSaved = () =>
			fetchAllergies(patientId, hospitalIdParam, { force: true });
		try {
			await dialogService.open<{ saved?: boolean }>({
				title: 'Add allergy to patient',
				component: LPatientAllergyDialogContent,
				fullScreen: false,
				modalClassName:
					'max-w-2xl w-[95vw] max-h-[90vh] overflow-y-auto',
				onClose: () => {
					PatientAllergyDialogState.patientId = null;
					PatientAllergyDialogState.visitId = null;
					PatientAllergyDialogState.hospitalId = null;
					PatientAllergyDialogState.patientAllergyId = null;
					PatientAllergyDialogState.emrMutationViaNursingWorkbench = false;
					PatientAllergyDialogState.onSaved = null;
				},
				onConfirm: (data) => {
					if (data?.saved) {
						fetchAllergies(patientId, hospitalIdParam, {
							force: true
						});
					}
				}
			});
		} finally {
			PatientAllergyDialogState.patientId = null;
			PatientAllergyDialogState.visitId = null;
			PatientAllergyDialogState.hospitalId = null;
			PatientAllergyDialogState.patientAllergyId = null;
			PatientAllergyDialogState.emrMutationViaNursingWorkbench = false;
			PatientAllergyDialogState.onSaved = null;
		}
	}

	async function openEditDialog(row: PatientAllergyWithRelations) {
		if (!visit?.patientId) return;
		const patientId = visit.patientId;
		const hospitalIdParam = visit.hospitalId;
		PatientAllergyDialogState.patientId = patientId;
		PatientAllergyDialogState.visitId = row.visitId;
		PatientAllergyDialogState.hospitalId =
			hospitalIdParam ?? hospitalId ?? null;
		PatientAllergyDialogState.patientAllergyId = row.id;
		PatientAllergyDialogState.emrMutationViaNursingWorkbench = true;
		PatientAllergyDialogState.onSaved = () =>
			fetchAllergies(patientId, hospitalIdParam, { force: true });
		try {
			await dialogService.open<{ saved?: boolean }>({
				title: 'Edit patient allergy',
				component: LPatientAllergyDialogContent,
				fullScreen: false,
				modalClassName:
					'max-w-2xl w-[95vw] max-h-[90vh] overflow-y-auto',
				onClose: () => {
					PatientAllergyDialogState.hospitalId = null;
					PatientAllergyDialogState.patientAllergyId = null;
					PatientAllergyDialogState.emrMutationViaNursingWorkbench = false;
					PatientAllergyDialogState.onSaved = null;
				},
				onConfirm: (data) => {
					if (data?.saved) {
						fetchAllergies(patientId, hospitalIdParam, {
							force: true
						});
					}
				}
			});
		} finally {
			PatientAllergyDialogState.hospitalId = null;
			PatientAllergyDialogState.patientAllergyId = null;
			PatientAllergyDialogState.emrMutationViaNursingWorkbench = false;
			PatientAllergyDialogState.onSaved = null;
		}
	}

	async function handleDelete(row: PatientAllergyWithRelations) {
		const result = await dialogService.open({
			title: 'Remove allergy',
			message: `Remove="${row.allergy?.name ?? 'this allergy'}" from patient? This cannot be undone.`,
			variant: DialogVariantEnum.CONFIRM
		});
		if (!result.confirmed) return;
		try {
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/allergy?id=${row.id}`,
				{ method: 'DELETE' }
			);
			if (!res.ok) throw new Error(`Delete failed (${res.status})`);
			toastSuccess(
				toastService,
				m.entity_patient_allergy(),
				m.toast_action_removed()
			);
			if (visit?.patientId && visit?.hospitalId) {
				await fetchAllergies(visit.patientId, visit.hospitalId, {
					force: true
				});
			}
		} catch (err) {
			toastService.addToast(
				(err instanceof Error
					? err.message
					: 'Delete failed') as string,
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
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/allergy?mode=visit.get&visitId=${visitId}`,
				{ signal: opts?.signal }
			);
			if (opts?.isCancelled?.()) return 'aborted';
			if (!res.ok)
				throw new Error(`Visit load failed (${res.status})`);
			const v = await res.json();
			if (opts?.isCancelled?.()) return 'aborted';
			if (v) {
				visit = {
					patientId: v.patientId,
					hospitalId: v.hospitalId
				};
				return 'ok';
			}
			visit = null;
			return 'not_found';
		} catch (err) {
			if (isSupersededVisitFetch(err, opts?.isCancelled)) return 'aborted';
			visit = null;
			return 'error';
		} finally {
			if (!opts?.isCancelled?.()) isLoadingVisit = false;
		}
	}

	async function fetchAllergies(
		patientId: string,
		hospitalIdParam: string | undefined,
		options?: {
			force?: boolean;
			signal?: AbortSignal;
			isCancelled?: () => boolean;
		}
	) {
		const pageSize = Number(pageSizeStr) || 10;
		const requestKey = JSON.stringify({
			patientId,
			hospitalIdParam,
			page: currentPage,
			pageSize,
			visitNo: tableFilters.visitNo?.trim() || '',
			severity: tableFilters.severity?.trim() || '',
			status: tableFilters.status ?? ''
		});
		if (!options?.force && requestKey === lastAllergiesFetchKey) {
			return;
		}
		isLoadingAllergies = true;
		try {
			const statusId = tableFilters.status
				? Number(tableFilters.status)
				: undefined;
			const qs = new URLSearchParams({
				mode: 'allergy.listPaginated',
				patientId,
				page: String(currentPage),
				pageSize: String(pageSize)
			});
			if (tableFilters.visitNo?.trim())
				qs.set('visitNo', tableFilters.visitNo.trim());
			if (tableFilters.severity?.trim())
				qs.set('severityName', tableFilters.severity.trim());
			if (statusId != null && Number.isFinite(statusId))
				qs.set('statusId', String(statusId));

			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/nursing-workbench/emr/allergy?${qs.toString()}`,
				{ signal: options?.signal }
			);
			if (options?.isCancelled?.()) return;
			if (!res.ok)
				throw new Error(`Allergy load failed (${res.status})`);
			const result = await res.json();
			if (options?.isCancelled?.()) return;
			patientAllergies = result.data;
			totalAllergies = result.total;
			lastAllergiesFetchKey = requestKey;
		} catch (err) {
			if (options?.isCancelled?.()) return;
			console.error(err);
			patientAllergies = [];
			totalAllergies = 0;
		} finally {
			if (!options?.isCancelled?.()) isLoadingAllergies = false;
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
					await fetchAllergies(visit.patientId, visit.hospitalId, {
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
			patientAllergies = [];
		}
	});

	function formatText(value: string | null | undefined): string {
		if (value == null || value === '') return '–';
		return String(value);
	}

	const statusFilterOptions = [
		{ label: 'Active', value: String(StatusEnum.ACTIVE) },
		{ label: 'Inactive', value: String(StatusEnum.INACTIVE) }
	];

	const allergyColumns: MenziesTableColumn<PatientAllergyWithRelations>[] =
		[
			{
				id: 'visitNo',
				header: 'Visit No',
				widthClass: TableRowEnum.VISIT_NO_WIDTH,
				filterable: true,
				format: (_value, row) => row.visit?.visitNo?.trim() ?? '–'
			},
			{
				id: 'allergyName',
				header: 'Allergy',
				widthClass: 'min-w-[8rem]',
				filterable: false,
				format: (_value, row) => formatText(row.allergy?.name ?? null)
			},
			{
				id: 'status',
				header: 'Status',
				widthClass: 'w-28',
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
				id: 'severity',
				header: 'Severity',
				widthClass: 'w-30',
				filterable: true,
				filterType: 'select',
				filterMasterKey: 'severity',
				format: (_value, row) =>
					formatText(row.severity?.name ?? null)
			},
			{
				id: 'reaction',
				header: 'Reaction',
				widthClass: 'min-w-32',
				filterable: false,
				format: (_value, row) => formatText(row.reaction),
				cellClass: 'max-w-48 truncate'
			},
			{
				id: 'remark',
				header: 'Remark',
				widthClass: 'min-w-32',
				filterable: false,
				format: (_value, row) => formatText(row.remark),
				cellClass: 'max-w-48 truncate'
			},
			{
				id: 'deactivationRemark',
				header: 'Deactivation remark',
				widthClass: 'min-w-32',
				filterable: false,
				format: (_value, row) => formatText(row.deactivationRemark),
				cellClass: 'max-w-48 truncate'
			},
			{
				id: 'createdAt',
				header: 'Created At',
				widthClass: 'w-36 min-w-[9rem]',
				filterable: false,
				format: (_value, row) =>
					formatMenziesTableDateTime(row.createdAt ?? null, '–')
			},
			{
				id: 'updatedAt',
				header: 'Updated At',
				widthClass: 'w-36 min-w-[9rem]',
				filterable: false,
				format: (_value, row) =>
					formatMenziesTableDateTime(row.updatedAt ?? null, '–')
			}
		];
</script>

<svelte:head>
	<title>Allergy</title>
</svelte:head>

<div class="flex flex-col gap-4">
	{#if !visitId}
		<WashAlert
			type={StatusColorEnum.INFO}
			message="Choose a visit using the=&quot;Choose Visit&quot; button above to add or view allergies."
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
				title="Patient allergies (all visits)"
				showAddButton={true}
				addLabel="Add allergy"
				onAdd={openAddDialog}
				rows={patientAllergies}
				columns={allergyColumns}
				masterFilterHospitalId={visit.hospitalId ?? hospitalId}
				isLoading={isLoadingVisit || isLoadingAllergies}
				bind:pageSize={pageSizeStr}
				bind:currentPage
				totalRowCount={totalAllergies}
				showRefreshButton={true}
				emptyMessage="No allergies recorded for this patient yet."
				showRowActions={true}
				actionsHeader="Actions"
				actionsVariant="none"
				enableColumnFilters={true}
				columnFilters={tableFilters}
				wash={true}
				on:refresh={() => {
					if (visit?.patientId && visit?.hospitalId) {
						fetchAllergies(visit.patientId, visit.hospitalId, {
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
						fetchAllergies(visit.patientId, visit.hospitalId);
					}
				}}
				on:pageChange={() => {
					if (visit?.patientId && visit?.hospitalId) {
						fetchAllergies(visit.patientId, visit.hospitalId);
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
							fetchAllergies(visit.patientId, visit.hospitalId);
						}
					}, 350);
				}}
			>
				{#snippet rowActions(row, rowIndex)}
					<MenziesTableEditDeleteActions
						onEdit={() =>
							openEditDialog(row as PatientAllergyWithRelations)}
						onDelete={() =>
							handleDelete(row as PatientAllergyWithRelations)}
					/>
				{/snippet}
			</MenziesTable>
		</div>
	{/if}
</div>
