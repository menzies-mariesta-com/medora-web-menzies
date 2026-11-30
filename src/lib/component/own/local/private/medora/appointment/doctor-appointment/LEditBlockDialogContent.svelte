<script lang="ts">
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';

	import type { DialogSlotProps } from '$lib/model/interface/dialog.interface';
	import WashInputField from '$lib/component/wash/inputfield/WashInputField.svelte';
	import WashDialogFooter from '$lib/component/wash/dialog/WashDialogFooter.svelte';
	import { EditBlockDialogState } from '$lib/state/edit-block-dialog.state.svelte';

	let { confirm, cancel }: DialogSlotProps = $props();

	const blockId = $derived(EditBlockDialogState.blockId);

	let date = $state('');
	let startTime = $state('');
	let endTime = $state('');
	let remark = $state('');
	let isConfirming = $state(false);

	$effect(() => {
		date = EditBlockDialogState.date;
		startTime = EditBlockDialogState.startTime;
		endTime = EditBlockDialogState.endTime;
		remark = EditBlockDialogState.remark;
	});

	function toHHmm(s: string): string {
		if (!s) return '';
		const parts = String(s).trim().split(':');
		const h = parts[0]
			? String(Number(parts[0])).padStart(2, '0')
			: '00';
		const m = parts[1]
			? String(Number(parts[1])).padStart(2, '0')
			: '00';
		return `${h}:${m}`;
	}

	const todayString = $derived.by(() => {
		const now = new Date();
		return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
	});

	const isBlockStartInPast = $derived.by(() => {
		const d = date.trim();
		const from = toHHmm(startTime);
		if (!d || !from) return false;
		const slotStart = new Date(d + 'T' + from);
		return (
			isNaN(slotStart.getTime()) || slotStart.getTime() < Date.now()
		);
	});

	async function handleConfirm() {
		if (isConfirming) return;
		const d = date.trim();
		const from = toHHmm(startTime);
		const to = toHHmm(endTime);
		const r = remark.trim();
		if (!d || !from || !to || blockId == null) return;
		if (!r) return;
		if (to <= from) return;
		if (isBlockStartInPast) return;
		isConfirming = true;
		try {
			await confirm({
				id: blockId,
				date: d,
				startTime: from,
				endTime: to,
				remark: r
			});
		} finally {
			isConfirming = false;
		}
	}
</script>

<div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
	<div class="flex flex-col gap-4">
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="edit-block-date" class="shrink-0 sm:w-28">Date</label>
			<WashInputField
				id="edit-block-date"
				bind:value={date}
				inputType="date"
				min={todayString}
				className="input-sm max-w-80 flex-1"
			/>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="edit-block-start" class="shrink-0 sm:w-28">From time</label>
			<WashInputField
				id="edit-block-start"
				bind:value={startTime}
				inputType="time"
				className="input-sm max-w-80 flex-1"
			/>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="edit-block-end" class="shrink-0 sm:w-28">To time</label>
			<WashInputField
				id="edit-block-end"
				bind:value={endTime}
				inputType="time"
				className="input-sm max-w-80 flex-1"
			/>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:gap-3"
		>
			<label for="edit-block-remark" class="shrink-0 sm:w-28">Remark</label>
			<textarea
				id="edit-block-remark"
				bind:value={remark}
				class="textarea-bordered textarea max-w-80 flex-1 textarea-sm"
				rows="3"
				placeholder="Why are you blocking this time?"
			></textarea>
		</div>
		{#if isBlockStartInPast}
			<p class="text-sm text-error">
				Cannot set block time in the past.
			</p>
		{/if}
	</div>
</div>
<WashDialogFooter>
	<button
		type="button"
		class="btn"
		onclick={() => cancel()}
		disabled={isConfirming}
	>
		Cancel
	</button>
	<button
		type="button"
		class="btn btn-error"
		onclick={() => handleConfirm()}
		disabled={isConfirming ||
			!date.trim() ||
			!startTime ||
			!endTime ||
			!remark.trim() ||
			toHHmm(endTime) <= toHHmm(startTime) ||
			isBlockStartInPast}
	>
		{#if isConfirming}
			<span class="inline-flex items-center gap-2">
				<WashDataLoading centered={false} />
			</span>
		{:else}
			Save
		{/if}
	</button>
</WashDialogFooter>
