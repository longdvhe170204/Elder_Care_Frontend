import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DateTimeField } from '@/common/DateTimeField'
import { useHandoverStaff } from '@/common/useHandoverStaff'

// Chi tiết của lệnh Ghi nhận qua đời (004 FR-069): thời điểm, nơi mất, người phát hiện, người xác nhận (nhân viên của viện;
// Hành chính không xem được danh sách nhân viên nên chỉ chọn được chính mình), nguyên nhân nếu đã xác định.

const SELECT = 'h-11 w-full rounded-md border border-input bg-transparent px-3'

export function DeathFields({ value, onChange, errors }) {
  const staff = useHandoverStaff()
  const set = (patch) => onChange({ ...value, ...patch })

  return (
    <div className="flex flex-col gap-4">
      <Field data-invalid={!!errors.deathAt || undefined}>
        <FieldLabel htmlFor="death-at">Thời điểm qua đời (bắt buộc)</FieldLabel>
        <DateTimeField
          id="death-at"
          value={value.deathAt}
          onChange={(e) => set({ deathAt: e.target.value })}
          aria-invalid={!!errors.deathAt || undefined}
        />
        {errors.deathAt && <FieldError>{errors.deathAt}</FieldError>}
      </Field>

      <Field data-invalid={!!errors.place || undefined}>
        <FieldLabel htmlFor="death-place">Nơi mất (bắt buộc)</FieldLabel>
        <Input
          id="death-place"
          className="h-11"
          value={value.place}
          onChange={(e) => set({ place: e.target.value })}
          placeholder="Ví dụ: Phòng 104, Bệnh viện Bạch Mai"
          aria-invalid={!!errors.place || undefined}
        />
        {errors.place && <FieldError>{errors.place}</FieldError>}
      </Field>

      <Field data-invalid={!!errors.discoveredBy || undefined}>
        <FieldLabel htmlFor="death-discovered-by">Người phát hiện (bắt buộc)</FieldLabel>
        <Input
          id="death-discovered-by"
          className="h-11"
          value={value.discoveredBy}
          onChange={(e) => set({ discoveredBy: e.target.value })}
          aria-invalid={!!errors.discoveredBy || undefined}
        />
        {errors.discoveredBy && <FieldError>{errors.discoveredBy}</FieldError>}
      </Field>

      <Field data-invalid={!!errors.confirmedBy || undefined}>
        <FieldLabel htmlFor="death-confirmed-by">Người xác nhận (bắt buộc)</FieldLabel>
        <select
          id="death-confirmed-by"
          value={value.confirmedById}
          onChange={(e) => set({ confirmedById: e.target.value })}
          aria-invalid={!!errors.confirmedBy || undefined}
          className={SELECT}
        >
          <option value="">{staff === null ? 'Đang tải danh sách nhân viên' : 'Chọn nhân viên'}</option>
          {(staff ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        {errors.confirmedBy && <FieldError>{errors.confirmedBy}</FieldError>}
      </Field>

      <Field>
        <FieldLabel htmlFor="death-cause">Nguyên nhân (nếu đã xác định)</FieldLabel>
        <Input
          id="death-cause"
          className="h-11"
          value={value.cause}
          onChange={(e) => set({ cause: e.target.value })}
        />
      </Field>
    </div>
  )
}
