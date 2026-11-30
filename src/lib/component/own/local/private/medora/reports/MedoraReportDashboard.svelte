<script lang="ts">
	import { tick } from 'svelte';
	import WashCard from '$lib/component/wash/card/WashCard.svelte';
	import WashCardBody from '$lib/component/wash/card/body/WashCardBody.svelte';
	import WashSelect from '$lib/component/wash/select/WashSelect.svelte';
	import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';
	import type { MenziesTableColumn } from '$lib/component/own/library/menzies/table/MenziesTable.svelte';
	import { D3Util, type BarChartOptions, type LineChartOptions } from '$lib/util/d3.util';
	import {
		aggregateReportByDimension,
		aggregateReportByTimeDay,
		buildReportPivot,
		isReportTimeDimension,
		type ReportAnalyticsConfig,
		type ReportTimeSeriesPoint
	} from '$lib/tool/medora/medora-report-analytics.util';
	import { reportColumnHeader } from '$lib/tool/medora/report-column-label.util';
	import { formatMoneyAmount, NUMBER_DISPLAY_EMPTY } from '$lib/util/number-display.util';
	import { formatReportCell } from '$lib/tool/medora/medora-report-format.util';
	import { isReportMeasureField } from '$lib/tool/medora/medora-report-analytics.util';
	import { m } from '$lib/paraglide/messages';

	let {
		rows,
		columns,
		config,
		loading = false
	}: {
		rows: Record<string, unknown>[];
		columns: MenziesTableColumn<Record<string, unknown>>[];
		config: ReportAnalyticsConfig;
		loading?: boolean;
	} = $props();

	let dimensionField = $state(
		config.defaultDimension ?? config.dimensions[0] ?? ''
	);
	let measureField = $state(
		config.defaultMeasure ?? config.measures[0] ?? ''
	);
	let pivotColField = $state(config.pivotColDimension ?? '');

	let chartContainer = $state<HTMLDivElement | null>(null);

	const dimensionOptions = $derived(
		config.dimensions.map((f) => ({
			value: f,
			label: reportColumnHeader(f, undefined)
		}))
	);
	const measureOptions = $derived(
		config.measures.map((f) => ({
			value: f,
			label: reportColumnHeader(f, undefined)
		}))
	);
	const pivotColOptions = $derived([
		{ value: '', label: m.report_pivot_col_none() },
		...config.dimensions
			.filter((f) => f !== dimensionField)
			.map((f) => ({
				value: f,
				label: reportColumnHeader(f, undefined)
			}))
	]);

	const useLineChart = $derived(
		isReportTimeDimension(dimensionField) &&
			(config.preferLineForTimeDimensions ?? true)
	);

	const barChartSeries = $derived(
		dimensionField && measureField && !useLineChart
			? aggregateReportByDimension(rows, dimensionField, measureField)
			: []
	);

	const lineChartSeries = $derived(
		dimensionField && measureField && useLineChart
			? aggregateReportByTimeDay(rows, dimensionField, measureField)
			: []
	);

	const pivot = $derived(
		dimensionField && measureField
			? buildReportPivot(
					rows,
					dimensionField,
					pivotColField.trim() || null,
					measureField
				)
			: { rows: [], cols: [], values: [] }
	);

	function formatMeasureValue(value: number): string {
		if (isReportMeasureField(measureField)) {
			return formatReportCell(measureField, value);
		}
		return formatMoneyAmount(value);
	}

	$effect(() => {
		void dimensionField;
		void measureField;
		void useLineChart;
		void barChartSeries;
		void lineChartSeries;
		const container = chartContainer;
		if (!container) return;

		let cancelled = false;
		let retries = 0;
		const draw = () => {
			if (cancelled || !chartContainer) return;
			const w = chartContainer.clientWidth;
			const h = chartContainer.clientHeight || 240;
			if (w <= 0 && retries++ < 20) {
				setTimeout(draw, 50);
				return;
			}
			if (useLineChart) {
				if (!lineChartSeries.length) {
					D3Util.clear(chartContainer);
					return;
				}
				const options: LineChartOptions<ReportTimeSeriesPoint> = {
					container: chartContainer,
					data: lineChartSeries,
					width: w,
					height: h,
					xAccessor: (d) => d.at,
					yAccessor: (d) => d.value,
					xScaleType: 'time',
					showGrid: true,
					showPoints: lineChartSeries.length <= 40,
					includeZero: true,
					tooltipFormatter: (d) =>
						m.report_chart_tooltip({
							label: d.label,
							value: formatMeasureValue(d.value)
						})
				};
				D3Util.createLineChart(options);
				return;
			}
			if (!barChartSeries.length) {
				D3Util.clear(chartContainer);
				return;
			}
			const options: BarChartOptions<(typeof barChartSeries)[0]> = {
				container: chartContainer,
				data: barChartSeries,
				width: w,
				height: h,
				xAccessor: (d) => d.label,
				yAccessor: (d) => d.value,
				showGrid: true,
				tooltipFormatter: (d) =>
					m.report_chart_tooltip({
						label: d.label,
						value: formatMeasureValue(d.value)
					})
			};
			D3Util.createBarChart(options);
		};
		void tick().then(() => requestAnimationFrame(draw));
		return () => {
			cancelled = true;
		};
	});
</script>

<WashCard className="mb-4">
	<WashCardBody>
		<div class="mb-3 flex flex-wrap items-end gap-4">
			<div class="min-w-[10rem]">
				<label class="text-xs opacity-80" for="report-ana-dim">{m.report_chart_dimension()}</label>
				<WashSelect
					id="report-ana-dim"
					className="mt-1 w-full"
					bind:value={dimensionField}
					options={dimensionOptions}
					disabled={loading || !dimensionOptions.length}
				/>
			</div>
			<div class="min-w-[10rem]">
				<label class="text-xs opacity-80" for="report-ana-meas">{m.report_chart_measure()}</label>
				<WashSelect
					id="report-ana-meas"
					className="mt-1 w-full"
					bind:value={measureField}
					options={measureOptions}
					disabled={loading || !measureOptions.length}
				/>
			</div>
			<div class="min-w-[10rem]">
				<label class="text-xs opacity-80" for="report-ana-pivot-col">{m.report_pivot_column()}</label>
				<WashSelect
					id="report-ana-pivot-col"
					className="mt-1 w-full"
					bind:value={pivotColField}
					options={pivotColOptions}
					disabled={loading}
				/>
			</div>
		</div>

		{#if loading}
			<WashDataLoading label={m.loading()} />
		{:else if rows.length === 0}
			<p class="text-sm opacity-70">{m.report_empty_preview()}</p>
		{:else}
			<p class="mb-2 text-xs opacity-70">{m.report_analytics_preview_hint()}</p>
			<div class="grid gap-4 lg:grid-cols-2">
				<div>
					<h3 class="mb-2 text-sm font-semibold">{m.report_chart_title()}</h3>
					<div
						bind:this={chartContainer}
						class="h-60 w-full min-w-0 rounded-box border border-base-300 bg-base-100"
						role="img"
						aria-label={m.report_chart_title()}
					></div>
				</div>
				<div class="min-w-0">
					<h3 class="mb-2 text-sm font-semibold">{m.report_pivot_title()}</h3>
					<div class="max-h-60 overflow-auto rounded-box border border-base-300">
						<table class="table table-xs table-zebra">
							<thead>
								<tr>
									<th class="whitespace-nowrap">
										{reportColumnHeader(dimensionField, undefined)}
									</th>
									{#each pivot.cols as col (col)}
										<th class="whitespace-nowrap text-right">{col}</th>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each pivot.rows as rowLabel, ri (rowLabel)}
									<tr>
										<th class="whitespace-nowrap">{rowLabel}</th>
										{#each pivot.cols as _, ci (ci)}
											<td class="text-right tabular-nums">
												{formatMeasureValue(
													pivot.values[ri]?.[ci] ?? 0
												)}
											</td>
										{/each}
									</tr>
								{:else}
									<tr>
										<td colspan={Math.max(1, pivot.cols.length + 1)}>
											{NUMBER_DISPLAY_EMPTY}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			</div>
		{/if}
	</WashCardBody>
</WashCard>