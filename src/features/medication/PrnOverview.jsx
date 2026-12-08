import { useEffect, useState } from 'react'
import { getResidentsById } from '@/api/api001'
import { getMedications, getPrnOrders } from '@/api/api006'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { prnOverviewRow, sortPrnOverview } from './prnOverviewView'

// Q-504: thuốc dùng khi cần đang hiệu lực của cả viện trong một bảng (mẫu "Danh sách và khung chi tiết", DESIGN.md mục 0):
// Điều dưỡng thấy một lượt ai hết thuốc, ai chờ ghi hiệu quả, ai đã dùng gần giới hạn; bấm dòng mở đơn của người đó.

const TONE = {
  urgent: 'text-destructive font-semibold',
  attention: 'text-amber-800 dark:text-amber-300 font-semibold',
  muted: 'text-muted-foreground',
  ok: 'text-foreground',
}

async function loadOverview() {
  const [{ data: orders }, catalog] = await Promise.all([getPrnOrders({}), getMedications({}).catch(() => ({ data: [] }))])
  const list = orders ?? []
  const ids = [...new Set(list.map((o) => o.residentId))]
  const profiles = await Promise.allSettled(ids.map((id) => getResidentsById({ path: { id } })))
  const residents = Object.fromEntries(ids.map((id, i) => [id, profiles[i].status === 'fulfilled' ? profiles[i].value.data : null]))
  const items = list.map((o) => ({
    row: prnOverviewRow(o, { medication: (catalog.data ?? []).find((m) => m.id === o.medicationId), resident: residents[o.residentId] }),
    resident: residents[o.residentId] ?? { id: o.residentId },
  }))
  return sortPrnOverview(items, (x) => x.row)
}

export function PrnOverview({ onPick }) {
  const [items, setItems] = useState(null)

  useEffect(() => {
    let live = true
    loadOverview()
      .then((list) => live && setItems(list))
      .catch(() => live && setItems([]))
    return () => {
      live = false
    }
  }, [])

  if (!items || items.length === 0) return null
  return (
    <section aria-label="Thuốc dùng khi cần đang hiệu lực" className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-xs">
      <h3 className="text-sm font-bold">Thuốc dùng khi cần đang hiệu lực ({items.length})</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Người cao tuổi</TableHead>
            <TableHead>Thuốc</TableHead>
            <TableHead>Dùng khi</TableHead>
            <TableHead>Đã dùng 24 giờ</TableHead>
            <TableHead>Lần gần nhất</TableHead>
            <TableHead>Tình trạng</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map(({ row, resident }) => (
            <TableRow key={row.id} className="cursor-pointer" onClick={() => onPick(resident)}>
              <TableCell className="font-semibold">
                <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onPick(resident)}>
                  {row.residentName}
                </button>
              </TableCell>
              <TableCell>{row.drug}</TableCell>
              <TableCell className="max-w-48 truncate">{row.indication}</TableCell>
              <TableCell className="tabular-nums">{row.uses}</TableCell>
              <TableCell className="tabular-nums">{row.lastUse}</TableCell>
              <TableCell className={cn(TONE[row.tone])}>
                {row.status}
                {row.needsDoctor && <span className="block text-[11px] font-normal text-muted-foreground">Cần Bác sĩ đồng ý</span>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  )
}
