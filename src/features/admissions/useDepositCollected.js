import { useEffect, useState } from 'react'
import { getResidentsByResidentIdBalance } from '@/api'

// Tiền cọc đã thu (sổ cọc của 017) để bước Đặt cọc ghi "Cần … · đã thu …" (audit BF-01 2026-11-27). Sổ cọc chỉ mở khi hợp
// đồng đầu tiên Hiệu lực (Q-225, Q-482): trước đó backend trả 404, coi là đã thu 0. reload đổi mỗi lần màn tải lại. Không đọc được thì
// null (dòng phụ chỉ ghi khoản cần đặt cọc).
export function useDepositCollected(residentId, reload) {
  const [collected, setCollected] = useState(null)
  useEffect(() => {
    if (!residentId) return
    let active = true
    getResidentsByResidentIdBalance({ path: { residentId } })
      .then(({ data }) => active && setCollected(data.depositBalance ?? 0))
      .catch((e) => active && setCollected(e?.status === 404 ? 0 : null))
    return () => {
      active = false
    }
  }, [residentId, reload])
  return collected
}

