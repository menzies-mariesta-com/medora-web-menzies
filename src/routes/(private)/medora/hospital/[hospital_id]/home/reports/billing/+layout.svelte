<script lang="ts">
	import LReportSubnavLayout from '$lib/component/own/local/private/medora/reports/LReportSubnavLayout.svelte';

	let { children }: { children?: import('svelte').Snippet } = $props();
</script>

<LReportSubnavLayout>
	{#if children}
		{@render children()}
	{/if}
</LReportSubnavLayout>