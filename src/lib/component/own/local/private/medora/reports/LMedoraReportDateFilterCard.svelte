<script lang="ts">
	import WashCard from '$lib/component/wash/card/WashCard.svelte';
	import WashCardBody from '$lib/component/wash/card/body/WashCardBody.svelte';
	import WashDatePicker from '$lib/component/wash/datepicker/WashDatePicker.svelte';
	import { m } from '$lib/paraglide/messages';

	let {
		dateFrom = $bindable(''),
		dateTo = $bindable('')
	}: {
		dateFrom?: string;
		dateTo?: string;
	} = $props();

	const dateRangeInvalid = $derived.by(() => {
		const f = dateFrom.trim();
		const t = dateTo.trim();
		if (!f || !t) return false;
		return f > t;
	});
</script>

<WashCard className="mb-4">
	<WashCardBody>
		<div class="flex flex-wrap items-end gap-4">
			<div>
				<label class="text-xs opacity-80" for="report-dr-from">{m.inv_report_filter_date_from()}</label>
				<WashDatePicker
					id="report-dr-from"
					className="mt-1 w-full min-w-[10rem]"
					triggerClassName={dateRangeInvalid ? 'input-error' : ''}
					max={dateTo.trim() || undefined}
					bind:value={dateFrom}
					size="sm"
					aria-label={m.inv_report_filter_date_from()}
				/>
			</div>
			<div>
				<label class="text-xs opacity-80" for="report-dr-to">{m.inv_report_filter_date_to()}</label>
				<WashDatePicker
					id="report-dr-to"
					className="mt-1 w-full min-w-[10rem]"
					triggerClassName={dateRangeInvalid ? 'input-error' : ''}
					min={dateFrom.trim() || undefined}
					bind:value={dateTo}
					size="sm"
					aria-label={m.inv_report_filter_date_to()}
				/>
			</div>
		</div>
		{#if dateRangeInvalid}
			<p class="mt-2 text-sm text-error" role="alert">
				{m.inv_report_date_range_invalid()}
			</p>
		{/if}
	</WashCardBody>
</WashCard>