import { useCallback, useEffect, useState } from 'react'
import { getApprovalRequests } from '@/api'
import { Alert, AlertAction, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { PageHeader } from '@/common/PageHeader'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate } from '@/common/dateTime'
import { ApprovalRequestDetail } from './ApprovalRequestDetail'
import { STATUS_LABELS, TYPE_LABELS, actorLabel, statusLabel, typeLabel } from './approvalStatus'
import { subjectText, useRequestSubject } from './requestSubject'

// Hộp duyệt (000 T097; US5; FR-031 → FR-040; hợp đồng GET /approval-requests). Ba hộp theo `inbox`; danh sách
// chỉ gồm yêu cầu trong phạm vi người xem (backend lọc). Mục menu "Yêu cầu phê duyệt" cho mọi vai trò nhân viên.

const INBOXES = [
  { value: 'AWAITING_MY_APPROVAL', label: 'Chờ tôi duyệt' },
  { value: 'MINE', label: 'Của tôi' },
  { value: 'ALL_IN_SCOPE', label: 'Trong phạm vi' },
]

const SELECT_CLASS = 'h-10 w-full rounded-md border border-input bg-transparent px-3'

// Người cao tuổi, hợp đồng của yêu cầu (tra theo nội dung); không tra được thì để trống
function SubjectCell({ content }) {
  const subject = useRequestSubject(content)
  return <TableCell className="whitespace-normal">{subjectText(subject)}</TableCell>
}

function toQuery({ inbox, status, type }, cursor) {
  return { inbox, status: status || undefined, type: type || undefined, cursor }
}

// requestId (demo 2026-11-26): mở từ nút Xử lý của thông báo, hiện ngay chi tiết yêu cầu đó
export function ApprovalInbox({ requestId = null, onNavigate = null } = {}) {
  const [filter, setFilter] = useState({ inbox: 'AWAITING_MY_APPROVAL', status: '', type: '' })
  const [state, setState] = useState({ status: 'loading', items: [], nextCursor: null })
  const [awaitingCount, setAwaitingCount] = useState(null)
  const [opened, setOpened] = useState(requestId)

  const load = useCallback(async (nextFilter, cursor) => {
    setState((s) => (cursor ? { ...s, loadingMore: true } : { status: 'loading', items: [], nextCursor: null }))
    try {
      const { data } = await getApprovalRequests({ query: toQuery(nextFilter, cursor) })
      setState((s) => ({
        status: 'ready',
        items: cursor ? [...s.items, ...data.items] : data.items,
        nextCursor: data.nextCursor,
      }))
      if (!cursor && nextFilter.inbox === 'AWAITING_MY_APPROVAL' && !nextFilter.status && !nextFilter.type) {
        setAwaitingCount(`${data.items.length}${data.nextCursor ? '+' : ''}`)
      }
    } catch {
      setState({ status: 'error', items: [], nextCursor: null })
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải hộp đầu khi mở màn
    load({ inbox: 'AWAITING_MY_APPROVAL', status: '', type: '' })
  }, [load])

  function change(next) {
    const merged = { ...filter, ...next }
    setFilter(merged)
    load(merged)
  }

  const replaceRow = useCallback((data) => {
    setState((s) => ({ ...s, items: s.items.map((r) => (r.id === data.id ? data : r)) }))
  }, [])

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
      <Dialog open={opened !== null} onOpenChange={(next) => !next && setOpened(null)}>
        <DialogContent aria-label="Chi tiết yêu cầu phê duyệt" className="max-h-[90vh] overflow-y-auto p-6 sm:max-w-2xl">
          {opened !== null && (
            <ApprovalRequestDetail
              key={opened}
              id={opened}
              onChanged={replaceRow}
              onNavigate={onNavigate}
              Title={DialogTitle}
              Description={DialogDescription}
            />
          )}
        </DialogContent>
      </Dialog>
      <PageHeader title="Yêu cầu phê duyệt" subtitle="Yêu cầu chờ bạn duyệt, yêu cầu bạn lập và yêu cầu trong phạm vi.">
        <ToggleGroup
          variant="outline"
          value={[filter.inbox]}
          onValueChange={(next) => next[0] && change({ inbox: next[0] })}
          className="flex-wrap self-start"
        >
          {INBOXES.map((box) => (
            <ToggleGroupItem key={box.value} value={box.value} className="h-10 px-4">
              {box.label}
              {box.value === 'AWAITING_MY_APPROVAL' && awaitingCount !== null && (
                <span className="tabular-nums">({awaitingCount})</span>
              )}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="grid gap-3 md:grid-cols-[repeat(2,minmax(0,16rem))]">
          <Field>
            <FieldLabel htmlFor="approval-status">Trạng thái</FieldLabel>
            <select
              id="approval-status"
              value={filter.status}
              onChange={(e) => change({ status: e.target.value })}
              className={SELECT_CLASS}
            >
              <option value="">Tất cả</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="approval-type">Loại yêu cầu</FieldLabel>
            <select
              id="approval-type"
              value={filter.type}
              onChange={(e) => change({ type: e.target.value })}
              className={SELECT_CLASS}
            >
              <option value="">Tất cả</option>
              {Object.entries(TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </PageHeader>

      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
        {state.status === 'loading' && (
          <div aria-busy="true" className="flex flex-col gap-2">
            <span className="sr-only">Đang tải yêu cầu</span>
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        )}
        {state.status === 'error' && (
          <Alert role="alert">
            <AlertTitle>Không tải được yêu cầu</AlertTitle>
            <AlertAction>
              <Button variant="outline" size="sm" onClick={() => load(filter)}>
                Thử lại
              </Button>
            </AlertAction>
          </Alert>
        )}
        {state.status === 'ready' && state.items.length === 0 && (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Không có yêu cầu nào</EmptyTitle>
              <EmptyDescription>Đổi hộp hoặc bộ lọc để xem yêu cầu khác.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {state.status === 'ready' && state.items.length > 0 && (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Yêu cầu</TableHead>
                  <TableHead className="min-w-40">Người cao tuổi</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  {/* Góp ý demo BF-10 (2026-12-01): tiêu đề dài xuống dòng để bảng không tràn khi mở khung chi tiết */}
                  <TableHead className="whitespace-normal">Người yêu cầu</TableHead>
                  <TableHead className="whitespace-normal">Hiệu lực đề nghị</TableHead>
                  <TableHead className="min-w-44">Lý do</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.items.map((r) => (
                  <TableRow
                    key={r.id}
                    data-state={r.id === opened ? 'selected' : undefined}
                    className="align-top data-[state=selected]:bg-accent"
                  >
                    <TableCell>
                      {/* Demo 2026-11-26 (E): tên chức năng là dòng chính, mã yêu cầu là dòng phụ */}
                      <Button
                        variant="link"
                        className="h-auto flex-col items-start p-0 text-left"
                        aria-pressed={r.id === opened}
                        onClick={() => setOpened(r.id)}
                      >
                        <span>{typeLabel(r.type, r.content)}</span>
                        <span className="type-caption tabular-nums text-muted-foreground">{r.displayCode}</span>
                      </Button>
                    </TableCell>
                    <SubjectCell content={r.content} />
                    <TableCell>
                      <StatusBadge status={statusLabel(r.status)} />
                    </TableCell>
                    <TableCell className="whitespace-normal">{actorLabel(r.requester)}</TableCell>
                    <TableCell className="tabular-nums">{formatDate(r.requestedEffectiveDate)}</TableCell>
                    <TableCell className="whitespace-normal">{r.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {state.nextCursor && (
              <Button
                variant="outline"
                className="self-start"
                disabled={state.loadingMore}
                onClick={() => load(filter, state.nextCursor)}
              >
                Xem thêm
              </Button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
