import { useEffect, useState } from 'react'
import { getBedsById, getRoomTypes, getRoomsById, getServices } from '@/api'

// Tên cho loại thay đổi "Loại phòng" (mã BED, Q-445): giá trị trước là loại phòng của hợp đồng (roomTypeId), giá trị sau là
// giường mới (newBedId) hoặc bedId của phụ lục. Đọc tên loại phòng, nhãn giường để changeValueText ghi bằng chữ; không đọc
// được thì changeValueText ghi "mã …". Góp ý test BF-12 2026-11-25. Loại "Dịch vụ" đọc thêm tên dịch vụ (góp ý test BF-08
// 2026-11-30). Giường mới ghi kèm loại phòng của phòng chứa giường (bedRoomTypes).
export function useBedChangeNames(values, costImpact = []) {
  const [names, setNames] = useState({ roomTypes: {}, beds: {}, bedRoomTypes: {}, services: {}, serviceTypes: {} })
  const roomTypeIds = [...new Set(values.map((v) => v?.roomTypeId).filter(Boolean))]
  const bedIds = [...new Set(values.map((v) => v?.newBedId ?? v?.bedId).filter(Boolean))]
  const hasServices =
    values.some((v) => (v?.services ?? []).length > 0) ||
    (costImpact ?? []).some((c) => c?.item?.startsWith('SERVICE:'))
  const key = `${roomTypeIds.join(',')}|${bedIds.join(',')}|${hasServices}`

  useEffect(() => {
    let cancelled = false
    if (roomTypeIds.length > 0 || bedIds.length > 0)
      getRoomTypes({ query: {} })
        .then(({ data }) => {
          if (cancelled) return
          const roomTypes = Object.fromEntries((data ?? []).map((t) => [t.id, t.name]))
          setNames((n) => ({ ...n, roomTypes }))
        })
        .catch(() => {})
    if (hasServices)
      getServices({ query: {} })
        .then(({ data }) => {
          if (cancelled) return
          const services = Object.fromEntries((data ?? []).map((s) => [s.id, s.name]))
          const serviceTypes = Object.fromEntries((data ?? []).map((s) => [s.id, s.type]))
          setNames((n) => ({ ...n, services, serviceTypes }))
        })
        .catch(() => {})
    for (const id of bedIds)
      getBedsById({ path: { id } })
        .then(({ data }) => {
          if (cancelled || !data?.location?.label) return
          setNames((n) => ({ ...n, beds: { ...n.beds, [id]: data.location.label } }))
          return data.location.roomId ? getRoomsById({ path: { id: data.location.roomId } }) : null
        })
        .then((res) => {
          const typeId = res?.data?.roomTypeId
          if (cancelled || !typeId) return
          setNames((n) => ({ ...n, bedRoomTypes: { ...n.bedRoomTypes, [id]: typeId } }))
        })
        .catch(() => {})
    return () => {
      cancelled = true
    }
    // key gom các mã cần đọc; đổi mã thì đọc lại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return names
}
