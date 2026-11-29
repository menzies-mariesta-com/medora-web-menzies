<script lang="ts">
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';

	import type { DialogSlotProps } from '$lib/model/interface/dialog.interface';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashInputField from '$lib/component/wash/inputfield/WashInputField.svelte';
	import WashTextarea from '$lib/component/wash/textarea/WashTextarea.svelte';
	import WashDialogFooter from '$lib/component/wash/dialog/WashDialogFooter.svelte';
	import { BranchModalState } from '$lib/state/branch-modal.state.svelte';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { m } from '$lib/paraglide/messages';
	import { toastSuccess } from '$lib/util/toast-copy.util';

	let { confirm, cancel }: DialogSlotProps = $props();

	const toastService = new ToastService();
	const lifeCycleUtil = new LifeCycleUtil();

	let name = $state('');
	let code = $state('');
	let address = $state('');
	let phone = $state('');
	let email = $state('');
	let isSubmitting = $state(false);
	let isLoading = $state(true);

	const hospitalId = $derived(BranchModalState.hospitalId ?? '');
	const branchId = $derived(BranchModalState.branchId);
	const isEdit = $derived(branchId != null && branchId !== '');

	async function fetchBranchById(id: string) {
		const res = await fetch(
			`/api/medora/hospital/${hospitalId}/home/administration/branches?id=${encodeURIComponent(id)}`,
			{ method: 'GET' }
		);
		if (!res.ok) {
			throw new Error(`Failed to load branch (${res.status})`);
		}
		return (await res.json()) as unknown;
	}

	async function createBranchViaApi(input: {
		hospitalId: string;
		name: string;
		code?: string;
		address?: string;
		phone?: string;
		email?: string;
	}) {
		const res = await fetch(
			`/api/medora/hospital/${hospitalId}/home/administration/branches`,
			{
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(input)
			}
		);
		if (!res.ok) {
			throw new Error(`Failed to create branch (${res.status})`);
		}
		return (await res.json().catch(() => null)) as unknown;
	}

	async function updateBranchViaApi(input: {
		id: string;
		name: string;
		code?: string;
		address?: string;
		phone?: string;
		email?: string;
	}) {
		const res = await fetch(
			`/api/medora/hospital/${hospitalId}/home/administration/branches`,
			{
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(input)
			}
		);
		if (!res.ok) {
			throw new Error(`Failed to update branch (${res.status})`);
		}
		return (await res.json().catch(() => null)) as unknown;
	}

	lifeCycleUtil.onMount(async () => {
		if (isEdit && branchId) {
			const branch = (await fetchBranchById(branchId)) as {
				name?: string | null;
				code?: string | null;
				address?: string | null;
				phone?: string | null;
				email?: string | null;
			} | null;
			if (branch) {
				name = branch.name ?? '';
				code = branch.code ?? '';
				address = branch.address ?? '';
				phone = branch.phone ?? '';
				email = branch.email ?? '';
			}
		} else {
			name = '';
			code = '';
			address = '';
			phone = '';
			email = '';
		}
		isLoading = false;
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (isSubmitting) return;
		if (!name?.trim()) {
			toastService.addToast(
				'Name is required.',
				StatusColorEnum.ERROR
			);
			return;
		}
		if (!hospitalId) {
			toastService.addToast(
				'Hospital context is missing.',
				StatusColorEnum.ERROR
			);
			return;
		}
		isSubmitting = true;
		try {
			if (isEdit && branchId) {
				await updateBranchViaApi({
					id: branchId,
					name: name.trim(),
					code: code.trim() || undefined,
					address: address.trim() || undefined,
					phone: phone.trim() || undefined,
					email: email.trim() || undefined
				});
				toastSuccess(
					toastService,
					m.entity_branch(),
					m.toast_action_updated()
				);
			} else {
				await createBranchViaApi({
					hospitalId,
					name: name.trim(),
					code: code.trim() || undefined,
					address: address.trim() || undefined,
					phone: phone.trim() || undefined,
					email: email.trim() || undefined
				});
				toastSuccess(
					toastService,
					m.entity_branch(),
					m.toast_action_created()
				);
			}
			confirm();
		} catch (err) {
			const msg =
				err instanceof Error ? err.message : 'Failed to save';
			toastService.addToast(msg, StatusColorEnum.ERROR);
		} finally {
			isSubmitting = false;
		}
	}

	function handleCancel() {
		BranchModalState.branchId = null;
		cancel();
	}
</script>

{#if isLoading}
	<div class="flex items-center justify-center py-8">
		<WashDataLoading />
	</div>
{:else}
	<form onsubmit={handleSubmit} class="flex min-h-0 flex-1 flex-col">
		<div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
			<div class="flex flex-col gap-4">
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="branch-name" class="shrink-0 font-bold sm:w-36"
						>Name <span class="text-error">*</span></label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="branch-name"
							bind:value={name}
							inputType="text"
							inputPlaceholderText="Branch name"
							required
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="branch-code" class="shrink-0 sm:w-36"
						>Code</label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="branch-code"
							bind:value={code}
							inputType="text"
							inputPlaceholderText="e.g. BR01"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="branch-phone" class="shrink-0 sm:w-36"
						>Phone</label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="branch-phone"
							bind:value={phone}
							inputType="tel"
							inputPlaceholderText="Branch phone"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="branch-email" class="shrink-0 sm:w-36"
						>Email</label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="branch-email"
							bind:value={email}
							inputType="email"
							inputPlaceholderText="branch@example.com"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:gap-3"
				>
					<label for="branch-address" class="shrink-0 pt-2 sm:w-36"
						>Address</label
					>
					<div class="max-w-80 flex-1">
						<WashTextarea
							id="branch-address"
							bind:value={address}
							placeholder="Street, city, etc."
						/>
					</div>
				</div>
			</div>
		</div>
		<WashDialogFooter className="gap-2">
			<WashButton
				type="button"
				className="btn-ghost"
				onClick={handleCancel}
			>
				Cancel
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
