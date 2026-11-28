<script lang="ts">
	/**
	 * Svelte adapter for Design WashCalendar (web 1.3.0).
	 * Same props as Design studio: mode, value, min, max, showOutsideDays,
	 * markedDates, size, bordered, includeTime, aria-label, onChange.
	 * Boot: app already calls `initWash` via WashThemeTool (see Design Svelte snippet).
	 * Styles: Design `wash-calendar*` / `wash-time*` from package styles.css.
	 * @see https://design-menzies.netlify.app/ — Calendar
	 */
	import LucideChevronLeft from '$lib/component/own/library/lucide/LucideChevronLeft.svelte';
	import LucideChevronRight from '$lib/component/own/library/lucide/LucideChevronRight.svelte';
	import WashTimePicker from '$lib/component/wash/timepicker/WashTimePicker.svelte';
	import {
		DEFAULT_CALENDAR_TIME,
		addMonths,
		buildMonthCells,
		buildYearOptions,
		canGoToAdjacentMonth,
		clampISODate,
		compareISODate,
		daysInMonth,
		formatDateTimeLocal,
		formatMultiValue,
		formatRangeValue,
		isISOInRange,
		monthOptions,
		normalizeTime,
		parseDateTimeLocal,
		parseISODate,
		parseMultiValue,
		parseRangeValue,
		shiftISODate,
		startOfMonth,
		toISODate,
		toISODateFromDateTime,
		weekdayLabels
	} from '$lib/util/wash-calendar-date.util';
	import {
		DROPDOWN_PANEL_OVERFLOW,
		DROPDOWN_PANEL_Z,
		createWashId,
		dropdownPanelStyle,
		dropdownPlacementClassName,
		measureDropdownPlacement,
		type DropdownPlacement
	} from '@menzies-mariesta-com/menzies-design-wash-ui/core';

	export type WashCalendarMode = 'single' | 'range' | 'multi';
	export type WashCalendarDayMeta = {
		marked?: boolean;
		className?: string;
	};

	let {
		mode = 'single',
		value = $bindable(''),
		onChange,
		viewDate,
		onViewDateChange,
		min,
		max,
		isDateDisallowed,
		markedDates,
		getDayMeta,
		showOutsideDays = true,
		firstDayOfWeek = 0,
		locale,
		maxYears = 50,
		size = 'md',
		bordered = true,
		includeTime = false,
		defaultTime = DEFAULT_CALENDAR_TIME,
		timeStep = 300,
		className = '',
		id,
		'aria-label': ariaLabel = 'Calendar'
	}: {
		mode?: WashCalendarMode;
		value?: string;
		onChange?: (value: string) => void;
		viewDate?: string;
		onViewDateChange?: (iso: string) => void;
		min?: string;
		max?: string;
		isDateDisallowed?: (date: Date) => boolean;
		markedDates?: Iterable<string>;
		getDayMeta?: (iso: string, date: Date) => WashCalendarDayMeta | undefined;
		showOutsideDays?: boolean;
		firstDayOfWeek?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
		locale?: string;
		maxYears?: number;
		size?: 'md' | 'sm';
		bordered?: boolean;
		/** When true and `mode="single"`, show time footer and emit `YYYY-MM-DDTHH:mm:ss`. */
		includeTime?: boolean;
		/** Default `HH:mm` / `HH:mm:ss` when value is day-only or empty. */
		defaultTime?: string;
		/** Kept for API compatibility; analog clock ignores step. */
		timeStep?: number;
		className?: string;
		id?: string;
		'aria-label'?: string;
	} = $props();

	const generatedId = createWashId('wash-cal');
	const rootId = $derived(id ?? generatedId);
	const timeInputId = $derived(`${rootId}-time`);
	const resolvedLocale = $derived(
		locale ??
			(typeof navigator !== 'undefined' ? navigator.language : 'en-US')
	);
	const todayISO = toISODate(new Date());
	const compact = $derived(size === 'sm');
	const withTime = $derived(includeTime && mode === 'single');
	const resolvedDefaultTime = $derived(
		normalizeTime(defaultTime) ?? '09:00:00'
	);

	function defaultViewISOFrom(
		modeValue: WashCalendarMode,
		valueStr: string,
		boundsMin?: string,
		boundsMax?: string
	): string {
		const emptyDefault = () => clampISODate(todayISO, boundsMin, boundsMax);
		if (modeValue === 'range') {
			return parseRangeValue(valueStr).start || emptyDefault();
		}
		if (modeValue === 'multi') {
			return parseMultiValue(valueStr)[0] || emptyDefault();
		}
		if (!valueStr.trim()) return emptyDefault();
		return toISODateFromDateTime(valueStr) || valueStr || emptyDefault();
	}

	let internalViewISO = $state(todayISO);
	let focusISO = $state(todayISO);
	let rangeAnchor = $state<string | null>(null);
	let monthDetailsEl = $state<HTMLDetailsElement | null>(null);
	let yearDetailsEl = $state<HTMLDetailsElement | null>(null);
	let monthPlacement = $state<DropdownPlacement>({
		end: false,
		top: false,
		maxHeight: 320
	});
	let yearPlacement = $state<DropdownPlacement>({
		end: false,
		top: false,
		maxHeight: 240
	});
	let didInitView = $state(false);

	$effect(() => {
		if (viewDate) {
			internalViewISO = toISODateFromDateTime(viewDate) || viewDate;
			return;
		}
		if (!didInitView) {
			internalViewISO = defaultViewISOFrom(mode, value, min, max);
			focusISO = clampISODate(
				toISODateFromDateTime(internalViewISO) || internalViewISO,
				min,
				max
			);
			didInitView = true;
		}
	});

	const viewISO = $derived(viewDate ?? internalViewISO);
	const viewMonth = $derived(
		startOfMonth(toISODateFromDateTime(viewISO) || viewISO)
	);
	const selectedDay = $derived(
		mode === 'range'
			? parseRangeValue(value).start || ''
			: mode === 'multi'
				? parseMultiValue(value)[0] || ''
				: withTime
					? toISODateFromDateTime(value) || ''
					: value || ''
	);
	const selectedTime = $derived(
		withTime
			? parseDateTimeLocal(value, resolvedDefaultTime).time
			: resolvedDefaultTime
	);
	const months = $derived(monthOptions(resolvedLocale));
	const weekdays = $derived(weekdayLabels(resolvedLocale, firstDayOfWeek));
	const years = $derived(buildYearOptions(min, max, maxYears));
	const canGoPrevMonth = $derived(
		canGoToAdjacentMonth(viewMonth, -1, min, max)
	);
	const canGoNextMonth = $derived(
		canGoToAdjacentMonth(viewMonth, 1, min, max)
	);
	const cells = $derived(
		buildMonthCells(viewMonth, firstDayOfWeek, showOutsideDays)
	);
	const cellWeeks = $derived(
		Array.from({ length: Math.ceil(cells.length / 7) }, (_, weekIndex) =>
			cells.slice(weekIndex * 7, weekIndex * 7 + 7)
		)
	);
	const rangeParsed = $derived(
		mode === 'range' ? parseRangeValue(value) : null
	);
	const multiSet = $derived(
		mode === 'multi' ? new Set(parseMultiValue(value)) : null
	);
	const markedSet = $derived.by(() => {
		const set = new Set<string>();
		if (markedDates) for (const d of markedDates) set.add(d);
		return set;
	});

	const shellClass = $derived(
		[
			'wash-calendar',
			'no-overflow-marquee',
			withTime ? 'wash-calendar--with-time' : '',
			compact ? 'wash-calendar--sm' : '',
			'rounded-box border bg-base-100',
			bordered
				? 'border-base-300 shadow-[var(--shadow-paper-sm)]'
				: 'border-transparent shadow-none',
			compact ? 'p-2' : 'p-3',
			className
		]
			.filter(Boolean)
			.join(' ')
	);

	function setValue(next: string) {
		value = next;
		onChange?.(next);
	}

	function setViewISO(iso: string) {
		internalViewISO = iso;
		onViewDateChange?.(iso);
	}

	function isDisabled(iso: string, date: Date): boolean {
		if (!iso) return true;
		if (min && compareISODate(iso, min) < 0) return true;
		if (max && compareISODate(iso, max) > 0) return true;
		if (isDateDisallowed?.(date)) return true;
		return false;
	}

	function moveViewTo(iso: string) {
		const clamped = clampISODate(iso, min, max);
		setViewISO(clamped);
		focusISO = clamped;
	}

	function selectDay(iso: string, date: Date) {
		if (isDisabled(iso, date)) return;
		if (mode === 'single') {
			if (withTime) setValue(formatDateTimeLocal(iso, selectedTime));
			else setValue(iso);
			focusISO = iso;
			return;
		}
		if (mode === 'multi') {
			const next = new Set(parseMultiValue(value));
			if (next.has(iso)) next.delete(iso);
			else next.add(iso);
			setValue(formatMultiValue([...next]));
			focusISO = iso;
			return;
		}
		if (!rangeAnchor || (rangeParsed?.start && rangeParsed.end)) {
			rangeAnchor = iso;
			setValue(iso);
			focusISO = iso;
			return;
		}
		setValue(formatRangeValue(rangeAnchor, iso));
		rangeAnchor = null;
		focusISO = iso;
	}

	function setTimePart(time: string) {
		if (!withTime) return;
		const t = normalizeTime(time) ?? selectedTime;
		const day = selectedDay || todayISO;
		setValue(formatDateTimeLocal(day, t));
		focusISO = day;
	}

	function updateNavPlacement(
		details: HTMLDetailsElement | null,
		kind: 'month' | 'year'
	) {
		if (!details) return;
		const next = measureDropdownPlacement(details, {
			panelWidth: kind === 'year' ? 96 : 160,
			panelHeight: kind === 'year' ? 240 : 320
		});
		if (kind === 'month') monthPlacement = next;
		else yearPlacement = next;
	}

	function onKeyDown(e: KeyboardEvent) {
		const focus = focusISO || todayISO;
		let next: string | null = null;
		switch (e.key) {
			case 'ArrowLeft':
				next = shiftISODate(focus, -1);
				break;
			case 'ArrowRight':
				next = shiftISODate(focus, 1);
				break;
			case 'ArrowUp':
				next = shiftISODate(focus, -7);
				break;
			case 'ArrowDown':
				next = shiftISODate(focus, 7);
				break;
			case 'Home': {
				const d = parseISODate(focus);
				if (d) next = toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
				break;
			}
			case 'End': {
				const d = parseISODate(focus);
				if (d) {
					next = toISODate(
						new Date(
							d.getFullYear(),
							d.getMonth(),
							daysInMonth(d.getFullYear(), d.getMonth())
						)
					);
				}
				break;
			}
			case 'PageUp': {
				const d = parseISODate(focus);
				if (d)
					next = toISODate(
						new Date(d.getFullYear(), d.getMonth() - 1, d.getDate())
					);
				break;
			}
			case 'PageDown': {
				const d = parseISODate(focus);
				if (d)
					next = toISODate(
						new Date(d.getFullYear(), d.getMonth() + 1, d.getDate())
					);
				break;
			}
			case 'Enter':
			case ' ': {
				e.preventDefault();
				const d = parseISODate(focus);
				if (d) selectDay(focus, d);
				return;
			}
			case 'Escape':
				if (
					e.currentTarget instanceof Element &&
					e.currentTarget.querySelector(
						'details.wash-calendar__nav-dropdown[open]'
					)
				) {
					return;
				}
				if (mode === 'range' && rangeAnchor) {
					e.preventDefault();
					rangeAnchor = null;
					setValue('');
				}
				return;
			default:
				return;
		}
		if (!next) return;
		e.preventDefault();
		const clamped = clampISODate(next, min, max);
		focusISO = clamped;
		const focusDate = parseISODate(clamped);
		const view = startOfMonth(viewISO);
		if (
			focusDate &&
			(focusDate.getFullYear() !== view.getFullYear() ||
				focusDate.getMonth() !== view.getMonth())
		) {
			setViewISO(clamped);
		}
	}
</script>

<!-- Keyboard grid: focusable shell for arrow-key month navigation. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	id={rootId}
	class={shellClass}
	role="application"
	tabindex="0"
	aria-label={ariaLabel}
	onkeydown={onKeyDown}
>
	<div class="wash-calendar__ui">
	<div class="wash-calendar__header">
		<div
			class="tooltip tooltip-primary tooltip-bottom"
			data-tip="Previous month"
		>
			<button
				type="button"
				class="btn btn-ghost btn-square btn-sm btn-primary wash-calendar__step cursor-pointer"
				aria-label="Previous month"
				disabled={!canGoPrevMonth}
				onclick={() => {
					if (!canGoPrevMonth) return;
					moveViewTo(toISODate(addMonths(viewMonth, -1)));
				}}
			>
				<LucideChevronLeft className="size-4" />
			</button>
		</div>

		<details
			bind:this={monthDetailsEl}
			class={dropdownPlacementClassName(
				monthPlacement,
				'wash-calendar__nav-dropdown wash-calendar__nav-dropdown--month dropdown-no-hover'
			)}
			ontoggle={(e) => {
				const el = e.currentTarget;
				if (el.open) {
					updateNavPlacement(el, 'month');
					requestAnimationFrame(() => {
						el
							.querySelector('[aria-selected="true"]')
							?.scrollIntoView({ block: 'nearest' });
					});
				}
			}}
		>
			<summary
				id="{rootId}-month"
				class="btn btn-ghost btn-sm wash-calendar__nav-trigger cursor-pointer [&::-webkit-details-marker]:hidden {compact
					? 'btn-xs'
					: ''}"
				aria-label="Month: {months[viewMonth.getMonth()]?.label ?? ''}"
			>
				<span class="min-w-0 truncate"
					>{months[viewMonth.getMonth()]?.label ?? ''}</span
				>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="wash-calendar__nav-chevron size-3.5 shrink-0 opacity-60"
					aria-hidden="true"
				>
					<path d="m6 9 6 6 6-6" />
				</svg>
			</summary>
			<ul
				class="menu menu-sm dropdown-content wash-scroll-native wash-calendar__nav-menu {DROPDOWN_PANEL_Z} {DROPDOWN_PANEL_OVERFLOW} rounded-box border border-ink-border bg-base-100 shadow-[var(--shadow-paper-md)] {monthPlacement.top
					? 'mb-1'
					: 'mt-1'}"
				style:max-height="{dropdownPanelStyle(monthPlacement).maxHeight}px"
				style:--wash-dropdown-max-h={dropdownPanelStyle(monthPlacement)[
					'--wash-dropdown-max-h'
				]}
				role="listbox"
				aria-label="Month"
				tabindex="-1"
			>
				{#each months as opt (opt.value)}
					<li>
						<button
							type="button"
							role="option"
							aria-selected={opt.value === viewMonth.getMonth()}
							class="cursor-pointer {opt.value === viewMonth.getMonth()
								? 'menu-wash-active font-semibold'
								: ''}"
							onclick={() => {
								moveViewTo(
									toISODate(new Date(viewMonth.getFullYear(), opt.value, 1))
								);
								if (monthDetailsEl) monthDetailsEl.open = false;
							}}
						>
							{opt.label}
						</button>
					</li>
				{/each}
			</ul>
		</details>

		<details
			bind:this={yearDetailsEl}
			class={dropdownPlacementClassName(
				yearPlacement,
				'wash-calendar__nav-dropdown wash-calendar__nav-dropdown--year dropdown-no-hover'
			)}
			ontoggle={(e) => {
				const el = e.currentTarget;
				if (el.open) {
					updateNavPlacement(el, 'year');
					requestAnimationFrame(() => {
						el
							.querySelector('[aria-selected="true"]')
							?.scrollIntoView({ block: 'nearest' });
					});
				}
			}}
		>
			<summary
				id="{rootId}-year"
				class="btn btn-ghost btn-sm wash-calendar__nav-trigger cursor-pointer [&::-webkit-details-marker]:hidden {compact
					? 'btn-xs'
					: ''}"
				aria-label="Year: {viewMonth.getFullYear()}"
			>
				<span class="min-w-0 truncate">{viewMonth.getFullYear()}</span>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="wash-calendar__nav-chevron size-3.5 shrink-0 opacity-60"
					aria-hidden="true"
				>
					<path d="m6 9 6 6 6-6" />
				</svg>
			</summary>
			<ul
				class="menu menu-sm dropdown-content wash-scroll-native wash-calendar__nav-menu {DROPDOWN_PANEL_Z} {DROPDOWN_PANEL_OVERFLOW} rounded-box border border-ink-border bg-base-100 shadow-[var(--shadow-paper-md)] {yearPlacement.top
					? 'mb-1'
					: 'mt-1'}"
				style:max-height="{dropdownPanelStyle(yearPlacement).maxHeight}px"
				style:--wash-dropdown-max-h={dropdownPanelStyle(yearPlacement)[
					'--wash-dropdown-max-h'
				]}
				role="listbox"
				aria-label="Year"
				tabindex="-1"
			>
				{#each years as opt (opt.value)}
					<li>
						<button
							type="button"
							role="option"
							aria-selected={opt.value === viewMonth.getFullYear()}
							class="cursor-pointer {opt.value === viewMonth.getFullYear()
								? 'menu-wash-active font-semibold'
								: ''}"
							onclick={() => {
								moveViewTo(
									toISODate(new Date(opt.value, viewMonth.getMonth(), 1))
								);
								if (yearDetailsEl) yearDetailsEl.open = false;
							}}
						>
							{opt.label}
						</button>
					</li>
				{/each}
			</ul>
		</details>

		<div class="tooltip tooltip-primary tooltip-bottom" data-tip="Next month">
			<button
				type="button"
				class="btn btn-ghost btn-square btn-sm btn-primary wash-calendar__step cursor-pointer"
				aria-label="Next month"
				disabled={!canGoNextMonth}
				onclick={() => {
					if (!canGoNextMonth) return;
					moveViewTo(toISODate(addMonths(viewMonth, 1)));
				}}
			>
				<LucideChevronRight className="size-4" />
			</button>
		</div>
	</div>

	<div id="{rootId}-caption" class="wash-calendar__caption sr-only">
		{months[viewMonth.getMonth()]?.label}
		{viewMonth.getFullYear()}
	</div>

	<table class="wash-calendar__grid" aria-labelledby="{rootId}-caption">
		<thead>
			<tr>
				{#each weekdays as label (label)}
					<th class="wash-calendar__weekday" scope="col">{label}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each cellWeeks as week, weekIndex (weekIndex)}
				<tr>
					{#each week as cell, cellIndex (`${weekIndex}-${cellIndex}`)}
						{#if !cell.iso}
							<td class="wash-calendar__day-empty" aria-hidden="true"></td>
						{:else}
							{@const disabled = isDisabled(cell.iso, cell.date)}
							{@const isToday = cell.iso === todayISO}
							{@const isFocus = cell.iso === focusISO}
							{@const meta = getDayMeta?.(cell.iso, cell.date)}
							{@const marked = Boolean(meta?.marked || markedSet.has(cell.iso))}
							{@const selection = (() => {
								let selected = false;
								let inRange = false;
								let rangeEdge = false;
								if (mode === 'single')
									selected = selectedDay === cell.iso;
								else if (mode === 'multi' && multiSet)
									selected = multiSet.has(cell.iso);
								else if (mode === 'range' && rangeParsed) {
									const start = rangeParsed.start;
									const end = rangeParsed.end || rangeAnchor || '';
									if (start && end) {
										inRange = isISOInRange(cell.iso, start, end);
										rangeEdge = cell.iso === start || cell.iso === end;
										selected = rangeEdge;
									} else if (start) selected = cell.iso === start;
								}
								return { selected, inRange, rangeEdge };
							})()}
							<td data-slot="calendar-day">
								<button
									type="button"
									tabindex={isFocus ? 0 : -1}
									aria-selected={selection.selected || selection.inRange}
									aria-current={isToday ? 'date' : undefined}
									aria-disabled={disabled || undefined}
									{disabled}
									class={[
										'wash-calendar__day',
										!cell.inMonth && 'wash-calendar__day--outside',
										isToday && !selection.selected && 'wash-calendar__day--today',
										selection.inRange &&
											!selection.rangeEdge &&
											'wash-calendar__day--in-range',
										selection.selected && 'wash-calendar__day--selected',
										disabled && 'wash-calendar__day--disabled',
										meta?.className
									]
										.filter(Boolean)
										.join(' ')}
									onclick={() => selectDay(cell.iso, cell.date)}
									onfocus={() => {
										focusISO = cell.iso;
									}}
								>
									<span>{cell.day}</span>
									{#if marked}
										<span class="wash-calendar__mark" aria-hidden="true"></span>
									{/if}
								</button>
							</td>
						{/if}
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	</div>

	{#if withTime}
		<div class="wash-calendar__time">
			<span class="wash-calendar__time-label" id="{timeInputId}-label"
				>Time</span
			>
			<WashTimePicker
				id={timeInputId}
				value={selectedTime}
				onChange={setTimePart}
				locale={resolvedLocale}
				size={compact ? 'sm' : 'md'}
				aria-label="Time"
			/>
		</div>
	{/if}
</div>
