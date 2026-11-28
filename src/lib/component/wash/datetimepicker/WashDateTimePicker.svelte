<script lang="ts">
	/**
	 * Date and time in one dropdown via {@link WashCalendar} `includeTime`.
	 * Mirrors `@menzies-mariesta-com/menzies-design-wash-ui` WashDateTimePicker.
	 */
	import LucideClock from '$lib/component/own/library/lucide/LucideClock.svelte';
	import WashCalendar from '$lib/component/wash/calendar/WashCalendar.svelte';
	import {
		DEFAULT_CALENDAR_TIME,
		formatDateTimeDisplay,
		formatDateTimeLocal,
		parseDateTimeLocal,
		toISODateFromDateTime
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
		defaultTime = DEFAULT_CALENDAR_TIME,
		isDateDisallowed,
		locale,
		size = 'md',
		disabled = false,
		required = false,
		name,
		id,
		className = '',
		triggerClassName = '',
		closeOnSelect = false,
		'aria-label': ariaLabel
	}: {
		value?: string;
		onChange?: (value: string) => void;
		min?: string;
		max?: string;
		defaultTime?: string;
		isDateDisallowed?: (date: Date) => boolean;
		locale?: string;
		size?: 'md' | 'sm';
		disabled?: boolean;
		required?: boolean;
		name?: string;
		id?: string;
		className?: string;
		triggerClassName?: string;
		closeOnSelect?: boolean;
		'aria-label'?: string;
	} = $props();

	const generatedId = createWashId('wash-datetime');
	const rootId = $derived(id ?? generatedId);
	const panelId = $derived(`${rootId}-panel`);
	const compact = $derived(size === 'sm');
	const resolvedLocale = $derived(
		locale ??
			(typeof navigator !== 'undefined' ? navigator.language : 'en-US')
	);
	const calendarMin = $derived(
		min ? toISODateFromDateTime(min) || min.slice(0, 10) : undefined
	);
	const calendarMax = $derived(
		max ? toISODateFromDateTime(max) || max.slice(0, 10) : undefined
	);
	const resolved = $derived((value ?? '').trim());
	const display = $derived(formatDateTimeDisplay(resolved, resolvedLocale));

	let detailsEl = $state<HTMLDetailsElement | null>(null);
	let placement = $state<DropdownPlacement>({
		end: false,
		top: false,
		maxHeight: 460
	});

	function setValue(next: string) {
		const { date, time } = parseDateTimeLocal(next, defaultTime);
		const formatted = date ? formatDateTimeLocal(date, time) : next;
		value = formatted;
		onChange?.(formatted);
		if (closeOnSelect && detailsEl) detailsEl.open = false;
	}

	function onToggle(event: Event) {
		const details = event.currentTarget as HTMLDetailsElement;
		if (disabled) {
			details.open = false;
			return;
		}
		if (details.open) {
			placement = measureDropdownPlacement(details, {
				panelWidth: compact ? 288 : 328,
				panelHeight: compact ? 440 : 460
			});
		}
	}

	const rootClass = $derived(
		[
			dropdownPlacementClassName(placement),
			'wash-datetime w-full dropdown-no-hover',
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
		class="wash-datetime__trigger input input-bordered flex w-full items-center justify-between gap-2 border-ink-border [&::-webkit-details-marker]:hidden {disabled
			? 'cursor-not-allowed'
			: 'cursor-pointer'} {compact ? 'input-sm' : ''} {triggerClassName}"
		aria-controls={panelId}
		aria-label={ariaLabel ??
			(display ? `Date and time: ${display}` : 'Pick date and time')}
		aria-haspopup="dialog"
		aria-disabled={disabled || undefined}
	>
		<span class="min-w-0 truncate text-sm text-base-content">
			{display || 'Pick date and time'}
		</span>
		<LucideClock className="size-4 shrink-0 opacity-55" />
	</summary>
	<div
		id={panelId}
		class="dropdown-content wash-date__panel {DROPDOWN_PANEL_Z} rounded-box border border-ink-border bg-base-100 p-1 shadow-[var(--shadow-paper-md)] {placement.top
			? 'bottom-full mb-2 mt-0'
			: 'mt-2'}"
		style:max-height="{panelStyle.maxHeight}px"
		style:--wash-dropdown-max-h={panelStyle['--wash-dropdown-max-h']}
		role="dialog"
		aria-label="Choose date and time"
	>
		<WashCalendar
			mode="single"
			includeTime
			size={compact ? 'sm' : 'md'}
			bordered={false}
			value={resolved}
			onChange={setValue}
			min={calendarMin}
			max={calendarMax}
			{defaultTime}
			{isDateDisallowed}
			locale={resolvedLocale}
		/>
	</div>
</details>
{#if name}
	<input type="hidden" {name} value={value ?? ''} {required} {disabled} />
{/if}