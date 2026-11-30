import { useEffect, useState } from 'react'
import { getResidentsByResidentIdCarePlanLinkedSchedule } from '@/api'

const hhmm = (iso) =>
  new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })

// Q-475: thuốc (đơn định kỳ, 007) và bữa (011) của người cao tuổi hôm nay, chỉ xem cạnh danh sách việc. Bác sĩ không
// nhập tay hai loại này; bữa sinh công việc "Hỗ trợ ăn" khi Trưởng tầng lập công việc tuần, thuốc ghi ở lịch thuốc.
// Không đọc được (403, lỗi) thì không hiện gì.
export function CarePlanLinkedSchedule({ residentId }) {
  const [value, setValue] = useState(null)
  useEffect(() => {
    let cancelled = false
    getResidentsByResidentIdCarePlanLinkedSchedule({ path: { residentId } })
      .then(({ data }) => {
        if (!cancelled) setValue(data)
      })
      .catch(() => {
        if (!cancelled) setValue(null)
      })
    return () => {
      cancelled = true
    }
  }, [residentId])
  if (!value || (value.medications.length === 0 && value.meals.length === 0)) return null
  const list = (title, rows, note) => (
    <div className="flex flex-col gap-2">
      <h4 className="type-card-title">{title}</h4>
      {rows.length === 0 ? (
        <p className="type-body-sm text-muted-foreground">Không có</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {rows.map((row) => (
            <li key={`${row.at}-${row.name}`} className="type-body-sm">
              <span className="font-semibold tabular-nums">{hhmm(row.at)}</span> {row.name}
            </li>
          ))}
        </ul>
      )}
      <p className="type-caption text-muted-foreground">{note}</p>
    </div>
  )
  return (
    <section aria-label="Thuốc và bữa ăn (chỉ xem)" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <h3 className="type-title">Thuốc và bữa ăn hôm nay (chỉ xem)</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {list('Thuốc', value.medications, 'Theo đơn thuốc; Điều dưỡng ghi liều ở lịch thuốc.')}
        {list('Bữa ăn', value.meals, 'Theo lịch bữa; thành việc Hỗ trợ ăn khi lập công việc tuần.')}
      </div>
    </section>
  )
}
