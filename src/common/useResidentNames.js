import { useEffect, useState } from 'react'
import { allResidents } from '@/common/allResidents'

// Họ tên, mã hồ sơ theo id cho các màn chỉ nhận residentId từ API (phân bổ giường); chưa đọc được hoặc ngoài phạm vi thì
// hiện "Hồ sơ #<id>" như trước
export function useResidentNames() {
  const [names, setNames] = useState({})

  useEffect(() => {
    let cancelled = false
    allResidents()
      .then((items) => {
        if (cancelled) return
        setNames(
          Object.fromEntries(
            items.map((r) => [r.id, `${r.personalInfo?.fullName ?? 'Hồ sơ'} (${r.profileCode ?? `#${r.id}`})`]),
          ),
        )
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  return (residentId) => names[residentId] ?? `Hồ sơ #${residentId}`
}
