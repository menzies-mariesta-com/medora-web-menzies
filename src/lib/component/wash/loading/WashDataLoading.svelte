<script lang="ts">
	import { m } from '$lib/paraglide/messages';

	type DataLoadingSize = 'xs' | 'sm' | 'md' | 'lg';

	let {
		className = '',
		size = 'md',
		label = undefined,
		showLabel = true,
		/** Center the row in the available width (panels, table cells). Use false inside buttons/inputs. */
		centered = true
	} = $props<{
		className?: string;
		size?: DataLoadingSize;
		label?: string;
		showLabel?: boolean;
		centered?: boolean;
	}>();

	const resolvedLabel = $derived(label ?? m.loading());

	const rootClass = $derived(
		centered
			? 'flex w-full min-w-0 flex-row items-center justify-center gap-2'
			: 'inline-flex min-w-0 flex-row items-center gap-2'
	);
</script>

<div
	class="wash-data-loading wash-data-loading--{size} {rootClass} {className}"
	role="status"
	aria-live="polite"
	aria-busy="true"
>
	<span class="wash-data-loading-stroke" aria-hidden="true">
		<span class="wash-data-loading-stroke__mark"></span>
	</span>
	{#if showLabel}
		<span class="text-sm text-base-content/70">{resolvedLabel}</span>
	{/if}
</div>

<style>
	/* Wash studio stroke sweep (bootstrap subset), scoped for in-app data loading */
	.wash-data-loading {
		--wash-load-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
		--wash-load-brush-opacity: 0.78;
	}

	.wash-data-loading-stroke {
		position: relative;
		display: flex;
		flex-shrink: 0;
		align-items: center;
		overflow: hidden;
	}

	.wash-data-loading-stroke__mark {
		display: block;
		width: 100%;
		transform-origin: 0;
		border-radius: 40%;
		opacity: var(--wash-load-brush-opacity);
		filter: blur(calc(38px / 22));
		background: linear-gradient(
			90deg,
			transparent 0%,
			var(--color-primary) 35%,
			var(--color-primary) 100%
		);
		animation: wash-data-loading-stroke-sweep 1.6s var(--wash-load-ease) infinite;
	}

	.wash-data-loading--xs .wash-data-loading-stroke {
		width: 1.25rem;
		height: 6px;
	}
	.wash-data-loading--xs .wash-data-loading-stroke__mark {
		height: 6px;
	}

	.wash-data-loading--sm .wash-data-loading-stroke {
		width: 1.75rem;
		height: 8px;
	}
	.wash-data-loading--sm .wash-data-loading-stroke__mark {
		height: 8px;
	}

	.wash-data-loading--md .wash-data-loading-stroke {
		width: 2.25rem;
		height: 10px;
	}
	.wash-data-loading--md .wash-data-loading-stroke__mark {
		height: 10px;
	}

	.wash-data-loading--lg .wash-data-loading-stroke {
		width: 2.75rem;
		height: 12px;
	}
	.wash-data-loading--lg .wash-data-loading-stroke__mark {
		height: 12px;
	}

	@keyframes wash-data-loading-stroke-sweep {
		0% {
			opacity: 0.2;
			transform: scaleX(0.06);
		}
		42% {
			opacity: 1;
			transform: scaleX(1);
		}
		58% {
			opacity: 1;
			transform: scaleX(1);
		}
		100% {
			opacity: 0.25;
			transform: scaleX(0.06);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.wash-data-loading-stroke__mark {
			animation: none;
			opacity: var(--wash-load-brush-opacity);
			transform: scaleX(1);
		}
	}
</style>