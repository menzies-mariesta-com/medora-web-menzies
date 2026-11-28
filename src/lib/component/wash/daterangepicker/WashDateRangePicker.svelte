<script lang="ts">
	/**
	 * Date-range field: dropdown trigger + {@link WashCalendar} (`mode="range"`).
	 * Same shell as {@link WashDatePicker}; closes when both ends are chosen.
	 */
	import LucideCalendar from '$lib/component/own/library/lucide/LucideCalendar.svelte';
	import WashCalendar from '$lib/component/wash/calendar/WashCalendar.svelte';
	import {
		formatDisplayRange,
		parseRangeValue
	} from '$lib/util/wash-calendar-date.util';
	import {
		DROPDOWN_PANEL_Z,
		createWashId,
		dropdownPanelStyle,
		dropdownPlacementClassName,
		measureDropdownPlacement,
		type DropdownPlacement
	} from '@menzies-mariesta-com/menzies-design-wash-ui/core';

	let {
		value = $bindable(''),
		onChange,
		min,
		max,
		isDateDisallowed,
		locale,
		size = 'md',
		disabled = false,
		required = false,
		name,
		id,
		className = '',
		triggerClassName = '',
		placeholder = 'Pick a date range',
		closeOnSelect = true,
		'aria-label': ariaLabel
	}: {
		value?: string;
		onChange?: (value: string) => void;
		min?: string;
		max?: string;
		isDateDisallowed?: (date: Date) => boolean;
		locale?: string;
		size?: 'md' | 'sm';
		disabled?: boolean;
		required?: boolean;
		name?: string;
		id?: string;
		className?: string;
		triggerClassName?: string;
		placeholder?: string;
		closeOnSelect?: boolean;
		'aria-label'?: string;
	} = $props();

	const generatedId = createWashId('wash-daterange');
	const rootId = $derived(id ?? generatedId);
	const panelId = $derived(`${rootId}-panel`);
	const compact = $derived(size === 'sm');
	const resolvedLocale = $derived(
		locale ??
			(typeof navigator !== 'undefined' ? navigator.language : 'en-US')
	);
	const resolved = $derived((value ?? '').trim());
	const display = $derived(
		resolved ? formatDisplayRange(resolved, resolvedLocale) : ''
	);

	let detailsEl = $state<HTMLDetailsElement | null>(null);
	let placement = $state<DropdownPlacement>({
		end: false,
		top: false,
		maxHeight: 380
	});

	function isCompleteRange(next: string): boolean {
		const { start, end } = parseRangeValue(next);
		return Boolean(
			start &&
				end &&
				/^\d{4}-\d{2}-\d{2}$/.test(start) &&
				/^\d{4}-\d{2}-\d{2}$/.test(end)
		);
	}

	function setRange(next: string) {
		value = next;
		onChange?.(next);
		if (closeOnSelect && isCompleteRange(next) && detailsEl) {
			detailsEl.open = false;
		}
	}

	function onToggle(event: Event) {
		const details = event.currentTarget as HTMLDetailsElement;
		if (disabled) {
			details.open = false;
			return;
		}
		if (details.open) {
			placement = measureDropdownPlacement(details, {
				panelWidth: compact ? 272 : 296,
				panelHeight: compact ? 360 : 380
			});
		}
	}

	const rootClass = $derived(
		[
			dropdownPlacementClassName(placement),
			'wash-daterange w-full dropdown-no-hover',
			disabled && 'pointer-events-none opacity-60',
			className
		]
			.filter(Boolean)
			.join(' ')
	);
	const panelStyle = $derived(dropdownPanelStyle(placement));
</script>

<details bind:this={detailsEl} class={rootClass} ontoggle={onToggle}>
	<summary
		id={rootId}
		class="wash-daterange__trigger input input-bordered flex w-full items-center justify-between gap-2 border-ink-border [&::-webkit-details-marker]:hidden {disabled
			? 'cursor-not-allowed'
			: 'cursor-pointer'} {compact ? 'input-sm' : ''} {triggerClassName}"
		aria-controls={panelId}
		aria-label={ariaLabel ??
			(display ? `Date range: ${display}` : placeholder)}
		aria-haspopup="dialog"
		aria-disabled={disabled || undefined}
	>
		<span
			class="min-w-0 truncate text-sm {display
				? 'text-base-content'
				: 'text-ink-muted'}"
		>
			{display || placeholder}
		</span>
		<LucideCalendar className="size-4 shrink-0 opacity-55" />
	</summary>
	<div
		id={panelId}
		class="dropdown-content wash-date__panel {DROPDOWN_PANEL_Z} rounded-box border border-ink-border bg-base-100 p-1 shadow-[var(--shadow-paper-md)] {placement.top
			? 'bottom-full mb-2 mt-0'
			: 'mt-2'}"
		style:max-height="{panelStyle.maxHeight}px"
		style:--wash-dropdown-max-h={panelStyle['--wash-dropdown-max-h']}
		role="dialog"
		aria-label="Choose date range"
	>
		<WashCalendar
			mode="range"
			size={compact ? 'sm' : 'md'}
			bordered={false}
			value={resolved}
			onChange={setRange}
			{min}
			{max}
			{isDateDisallowed}
			locale={resolvedLocale}
		/>
	</div>
</details>
{#if name}
	<input type="hidden" {name} value={value ?? ''} {required} {disabled} />
{/if}
