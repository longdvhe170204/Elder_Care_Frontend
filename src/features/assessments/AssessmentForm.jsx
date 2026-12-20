import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, ChevronDown } from 'lucide-react'
import {
  getCatalogsByType,
  getAssessmentsById,
  getResidencyChangeRequests,
  getServices,
  postAssessmentsByIdConfirm,
  postAssessmentsByIdDiscardDraft,
  putAssessmentsById,
} from '@/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { CARE_LEVELS, labelOf } from '../admissions/admissionLabels'
import { DECISIONS, recordCareDecision } from './careDecision'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ChoiceTray } from '@/common/ChoiceTray'
import { DiscardChangesDialog } from '@/common/DiscardChangesDialog'
import { formatDateTime } from '@/common/dateTime'
import { ProblemAlert } from '@/common/ProblemAlert'
import {
  ASSESSMENT_BASIS,
  ASSESSMENT_COMMENT_CHOICES,
  ASSESSMENT_DISCARD_REASONS,
  CARE_NOTES,
} from '@/common/quickChoices'
import { StatusBadge } from '@/common/StatusBadge'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { HEALTH_RECORD_FIELDS, HEALTH_TYPE_LABELS, HEALTH_TYPE_ORDER } from '../residents/healthLabels'
import { residentLine } from '../residents/residentLabels'
import { InitialHealthSheet } from '../residents/InitialHealthSheet'
import {
  ASSESSMENT_STATUS_LABELS,
  ASSESSMENT_TYPE_LABELS,
  CARE_LEVEL_LABELS,
  CARE_LEVEL_ORDER,
  CARE_LEVEL_SHORT_LABELS,
} from './assessmentLabels'

// Phiếu đánh giá đang soạn mở trong khung riêng (001 T042; US3; FR-024 → FR-029, FR-031; hợp đồng GET, PUT
// /assessments/{id}, POST …/confirm, …/discard-draft; chủ dự án duyệt hướng 1 ngày 2026-11-26): khung rộng, đầu, chân cố
// định; trái là phiếu, phải là thông tin tham khảo (sức khỏe ban đầu trước, rồi mục Hiệu lực, chỉ số đo).
// Không có ô điểm, không mức đề xuất, không chọn sẵn (Q-307): Bác sĩ tự chọn mức. Căn cứ của đánh giá lại không bắt buộc
// nên gập lại. Sửa nháp dùng If-Match lấy từ ETag lần đọc gần nhất; chỉ Bác sĩ xác nhận; quyền thật do backend kiểm.
// Rà soát 2026-11-26 (chủ dự án duyệt A, B): nhận xét viết theo năm chủ đề của FR-025, dưới mỗi ô là tham khảo đúng chủ đề
// (sức khỏe ban đầu); cột phải chỉ còn phần không thuộc năm chủ đề. Mục 12 việc để sau BF-01 (Q-476 (4), Q-477): bỏ "Gia
// đình khai", "Loại hình lưu trú đề xuất"; đánh giá đầu vào hiện mức gia đình chọn (reference.familyChosenCareLevel) và
// danh sách việc của từng mức (GET /services?type=CARE, includedTasks; không đọc được thì bỏ qua); nút Sửa ở cột Dị ứng mở
// khung sức khỏe ban đầu. API giữ một trường comment: lưu thì ghép
// "Chủ đề: nội dung" từng dòng, mở lại thì tách theo tiêu đề dòng; nội dung không có tiêu đề vào ô Tình trạng chung.

const FORM_ID = 'assessment-draft-form'

// [mã chủ đề, nhãn, trường sức khỏe ban đầu cùng chủ đề]; danh sách chọn nhanh ở ASSESSMENT_COMMENT_CHOICES
const COMMENT_TOPICS = [
  ['GENERAL_CONDITION', 'Tình trạng chung', null],
  ['MOBILITY', 'Vận động', 'mobility'],
  ['SELF_CARE', 'Tự chăm sóc', 'selfCareAbility'],
  ['COGNITION', 'Nhận thức', 'cognition'],
  ['KNOWN_RISKS', 'Nguy cơ cần lưu ý', null],
]
const TOPIC_FIELDS = COMMENT_TOPICS.map((t) => t[2]).filter(Boolean)

function splitComment(text) {
  const topics = Object.fromEntries(COMMENT_TOPICS.map(([key]) => [key, []]))
  let current = 'GENERAL_CONDITION'
  for (const line of (text ?? '').split(/\r?\n/)) {
    const topic = COMMENT_TOPICS.find(([, label]) => line.startsWith(`${label}:`))
    if (topic) {
      current = topic[0]
      topics[current].push(line.slice(topic[1].length + 1).trimStart())
    } else {
      topics[current].push(line)
    }
  }
  return Object.fromEntries(Object.entries(topics).map(([key, lines]) => [key, lines.join('\n').trim()]))
}

function composeComment(topics) {
  return COMMENT_TOPICS.filter(([key]) => topics[key]?.trim())
    .map(([key, label]) => `${label}: ${topics[key].trim()}`)
    .join('\n')
}

function blank(value) {
  const text = value.trim()
  return text === '' ? undefined : text
}

function formOf(a) {
  return {
    basis: a.basis ?? '',
    topics: splitComment(a.comment),
    careNote: a.careNote ?? '',
    careLevel: a.careLevel ?? '',
    careNeedIds: (a.careNeeds ?? []).map((n) => String(n.id)),
  }
}

function bodyOf(form) {
  return {
    basis: blank(form.basis),
    comment: blank(composeComment(form.topics)),
    careNote: blank(form.careNote),
    careLevel: form.careLevel || undefined,
    careNeedIds: form.careNeedIds.map(Number),
  }
}

const sameForm = (a, b) =>
  JSON.stringify({ ...a, careNeedIds: [...a.careNeedIds].sort() }) ===
  JSON.stringify({ ...b, careNeedIds: [...b.careNeedIds].sort() })

function RefSection({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h4 id={id} className="type-label">
        {title}
      </h4>
      {children}
    </section>
  )
}

function Reference({ reference, onEditHealth }) {
  const initial = reference?.initialHealthRecord
  const items = reference?.activeHealthItems ?? []
  const vitals = reference?.latestVitalSigns ?? []
  return (
    <aside aria-label="Thông tin tham khảo" className="flex flex-col gap-5 rounded-lg bg-muted/40 p-4">
      <RefSection
        id="ref-initial"
        title="Sức khỏe ban đầu"
      >
        {initial ? (
          <dl className="flex flex-col gap-2">
            {HEALTH_RECORD_FIELDS.filter((f) => initial[f.name] && !TOPIC_FIELDS.includes(f.name)).map((f) => (
              <div key={f.name} className="flex flex-col">
                <dt className="type-caption text-muted-foreground">{f.label}</dt>
                <dd className="type-body-sm whitespace-pre-wrap">{initial[f.name]}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="type-body-sm text-muted-foreground">Chưa lập</p>
        )}
      </RefSection>

      <RefSection
        id="ref-items"
        title={
          <span className="flex items-center justify-between gap-2">
            Dị ứng, bệnh nền, tiền sử
            {onEditHealth && (
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 type-body-sm"
                aria-label="Sửa dị ứng, bệnh nền, tiền sử"
                onClick={onEditHealth}
              >
                Sửa
              </Button>
            )}
          </span>
        }
      >
        {items.length === 0 ? (
          <p className="type-body-sm text-muted-foreground">Không có mục đang hiệu lực</p>
        ) : (
          HEALTH_TYPE_ORDER.filter((t) => items.some((i) => i.type === t)).map((t) => (
            <div key={t} className="flex flex-col">
              <span className="type-caption text-muted-foreground">{HEALTH_TYPE_LABELS[t]}</span>
              <ul className="type-body-sm">
                {items
                  .filter((i) => i.type === t)
                  .map((i) => (
                    <li key={i.id}>
                      {i.allergen?.name ?? i.freeText}
                      {i.severity ? `, mức ${i.severity}` : ''}
                    </li>
                  ))}
              </ul>
            </div>
          ))
        )}
      </RefSection>

      {vitals.length > 0 && (
        <RefSection id="ref-vitals" title="Chỉ số đo gần nhất">
          <ul className="type-body-sm">
            {vitals.map((v) => (
              <li key={v.indicatorId}>
                {`${v.indicatorName}: ${Object.values(v.values ?? {}).join('/')}${v.unit ? ` ${v.unit}` : ''}, đo ${formatDateTime(v.measuredAt)}`}
              </li>
            ))}
          </ul>
        </RefSection>
      )}
    </aside>
  )
}

function DiscardDialog({ open, busy, onCancel, onDiscard }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hủy bản nháp</DialogTitle>
          <DialogDescription>Bản đã hủy vẫn lưu trong lịch sử và không sửa được.</DialogDescription>
        </DialogHeader>
        <Field data-invalid={!!error || undefined}>
          <ChoiceTray
            id="assessment-discard-reason"
            label="Lý do hủy"
            options={ASSESSMENT_DISCARD_REASONS}
            value={reason}
            onChange={(value) => {
              setReason(value)
              setError('')
            }}
            invalid={!!error}
          />
          {error && <FieldError>{error}</FieldError>}
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
            Quay lại
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="h-11"
            disabled={busy}
            onClick={() => (reason.trim() ? onDiscard(reason.trim()) : setError('Chọn hoặc ghi lý do hủy'))}
          >
            Hủy bản nháp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AssessmentSheet({
  assessmentId,
  residentId,
  residentName,
  resident,
  careNeedOptions: givenNeeds,
  canConfirm,
  onClose,
  onChanged,
  onConfirmed,
}) {
  // Mở thẳng từ danh sách (Chờ đánh giá đầu vào) thì tự nạp danh mục nhu cầu chăm sóc
  const [loadedNeeds, setLoadedNeeds] = useState([])
  useEffect(() => {
    if (givenNeeds) return undefined
    let live = true
    getCatalogsByType({ path: { type: 'care-needs' } })
      .then(({ data }) => live && setLoadedNeeds(data.filter((n) => n.status !== 'INACTIVE')))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [givenNeeds])
  const careNeedOptions = givenNeeds ?? loadedNeeds
  // Danh sách việc của từng mức (Q-477) từ dịch vụ chăm sóc của danh mục; vai trò không đọc được (403) thì bỏ qua
  const [levelTasks, setLevelTasks] = useState({})
  useEffect(() => {
    let live = true
    getServices({ query: { type: 'CARE' } })
      .then(({ data }) => {
        if (!live) return
        const tasks = {}
        for (const s of data ?? []) {
          const lines = (s.includedTasks ?? '')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
          if (s.careLevelCode && s.status !== 'INACTIVE' && lines.length > 0) tasks[s.careLevelCode] = lines
        }
        setLevelTasks(tasks)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const [editHealth, setEditHealth] = useState(false)
  const [state, setState] = useState('loading')
  const [detail, setDetail] = useState(null)
  const [etag, setEtag] = useState(null)
  const [form, setForm] = useState(null)
  const [failure, setFailure] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  // Q-565: đánh giá đã xác nhận nhưng chưa ghi được quyết định của người đại diện; bấm lại chỉ ghi quyết định
  const [confirmedOnly, setConfirmedOnly] = useState(null)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  // Q-565 (D chốt 2026-12-19): yêu cầu đổi mức của gia đình đang chờ lần đánh giá này; mức ra khác mức đề nghị thì Bác sĩ
  // ghi quyết định của gia đình ngay lúc xác nhận. Không đọc được (không có quyền) thì không hỏi
  const [pending, setPending] = useState(null)
  const [decision, setDecision] = useState('')
  useEffect(() => {
    let live = true
    if (!canConfirm || !residentId) return undefined
    getResidencyChangeRequests({ query: { status: ['DRAFT'] } })
      .then(({ data }) => {
        const found = (data ?? []).find(
          (r) =>
            Number(r.residentId) === Number(residentId) &&
            ['AWAITING_ASSESSMENT', 'AWAITING_FAMILY_DECISION'].includes(r.careLevelReview) &&
            r.changeTypes?.includes('CARE_LEVEL'),
        )
        if (live) setPending(found ?? null)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [canConfirm, residentId])
  const requestedLevel = pending?.newValue?.careLevel ?? null
  // Mở lại phiếu đã xác nhận mà chưa ghi quyết định: chỉ xem và ghi quyết định (D yêu cầu 2026-12-20)
  const locked = detail?.status === 'CONFIRMED'
  const needsDecision = !!requestedLevel && !!form?.careLevel && form.careLevel !== requestedLevel
  // Mức Bác sĩ trùng mức hợp đồng thì không có gì để "theo": người đại diện chỉ giữ mức đề nghị hoặc hủy (2026-12-20)
  const sameAsContract = needsDecision && form.careLevel === pending.previousValue?.careLevel

  const load = useCallback(async () => {
    try {
      const { data, etag: tag } = await getAssessmentsById({ path: { id: assessmentId } })
      setDetail(data)
      setEtag(tag)
      setForm(formOf(data))
      setMoreOpen(!!data.basis)
      setFailure(null)
      setState('ready')
    } catch (error) {
      setFailure(problemOf(error))
      setState('error')
    }
  }, [assessmentId])

  // Sau khi sửa sức khỏe ban đầu: chỉ nạp lại phần tham khảo, giữ nội dung phiếu đang soạn
  async function reloadReference() {
    try {
      const { data } = await getAssessmentsById({ path: { id: assessmentId } })
      setDetail((current) => (current ? { ...current, reference: data.reference } : current))
    } catch {
      // giữ phần tham khảo cũ
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp phiếu khi mở khung
    load()
  }, [load])

  const dirty = !!form && !!detail && !sameForm(form, formOf(detail))
  const requestClose = () =>
    confirmedOnly ? onConfirmed?.(confirmedOnly) : dirty ? setConfirmClose(true) : onClose()

  const set = (name) => (value) => {
    setSaved(false)
    setFieldErrors((current) => ({ ...current, [name]: undefined }))
    setForm((current) => ({ ...current, [name]: value }))
  }
  const setTopic = (key) => (value) => {
    setSaved(false)
    setFieldErrors((current) => ({ ...current, comment: undefined }))
    setForm((current) => ({ ...current, topics: { ...current.topics, [key]: value } }))
  }

  // Tham khảo theo chủ đề: sức khỏe ban đầu cùng chủ đề
  function refsOf(field) {
    const initial = detail?.reference?.initialHealthRecord
    return field && initial?.[field] ? [`Sức khỏe ban đầu: ${initial[field]}`] : []
  }

  // Lưu nháp; trả ETag mới để lệnh Xác nhận dùng ngay.
  async function persist() {
    const { data, etag: tag } = await putAssessmentsById({
      path: { id: assessmentId },
      headers: { 'If-Match': etag },
      body: bodyOf(form),
    })
    setDetail(data)
    setEtag(tag)
    setForm(formOf(data))
    return tag
  }

  async function save(event) {
    event.preventDefault()
    setFailure(null)
    setFieldErrors({})
    setBusy(true)
    try {
      await persist()
      setSaved(true)
      onChanged?.()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    setFailure(null)
    setFieldErrors({})
    setBusy(true)
    try {
      let data = confirmedOnly ?? (locked ? detail : null)
      if (!data) {
        const tag = await persist()
        ;({ data } = await postAssessmentsByIdConfirm({
          path: { id: assessmentId },
          headers: { 'If-Match': tag },
        }))
      }
      if (needsDecision) {
        try {
          await recordCareDecision(pending.approvalRequestId, decision)
        } catch (decisionError) {
          // Đánh giá đã xác nhận: giữ khung mở, báo lỗi; bấm lại chỉ ghi quyết định
          setConfirmedOnly(data)
          setFailure({ ...problemOf(decisionError), title: 'Đã xác nhận đánh giá, chưa ghi được quyết định của người đại diện' })
          return
        }
      }
      onConfirmed?.(needsDecision ? { ...data, representativeDecision: decision } : data)
    } catch (error) {
      const problem = problemOf(error)
      const codes = problem.unmetConditions.map((c) => c.code)
      if (problem.errorCode === 'CONDITION_NOT_MET' && codes.length > 0) {
        // Thiếu nhận xét hoặc mức (FR-028): báo tại ô, không chặn lưu nháp
        setFieldErrors({
          comment: codes.includes('comment') ? 'Nhập nhận xét đánh giá trước khi xác nhận' : undefined,
          careLevel: codes.includes('careLevel') ? 'Chọn một mức chăm sóc trước khi xác nhận' : undefined,
        })
      } else {
        setFailure(problem)
      }
    } finally {
      setBusy(false)
    }
  }

  async function discard(reason) {
    setFailure(null)
    setBusy(true)
    try {
      await postAssessmentsByIdDiscardDraft({ path: { id: assessmentId }, body: { reason } })
      setDiscardOpen(false)
      onChanged?.()
      onClose()
    } catch (error) {
      setDiscardOpen(false)
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  const isInitial = detail?.type === 'INITIAL'
  const title = `${ASSESSMENT_TYPE_LABELS[detail?.type] ?? 'Đánh giá'}: ${residentName ?? ''}`.trim()

  return (
    <Sheet open onOpenChange={(next) => !next && requestClose()}>
      <SheetContent side="center" className="gap-0 p-0 sm:max-w-5xl">
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex shrink-0 flex-col gap-1 border-b px-6 pt-6 pb-4 pr-12">
            <div className="flex flex-wrap items-center gap-3">
              <SheetTitle className="type-title">{title}</SheetTitle>
              {detail && <StatusBadge status={ASSESSMENT_STATUS_LABELS[detail.status]} />}
            </div>
            <SheetDescription>
              {detail
                ? [residentLine(resident), `Người lập: ${detail.createdBy}`].filter(Boolean).join(' · ')
                : 'Đang tải phiếu'}
            </SheetDescription>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-3">
            {state === 'loading' && (
              <div aria-busy="true" className="flex flex-col gap-2">
                <span className="sr-only">Đang tải phiếu đánh giá</span>
                <Skeleton className="h-10" />
                <Skeleton className="h-32" />
              </div>
            )}
            {state === 'error' && <ProblemAlert problem={failure} />}
            {state === 'ready' && (
              <div className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
                <form
                  id={FORM_ID}
                  onSubmit={save}
                  noValidate
                  aria-busy={busy || undefined}
                  className="flex flex-col gap-2"
                >
                  <fieldset disabled={locked} className="grid items-start gap-x-3 gap-y-1.5 md:grid-cols-2" data-invalid={!!fieldErrors.comment || undefined}>
                    <legend className="type-label mb-2">
                      Nhận xét đánh giá
                      <span aria-hidden="true" className="text-destructive">
                        {' '}
                        *
                      </span>
                    </legend>
                    {COMMENT_TOPICS.map(([key, label, field]) => {
                      const refs = refsOf(field)
                      return (
                        <Field key={key}>
                          {/* Khay chọn nhanh, chọn nhiều, kèm Khác (chủ dự án yêu cầu 2026-11-26) */}
                          <ChoiceTray
                            id={`assessment-comment-${key}`}
                            label={label}
                            options={ASSESSMENT_COMMENT_CHOICES[key]}
                            multiple
                            value={form.topics[key]}
                            onChange={setTopic(key)}
                            invalid={!!fieldErrors.comment}
                            placeholder="Bấm để chọn hoặc gõ"
                          />
                          {refs.length > 0 && (
                            <ul className="flex flex-col type-caption text-muted-foreground">
                              {refs.map((line) => (
                                <li key={line}>{line}</li>
                              ))}
                            </ul>
                          )}
                        </Field>
                      )
                    })}
                    <Field>
                      <ChoiceTray
                        id="assessment-care-note"
                        label="Lưu ý chăm sóc hiện trên thẻ"
                        options={CARE_NOTES}
                        multiple
                        value={form.careNote}
                        onChange={set('careNote')}
                        placeholder="Bấm để chọn hoặc gõ"
                      />
                    </Field>
                    {fieldErrors.comment && <FieldError>{fieldErrors.comment}</FieldError>}
                  </fieldset>

                  <Field data-invalid={!!fieldErrors.careLevel || undefined}>
                    <FieldLabel id="assessment-level-label">
                      Mức chăm sóc
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FieldLabel>
                    <ToggleGroup
                      disabled={locked}
                      variant="outline"
                      spacing={2}
                      aria-labelledby="assessment-level-label"
                      value={form.careLevel ? [form.careLevel] : []}
                      onValueChange={(next) => set('careLevel')(next[0] ?? '')}
                      className="grid w-full grid-cols-3"
                    >
                      {CARE_LEVEL_ORDER.map((code) => (
                        <ToggleGroupItem
                          key={code}
                          value={code}
                          aria-label={CARE_LEVEL_LABELS[code]}
                          aria-invalid={!!fieldErrors.careLevel || undefined}
                          className="h-11"
                        >
                          {CARE_LEVEL_SHORT_LABELS[code]}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                    {fieldErrors.careLevel && <FieldError>{fieldErrors.careLevel}</FieldError>}
                    {/* Có yêu cầu đổi mức đang chờ: luôn cho Bác sĩ thấy mức người đại diện mong muốn (chỉ tham khảo, không chọn sẵn, Q-307) */}
                    {requestedLevel && !isInitial && (
                      <p className="type-body-sm text-muted-foreground">
                        <strong className="font-semibold text-foreground">Người đại diện mong muốn:</strong>
                        {` ${labelOf(CARE_LEVELS, requestedLevel)} (yêu cầu điều chỉnh hợp đồng)`}
                      </p>
                    )}
                    {/* Q-565: mức vừa chọn khác mức người đại diện đề nghị thì báo ngay và hỏi quyết định của người đại diện */}
                    {needsDecision && (
                      <Alert role="group" aria-label="Quyết định của người đại diện">
                        <AlertTriangle aria-hidden="true" className="text-warning-foreground!" />
                        <AlertTitle className="text-warning-foreground">{`Khác mức người đại diện mong muốn (${labelOf(CARE_LEVELS, requestedLevel)})`}</AlertTitle>
                        <AlertDescription className="flex flex-col gap-2">
                          <span>
                            {sameAsContract ? (
                              <>
                                <strong className="font-semibold text-foreground">
                                  {`Mức đánh giá trùng mức hiện tại (${labelOf(CARE_LEVELS, form.careLevel)}): không cần đổi mức.`}
                                </strong>{' '}
                                Trao đổi với người đại diện để hủy yêu cầu.
                              </>
                            ) : (
                              'Cần trao đổi lại với người đại diện.'
                            )}
                          </span>
                          {DECISIONS.filter(([value]) => !(sameAsContract && value === 'FOLLOW_ASSESSMENT')).map(([value, label]) => (
                            <Button
                              key={value}
                              type="button"
                              variant={decision === value ? 'default' : 'outline'}
                              aria-pressed={decision === value}
                              className="h-11 justify-start"
                              onClick={() => setDecision(value)}
                            >
                              {value === 'KEEP_REQUESTED'
                                ? `${label} (${labelOf(CARE_LEVELS, requestedLevel)})`
                                : value === 'FOLLOW_ASSESSMENT'
                                  ? `${label} (${labelOf(CARE_LEVELS, form.careLevel)})`
                                  : label}
                            </Button>
                          ))}
                        </AlertDescription>
                      </Alert>
                    )}
                    {/* Chỉ để tham khảo, không chọn sẵn (Q-307) */}
                    {isInitial && detail.reference?.familyChosenCareLevel && (
                      <p className="type-caption text-muted-foreground">
                        {`Gia đình chọn: ${CARE_LEVEL_LABELS[detail.reference.familyChosenCareLevel]} (đăng ký)`}
                      </p>
                    )}
                    {Object.keys(levelTasks).length > 0 && (
                      <section aria-label="Việc của từng mức" className="grid grid-cols-3 gap-2">
                        {CARE_LEVEL_ORDER.map((code) => (
                          <div key={code} className="flex flex-col gap-1 rounded-md bg-muted/40 p-2">
                            <span className="type-caption font-medium">{CARE_LEVEL_SHORT_LABELS[code]}</span>
                            <ul className="flex list-disc flex-col pl-4 type-caption text-muted-foreground">
                              {(levelTasks[code] ?? []).map((task) => (
                                <li key={task}>{task}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </section>
                    )}
                  </Field>

                  <Field>
                    <FieldLabel id="assessment-needs-label">Nhu cầu chăm sóc</FieldLabel>
                    {careNeedOptions.length === 0 ? (
                      <p className="type-body-sm text-muted-foreground">Danh mục nhu cầu chăm sóc đang trống</p>
                    ) : (
                      <ToggleGroup
                        multiple
                        variant="outline"
                        spacing={2}
                        aria-labelledby="assessment-needs-label"
                        value={form.careNeedIds}
                        onValueChange={set('careNeedIds')}
                        className="flex-wrap"
                      >
                        {careNeedOptions.map((n) => (
                          <ToggleGroupItem key={n.id} value={String(n.id)} className="h-11 px-4">
                            {n.name}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    )}
                  </Field>

                  {/* Đánh giá đầu vào: căn cứ đã rõ theo loại phiếu nên không có ô căn cứ (Q-476 bỏ loại hình đề xuất) */}
                  {!isInitial && (
                    <Collapsible open={moreOpen} onOpenChange={setMoreOpen} className="flex flex-col gap-5">
                      <CollapsibleTrigger className="flex items-center gap-1.5 self-start type-body-sm font-medium text-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                        Thêm căn cứ
                        <ChevronDown
                          aria-hidden
                          className={cn('size-4 transition-transform', moreOpen && 'rotate-180')}
                        />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="flex flex-col gap-5">
                        <fieldset disabled={locked}>
                        <ChoiceTray
                          id="assessment-basis"
                          label="Căn cứ, lý do"
                          options={ASSESSMENT_BASIS}
                          value={form.basis}
                          onChange={set('basis')}
                          placeholder="Bấm để chọn hoặc gõ"
                        />
                        </fieldset>
                      </CollapsibleContent>
                    </Collapsible>
                  )}

                  <ProblemAlert problem={failure}>
                    {failure?.status === 412 && (
                      <Button type="button" variant="outline" className="h-11 self-start" onClick={load}>
                        Xem giá trị mới
                      </Button>
                    )}
                  </ProblemAlert>
                </form>

                <Reference
                  reference={detail.reference}
                  onEditHealth={
                    (resident?.allowedCommands ?? []).some((c) =>
                      ['WRITE_INITIAL_HEALTH_RECORD', 'RECORD_HEALTH_ITEM'].includes(c),
                    )
                      ? () => setEditHealth(true)
                      : null
                  }
                />
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3 border-t px-6 py-4">
            {state === 'ready' && !locked && (
              <Button
                type="button"
                variant="ghost"
                className="h-11"
                disabled={busy}
                onClick={() => setDiscardOpen(true)}
              >
                Hủy nháp
              </Button>
            )}
            <p role="status" aria-live="polite" className="type-caption text-muted-foreground">
              {saved && !dirty ? 'Đã lưu bản nháp' : ''}
            </p>
            <span className="flex-1" />
            {state === 'ready' && (
              <>
                {!locked && (
                  <Button type="submit" form={FORM_ID} variant="outline" className="h-11" disabled={busy}>
                    {busy ? 'Đang lưu…' : 'Lưu nháp'}
                  </Button>
                )}
                {canConfirm && (
                  <Button
                    type="button"
                    className="h-11"
                    disabled={busy || (needsDecision && !decision) || (locked && !needsDecision)}
                    onClick={confirm}
                  >
                    {confirmedOnly || locked ? 'Ghi quyết định' : 'Xác nhận đánh giá'}
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </SheetContent>

      {/* Sửa dị ứng, bệnh nền, tiền sử khi thấy sai (Q-476 (2)); đóng thì nạp lại phần tham khảo */}
      {editHealth && (
        <InitialHealthSheet
          residentId={residentId}
          residentName={residentName}
          allowedCommands={resident?.allowedCommands ?? []}
          onClose={() => {
            setEditHealth(false)
            reloadReference()
          }}
          onDone={() => {
            setEditHealth(false)
            reloadReference()
          }}
        />
      )}

      {discardOpen && <DiscardDialog open busy={busy} onCancel={() => setDiscardOpen(false)} onDiscard={discard} />}

      <DiscardChangesDialog
        open={confirmClose}
        onKeep={() => setConfirmClose(false)}
        onDiscard={() => {
          setConfirmClose(false)
          onClose()
        }}
      />
    </Sheet>
  )
}
