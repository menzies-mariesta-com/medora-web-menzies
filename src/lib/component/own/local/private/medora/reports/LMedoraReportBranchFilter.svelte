<script lang="ts">
	import WashSelect from '$lib/component/wash/select/WashSelect.svelte';
	import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';
	import { m } from '$lib/paraglide/messages';

	let {
		hospitalId,
		branchId = $bindable('')
	}: {
		hospitalId: string;
		branchId?: string;
	} = $props();

	type BranchRow = { id: string; name: string | null };

	let options = $state<{ value: string; label: string }[]>([]);
	let loading = $state(false);

	$effect(() => {
		const hid = hospitalId?.trim();
		if (!hid) {
			options = [];
			return;
		}
		let cancelled = false;
		loading = true;
		void (async () => {
			try {
				const res = await fetch(
					`/api/medora/hospital/${hid}/home/administration/branches?mode=all`,
					{ cache: 'no-store' }
				);
				if (!res.ok || cancelled) return;
				const rows = (await res.json()) as BranchRow[];
				if (cancelled) return;
				options = rows.map((b) => ({
					value: b.id,
					label: b.name?.trim() || b.id
				}));
			} catch {
				if (!cancelled) options = [];
			} finally {
				if (!cancelled) loading = false;
			}
		})();
		return () => {
			cancelled = true;
		};
	});
</script>

<div class="min-w-[12rem]">
	<label class="text-xs opacity-80" for="report-branch-filter">
		{m.report_filter_branch()}
	</label>
	{#if loading && options.length === 0}
		<div class="mt-1">
			<WashDataLoading size="sm" label="" centered={false} />
		</div>
	{:else}
		<WashSelect
			id="report-branch-filter"
			className="mt-1 w-full"
			bind:value={branchId}
			options={[
				{ value: '', label: m.report_filter_branch_all() },
				...options
			]}
			aria-label={m.report_filter_branch()}
		/>
	{/if}
</div>