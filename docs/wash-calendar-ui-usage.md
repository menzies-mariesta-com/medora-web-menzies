# Wash calendar UI — usage inventory

Aligned with `@menzies-mariesta-com/menzies-design-wash-ui@1.7.1` primitives.  
**Design reference:** [Menzies Design — Calendar](https://design-menzies.netlify.app/) (`wash-calendar*` classes).

## Component mapping (use the right control)

| Need | Component | Value shape |
| --- | --- | --- |
| Inline month grid (single / **range** / multi) | `WashCalendar.svelte` | `YYYY-MM-DD`, `start/end`, or `a,b,c` |
| Form **single day** (dropdown) | `WashDatePicker.svelte` | `YYYY-MM-DD` |
| Form **date range** (dropdown) | `WashDateRangePicker.svelte` | `start/end` (`YYYY-MM-DD/YYYY-MM-DD`) |
| Form **date + time** (dropdown) | `WashDateTimePicker.svelte` | `YYYY-MM-DDTHH:mm:ss` |
| Form field adapter | `WashInputField.svelte` | `inputType="date"` → DatePicker; `datetime-local` → DateTimePicker |

**Range filters:** prefer `WashDateRangePicker` (dropdown). Use inline `WashCalendar mode="range"` when the calendar must stay visible (e.g. dense report toolbars that already allocate space).

**Not included:** `WashTimePicker` (clock only). `LDoctorAppointmentCalendar.svelte` is the appointment schedule grid, not Design `WashCalendar`.

---

## Core adapters

- [`src/lib/component/wash/calendar/WashCalendar.svelte`](src/lib/component/wash/calendar/WashCalendar.svelte)
- [`src/lib/component/wash/datepicker/WashDatePicker.svelte`](src/lib/component/wash/datepicker/WashDatePicker.svelte)
- [`src/lib/component/wash/daterangepicker/WashDateRangePicker.svelte`](src/lib/component/wash/daterangepicker/WashDateRangePicker.svelte)
- [`src/lib/component/wash/datetimepicker/WashDateTimePicker.svelte`](src/lib/component/wash/datetimepicker/WashDateTimePicker.svelte)
- [`src/lib/component/wash/inputfield/WashInputField.svelte`](src/lib/component/wash/inputfield/WashInputField.svelte) (date & datetime-local branches)

---

## Direct `WashCalendar`

| File | Context |
| --- | --- |
| `src/routes/(private)/medora/hospital/[hospital_id]/home/inventory/reports/movement/+page.svelte` | Movement report date range (`mode="range"`, inline) |
| `src/lib/component/own/local/private/medora/appointment/doctor-appointment/LDoctorAppointmentProfileBar.svelte` | Appointment month (`mode="single"`) |

---

## `WashDateRangePicker` (dropdown, range)

| File | Notes |
| --- | --- |
| `src/routes/(private)/medora/hospital/[hospital_id]/home/+page.svelte` | Dashboard date range filter |

---

## `WashDatePicker` (dropdown, single day)

| File | Notes |
| --- | --- |
| `src/lib/component/own/local/private/medora/inventory/grn/GrnLineReceiptFields.svelte` | Line expiry |

All other day-only forms use `WashInputField` `inputType="date"` → `WashDatePicker` (see previous inventory in git history).

---

## `WashDateTimePicker` / `WashInputField` datetime-local

Embedded via `WashInputField` on prescription, procedures, perioperative cases, vitals, medication order panels, `ClinicalFormRenderer` (when schema has datetime fields), etc.

---

## Regenerate consumer list

```bash
rg -l 'import WashCalendar|import WashDatePicker|import WashDateRangePicker|import WashDateTimePicker' src
rg 'inputType="date"|inputType="datetime-local"' src -g '*.svelte'
rg 'WashCalendar|WashDateRangePicker' src -g '*.svelte'
```