<script lang="ts">
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';

	import type { DialogSlotProps } from '$lib/model/interface/dialog.interface';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashCheckbox from '$lib/component/wash/checkbox/WashCheckbox.svelte';
	import WashInputField from '$lib/component/wash/inputfield/WashInputField.svelte';
	import WashTextarea from '$lib/component/wash/textarea/WashTextarea.svelte';
	import WashDialogFooter from '$lib/component/wash/dialog/WashDialogFooter.svelte';
	import MenziesPhoneField from '$lib/component/own/library/menzies/phone/MenziesPhoneField.svelte';
	import SearchSelect from '$lib/component/own/library/menzies/search-select/SearchSelect.svelte';
	import { SupplierModalState } from '$lib/state/supplier-modal.state.svelte';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { page } from '$app/state';
	import { StatusEnum } from '$lib/model/enum/db-link';
	import { m } from '$lib/paraglide/messages';
	import type {
		PatientRegCityRow,
		PatientRegCountryRow,
		PatientRegPostalCodeRow,
		PatientRegStateRow
	} from '$lib/model/type/medora/patient-reg-master.type';

	let { confirm, cancel }: DialogSlotProps = $props();

	const toastService = new ToastService();
	const lifeCycleUtil = new LifeCycleUtil();

	const hospitalId = $derived(
		typeof page.params.hospital_id === 'string' &&
			page.params.hospital_id
			? page.params.hospital_id
			: ''
	);
	const apiBase = $derived(
		hospitalId
			? `/api/medora/hospital/${hospitalId}/home/inventory-setup/supplier-setup`
			: ''
	);

	let countryData = $state<PatientRegCountryRow[]>([]);
	let stateData = $state<PatientRegStateRow[]>([]);
	let cityData = $state<PatientRegCityRow[]>([]);
	let postalCodeData = $state<PatientRegPostalCodeRow[]>([]);

	let name = $state('');
	let code = $state('');
	let address = $state('');
	let selectedCountryId = $state('');
	let selectedStateId = $state('');
	let selectedCityId = $state('');
	let selectedPostalCodeId = $state('');
	let phone = $state('');
	let selectedPhoneCountryId = $state('');
	let email = $state('');
	let remark = $state('');
	let formActive = $state(true);
	let isSubmitting = $state(false);
	let isLoading = $state(true);

	const modalState = $derived(SupplierModalState);
	const isEdit = $derived(
		modalState.mode === 'edit' && modalState.editRow != null
	);

	const selectedCountry = $derived(
		countryData.find((c) => String(c.id) === selectedCountryId) ??
			null
	);
	const selectedState = $derived(
		stateData.find((s) => String(s.id) === selectedStateId) ?? null
	);
	const selectedCity = $derived(
		cityData.find((c) => String(c.id) === selectedCityId) ?? null
	);

	const filteredStateData = $derived(
		selectedCountry?.id
			? stateData.filter((s) => s.countryId === selectedCountry.id)
			: []
	);
	const filteredCityData = $derived(
		selectedState?.id
			? cityData.filter((c) => c.stateId === selectedState.id)
			: []
	);
	const filteredPostalCodeData = $derived(
		selectedCity?.id
			? postalCodeData.filter((p) => p.cityId === selectedCity.id)
			: []
	);

	const countryOptions = $derived(
		countryData.map((c) => ({
			value: String(c.id),
			label: c.name ?? String(c.id)
		}))
	);
	const stateOptions = $derived(
		filteredStateData.map((s) => ({
			value: String(s.id),
			label: s.name ?? s.code ?? String(s.id)
		}))
	);
	const cityOptions = $derived(
		filteredCityData.map((c) => ({
			value: String(c.id),
			label: c.name ?? c.code ?? String(c.id)
		}))
	);
	const postalCodeOptions = $derived(
		filteredPostalCodeData.map((p) => ({
			value: String(p.id),
			label: String(p.value)
		}))
	);

	$effect(() => {
		if (selectedCountryId) {
			if (
				!selectedCountry?.id ||
				(selectedStateId &&
					selectedState?.countryId !== selectedCountry.id)
			) {
				selectedStateId = '';
				selectedCityId = '';
				selectedPostalCodeId = '';
			}
		}
	});

	$effect(() => {
		if (selectedStateId) {
			if (
				!selectedState?.id ||
				(selectedCityId && selectedCity?.stateId !== selectedState.id)
			) {
				selectedCityId = '';
				selectedPostalCodeId = '';
			}
		}
	});

	$effect(() => {
		if (selectedCityId) {
			if (
				!selectedCity?.id ||
				(selectedPostalCodeId &&
					selectedPostalCode?.cityId !== selectedCity.id)
			) {
				selectedPostalCodeId = '';
			}
		}
	});

	const selectedPostalCode = $derived(
		postalCodeData.find(
			(p) => String(p.id) === selectedPostalCodeId
		) ?? null
	);

	lifeCycleUtil.onMount(async () => {
		try {
			if (!hospitalId) return;
			const res = await fetch(
				`/api/medora/hospital/${hospitalId}/home/administration/staff/registration?mode=lookups`,
				{ credentials: 'include', cache: 'no-store' }
			);
			if (res.ok) {
				const d = (await res.json()) as {
					countryData?: PatientRegCountryRow[];
					stateData?: PatientRegStateRow[];
					cityData?: PatientRegCityRow[];
					postalCodeData?: PatientRegPostalCodeRow[];
				};
				countryData = d.countryData ?? [];
				stateData = d.stateData ?? [];
				cityData = d.cityData ?? [];
				postalCodeData = d.postalCodeData ?? [];
			}

			if (modalState.mode === 'edit' && modalState.editRow != null) {
				const r = modalState.editRow;
				name = r.name ?? '';
				code = r.code ?? '';
				address = r.address ?? '';
				selectedCountryId =
					r.countryId != null ? String(r.countryId) : '';
				selectedStateId = r.stateId != null ? String(r.stateId) : '';
				selectedCityId = r.cityId != null ? String(r.cityId) : '';
				selectedPostalCodeId =
					r.postalCodeId != null ? String(r.postalCodeId) : '';
				phone = r.phone ?? '';
				selectedPhoneCountryId =
					r.phoneCountryId != null ? String(r.phoneCountryId) : '';
				email = r.email ?? '';
				remark = r.remark ?? '';
				formActive =
					(r.statusId ?? StatusEnum.ACTIVE) === StatusEnum.ACTIVE;
			}
		} finally {
			isLoading = false;
		}
	});

	function numOrNull(s: string): number | null {
		const t = s.trim();
		if (!t) return null;
		const n = Number(t);
		return Number.isFinite(n) ? n : null;
	}

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (isSubmitting || isLoading) return;
		if (!name?.trim()) {
			toastService.addToast(m.name_required(), StatusColorEnum.ERROR);
			return;
		}
		if (!apiBase) {
			toastService.addToast(m.delete_failed(), StatusColorEnum.ERROR);
			return;
		}
		const statusId = formActive
			? StatusEnum.ACTIVE
			: StatusEnum.INACTIVE;
		const body = {
			name: name.trim(),
			code: code.trim() || null,
			address: address.trim() || null,
			countryId: numOrNull(selectedCountryId),
			stateId: numOrNull(selectedStateId),
			cityId: numOrNull(selectedCityId),
			postalCodeId: numOrNull(selectedPostalCodeId),
			phone: phone.trim() || null,
			phoneCountryId: numOrNull(selectedPhoneCountryId),
			email: email.trim() || null,
			remark: remark.trim() || null,
			statusId
		};
		isSubmitting = true;
		try {
			if (modalState.mode === 'create') {
				const res = await fetch(apiBase, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					credentials: 'include',
					body: JSON.stringify(body)
				});
				if (!res.ok) {
					const t = await res.text().catch(() => '');
					throw new Error(t || `Create failed: ${res.status}`);
				}
				toastService.addToast(
					m.supplier_created(),
					StatusColorEnum.SUCCESS
				);
			} else if (modalState.editRow) {
				const res = await fetch(apiBase, {
					method: 'PUT',
					headers: { 'content-type': 'application/json' },
					credentials: 'include',
					body: JSON.stringify({
						id: modalState.editRow.id,
						...body
					})
				});
				if (!res.ok) {
					const t = await res.text().catch(() => '');
					throw new Error(t || `Update failed: ${res.status}`);
				}
				toastService.addToast(
					m.supplier_updated(),
					StatusColorEnum.SUCCESS
				);
			}
			confirm();
		} catch (err) {
			const msg =
				err instanceof Error ? err.message : m.delete_failed();
			toastService.addToast(msg, StatusColorEnum.ERROR);
		} finally {
			isSubmitting = false;
		}
	}
</script>

{#if isLoading}
	<WashDataLoading />
{:else}
	<form
		onsubmit={handleSubmit}
		class="flex max-h-[min(70vh,36rem)] flex-col gap-4 overflow-y-auto pe-1"
	>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="sup-name" class="shrink-0 sm:w-40"
				>{m.supplier_name()}
				<span class="text-error">*</span></label
			>
			<div class="max-w-lg flex-1">
				<WashInputField
					id="sup-name"
					bind:value={name}
					inputType="text"
					inputPlaceholderText={m.supplier_name()}
					required
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="sup-code" class="shrink-0 sm:w-40"
				>{m.supplier_code()}</label
			>
			<div class="max-w-lg flex-1">
				<WashInputField
					id="sup-code"
					bind:value={code}
					inputType="text"
					inputPlaceholderText={m.supplier_code()}
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:gap-3"
		>
			<label for="sup-addr" class="shrink-0 sm:w-40"
				>{m.address()}</label
			>
			<div class="max-w-lg flex-1">
				<WashTextarea
					id="sup-addr"
					bind:value={address}
					placeholder={m.address()}
					className="min-h-20"
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="sup-country" class="shrink-0 sm:w-40"
				>{m.country()}</label
			>
			<div class="max-w-lg flex-1">
				<SearchSelect
					inputId="sup-country"
					bind:value={selectedCountryId}
					options={countryOptions}
					placeholder={m.select_country()}
					filterPlaceholder={m.select_country()}
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="sup-state" class="shrink-0 sm:w-40"
				>{m.state()}</label
			>
			<div class="max-w-lg flex-1">
				<SearchSelect
					inputId="sup-state"
					bind:value={selectedStateId}
					options={stateOptions}
					placeholder={m.state()}
					filterPlaceholder={m.state()}
					disabled={!selectedCountryId}
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="sup-city" class="shrink-0 sm:w-40">{m.city()}</label
			>
			<div class="max-w-lg flex-1">
				<SearchSelect
					inputId="sup-city"
					bind:value={selectedCityId}
					options={cityOptions}
					placeholder={m.city()}
					filterPlaceholder={m.city()}
					disabled={!selectedStateId}
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="sup-postal" class="shrink-0 sm:w-40"
				>{m.postal_code()}</label
			>
			<div class="max-w-lg flex-1">
				<SearchSelect
					inputId="sup-postal"
					bind:value={selectedPostalCodeId}
					options={postalCodeOptions}
					placeholder={m.postal_code()}
					filterPlaceholder={m.postal_code()}
					disabled={!selectedCityId}
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="sup-phone" class="shrink-0 sm:w-40"
				>{m.phone()}</label
			>
			<div class="max-w-lg flex-1">
				<MenziesPhoneField
					id="sup-phone"
					bind:countryId={selectedPhoneCountryId}
					bind:phone
					countries={countryData}
					optionHeader={m.select_country_code()}
					placeholder={m.phone()}
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<label for="sup-email" class="shrink-0 sm:w-40"
				>{m.email()}</label
			>
			<div class="max-w-lg flex-1">
				<WashInputField
					id="sup-email"
					bind:value={email}
					inputType="email"
					inputPlaceholderText={m.email()}
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:gap-3"
		>
			<label for="sup-remark" class="shrink-0 sm:w-40"
				>{m.inventory_party_remark()}</label
			>
			<div class="max-w-lg flex-1">
				<WashTextarea
					id="sup-remark"
					bind:value={remark}
					placeholder={m.inventory_party_remark()}
					className="min-h-16"
				/>
			</div>
		</div>
		<div
			class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
		>
			<span class="shrink-0 sm:w-40">{m.status()}</span>
			<div class="flex max-w-lg flex-1 flex-wrap items-center gap-2">
				<label class="flex cursor-pointer items-center gap-2" for="a11y-supplierformmodal-b79890"><WashCheckbox bind:checked={formActive} id="a11y-supplierformmodal-b79890" />
					<span class="text-sm opacity-80">{m.active_label()}</span>
				</label>
			</div>
		</div>
		<WashDialogFooter className="gap-2">
			<WashButton
				type="button"
				className="btn-ghost"
				onClick={() => cancel()}
			>
				{m.cancel()}
			</WashButton>
			<WashButton
				type="submit"
				className="btn-primary"
				loading={isSubmitting}
			>
				{isEdit ? m.update() : m.create()}
			</WashButton>
		</WashDialogFooter>
	</form>
{/if}
