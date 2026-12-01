import { useEffect, useState } from 'react'
import { getContractsByIdDeposit, getResidentsByResidentIdBalance } from '@/api'

// Tiền ban đầu đã thu: cọc (sổ cọc) cộng ứng trước tháng đầu (phần dương của số dư) vì hai khoản thu cùng lúc (Q-483, Q-484).
// Sổ số dư chỉ mở khi hợp đồng đầu tiên Hiệu lực (Q-225, Q-482): trước đó backend trả 404, coi là đã thu 0. reload đổi mỗi
// lần màn tải lại. Không đọc được thì null (không ghi "đã thu").
export function useInitialCollected(residentId, reload) {
  const [collected, setCollected] = useState(null)
  useEffect(() => {
    if (!residentId) return
    let active = true
    getResidentsByResidentIdBalance({ path: { residentId } })
      .then(({ data }) => active && setCollected((data.depositBalance ?? 0) + Math.max(data.balance ?? 0, 0)))
      .catch((e) => active && setCollected(e?.status === 404 ? 0 : null))
    return () => {
      active = false
    }
  }, [residentId, reload])
  return collected
}

// Bước Thu tiền ban đầu: cần thu = khoản cọc + ứng trước tháng đầu (GET /contracts/{id}/deposit, Q-484); thiếu một khoản
// (không đọc được, thiếu đơn giá) thì required null.
export function useInitialPayment(residentId, contractId, reload) {
  const collected = useInitialCollected(residentId, reload)
  const [required, setRequired] = useState(null)
  useEffect(() => {
    if (!contractId) return
    let active = true
    getContractsByIdDeposit({ path: { id: contractId } })
      .then(({ data }) => {
        const deposit = data.notRequired || data.status === 'NOT_REQUIRED' ? 0 : data.requiredAmount
        if (active) setRequired(deposit != null && data.advanceAmount != null ? deposit + data.advanceAmount : null)
      })
      .catch(() => active && setRequired(null))
    return () => {
      active = false
    }
  }, [contractId, reload])
  return { required, collected }
}
