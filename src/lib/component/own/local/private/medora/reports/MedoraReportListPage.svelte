<script lang="ts">
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import { medoraReportCatalog } from '$lib/tool/medora/medora-report-catalog.util';
	import MedoraReportPage from './MedoraReportPage.svelte';

	let {
		apiPathSuffix,
		columns,
		title,
		description,
		dateFilters,
		branchFilter,
		enableColumnFilters,
		queryParams = $bindable<Record<string, string>>({})
	}: {
		apiPathSuffix: string;
		columns: MenziesTableColumn<Record<string, unknown>>[];
		title?: string;
		description?: string;
		dateFilters?: boolean;
		branchFilter?: boolean;
		enableColumnFilters?: boolean;
		queryParams?: Record<string, string>;
	} = $props();

	const catalog = $derived(medoraReportCatalog(apiPathSuffix));
	const resolvedTitle = $derived(title ?? catalog?.title ?? 'Report');
	const resolvedDescription = $derived(
		description ?? catalog?.description ?? ''
	);
	const resolvedDateFilters = $derived(
		dateFilters ?? catalog?.dateFilters ?? false
	);
	const resolvedBranchFilter = $derived(
		branchFilter ?? catalog?.branchFilter ?? false
	);
	const resolvedColumnFilters = $derived(
		enableColumnFilters ?? catalog?.enableColumnFilters ?? false
	);
	const resolvedAnalytics = $derived(catalog?.analytics);
</script>

<MedoraReportPage
	title={resolvedTitle}
	description={resolvedDescription}
	{apiPathSuffix}
	{columns}
	dateFilters={resolvedDateFilters}
	branchFilter={resolvedBranchFilter}
	enableColumnFilters={resolvedColumnFilters}
	analytics={resolvedAnalytics}
	bind:queryParams
/>