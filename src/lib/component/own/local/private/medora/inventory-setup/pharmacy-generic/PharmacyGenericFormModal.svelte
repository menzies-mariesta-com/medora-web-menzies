<script lang="ts">
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';

	import type { DialogSlotProps } from '$lib/model/interface/dialog.interface';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashCheckbox from '$lib/component/wash/checkbox/WashCheckbox.svelte';
	import WashInputField from '$lib/component/wash/inputfield/WashInputField.svelte';
	import WashDialogFooter from '$lib/component/wash/dialog/WashDialogFooter.svelte';
	import { PharmacyGenericModalState } from '$lib/state/pharmacy-generic-modal.state.svelte';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { page } from '$app/state';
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
			? `/api/medora/hospital/${hospitalId}/home/inventory-setup/pharmacy-generic`
			: ''
	);

	let name = $state('');
	let code = $state('');
	let formActive = $state(true);
	let isSubmitting = $state(false);
	let isLoading = $state(true);

	const modalState = $derived(PharmacyGenericModalState);
	const isEdit = $derived(
		modalState.mode === 'edit' && modalState.editRow != null
	);

	lifeCycleUtil.onMount(async () => {
		try {
			if (modalState.mode === 'edit' && modalState.editRow != null) {
				const r = modalState.editRow;
				name = r.name ?? '';
				code = r.code ?? '';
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
		if (!apiBase) {
			toastService.addToast(m.delete_failed(), StatusColorEnum.ERROR);
			return;
		}
		const statusId = formActive
			? StatusEnum.ACTIVE
			: StatusEnum.INACTIVE;
		isSubmitting = true;
		try {
			if (modalState.mode === 'create') {
				const res = await fetch(apiBase, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					credentials: 'include',
					body: JSON.stringify({
						name: name.trim(),
						code: code.trim() || null,
						statusId
					})
				});
				if (!res.ok) {
					const t = await res.text().catch(() => '');
					throw new Error(t || `Create failed: ${res.status}`);
				}
				toastService.addToast(
					m.pharmacy_generic_created(),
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
						code: code.trim() || null,
						statusId
					})
				});
				if (!res.ok) {
					const t = await res.text().catch(() => '');
					throw new Error(t || `Update failed: ${res.status}`);
				}
				toastService.addToast(
					m.pharmacy_generic_updated(),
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
				<label for="pg-name" class="shrink-0 sm:w-40"
					>{m.pharmacy_generic_name()}
					<span class="text-error">*</span></label
				>
				<div class="max-w-lg flex-1">
					<WashInputField
						id="pg-name"
						bind:value={name}
						inputType="text"
						inputPlaceholderText={m.pharmacy_generic_name_placeholder()}
						required
					/>
				</div>
			</div>
			<div
				class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
			>
				<label for="pg-code" class="shrink-0 sm:w-40"
					>{m.pharmacy_generic_code()}</label
				>
				<div class="max-w-lg flex-1">
					<WashInputField
						id="pg-code"
						bind:value={code}
						inputType="text"
						inputPlaceholderText={m.pharmacy_generic_code_placeholder()}
					/>
				</div>
			</div>
			<div
				class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
			>
				<span class="shrink-0 sm:w-40">{m.status()}</span>
				<div
					class="flex max-w-lg flex-1 flex-wrap items-center gap-2"
				>
					<label class="flex cursor-pointer items-center gap-2" for="a11y-pharmacygenericformmodal-4254b4"><WashCheckbox bind:checked={formActive} id="a11y-pharmacygenericformmodal-4254b4" />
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
