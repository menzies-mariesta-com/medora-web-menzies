<script lang="ts">
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';

	import { page } from '$app/state';
	import type { DialogSlotProps } from '$lib/model/interface/dialog.interface';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashCheckbox from '$lib/component/wash/checkbox/WashCheckbox.svelte';
	import WashInputField from '$lib/component/wash/inputfield/WashInputField.svelte';
	import WashSelect from '$lib/component/wash/select/WashSelect.svelte';
	import WashDialogFooter from '$lib/component/wash/dialog/WashDialogFooter.svelte';
	import { UnitMasterModalState } from '$lib/state/unit-master-modal.state.svelte';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import {
		formatTimelineDurationHours,
		timelineHoursToDbDaysString
	} from '$lib/util/timeline-duration-days.util';
	import type { UnitTypeListRow } from '$lib/model/type/medora/ui-rows.type';
	import { StatusEnum } from '$lib/model/enum/db-link';
	import { m } from '$lib/paraglide/messages';

	let { confirm, cancel }: DialogSlotProps = $props();

	const toastService = new ToastService();
	const lifeCycleUtil = new LifeCycleUtil();

	const hospitalId = $derived(
		typeof page.params.hospital_id === 'string' &&
			page.params.hospital_id
			? page.params.hospital_id
			: ''
	);
	const apiBase = $derived(
		hospitalId
			? `/api/medora/hospital/${hospitalId}/home/inventory-setup/unit-master`
			: ''
	);

	let name = $state('');
	let unitTypeIdStr = $state('');
	let timelineDurationHours = $state('');
	let formActive = $state(true);
	let isSubmitting = $state(false);
	let isLoading = $state(true);
	let unitTypes = $state<UnitTypeListRow[]>([]);

	const modalState = $derived(UnitMasterModalState);
	const isEdit = $derived(
		modalState.mode === 'edit' && modalState.editRow != null
	);
	const selectedTypeIsTimeline = $derived.by(() => {
		const id = unitTypeIdStr === '' ? null : Number(unitTypeIdStr);
		if (!Number.isFinite(id as number)) return false;
		return Boolean(
			unitTypes.find((t) => t.id === id)?.isTimeline
		);
	});

	lifeCycleUtil.onMount(async () => {
		try {
			if (!apiBase) return;
			const typesRes = await fetch(`${apiBase}?mode=unitTypes`, {
				credentials: 'include',
				cache: 'no-store'
			});
			if (typesRes.ok) {
				unitTypes = (await typesRes.json()) as UnitTypeListRow[];
			}
			if (modalState.mode === 'edit' && modalState.editRow != null) {
				const r = modalState.editRow;
				name = r.name ?? '';
				unitTypeIdStr =
					r.unitTypeId != null ? String(r.unitTypeId) : '';
				timelineDurationHours = formatTimelineDurationHours(
					r.timelineDurationDays
				);
				formActive =
					(r.statusId ?? StatusEnum.ACTIVE) === StatusEnum.ACTIVE;
			}
		} finally {
			isLoading = false;
		}
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (isSubmitting || isLoading) return;
		if (!name?.trim()) {
			toastService.addToast(m.name_required(), StatusColorEnum.ERROR);
			return;
		}
		if (selectedTypeIsTimeline) {
			const hours = Number(timelineDurationHours.trim());
			if (!Number.isFinite(hours) || hours <= 0) {
				toastService.addToast(
					'Duration (hours) is required for Timeline units.',
					StatusColorEnum.ERROR
				);
				return;
			}
		}
		if (!apiBase) {
			toastService.addToast(
				m.unit_master_load_failed(),
				StatusColorEnum.ERROR
			);
			return;
		}
		const statusId = formActive
			? StatusEnum.ACTIVE
			: StatusEnum.INACTIVE;
		const ut = unitTypeIdStr === '' ? null : Number(unitTypeIdStr);
		const durationPayload = selectedTypeIsTimeline
			? timelineHoursToDbDaysString(timelineDurationHours.trim())
			: null;
		isSubmitting = true;
		try {
			if (modalState.mode === 'create') {
				const res = await fetch(apiBase, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					credentials: 'include',
					body: JSON.stringify({
						name: name.trim(),
						unitTypeId: Number.isFinite(ut as number) ? ut : null,
						timelineDurationDays: durationPayload,
						statusId
					})
				});
				if (!res.ok) {
					const t = await res.text().catch(() => '');
					throw new Error(t || `Create failed: ${res.status}`);
				}
				toastService.addToast(
					m.unit_master_created(),
					StatusColorEnum.SUCCESS
				);
			} else if (modalState.editRow) {
				const res = await fetch(apiBase, {
					method: 'PUT',
					headers: { 'content-type': 'application/json' },
					credentials: 'include',
					body: JSON.stringify({
						id: modalState.editRow.id,
						name: name.trim(),
						unitTypeId: Number.isFinite(ut as number) ? ut : null,
						timelineDurationDays: durationPayload,
						statusId
					})
				});
				if (!res.ok) {
					const t = await res.text().catch(() => '');
					throw new Error(t || `Update failed: ${res.status}`);
				}
				toastService.addToast(
					m.unit_master_updated(),
					StatusColorEnum.SUCCESS
				);
			}
			confirm();
		} catch (err) {
			const msg =
				err instanceof Error ? err.message : m.delete_failed();
			toastService.addToast(msg, StatusColorEnum.ERROR);
		} finally {
			isSubmitting = false;
		}
	}
</script>

{#if isLoading}
	<WashDataLoading />
{:else}
	<form onsubmit={handleSubmit} class="flex min-h-0 flex-1 flex-col">
		<div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
			<div
				class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
			>
				<label for="um-name" class="shrink-0 sm:w-40"
					>{m.unit_master_name()}
					<span class="text-error">*</span></label
				>
				<div class="max-w-lg flex-1">
					<WashInputField
						id="um-name"
						bind:value={name}
						inputType="text"
						inputPlaceholderText={m.unit_master_name_placeholder()}
						required
					/>
				</div>
			</div>
			<div
				class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
			>
				<label for="um-type" class="shrink-0 sm:w-40"
					>{m.unit_master_unit_type()}</label
				>
				<div class="max-w-lg flex-1">
					<WashSelect
						id="um-type"
						bind:value={unitTypeIdStr}
						optionHeader={m.unit_master_unit_type_none()}
					>
						{#each unitTypes as t (t.id)}
							<option value={String(t.id)}>{t.name ?? t.id}</option>
						{/each}
					</WashSelect>
				</div>
			</div>
			{#if selectedTypeIsTimeline}
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="um-duration" class="shrink-0 sm:w-40"
						>Duration (hours)
						<span class="text-error">*</span></label
					>
					<div class="max-w-lg flex-1">
						<WashInputField
							id="um-duration"
							bind:value={timelineDurationHours}
							inputType="number"
							inputPlaceholderText="24 = one day"
							required
						/>
						<p class="mt-1 text-xs opacity-70">
							Length of one billed unit in hours (e.g. 24 = day, 8 =
							8 hours).
						</p>
					</div>
				</div>
			{/if}
			<div
				class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
			>
				<span class="shrink-0 sm:w-40">{m.status()}</span>
				<div
					class="flex max-w-lg flex-1 flex-wrap items-center gap-2"
				>
					<label class="flex cursor-pointer items-center gap-2" for="a11y-unitmasterformmodal-ff3560"><WashCheckbox bind:checked={formActive} id="a11y-unitmasterformmodal-ff3560" />
						<span class="text-sm opacity-80">{m.active_label()}</span>
					</label>
				</div>
			</div>
		</div>
		<WashDialogFooter className="gap-2">
			<WashButton
				type="button"
				className="btn-ghost"
				onClick={() => cancel()}
			>
				{m.cancel()}
			</WashButton>
			<WashButton
				type="submit"
				className="btn-primary"
				loading={isSubmitting}
			>
				{isEdit ? m.update() : m.create()}
			</WashButton>
		</WashDialogFooter>
	</form>
{/if}
