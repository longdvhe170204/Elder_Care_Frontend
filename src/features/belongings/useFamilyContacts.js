import { useEffect, useState } from 'react'
import { getBelongingsCustodians, getResidentsByResidentIdBelongingsFamilyContacts } from '@/api'

// Người thân có quan hệ Hiệu lực với người cao tuổi, để chọn người đại diện, người nhận theo tên thay cho ô nhập mã.
// Q-503 (test luồng BF-14 2026-12-04): đọc từ api-013 GET /residents/{residentId}/belongings/family-contacts, cùng quyền
// xem đồ gửi (Điều dưỡng không đọc được GET /relationships của 012). Không đọc được thì status 'error' và màn quay về ô
// nhập mã như trước.
export function useFamilyContacts(residentId) {
  const [state, setState] = useState({ status: 'loading', members: [] })
  useEffect(() => {
    let alive = true
    getResidentsByResidentIdBelongingsFamilyContacts({ path: { residentId } }).then(
      ({ data }) =>
        alive &&
        setState({
          status: 'ready',
          members: (data ?? []).map((m) => ({
            id: m.familyMemberId,
            fullName: m.fullName,
            representative: !!m.representative,
            primaryContact: !!m.primaryContact,
            pickupAllowed: !!m.pickupAllowed,
          })),
        }),
      () => alive && setState({ status: 'error', members: [] }),
    )
    return () => {
      alive = false
    }
  }, [residentId])
  return state
}

// Tên người thân theo mã; không có trong danh sách thì "người thân mã …"
export function memberName(members, id) {
  return members.find((m) => m.id === id)?.fullName ?? `người thân mã ${id}`
}

// Nhân viên nhận giữ đồ được (Hành chính, Điều dưỡng đang làm việc; api-013 GET /belongings/custodians, Q-503) để chọn
// người nhận chuyển giữ, nhân viên xem đồ đang giữ. null là đang tải; [] là không đọc được hoặc không có ai.
export function useCustodians() {
  const [staff, setStaff] = useState(null)
  useEffect(() => {
    let alive = true
    getBelongingsCustodians().then(
      ({ data }) =>
        alive && setStaff((data ?? []).map((s) => ({ id: s.staffId, fullName: s.fullName, position: s.position }))),
      () => alive && setStaff([]),
    )
    return () => {
      alive = false
    }
  }, [])
  return staff
}
