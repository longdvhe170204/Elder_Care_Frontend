import { useState } from 'react'
import { DateField } from './DateField'
import { TimeField } from './TimeField'
import { displayDate, isoDate } from './dateText'

const ISO = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/

// Ô ngày giờ dùng chung (mục 2 việc để sau BF-01, chủ dự án chốt 2026-11-30), thay ô type="datetime-local" (trình duyệt hiện
// SA/CH, mm/dd theo ngôn ngữ máy): ô ngày DD/MM/YYYY (DateField) và ô giờ HH:MM 24 giờ (TimeField) cạnh nhau.
// value: "" hoặc yyyy-MM-ddTHH:mm (như ô datetime-local, giờ máy); onChange nhận đối tượng kiểu sự kiện
// ({ target: { value, name } }) để các form cũ đọc e.target.value không phải sửa. Chưa đủ ngày và giờ hợp lệ thì giá trị là
// "", chữ đang gõ vẫn giữ. Dán chuỗi yyyy-MM-ddTHH:mm vào ô ngày thì tách cả ngày và giờ. id, aria-label, required,
// disabled, invalid gắn vào ô ngày; ô giờ có nhãn "Giờ" (hoặc "Giờ, <aria-label>"). min, max (yyyy-MM-ddTHH:mm) chỉ giới
// hạn bảng chọn ngày; kiểm thật ở form, backend. Không tự điền sẵn (Q-307).
export function DateTimeField({
  id,
  value,
  onChange,
  name,
  // className của ô cũ (h-11, w-…) không áp: bố cục hai ô do component lo
  // eslint-disable-next-line no-unused-vars
  className,
  min,
  max,
  invalid = false,
  disabled,
  required,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  ...inputProps
}) {
  const [parts, setParts] = useState(() => split(value))
  const [shown, setShown] = useState(value ?? '')

  // Giá trị bên ngoài đổi (điền sẵn, xóa form) thì ô hiện theo; giữ chữ đang gõ dở khi bên ngoài vẫn là ""
  if ((value ?? '') !== shown) {
    setShown(value ?? '')
    if (value || joined(parts)) setParts(split(value))
  }

  function update(next) {
    setParts(next)
    const result = joined(next)
    if (result !== (value ?? '')) {
      setShown(result)
      onChange?.({ target: { value: result, name }, currentTarget: { value: result, name } })
    }
  }

  return (
    <div className="flex flex-wrap items-start gap-2">
      <div className="min-w-40 flex-1 sm:max-w-xs">
        <DateField
          id={id}
          value={parts.date}
          onChange={(date) => update({ ...parts, date })}
          onRaw={(text) => {
            if (!ISO.test(text)) return false
            update(split(text))
            return true
          }}
          min={min?.slice(0, 10)}
          max={max?.slice(0, 10)}
          invalid={invalid || ariaInvalid === true || ariaInvalid === 'true'}
          disabled={disabled}
          required={required}
          aria-label={ariaLabel}
          {...inputProps}
        />
      </div>
      <TimeField
        className="w-32"
        value={parts.time}
        onChange={(time) => update({ ...parts, time })}
        invalid={invalid || ariaInvalid === true || ariaInvalid === 'true'}
        disabled={disabled}
        required={required}
        aria-label={ariaLabel ? `Giờ, ${ariaLabel}` : 'Giờ'}
      />
    </div>
  )
}

function split(value) {
  const match = ISO.exec(value ?? '')
  return match ? { date: displayDate(match[1]), time: match[2] } : { date: '', time: '' }
}

function joined({ date, time }) {
  const iso = isoDate(date)
  return iso && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? `${iso}T${time}` : ''
}
