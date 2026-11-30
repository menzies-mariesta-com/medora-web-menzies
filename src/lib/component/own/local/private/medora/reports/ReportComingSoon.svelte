<script lang="ts">
	import WashCard from '$lib/component/wash/card/WashCard.svelte';
	import WashCardBody from '$lib/component/wash/card/body/WashCardBody.svelte';

	let {
		title,
		description
	}: {
		title: string;
		description?: string;
	} = $props();
</script>

<WashCard>
	<WashCardBody>
		<h1 class="text-lg font-semibold">{title}</h1>
		{#if description}
			<p class="mt-2 text-sm opacity-80">{description}</p>
		{/if}
		<p class="mt-4 text-sm opacity-60">Report data will appear in a future update.</p>
	</WashCardBody>
</WashCard>