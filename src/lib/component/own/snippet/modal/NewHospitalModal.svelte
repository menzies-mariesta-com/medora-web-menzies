<script lang="ts">
import WashDataLoading from '$lib/component/wash/loading/WashDataLoading.svelte';

	import type { DialogSlotProps } from '$lib/model/interface/dialog.interface';
	import MenziesPhoneField from '$lib/component/own/library/menzies/phone/MenziesPhoneField.svelte';
	import SearchSelect from '$lib/component/own/library/menzies/search-select/SearchSelect.svelte';
	import WashButton from '$lib/component/wash/button/WashButton.svelte';
	import WashDialogFooter from '$lib/component/wash/dialog/WashDialogFooter.svelte';
	import WashFileInput from '$lib/component/wash/fileinput/WashFileInput.svelte';
	import WashInputField from '$lib/component/wash/inputfield/WashInputField.svelte';
	import WashSelect from '$lib/component/wash/select/WashSelect.svelte';
	import WashTextarea from '$lib/component/wash/textarea/WashTextarea.svelte';
	import { RoleEnum } from '$lib/model/enum/db-link';
	import {
		DiagnosisCodingSystemEnum,
		parseDiagnosisCodingSystem
	} from '$lib/model/enum/diagnosis-coding-system.enum';
	import { HospitalModalState } from '$lib/state/hospital-modal.state.svelte';
	import { ToastService } from '$lib/service/toast.service.svelte';
	import { StatusColorEnum } from '$lib/model/enum/color.enum';
	import type {
		PatientRegCityRow,
		PatientRegCountryRow,
		PatientRegPostalCodeRow,
		PatientRegStateRow
	} from '$lib/model/type/medora/patient-reg-master.type';
	import type { UserListRow } from '$lib/model/type/medora/ui-rows.type';
	import { LifeCycleUtil } from '$lib/util/life-cycle.util.svelte';
	import { getHospitalLogoDisplayUrl } from '$lib/util/staff-photo.util';
	import { m } from '$lib/paraglide/messages';
	import { toastSuccess } from '$lib/util/toast-copy.util';
	import { redirectIfTwoFactorRequired } from '$lib/util/two-factor-gate.util';
	import { pickPostalCodeIdForCity } from '$lib/tool/geo/pick-postal-for-city.util';
	let { confirm, cancel }: DialogSlotProps = $props();

	const toastService = new ToastService();
	const lifeCycleUtil = new LifeCycleUtil();
	const msg = m as Record<string, (inputs?: object) => string>;

	let name = $state('');
	let code = $state('');
	let address = $state('');
	let phoneCountryId = $state<string>('');
	let phone = $state('');
	let email = $state('');
	let website = $state('');
	let postalCodeId = $state<string>('');
	let cityId = $state<string>('');
	let stateId = $state<string>('');
	let countryId = $state<string>('');
	let logoUrl = $state('');
	let logoUploading = $state(false);
	let logoInputEl: HTMLInputElement | undefined = $state();
	let description = $state('');
	let establishedDate = $state('');
	let codingSystem = $state<string>(DiagnosisCodingSystemEnum.ICD10);
	let codingSystemLocked = $state(false);
	let codingReleaseLine = $state('');
	let isSubmitting = $state(false);
	let isLoading = $state(false);
	let editId = $state<string | null>(null);

	const logoDisplayUrl = $derived(getHospitalLogoDisplayUrl(logoUrl));
	const hasLogo = $derived(Boolean(logoUrl.trim()));
	const formBusy = $derived(isSubmitting || logoUploading);

	let countries = $state<PatientRegCountryRow[]>([]);
	let states = $state<PatientRegStateRow[]>([]);
	let cities = $state<PatientRegCityRow[]>([]);
	let postalCodes = $state<PatientRegPostalCodeRow[]>([]);
	let owners = $state<UserListRow[]>([]);
	let ownerId = $state<string>('');

	/** When current user is OWNER, ownerId is forced to their id; only SYSTEM_ADMIN can choose owner. */
	const isOwnerUser = $derived(
		HospitalModalState.currentUserRoleId === RoleEnum.OWNER &&
			HospitalModalState.currentUserId != null &&
			HospitalModalState.currentUserId !== ''
	);
	const currentUserId = $derived(
		HospitalModalState.currentUserId ?? ''
	);

	/** Filter by parent: State by country, City by state, Postal code by city (one-by-one step). */
	const filteredStates = $derived(
		!countryId
			? []
			: states.filter((s) => String(s.countryId) === countryId)
	);
	const filteredCities = $derived(
		!stateId
			? []
			: cities.filter((c) => String(c.stateId) === stateId)
	);
	const filteredPostalCodes = $derived(
		!cityId
			? []
			: postalCodes.filter((p) => String(p.cityId) === cityId)
	);

	const countryOptions = $derived(
		countries.map((c) => ({
			value: String(c.id),
			label: c.name ?? String(c.id)
		}))
	);
	const stateOptions = $derived(
		filteredStates.map((s) => ({
			value: String(s.id),
			label: s.name ?? String(s.id)
		}))
	);
	const cityOptions = $derived(
		filteredCities.map((c) => ({
			value: String(c.id),
			label: c.name ?? String(c.id)
		}))
	);
	const postalCodeDisplay = $derived.by(() => {
		const row = filteredPostalCodes.find(
			(p) => String(p.id) === postalCodeId
		);
		return row?.value != null ? String(row.value) : '';
	});

	/** When parent selection changes, clear children / auto-fill postal. */
	let prevCountryId = $state('');
	let prevStateId = $state('');
	let prevCityId = $state('');
	$effect(() => {
		if (countryId !== prevCountryId) {
			prevCountryId = countryId;
			stateId = '';
			cityId = '';
			postalCodeId = '';
			prevStateId = '';
			prevCityId = '';
		}
	});
	$effect(() => {
		if (stateId !== prevStateId) {
			prevStateId = stateId;
			cityId = '';
			postalCodeId = '';
			prevCityId = '';
		}
	});
	$effect(() => {
		if (cityId !== prevCityId) {
			prevCityId = cityId;
			postalCodeId = cityId
				? pickPostalCodeIdForCity(postalCodes, Number(cityId))
				: '';
		}
	});

	async function loadOptions() {
		const [
			countriesData,
			statesData,
			citiesData,
			postalCodesData,
			ownersRes
		] = await Promise.all([
			fetch('/api/medora/master/lookup?kind=country').then((r) =>
				r.json()
			),
			fetch('/api/medora/master/lookup?kind=state').then((r) =>
				r.json()
			),
			fetch('/api/medora/master/lookup?kind=city').then((r) =>
				r.json()
			),
			fetch('/api/medora/master/lookup?kind=postalCode').then((r) =>
				r.json()
			),
			fetch(
				`/api/medora/auth/user?roleId=${RoleEnum.OWNER}&all=1`
			).then((r) => r.json())
		]);
		countries = countriesData;
		states = statesData;
		cities = citiesData;
		postalCodes = postalCodesData;
		owners = ownersRes as UserListRow[];
	}

	async function loadHospitalForEdit(id: string) {
		const r = await fetch(
			`/api/medora/hospital?id=${encodeURIComponent(id)}`
		);
		const h = (await r.json()) as Record<string, unknown> | null;
		if (!h || typeof h !== 'object') return;
		const loadedCountryId =
			h.countryId != null && h.countryId !== ''
				? String(h.countryId)
				: '';
		const loadedStateId =
			h.stateId != null && h.stateId !== '' ? String(h.stateId) : '';
		const loadedCityId =
			h.cityId != null && h.cityId !== '' ? String(h.cityId) : '';
		const loadedPostalCodeId =
			h.postalCodeId != null && h.postalCodeId !== ''
				? String(h.postalCodeId)
				: '';
		// Set prev values first so cascade $effect won't clear child fields when we assign below
		prevCountryId = loadedCountryId;
		prevStateId = loadedStateId;
		prevCityId = loadedCityId;
		name = (h.name as string | null | undefined) ?? '';
		code = (h.code as string | null | undefined) ?? '';
		address = (h.address as string | null | undefined) ?? '';
		email = (h.email as string | null | undefined) ?? '';
		website = (h.website as string | null | undefined) ?? '';
		cityId = loadedCityId;
		stateId = loadedStateId;
		countryId = loadedCountryId;
		// Derive postal from city (locked field); fall back to stored id if no master row.
		postalCodeId = loadedCityId
			? pickPostalCodeIdForCity(postalCodes, Number(loadedCityId)) ||
				loadedPostalCodeId
			: '';
		ownerId = isOwnerUser
			? currentUserId
			: String((h.ownerId as string | null | undefined) ?? '');
		logoUrl = (h.logoUrl as string | null | undefined) ?? '';
		description = (h.description as string | null | undefined) ?? '';
		establishedDate =
			(h.establishedDate as string | null | undefined) ?? '';
		codingSystem = parseDiagnosisCodingSystem(h.codingSystem);
		codingSystemLocked = Boolean(h.codingSystemLocked);
		codingReleaseLine =
			typeof h.codingReleaseLine === 'string'
				? h.codingReleaseLine
				: '';
		const phoneCountryIdRaw = h.phoneCountryId as
			| number
			| null
			| undefined;
		if (phoneCountryIdRaw != null) {
			phoneCountryId = String(phoneCountryIdRaw);
			const country = countries.find(
				(c) => c.id === phoneCountryIdRaw
			);
			const fullPhone = (h.phone as string | null | undefined) ?? '';
			phone =
				country?.countryCallingCode &&
				fullPhone.startsWith(country.countryCallingCode)
					? fullPhone.slice(country.countryCallingCode.length).trim()
					: fullPhone;
		} else {
			phoneCountryId = '';
			const fullPhone = (h.phone as string | null | undefined) ?? '';
			const match = countries.find(
				(c) =>
					c.countryCallingCode &&
					fullPhone.startsWith(c.countryCallingCode)
			);
			if (match?.countryCallingCode) {
				phoneCountryId = String(match.id);
				phone = fullPhone
					.slice(match.countryCallingCode.length)
					.trim();
			} else {
				phone = fullPhone;
			}
		}
	}

	function num(val: string): number | undefined {
		const n = parseInt(val, 10);
		return Number.isNaN(n) ? undefined : n;
	}

	async function handleLogoPicked(e: Event) {
		const input = e.currentTarget as HTMLInputElement | null;
		const file = input?.files?.[0];
		if (!file) return;

		const allowed = [
			'image/jpeg',
			'image/png',
			'image/webp',
			'image/gif'
		];
		if (!allowed.includes(file.type)) {
			toastService.addToast(
				msg.hospital_logo_invalid_type(),
				StatusColorEnum.ERROR
			);
			if (input) input.value = '';
			return;
		}
		if (file.size > 5 * 1024 * 1024) {
			toastService.addToast(
				msg.hospital_logo_too_large(),
				StatusColorEnum.ERROR
			);
			if (input) input.value = '';
			return;
		}

		logoUploading = true;
		try {
			const fd = new FormData();
			fd.set('logo', file);
			const res = await fetch('/api/upload/hospital-logo', {
				method: 'POST',
				body: fd
			});
			if (await redirectIfTwoFactorRequired(res)) return;
			const data = (await res.json().catch(() => ({}))) as {
				url?: string;
				error?: string;
			};
			if (!res.ok) {
				toastService.addToast(
					data.error ?? msg.hospital_logo_upload_failed(),
					StatusColorEnum.ERROR
				);
				return;
			}
			if (data.url) {
				logoUrl = data.url;
				toastService.addToast(
					msg.hospital_logo_uploaded_hint(),
					StatusColorEnum.INFO
				);
			}
		} finally {
			logoUploading = false;
			if (input) input.value = '';
		}
	}

	function handleRemoveLogo() {
		logoUrl = '';
		if (logoInputEl) logoInputEl.value = '';
		toastService.addToast(
			msg.hospital_logo_removed_hint(),
			StatusColorEnum.INFO
		);
	}

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (formBusy) return;
		const n = name.trim();
		if (!n) {
			toastService.addToast(
				'Name is required.',
				StatusColorEnum.ERROR
			);
			return;
		}

		// Build phone with country calling code (like LPatientRegistrationSecondColumn)
		let phoneWithCode: string | undefined;
		const phoneTrimmed = phone.trim();
		if (phoneCountryId && phoneTrimmed) {
			const country = countries.find(
				(c) => String(c.id) === phoneCountryId
			);
			phoneWithCode = country?.countryCallingCode
				? `${country.countryCallingCode}${phoneTrimmed}`
				: phoneTrimmed;
		} else if (phoneTrimmed) {
			phoneWithCode = phoneTrimmed;
		}

		const id = editId;
		if (id == null && isOwnerUser) {
			toastService.addToast(
				msg.owner_no_hospitals_yet(),
				StatusColorEnum.ERROR
			);
			return;
		}
		const effectiveOwnerId = isOwnerUser
			? currentUserId
			: ownerId.trim() || undefined;
		isSubmitting = true;
		try {
			const body = {
				name: n,
				code: code.trim() || undefined,
				address: address.trim() || undefined,
				phone: phoneWithCode,
				phoneCountryId: num(phoneCountryId),
				email: email.trim() || undefined,
				website: website.trim() || undefined,
				ownerId: effectiveOwnerId,
				postalCodeId: num(postalCodeId),
				cityId: num(cityId),
				stateId: num(stateId),
				countryId: num(countryId),
				logoUrl: logoUrl.trim() || null,
				description: description.trim() || undefined,
				establishedDate: establishedDate.trim() || undefined,
				codingSystem: parseDiagnosisCodingSystem(codingSystem)
			};
			if (id != null) {
				const res = await fetch('/api/medora/hospital', {
					method: 'PUT',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ id, ...body })
				});
				if (!res.ok) {
					if (await redirectIfTwoFactorRequired(res)) return;
					const t = await res.text();
					throw new Error(t || 'Update failed');
				}
				toastSuccess(
					toastService,
					m.entity_hospital(),
					m.toast_action_updated()
				);
			} else {
				const res = await fetch('/api/medora/hospital', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(body)
				});
				if (!res.ok) {
					if (await redirectIfTwoFactorRequired(res)) return;
					const t = await res.text();
					throw new Error(t || 'Create failed');
				}
				toastSuccess(
					toastService,
					m.entity_hospital(),
					m.toast_action_created()
				);
			}
			HospitalModalState.hospitalId = null;
			confirm();
		} catch (err) {
			const msgErr =
				err instanceof Error
					? err.message
					: id != null
						? 'Update failed'
						: 'Create failed';
			toastService.addToast(msgErr, StatusColorEnum.ERROR);
		} finally {
			isSubmitting = false;
		}
	}

	function handleCancel() {
		HospitalModalState.hospitalId = null;
		cancel();
	}

	lifeCycleUtil.onMount(() => {
		const id = HospitalModalState.hospitalId;
		editId = id;
		isLoading = true;
		loadOptions().then(async () => {
			if (id != null) {
				await loadHospitalForEdit(id);
			} else {
				name = '';
				code = '';
				ownerId = isOwnerUser
					? currentUserId
					: (HospitalModalState.preselectedOwnerId ?? '');
				HospitalModalState.preselectedOwnerId = null;
				address = '';
				phoneCountryId = '';
				phone = '';
				email = '';
				website = '';
				postalCodeId = '';
				cityId = '';
				stateId = '';
				countryId = '';
				prevCountryId = '';
				prevStateId = '';
				prevCityId = '';
				logoUrl = '';
				description = '';
				establishedDate = '';
				codingSystem = DiagnosisCodingSystemEnum.ICD10;
				codingSystemLocked = false;
				codingReleaseLine = '';
			}
			isLoading = false;
		});
	});
</script>

{#if isLoading}
	<div class="flex items-center justify-center py-8">
		<WashDataLoading />
	</div>
{:else}
	<form onsubmit={handleSubmit} class="flex min-h-0 flex-1 flex-col">
		<div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
			<div class="flex flex-col gap-4">
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label
						for="hospital-name"
						class="shrink-0 font-bold sm:w-36"
						>Name <span class="text-error">*</span></label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="hospital-name"
							bind:value={name}
							inputType="text"
							inputPlaceholderText="Hospital name"
							required
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-code" class="shrink-0 sm:w-36"
						>Code</label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="hospital-code"
							bind:value={code}
							inputType="text"
							inputPlaceholderText="e.g. H001"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-coding-system" class="shrink-0 sm:w-36">
						{msg.hospital_coding_system()}<span
							class="text-error align-top text-sm leading-none"
							aria-hidden="true">*</span
						>
					</label>
					<div class="max-w-80 flex-1">
						<WashSelect
							id="hospital-coding-system"
							bind:value={codingSystem}
							optionHeader={msg.hospital_coding_system()}
							disabled={codingSystemLocked}
						>
							<option value={DiagnosisCodingSystemEnum.ICD10}
								>{msg.hospital_coding_system_icd10()}</option
							>
							<option value={DiagnosisCodingSystemEnum.ICD10_CM}
								>{msg.hospital_coding_system_icd10_cm()}</option
							>
							<option value={DiagnosisCodingSystemEnum.ICD11}
								>{msg.hospital_coding_system_icd11()}</option
							>
							<option value={DiagnosisCodingSystemEnum.SNOMED_CT}
								>{msg.hospital_coding_system_snomed_ct()}</option
							>
						</WashSelect>
						<p class="mt-1 text-xs text-base-content/70">
							{#if codingSystemLocked}
								{msg.hospital_coding_system_locked()}
							{:else}
								{msg.hospital_coding_system_help()}
							{/if}
						</p>
						{#if codingReleaseLine}
							<p class="mt-1 text-xs text-base-content/70">
								{codingReleaseLine}
							</p>
						{:else if editId != null}
							<p class="mt-1 text-xs text-base-content/70">
								{msg.hospital_coding_release_unknown()}
							</p>
						{/if}
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-owner" class="shrink-0 sm:w-36"
						>Owner</label
					>
					<div class="max-w-80 flex-1">
						{#if isOwnerUser}
							<p
								class="py-2 text-base-content/80"
								id="hospital-owner"
							>
								You (current user)
							</p>
							<!-- ownerId is set to currentUserId in logic -->
						{:else}
							<WashSelect
								bind:value={ownerId}
								optionHeader="Select owner ..."
							>
								{#each owners as o (o.id)}
									<option value={o.id}>{o.name ?? o.email}</option>
								{/each}
							</WashSelect>
						{/if}
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-country" class="shrink-0 sm:w-36"
						>Country</label
					>
					<div class="max-w-80 flex-1">
						<SearchSelect
							inputId="hospital-country"
							bind:value={countryId}
							options={countryOptions}
							placeholder="Select a country ..."
							filterPlaceholder="Search country…"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-state" class="shrink-0 sm:w-36"
						>State</label
					>
					<div class="max-w-80 flex-1">
						<SearchSelect
							inputId="hospital-state"
							bind:value={stateId}
							options={stateOptions}
							placeholder="Select a state ..."
							filterPlaceholder="Search state…"
							disabled={!countryId}
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-city" class="shrink-0 sm:w-36"
						>City</label
					>
					<div class="max-w-80 flex-1">
						<SearchSelect
							inputId="hospital-city"
							bind:value={cityId}
							options={cityOptions}
							placeholder="Select a city ..."
							filterPlaceholder="Search city…"
							disabled={!stateId}
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-postal" class="shrink-0 sm:w-36"
						>{msg.postal_code()}</label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="hospital-postal"
							value={postalCodeDisplay}
							inputPlaceholderText={msg.postal_code()}
							ariaLabel={msg.postal_code()}
							disabled={true}
							className="cursor-not-allowed"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-phone" class="shrink-0 sm:w-36"
						>Phone</label
					>
					<div class="max-w-80 flex-1">
						<MenziesPhoneField
							id="hospital-phone"
							bind:countryId={phoneCountryId}
							bind:phone
							{countries}
							optionHeader={m.select_country_code()}
							placeholder="Main phone"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-email" class="shrink-0 sm:w-36"
						>Email</label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="hospital-email"
							bind:value={email}
							inputType="email"
							inputPlaceholderText="mail@site.com"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-website" class="shrink-0 sm:w-36"
						>Website</label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="hospital-website"
							bind:value={website}
							inputType="url"
							inputPlaceholderText="https://..."
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
				>
					<label for="hospital-established" class="shrink-0 sm:w-36"
						>Established date</label
					>
					<div class="max-w-80 flex-1">
						<WashInputField
							id="hospital-established"
							bind:value={establishedDate}
							inputType="date"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:gap-3"
				>
					<span class="shrink-0 pt-2 sm:w-36">{msg.hospital_logo()}</span>
					<div class="flex max-w-80 flex-1 flex-col gap-3">
						<WashFileInput
							id="hospital-logo"
							accept="image/jpeg,image/png,image/webp,image/gif"
							className="hidden"
							bind:inputEl={logoInputEl}
							onchange={handleLogoPicked}
							disabled={formBusy}
						/>
						<div class="flex flex-wrap items-center gap-3">
							<button
								type="button"
								class="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-box border border-base-300 bg-base-200 text-base-content/50 focus:outline-none focus:ring-2 focus:ring-primary"
								class:cursor-pointer={!formBusy}
								class:cursor-not-allowed={formBusy && !logoUploading}
								class:cursor-wait={logoUploading}
								onclick={() => logoInputEl?.click()}
								disabled={formBusy}
								aria-label={hasLogo
									? msg.hospital_logo_change()
									: msg.hospital_logo_choose()}
							>
								{#if logoUploading}
									<WashDataLoading centered={false} />
								{:else if logoDisplayUrl}
									<img
										src={logoDisplayUrl}
										alt={msg.hospital_logo_alt()}
										class="size-full object-contain p-1"
									/>
								{:else}
									<span class="px-1 text-center text-xs"
										>{msg.hospital_logo_none()}</span
									>
								{/if}
							</button>
							<div class="flex flex-col gap-2">
								<WashButton
									type="button"
									className="btn-primary btn-sm cursor-pointer"
									onClick={() => logoInputEl?.click()}
									disabled={formBusy}
									loading={logoUploading}
									loadingText={msg.hospital_logo_uploading()}
								>
									{hasLogo
										? msg.hospital_logo_change()
										: msg.hospital_logo_choose()}
								</WashButton>
								{#if hasLogo}
									<WashButton
										type="button"
										className="btn-error btn-sm cursor-pointer"
										onClick={handleRemoveLogo}
										disabled={formBusy}
									>
										{msg.hospital_logo_remove()}
									</WashButton>
								{/if}
							</div>
						</div>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:gap-3"
				>
					<label for="hospital-address" class="shrink-0 pt-2 sm:w-36"
						>Address</label
					>
					<div class="max-w-80 flex-1">
						<WashTextarea
							id="hospital-address"
							bind:value={address}
							placeholder="Street, building, additional details"
						/>
					</div>
				</div>
				<div
					class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:gap-3"
				>
					<label for="hospital-desc" class="shrink-0 pt-2 sm:w-36"
						>Description</label
					>
					<div class="max-w-80 flex-1">
						<WashTextarea
							id="hospital-desc"
							bind:value={description}
							placeholder="Short description"
						/>
					</div>
				</div>
			</div>
		</div>
		<WashDialogFooter className="gap-2">
			<WashButton
				type="button"
				className="btn-ghost cursor-pointer"
				onClick={handleCancel}
				disabled={formBusy}
			>
				{m.cancel()}
			</WashButton>
			<WashButton
				type="submit"
				className="btn-primary cursor-pointer"
				loading={isSubmitting}
				disabled={formBusy}
			>
				{editId != null ? m.update() : m.create()}
			</WashButton>
		</WashDialogFooter>
	</form>
{/if}
