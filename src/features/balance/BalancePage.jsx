import { useEffect, useState } from 'react'
import { getResidentsById } from '@/api'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PageHeader } from '@/common/PageHeader'
import { EmptyState, PermissionDeniedState } from '@/common/PageState'
import { usePermissions } from '@/common/permissions/permissions'
import { BalanceExports } from './BalanceExports'
import { BalanceStatuses } from './BalanceStatuses'
import { PaymentNotices } from './PaymentNotices'
import { PendingTransactions } from './PendingTransactions'
import { ResidentBalance } from './ResidentBalance'
import { ResidentSearch } from './ResidentSearch'

// Màn Số dư (Q-500 2026-12-04: trước là "Số dư, thu chi") (017 T015, T022 của A; T027, T033, T036, T039; Phụ lục 27 dòng "Số dư", "Phiếu báo phí", "Bảng quyết toán",
// "Sao kê, tổng hợp số dư": Kế toán thực hiện, Quản lý viện duyệt và xem, Hành chính xem số dư). Các phần chuyển bằng nút
// lọc (từ 2026-12-04 Theo người cao tuổi đứng đầu): Tình trạng số dư, Phiếu chờ phát hành, Giao dịch chờ duyệt, Xuất sao kê và báo cáo, Theo người cao tuổi (số dư,
// giao dịch, ghi nhận tiền nộp, quyết toán, phiếu đã phát hành). BF-16 demo 2026-12-04 (chủ dự án): bỏ phần "Ghi nhận tiền
// nộp" riêng; Kế toán tìm người theo tên, mã hồ sơ hoặc mã nộp tiền rồi ghi ở trang của người đó, cùng popup với Thu tiền
// ban đầu của Hồ sơ tiếp nhận (PaymentSheet). Người thân xem số dư, chứng từ ở cổng người thân (012), không ở màn này.

// roles: backend còn chặn theo vai trò (FR-013, FR-028: danh sách tình trạng, giao dịch chờ duyệt chỉ Kế toán, Quản lý
// viện); ẩn nút với vai trò khác để không mở ra màn báo không có quyền (demo 2026-11-26)
const LEDGER_VIEWERS = ['ACCOUNTANT', 'NURSING_HOME_MANAGER']
const SECTIONS = [
  { value: 'resident', label: 'Theo người cao tuổi', function: 'BALANCE_LEDGER' },
  { value: 'statuses', label: 'Tình trạng số dư', function: 'BALANCE_LEDGER', roles: LEDGER_VIEWERS },
  { value: 'notices', label: 'Phiếu chờ phát hành', function: 'PAYMENT_NOTICE' },
  { value: 'pending', label: 'Giao dịch chờ duyệt', function: 'BALANCE_LEDGER', roles: LEDGER_VIEWERS },
  { value: 'exports', label: 'Xuất sao kê, tổng hợp', function: 'STATEMENT_REPORT' },
]

// focus="resident" (demo 2026-11-26): mở từ điều kiện (h) của Kết thúc lưu trú, vào thẳng số dư, giao dịch, quyết toán của
// người đó; Hành chính chỉ xem cũng mở được (trước đây rơi vào Tình trạng số dư, chỉ Kế toán, Quản lý viện xem được).
export function BalancePage({ residentId = null, focus = null, role = null } = {}) {
  const { status, hasFunction } = usePermissions()
  const focused = residentId != null && focus === 'resident'
  const [section, setSection] = useState('resident')
  const [resident, setResident] = useState(null)

  useEffect(() => {
    if (!focused) return
    let live = true
    getResidentsById({ path: { id: residentId } })
      .then(
        ({ data }) =>
          live &&
          setResident({
            residentId,
            fullName: data.personalInfo?.fullName ?? data.fullName,
            profileCode: data.profileCode,
            status: data.status,
          }),
      )
      .catch(() => live && setResident({ residentId, fullName: `mã ${residentId}` }))
    return () => {
      live = false
    }
  }, [focused, residentId])

  if (status === 'loading') return <Skeleton className="mx-auto h-32 w-full max-w-[1600px]" />
  if (!['BALANCE_LEDGER', 'PAYMENT_NOTICE', 'STATEMENT_REPORT', 'SETTLEMENT_RECORD'].some(hasFunction))
    return <PermissionDeniedState label="Số dư" />
  const sections = SECTIONS.filter((s) => hasFunction(s.function)).filter(
    (s) => !s.roles || !role || s.roles.includes(role),
  )
  const current = sections.some((s) => s.value === section) ? section : sections[0].value

  const header = (
    <PageHeader
      title="Số dư"
      subtitle="Số dư, giao dịch, quyết toán, phiếu báo phí và sao kê của người cao tuổi nội trú."
    >
      <ToggleGroup variant="filter" value={[current]} onValueChange={(next) => next[0] && setSection(next[0])}>
        {sections.map((s) => (
          <ToggleGroupItem key={s.value} value={s.value}>
            {s.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </PageHeader>
  )

  // Tình trạng số dư có khung chi tiết riêng (DetailLayout), nên đầu trang nằm trong khung đó (phương án A, 2026-12-04)
  if (current === 'statuses')
    return (
      <BalanceStatuses
        header={header}
        onOpen={(picked) => {
          setResident(picked)
          setSection('resident')
        }}
      />
    )

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
      {header}
      {current === 'notices' && <PaymentNotices />}
      {current === 'pending' && <PendingTransactions />}
      {current === 'exports' && <BalanceExports />}
      {current === 'resident' && (
        <div className="flex flex-col gap-5">
          {!focused && <ResidentSearch selectedId={resident?.residentId} onPick={setResident} />}
          {resident ? (
            <ResidentBalance
              key={resident.residentId}
              residentId={resident.residentId}
              fullName={resident.fullName}
              profileCode={resident.profileCode}
              residentStatus={resident.status}
              focused={focused}
            />
          ) : (
            !focused && (
              <EmptyState
                title="Chọn một người cao tuổi"
                description="Gõ tên, mã hồ sơ hoặc mã nộp tiền ở ô tìm để xem số dư, giao dịch, quyết toán và phiếu báo phí."
              />
            )
          )}
        </div>
      )}
    </div>
  )
}
