<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { RouterUtil } from '$lib/util/router.util.svelte';

	import WashDialog from '$lib/component/wash/dialog/WashDialog.svelte';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashAlert from '$lib/component/wash/alert/WashAlert.svelte';
	import WashIndicator from '$lib/component/wash/indicator/WashIndicator.svelte';
	import WashIndicatorItem from '$lib/component/wash/indicator/item/WashIndicatorItem.svelte';
	import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';

	import LucideBell from '$lib/component/own/library/lucide/LucideBell.svelte';

	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { VisitState } from '$lib/state/visit.state.svelte';

	import { StatusColorEnum } from '$lib/model/enum/color.enum';

	type NotificationListItem = {
		id: number;
		eventType: string;
		severity: string;
		title: string | null;
		message: string;
		createdAt: string;
		readAt: string | null;
		hospitalId: string | null;
		visitId: string | null;
		referHistoryId: number | null;
		link: string | null;
	};

	let {
		hospitalId: hospitalIdProp = undefined,
		triggerClassName = ''
	}: { hospitalId?: string | null; triggerClassName?: string } =
		$props();

	const routeHospitalId = $derived(
		typeof page.params.hospital_id === 'string'
			? (page.params.hospital_id as string)
			: null
	);
	const effectiveHospitalId = $derived(
		hospitalIdProp !== undefined ? hospitalIdProp : routeHospitalId
	);

	const lifeCycleUtil = new LifeCycleUtil();
	const routerUtil = new RouterUtil();

	let unreadCount = $state(0);

	let modalOpen = $state(false);
	let modalLoading = $state(false);
	let modalPage = $state(1);
	let modalPageSize = $state(10);
	let modalTotalPages = $state(1);
	let modalItems = $state<NotificationListItem[]>([]);
	let prevHospitalId: string | null = $state(null);

	/** Poll unread count so the badge updates without full page reload. */
	const UNREAD_POLL_MS = 30_000;

	const severityToBadgeClass: Record<string, string> = {
		success: 'badge-success',
		info: 'badge-info',
		warning: 'badge-warning',
		error: 'badge-error'
	};

	function clampCount(n: number) {
		return n > 99 ? '99+' : String(n);
	}

	async function refreshUnreadCount(opts?: {
		signal?: AbortSignal;
		isCancelled?: () => boolean;
	}) {
		try {
			const r = await fetch('/api/medora/notification?mode=unreadCount', { signal: opts?.signal });
			if (!r.ok) throw new Error('unread count failed');
			const j = (await r.json()) as { count?: number };
			unreadCount = j.count ?? 0;
		} catch {
			unreadCount = 0;
		}
	}

	/** Badge + open modal list stay in sync when new notifications arrive. */
	async function refreshUnreadAndMaybeModal() {
		await refreshUnreadCount();
		if (modalOpen) {
			await loadModalPage(modalPage);
		}
	}

	async function openModalAndLoad() {
		modalOpen = true;
		modalPage = 1;
		await loadModalPage(1);
	}

	async function loadModalPage(pageNumber: number) {
		modalLoading = true;
		try {
			const qs = new URLSearchParams({
				mode: 'list',
				page: String(pageNumber),
				pageSize: String(modalPageSize),
				read: 'all'
			});
			const r = await fetch(`/api/medora/notification?${qs}`);
			if (!r.ok) throw new Error('list failed');
			const res = (await r.json()) as {
				data: NotificationListItem[];
				totalPages: number;
			};
			modalItems = res.data;
			modalTotalPages = res.totalPages;
			modalPage = pageNumber;
		} catch {
			modalItems = [];
			modalTotalPages = 1;
			modalPage = pageNumber;
		} finally {
			modalLoading = false;
		}
	}

	function getSeverityBadgeClass(severity: string) {
		return severityToBadgeClass[severity] ?? 'badge-info';
	}

	/** Locale-aware date + time from API ISO string. */
	function formatNotificationDateTime(iso: string): string {
		const t = Date.parse(iso);
		if (!Number.isFinite(t)) return '';
		return new Intl.DateTimeFormat(undefined, {
			dateStyle: 'medium',
			timeStyle: 'short'
		}).format(new Date(t));
	}

	async function handleNotificationClick(item: NotificationListItem) {
		try {
			await fetch('/api/medora/notification', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ mode: 'markRead', id: item.id })
			});
		} catch {
			// ignore; we still refresh best-effort
		}

		await refreshUnreadCount();

		if (modalOpen) {
			await loadModalPage(modalPage);
		}

		// Route known refer notifications
		let finalLink = item.link;
		if (item.visitId != null) {
			if (finalLink) {
				const url = new URL(finalLink, window.location.origin);
				url.searchParams.set('visitId', String(item.visitId));
				finalLink = url.pathname + url.search;
			} else if (item.eventType.startsWith('REFER_')) {
				VisitState.visitId = String(item.visitId);
			}
		}

		if (!finalLink) return;
		closeNotificationsModal();
		routerUtil.goToRoute(finalLink);
	}

	async function handleMarkAllRead() {
		try {
			await fetch('/api/medora/notification', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ mode: 'markAllRead' })
			});
		} finally {
			await refreshUnreadCount();
			if (modalOpen) await loadModalPage(modalPage);
		}
	}

	function closeNotificationsModal() {
		modalOpen = false;
	}

	// Initial load + polling + tab visibility (badge stays fresh without WebSockets)
	let mounted = $state(false);
	let pollIntervalId: ReturnType<typeof setInterval> | null = null;

	function onDocumentVisibilityChange() {
		if (typeof document === 'undefined') return;
		if (document.visibilityState === 'visible') {
			void refreshUnreadAndMaybeModal();
		}
	}

	lifeCycleUtil.onMount(() => {
		mounted = true;
		prevHospitalId = effectiveHospitalId ?? null;
		void refreshUnreadCount();

		pollIntervalId = setInterval(() => {
			if (typeof document === 'undefined') return;
			if (document.visibilityState !== 'visible') return;
			void refreshUnreadAndMaybeModal();
		}, UNREAD_POLL_MS);

		document.addEventListener(
			'visibilitychange',
			onDocumentVisibilityChange
		);
	});

	lifeCycleUtil.onDestroy(() => {
		if (pollIntervalId != null) {
			clearInterval(pollIntervalId);
			pollIntervalId = null;
		}
		if (typeof document !== 'undefined') {
			document.removeEventListener(
				'visibilitychange',
				onDocumentVisibilityChange
			);
		}
	});

	afterNavigate(() => {
		void refreshUnreadAndMaybeModal();
	});

	$effect(() => {
		if (!mounted) return;
		const hid = effectiveHospitalId ?? null;
		if (hid === prevHospitalId) return;
		prevHospitalId = hid;
			let cancelled = false;
			const ac = new AbortController();
		void refreshUnreadCount({ signal: ac.signal, isCancelled: () => cancelled });
			return () => {
				cancelled = true;
				ac.abort();
			};
	});
</script>

<!--
	DaisyUI: `.indicator` wraps the control; `.indicator-item` is a sibling before
	the button (not nested inside btn-circle — that misplaces the badge).
	Unread: Design `aura` (currentColor) for a soft pulse around the bell.
-->
<WashIndicator className="z-50 overflow-visible">
	{#if unreadCount > 0}
		<WashIndicatorItem
			className="badge badge-sm badge-error border-base-100 text-[10px] font-semibold leading-none"
		>
			{clampCount(unreadCount)}
		</WashIndicatorItem>
	{/if}
	{#if unreadCount > 0}
		<div class="aura aura-glow duration-500 text-error">
			<WashButton
				className={`btn-circle ${triggerClassName}`.trim()}
				onClick={() => void openModalAndLoad()}
			>
				<LucideBell className="size-6" />
			</WashButton>
		</div>
	{:else}
		<WashButton
			className={`btn-circle ${triggerClassName}`.trim()}
			onClick={() => void openModalAndLoad()}
		>
			<LucideBell className="size-6" />
		</WashButton>
	{/if}
</WashIndicator>

<WashDialog
	id="medora-notifications-modal"
	className="modal-middle"
	open={modalOpen}
	onClose={closeNotificationsModal}
	title="Notifications"
	description={`${modalItems.length} items`}
	boxClassName="max-w-2xl"
>
		<div class="mb-3 flex justify-end">
			<WashButton
				className="btn-ghost btn-sm whitespace-nowrap"
				disabled={modalLoading || unreadCount === 0}
				onClick={handleMarkAllRead}
			>
				Mark all as read
			</WashButton>
		</div>

		<div class="flex flex-col gap-3">
			{#if modalLoading}
				<WashDataLoading />
			{:else if modalItems.length === 0}
				<WashAlert
					type={StatusColorEnum.INFO}
					message="No notifications."
				/>
			{:else}
				<div class="flex flex-col gap-2">
					{#each modalItems as item (item.id)}
						{@const createdLabel = formatNotificationDateTime(
							item.createdAt
						)}
						<WashButton
							className="btn-ghost btn-sm h-auto justify-start gap-3 whitespace-normal py-2 px-3"
							onClick={() => handleNotificationClick(item)}
						>
							<span
								class={`badge badge-sm ${getSeverityBadgeClass(
									item.severity
								)}`}
							></span>
							<div
								class="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
							>
								<span class="font-medium">
									{item.title ?? 'Notification'}
								</span>
								<span class="text-xs opacity-70">
									{item.message}
								</span>
								{#if createdLabel}
									<span
										class="text-xs text-base-content/50 tabular-nums"
									>
										{createdLabel}
									</span>
								{/if}
							</div>
							{#if item.readAt == null}
								<span class="ms-auto h-2 w-2 rounded-full bg-error"
								></span>
							{/if}
						</WashButton>
					{/each}
				</div>
			{/if}

			{#if modalTotalPages > 1}
				<div class="flex items-center justify-between pt-2">
					<WashButton
						className="btn-ghost btn-sm"
						disabled={modalPage <= 1 || modalLoading}
						onClick={() => loadModalPage(modalPage - 1)}
					>
						Prev
					</WashButton>
					<span class="text-sm text-base-content/60">
						Page {modalPage} / {modalTotalPages}
					</span>
					<WashButton
						className="btn-ghost btn-sm"
						disabled={modalPage >= modalTotalPages || modalLoading}
						onClick={() => loadModalPage(modalPage + 1)}
					>
						Next
					</WashButton>
				</div>
			{/if}
		</div>
		{#snippet actions()}
			<WashButton variant="ghost" onClick={closeNotificationsModal}
				>Close</WashButton
			>
		{/snippet}
</WashDialog>
