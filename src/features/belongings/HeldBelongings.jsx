import { useCallback, useEffect, useState } from 'react'
import { getMe, getStaffByStaffIdHeldBelongings } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { problemOf } from '@/common/problem'
import { amountText, statusLabel } from './belongingLabels'
import { useCustodians } from './useFamilyContacts'

// Đồ có giá trị một nhân viên đang giữ (013 T015; FR-014a; api-013 GET /staff/{staffId}/held-belongings), dùng khi lập
// bàn giao ca. Q-503 (test luồng BF-14 2026-12-04): mở sẵn đồ của chính người đang dùng (UserInfo.staffId của /me), chọn
// nhân viên khác theo tên trong danh sách người giữ được (GET /belongings/custodians), chọn là tải ngay; có cột người cao
// tuổi. Không đọc được danh sách thì nhập mã như trước.
// initialStaffId: mở từ nhắc còn giữ đồ khi hết ca (hoàn thiện BF-14, 2026-11-23), tải ngay
export function HeldBelongings({ catalogs, initialStaffId = null }) {
  const [staffId, setStaffId] = useState(initialStaffId ? String(initialStaffId) : '')
  const [state, setState] = useState({ status: 'idle', items: [] })
  const [me, setMe] = useState(null)
  const custodians = useCustodians()

  const fetchHeld = useCallback(async (id) => {
    setState({ status: 'loading', items: [] })
    try {
      const { data } = await getStaffByStaffIdHeldBelongings({ path: { staffId: id } })
      setState({ status: 'ready', items: data })
    } catch (error) {
      setState({ status: 'error', items: [], problem: problemOf(error) })
    }
  }, [])

  useEffect(() => {
    let live = true
    getMe().then(
      ({ data }) => {
        if (!live) return
        setMe(data)
        // Không mở từ thông báo thì xem đồ của chính mình
        if (!initialStaffId && data?.staffId) {
          setStaffId(String(data.staffId))
          fetchHeld(String(data.staffId))
        }
      },
      () => {},
    )
    return () => {
      live = false
    }
  }, [initialStaffId, fetchHeld])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải ngay khi mở từ thông báo
    if (initialStaffId) fetchHeld(String(initialStaffId))
  }, [initialStaffId, fetchHeld])

  function choose(id) {
    setStaffId(id)
    if (/^[1-9]\d*$/.test(id)) fetchHeld(id)
  }

  // Người đang dùng đứng đầu dưới tên "Tôi"; người giữ được khác theo họ tên
  const options = [
    ...(me?.staffId ? [{ id: me.staffId, label: `Tôi (${me.fullName})` }] : []),
    ...(custodians ?? [])
      .filter((s) => s.id !== me?.staffId)
      .map((s) => ({ id: s.id, label: s.position ? `${s.fullName} (${s.position})` : s.fullName })),
  ]
  const self = me?.staffId != null && String(me.staffId) === staffId

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        {options.length > 0 ? (
          <label className="flex flex-col gap-1">
            <span className="type-caption text-muted-foreground">Nhân viên</span>
            <select
              aria-label="Nhân viên"
              className="h-11 w-full rounded-md border border-input bg-transparent px-3 sm:w-80"
              value={staffId}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Chọn nhân viên</option>
              {options.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              choose(staffId)
            }}
          >
            <label className="flex flex-col gap-1">
              <span className="type-caption text-muted-foreground">Mã nhân viên</span>
              <Input
                aria-label="Mã nhân viên"
                inputMode="numeric"
                className="h-11 w-full sm:w-40"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
              />
            </label>
            <Button type="submit" variant="outline" className="h-11">
              Xem đồ đang giữ
            </Button>
          </form>
        )}
        <p className="type-body-sm text-muted-foreground">
          Chỉ liệt kê đồ có giá trị (tiền mặt, trang sức, giấy tờ…) để bàn giao ca; đồ thường xem theo người cao tuổi.
        </p>
        {state.status === 'error' && <ProblemAlert problem={state.problem} />}
        {state.status === 'ready' && state.items.length === 0 && (
          <p className="text-muted-foreground">
            {self ? 'Bạn không giữ đồ có giá trị nào.' : 'Nhân viên này không giữ đồ có giá trị nào.'}
          </p>
        )}
        {state.items.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Người cao tuổi</TableHead>
                <TableHead>Đồ gửi</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead>Số lượng, số tiền</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead>Vị trí</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.items.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="whitespace-normal">{b.residentName}</TableCell>
                  <TableCell className="whitespace-normal">{b.description}</TableCell>
                  <TableCell>{catalogs.typeName(b.typeId)}</TableCell>
                  <TableCell className="tabular-nums">{amountText(b, b.unit)}</TableCell>
                  <TableCell>
                    <StatusBadge status={statusLabel(b.status)} />
                  </TableCell>
                  <TableCell>{catalogs.locationName(b.storageLocationId)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
