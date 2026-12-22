import { useEffect, useState } from 'react'
import { getResidentsByResidentIdCarePlanTemplate, getTaskTypes, putResidentsByResidentIdCarePlan } from '@/api'
import { Button } from '@/components/ui/button'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { AssessmentBasis } from './AssessmentBasis'
import { CarePlanItemsForm } from './CarePlanItemsForm'
import { CarePlanLevelTasks } from './CarePlanLevelTasks'
import { CarePlanLinkedSchedule } from './CarePlanLinkedSchedule'

// Q-477: một kế hoạch, không còn bản Nháp. Bác sĩ sửa thẳng kế hoạch đang mở (base: bản chờ áp dụng nếu có, không thì
// bản đang áp dụng; null khi người cao tuổi chưa có kế hoạch) rồi bấm Lưu. Chưa có kế hoạch thì biểu mẫu điền sẵn mẫu
// mặc định từ mốc sinh hoạt (Q-475 điểm 4). Lưu lần đầu có hiệu lực ngay; sửa thì áp dụng từ ngày mai.
// resident: dòng "Họ tên · Mã hồ sơ" ở đầu hộp thoại; onDirtyChange: báo còn thay đổi chưa lưu (hỏi trước khi đóng)
export function CarePlanDetail({
  residentId,
  base,
  resident,
  onSaved,
  onReload,
  onDirtyChange,
  Title = 'h2',
  Description = 'p',
}) {
  const [items, setItems] = useState(base ? (base.items ?? []) : null)
  const [taskTypes, setTaskTypes] = useState([])
  const [problem, setProblem] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let cancelled = false
    getTaskTypes()
      .then(({ data }) => {
        if (!cancelled) setTaskTypes(data)
      })
      .catch((error) => {
        if (!cancelled) setProblem(problemOf(error))
      })
    if (!base)
      getResidentsByResidentIdCarePlanTemplate({ path: { residentId } })
        .then(({ data }) => {
          if (!cancelled) setItems(data)
        })
        .catch(() => {
          if (!cancelled) setItems([])
        })
    return () => {
      cancelled = true
    }
  }, [residentId, base])
  async function save(rows) {
    setBusy(true)
    setProblem(null)
    try {
      const { data } = await putResidentsByResidentIdCarePlan({
        path: { residentId },
        body: { basePlanId: base?.id ?? null, items: rows },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      })
      onDirtyChange?.(false)
      onSaved?.(data)
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  const editing = Boolean(base)
  const changed = problem?.errorCode === 'PLAN_CHANGED'
  return (
    <div className="flex min-h-full min-w-0 flex-col" aria-busy={busy || items === null}>
      <header className="flex flex-col gap-3 border-b bg-card px-6 pt-5 pr-14 pb-4">
        {resident && <p className="type-body-sm text-muted-foreground">{resident}</p>}
        <Title>
          {/* SheetTitle có sẵn text-base; cỡ chữ đặt ở phần chữ bên trong */}
          <span className="type-section">{editing ? 'Sửa kế hoạch chăm sóc' : 'Lập kế hoạch chăm sóc'}</span>
        </Title>
        <Description className="type-body-sm text-muted-foreground">
          {editing
            ? 'Lưu xong, phần sửa áp dụng từ ngày mai; hôm nay vẫn theo kế hoạch đang áp dụng.'
            : 'Lưu xong, kế hoạch có hiệu lực ngay.'}
        </Description>
      </header>
      <div className="flex flex-1 flex-col gap-5 bg-background px-6 py-5">
        {/* Q-448: căn cứ để biết lập mục nào, ngay trong hộp thoại vì hộp thoại che màn phía sau */}
        <AssessmentBasis residentId={residentId} title="Căn cứ: đánh giá của Bác sĩ" />
        <CarePlanLevelTasks residentId={residentId} />
        <CarePlanLinkedSchedule residentId={residentId} />
        <ProblemAlert problem={problem}>
          {changed && (
            <>
              <p>Kế hoạch vừa được người khác lưu. Tải lại để sửa tiếp trên bản mới nhất.</p>
              <Button type="button" variant="outline" onClick={onReload}>
                Tải lại kế hoạch
              </Button>
            </>
          )}
        </ProblemAlert>
        {items === null ? (
          <p role="status">Đang tải kế hoạch…</p>
        ) : (
          <CarePlanItemsForm
            items={items}
            taskTypes={taskTypes}
            busy={busy || changed}
            requireChange={editing}
            onSave={save}
            onDirtyChange={onDirtyChange}
          />
        )}
      </div>
    </div>
  )
}
