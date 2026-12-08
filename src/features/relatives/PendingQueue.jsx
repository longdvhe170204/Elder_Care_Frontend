import { useEffect, useState } from 'react'
import { getResidents } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

// Việc đang chờ của cả viện ở đầu màn trước khi chọn người cao tuổi (test luồng BF-12 2026-12-05): ngoại lệ đón, yêu cầu
// thay đổi quyền Chờ xác nhận. Mỗi dòng có nút mở người cao tuổi đó. load() trả danh sách có residentId; lỗi (vai trò
// không xem được) thì ẩn khối.
export function PendingQueue({ id, title, load, describe, onOpen }) {
  const [items, setItems] = useState(null)
  const [residents, setResidents] = useState([])

  useEffect(() => {
    let live = true
    load()
      .then((data) => live && setItems(data))
      .catch(() => live && setItems([]))
    getResidents({ query: {} })
      .then(({ data }) => live && setResidents(data.items))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [load])

  if (!items || items.length === 0) return null
  const residentOf = (residentId) => residents.find((r) => r.id === residentId)

  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <h2 id={id} className="type-card-title">
          {`${title} (${items.length})`}
        </h2>
        <ul aria-labelledby={id} className="flex flex-col">
          {items.map((item) => {
            const resident = residentOf(item.residentId)
            const name = resident?.personalInfo.fullName ?? `Người cao tuổi mã ${item.residentId}`
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-t py-2 first:border-t-0">
                <span className="flex flex-col">
                  <span className="type-label">{describe(item)}</span>
                  <span className="type-caption text-muted-foreground">{name}</span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Xem ${describe(item)}`}
                  onClick={() =>
                    onOpen({
                      id: item.residentId,
                      name,
                      code: resident?.profileCode,
                      residenceType: resident?.currentResidenceType,
                    })
                  }
                >
                  Xem
                </Button>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
