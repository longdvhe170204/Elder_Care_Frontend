import { useEffect, useState } from 'react'
import { SearchIcon } from 'lucide-react'
import { getResidents } from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { problemOf } from '@/common/problem'

// Danh sách người cao tuổi bên trái màn Số dư (DESIGN.md mục 0, mẫu Danh sách và khung chi tiết; chủ dự án chọn
// phương án B 2026-11-29). Dữ liệu là GET /residents của api-001 trong phạm vi quyền; chỉ có tên và mã hồ sơ, không có
// số dư từng người (số dư lấy khi chọn một người). Chọn một người thì gọi onPick({ residentId, fullName, profileCode }).

// So khớp không phân biệt hoa thường, bỏ dấu tiếng Việt
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

const PAGE_SIZE = 10

export function ResidentList({ selectedId, onPick }) {
  const [items, setItems] = useState(null)
  const [failure, setFailure] = useState(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let live = true
    getResidents({ query: {} })
      .then(({ data }) => live && setItems(data.items ?? []))
      .catch((error) => {
        if (!live) return
        setItems([])
        setFailure(problemOf(error))
      })
    return () => {
      live = false
    }
  }, [])

  const q = fold(query.trim())
  const shown = (items ?? []).filter(
    (r) => !q || fold(r.personalInfo?.fullName).includes(q) || fold(r.profileCode).includes(q),
  )
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paged = shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="border-b p-3">
        <InputGroup className="h-10 bg-popover">
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Tìm người cao tuổi"
            placeholder="Gõ tên hoặc mã hồ sơ"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
          />
        </InputGroup>
      </div>
      <ProblemAlert problem={failure} />
      {items === null ? (
        <Skeleton className="m-3 h-40" />
      ) : shown.length === 0 ? (
        <p className="p-4 type-body-sm text-muted-foreground">Không tìm thấy người cao tuổi.</p>
      ) : (
        <>
          <ul aria-label="Người cao tuổi">
            {paged.map((r) => {
              const fullName = r.personalInfo?.fullName ?? `Mã ${r.id}`
              return (
                <li key={r.id} className="border-b last:border-b-0">
                  <button
                    type="button"
                    aria-pressed={selectedId === r.id}
                    onClick={() => onPick({ residentId: r.id, fullName, profileCode: r.profileCode })}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-muted"
                  >
                    <ResidentAvatar name={fullName} code={String(r.id)} className="size-9 type-label" />
                    <span className="min-w-0">
                      <span className="type-card-title block">{fullName}</span>
                      {r.profileCode && (
                        <span className="type-caption block text-muted-foreground">{r.profileCode}</span>
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 border-t px-3 py-2 type-caption text-muted-foreground">
              <span>
                Trang {currentPage}/{totalPages} ({shown.length})
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  )
}
