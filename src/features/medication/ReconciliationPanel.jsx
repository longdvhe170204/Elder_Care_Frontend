import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { getStaff } from '@/api'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDate, formatDateTime } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { PrescriptionSheet } from './PrescriptionSheet'
import { idempotencyKeys } from './prescriptions'
import { issueText } from './prescriptionView'
import {
  cancelReconciliation,
  confirmCorrection,
  confirmReconciliation,
  createReconciliation,
  getReconciliation,
  listReconciliations,
  loadReconciliationSources,
  proposeCorrection,
  returnCorrection,
  returnReconciliation,
  saveItems,
  saveReconciliationDraft,
  submitReconciliation,
  updateReconciliationNotes,
} from './reconciliationApi'
import {
  DECISIONS,
  NURSE_FINDINGS,
  needsPrescription,
  REASONS,
  SOURCES,
  STATUS,
  activeTicket,
  buildAutoRows,
  describeCurrentPrescription,
  formatComparisonSummary,
  INTAKE_ALL_PASS,
  intakeFromChecks,
  itemErrors,
  itemsBody,
} from './reconciliationView'
import { CHECKS, EXTRA_CHECKS } from './familyMedicationApi'
import { DateTimeField } from '@/common/DateTimeField'

// Phiếu đối chiếu thuốc của một người cao tuổi (spec 006 User Story 4; FR-034 → FR-039; 006 T072). Bác sĩ hoặc Điều
// dưỡng lập phiếu, tự thêm từng dòng và quyết định; hệ thống không tạo sẵn dòng, không có nút chép từ hồ sơ (Q-306,
// Q-307): "thuốc đang dùng khi tiếp nhận" chỉ hiện để đọc. Nút lệnh theo allowedCommands của phiếu (DESIGN.md 7.4);
// đủ dòng, quy tắc hai người, quyền kê đơn do backend kiểm và trả lỗi trong khung. Xác nhận, trả lại đề nghị đính chính
// để sau (chủ dự án 2026-11-18: hợp đồng chưa trả id của đề nghị).

const WORKING = ['OPEN', 'PENDING_CONFIRMATION']

// Tên người lập, gửi, xác nhận theo danh sách nhân viên người xem được (api-008, thường là người cùng ca); không tra được
// thì giữ mã tài khoản (api-006 chỉ trả mã)
function useStaffName() {
  const [names, setNames] = useState({})
  useEffect(() => {
    let live = true
    getStaff({ query: { status: 'WORKING' } })
      .then(
        ({ data }) =>
          live &&
          setNames(
            Object.fromEntries(
              (data ?? []).filter((s) => s.accountId != null).map((s) => [String(s.accountId), s.fullName]),
            ),
          ),
      )
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return (accountId) => (accountId ? (names[String(accountId)] ?? `tài khoản mã ${accountId}`) : null)
}

export function ReconciliationPanel({
  residentId,
  residentName,
  residentStatus,
  defaultReason = 'HOSPITAL_RETURN',
  isDoctor = false,
  onChanged,
}) {
  const { can } = usePermissions()
  const staffName = useStaffName()
  const [tickets, setTickets] = useState(null)
  const [sources, setSources] = useState(null)
  const [problem, setProblem] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [ticketFilter, setTicketFilter] = useState('ALL')
  const [createOpen, setCreateOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  // Tăng sau mỗi lệnh thành công để khung chi tiết đọc lại phiếu (trạng thái, đề nghị đính chính mới)
  const [revision, setRevision] = useState(0)

  const load = useCallback(async () => {
    try {
      const list = await listReconciliations(residentId)
      setTickets(list)
      setSelectedId((current) => {
        const working = activeTicket(list)
        if (working) {
          if (working.status === 'DRAFT' && current !== working.id) return null
          return working.id
        }
        if (list.some((t) => t.id === current)) return current
        return [...list].sort((a, b) => b.id - a.id)[0]?.id ?? null
      })
      setProblem(null)
    } catch (error) {
      setTickets([])
      setProblem(problemOf(error))
    }
  }, [residentId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải phiếu khi mở khung
    load()
    loadReconciliationSources(residentId).then(setSources, () =>
      setSources({ prescriptions: [], medications: [], resident: null, admissionMedications: null }),
    )
  }, [load, residentId])

  async function changed(message, preferredId) {
    setAnnouncement(message)
    onChanged?.(message)
    await load()
    if (preferredId) setSelectedId(preferredId)
    setRevision((n) => n + 1)
  }

  if (!tickets) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  const working = activeTicket(tickets)
  const sortedTickets = [...tickets].sort((a, b) => b.id - a.id)
  const draftCount = tickets.filter((t) => t.status === 'DRAFT').length
  const pendingCount = tickets.filter((t) => t.status === 'PENDING_CONFIRMATION').length
  const confirmedCount = tickets.filter((t) => t.status === 'CONFIRMED').length
  const overdueCount = tickets.filter((t) => t.overdue && WORKING.includes(t.status)).length
  const returnedCount = tickets.filter((t) => t.status === 'OPEN' && Boolean(t.returnReason)).length
  const filteredTickets = sortedTickets.filter((t) => {
    if (ticketFilter === 'DRAFT') return t.status === 'DRAFT'
    if (ticketFilter === 'PENDING_CONFIRMATION') return t.status === 'PENDING_CONFIRMATION'
    if (ticketFilter === 'RETURNED') return t.status === 'OPEN' && Boolean(t.returnReason)
    if (ticketFilter === 'CONFIRMED') return t.status === 'CONFIRMED'
    if (ticketFilter === 'OVERDUE') return Boolean(t.overdue && WORKING.includes(t.status))
    return true
  })
  const filterTabs = isDoctor
    ? [
      ['ALL', 'Tất cả', tickets.length],
      ['DRAFT', 'Bản nháp', draftCount],
      ['PENDING_CONFIRMATION', 'Chờ xác nhận', pendingCount],
      ['CONFIRMED', 'Đã xong', confirmedCount],
      ['OVERDUE', 'Quá hạn xử lý', overdueCount],
    ]
    : [
      ['ALL', 'Tất cả', tickets.length],
      ['PENDING_CONFIRMATION', 'Chờ BS xác nhận', pendingCount],
      ['RETURNED', 'Bị trả lại', returnedCount],
      ['CONFIRMED', 'Đã xong', confirmedCount],
      ['OVERDUE', 'Quá hạn xử lý', overdueCount],
    ]

  async function handleDraftSaved(message) {
    setAnnouncement(message)
    onChanged?.(message)
    setSelectedId(null)
    setTicketFilter('DRAFT')
    await load()
    setRevision((n) => n + 1)
  }

  return (
    <div className="flex flex-col gap-5">
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <ProblemAlert problem={problem} />

      {sources?.admissionMedications !== undefined &&
        (defaultReason === 'ADMISSION' || tickets.some((t) => t.reason === 'ADMISSION')) && (
        <section aria-labelledby="admission-medications" className="flex flex-col gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 id="admission-medications" className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Thuốc đang dùng khi tiếp nhận (hồ sơ sức khỏe ban đầu)
          </h3>
          <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
            {sources.admissionMedications === null
              ? 'Chưa đọc được hồ sơ sức khỏe ban đầu.'
              : sources.admissionMedications || 'Hồ sơ chưa ghi thuốc đang dùng.'}
          </p>
          <p className="text-[11px] text-slate-400">
            Chỉ để đối chiếu; người thực hiện tự thêm một dòng cho mỗi thuốc.
          </p>
        </section>
      )}

      {!working && can('MEDICATION_RECONCILIATION', 'CREATE') && createOpen && (
        <CreateTicket
          residentId={residentId}
          residentName={residentName}
          isDoctor={isDoctor}
          defaultReason={defaultReason}
          canChooseAdmission={
            (!(residentStatus ?? sources?.resident?.status) ||
              (residentStatus ?? sources?.resident?.status) === 'ADMISSION_IN_PROGRESS') &&
            (sources?.prescriptions ?? []).length === 0 &&
            !tickets.some((t) => t.reason === 'ADMISSION' && t.status !== 'CANCELLED')
          }
          sources={sources}
          onClose={() => setCreateOpen(false)}
          onDone={async (msg, createdId) => {
            setCreateOpen(false)
            await changed(msg, createdId)
          }}
        />
      )}

      {(tickets.length > 0 || (!working && can('MEDICATION_RECONCILIATION', 'CREATE') && !createOpen)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {tickets.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {filterTabs.map(([key, label, total]) => {
                const active = ticketFilter === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setTicketFilter(key)
                      if (key !== 'ALL') setSelectedId(null)
                    }}
                    className={
                      active
                        ? 'inline-flex items-center gap-1.5 rounded-full bg-[#24496f] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs'
                        : 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }
                  >
                    <span>{label}</span>
                    <span className={active ? 'rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]' : 'rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] text-slate-700'}>
                      {total}
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Chưa có phiếu đối chiếu nào.</span>
          )}
          {!working && can('MEDICATION_RECONCILIATION', 'CREATE') && !createOpen && (
            <Button
              type="button"
              className="h-9 gap-1.5 rounded-xl bg-[#24496f] hover:bg-[#193552] text-white px-3.5 text-xs font-bold shadow-xs"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" aria-hidden="true" />
              {isDoctor ? 'Bác sĩ trực tiếp lập phiếu đối chiếu' : 'Lập phiếu đối chiếu'}
            </Button>
          )}
        </div>
      )}

      {!working && tickets.length === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-xs text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900">{`${residentName} chưa có phiếu đối chiếu thuốc.`}</p>
      )}

      {tickets.length > 0 && filteredTickets.length === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-xs text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          Không có phiếu nào trong mục này.
        </p>
      )}

      {filteredTickets.length > 0 && (ticketFilter !== 'ALL' || !selectedId) && (
        <div className="flex flex-col gap-2.5">
          {filteredTickets.map((t) => {
            const isOpened = selectedId === t.id
            return (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-col gap-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {`Phiếu #${t.id} · ${REASONS[t.reason] ?? t.reason}`}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {STATUS[t.status] ?? t.status}
                    </span>
                    {t.overdue && WORKING.includes(t.status) && (
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                        Quá hạn xử lý
                      </span>
                    )}
                    {t.prescribedAt && (
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                        {formatDate(t.prescribedAt)}
                      </span>
                    )}
                    {(t.items ?? []).length > 0 && (
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                        {`${t.items.length} thuốc`}
                      </span>
                    )}
                  </div>
                  <span className="text-muted-foreground">
                    {[
                      t.comparisonSource,
                      t.facilityName && `Cơ sở: ${t.facilityName}`,
                      t.prescriberName && `BS kê: ${t.prescriberName}`,
                      t.confirmedBy
                        ? `Xác nhận: ${staffName(t.confirmedBy)}`
                        : t.createdBy && `Lập: ${staffName(t.createdBy)}`,
                      t.deadlineAt && WORKING.includes(t.status) && `Hạn: ${formatDateTime(t.deadlineAt)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Chưa ghi thông tin đơn ngoài'}
                  </span>
                </div>
                <Button
                  type="button"
                  variant={isOpened ? 'outline' : 'default'}
                  className={isOpened ? 'h-9 rounded-xl text-xs font-semibold' : 'h-9 rounded-xl bg-[#24496f] hover:bg-[#193552] text-white text-xs font-bold'}
                  onClick={() => setSelectedId(isOpened ? null : t.id)}
                >
                  {isOpened ? 'Thu gọn' : WORKING.includes(t.status) ? 'Tiếp tục xử lý' : 'Xem chi tiết'}
                </Button>
              </div>
            )
          })}
        </div>
      )}

      {selectedId && (
        <TicketDetail
          key={`${selectedId}:${revision}`}
          id={selectedId}
          sources={sources}
          residentId={residentId}
          residentName={residentName}
          isDoctor={isDoctor}
          onChanged={changed}
          onDraftSaved={handleDraftSaved}
          onCloseDetail={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

const COMPARISON_SOURCE_PRESETS = [
  'Đơn thuốc ra viện',
  'Đơn thuốc phòng khám ngoài',
  'Đơn thuốc bệnh viện tuyến tỉnh/TW',
  'Sổ khám bệnh định kỳ',
  'Thuốc gia đình mang đến',
]

function CreateTicket({ residentId, residentName, isDoctor, defaultReason, canChooseAdmission = true, sources, onClose, onDone }) {
  const [reason, setReason] = useState(defaultReason === 'ADMISSION' && !canChooseAdmission ? 'HOSPITAL_RETURN' : defaultReason)
  const [detail, setDetail] = useState('')
  const [facilityName, setFacilityName] = useState('')
  const [prescriberName, setPrescriberName] = useState('')
  const [prescribedAt, setPrescribedAt] = useState('')
  const [comparisonSource, setComparisonSource] = useState('Đơn thuốc ra viện')
  const [attachmentName, setAttachmentName] = useState('')
  const [nurseNote, setNurseNote] = useState('')
  const [rows, setRows] = useState(() =>
    isDoctor ? [] : buildAutoRows(sources?.prescriptions ?? [], sources?.medications ?? []),
  )
  const [submitted, setSubmitted] = useState(false)
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const keyFor = useRef(idempotencyKeys()).current
  const detailMissing = reason === 'PROFESSIONAL_REQUEST' && !detail.trim()

  const patchRow = (idx, patch) => setRows((list) => list.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
  const addNewMedRow = () =>
    setRows((list) => [
      {
        _localKey: crypto.randomUUID(),
        source: 'DISCHARGE_PRESCRIPTION',
        prescriptionId: '',
        medicationDescription: '',
        currentName: 'Không có',
        currentConcentration: '—',
        currentDosage: '—',
        currentRoute: '—',
        currentFrequency: '—',
        currentSchedule: '—',
        compareSource: 'Đơn ra viện',
        compareName: '',
        compareConcentration: '',
        compareDosage: '',
        compareRoute: '',
        compareFrequency: '',
        compareSchedule: '',
        lineNote: '',
        nurseFinding: 'NEW_MEDICATION',
        comparisonSummary: '',
        lastHospitalDoseAt: '',
        decision: '',
        reason: '',
      },
      ...list,
    ])
  const removeNewRow = (idx) => setRows((list) => list.filter((_, i) => i !== idx))

  const hospitalInfoRequired = !isDoctor && reason === 'HOSPITAL_RETURN'
  const facilityMissing = hospitalInfoRequired && !facilityName.trim()
  const prescriberMissing = hospitalInfoRequired && !prescriberName.trim()
  const prescribedAtMissing = hospitalInfoRequired && !prescribedAt

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (detailMissing || facilityMissing || prescriberMissing || prescribedAtMissing) {
      setProblem(null)
      return
    }
    if (!isDoctor && rows.some((r) => r.source !== 'CURRENT_PRESCRIPTION' && !(r.compareName?.trim() || r.medicationDescription?.trim()))) {
      setProblem({ status: 0, title: 'Thiếu tên thuốc mới', detail: 'Nhập tên thuốc cho các dòng mới thêm.', unmetConditions: [] })
      return
    }
    const body = {
      reason,
      ...(detail.trim() && { reasonDetail: detail.trim() }),
      ...(facilityName.trim() && { facilityName: facilityName.trim() }),
      ...(prescriberName.trim() && { prescriberName: prescriberName.trim() }),
      ...(prescribedAt && { prescribedAt }),
      ...(comparisonSource.trim() && { comparisonSource: comparisonSource.trim() }),
      ...(attachmentName.trim() && { attachmentName: attachmentName.trim() }),
      ...(nurseNote.trim() && { nurseNote: nurseNote.trim() }),
    }
    setSaving(true)
    setProblem(null)
    try {
      await createReconciliation(residentId, body, keyFor(body))
      const list = await listReconciliations(residentId).catch(() => [])
      const created = activeTicket(list)
      if (!isDoctor) {
        if (created) {
          const { etag } = await getReconciliation(created.id)
          await saveItems(created.id, etag, itemsBody(rows), keyFor({ save: created.id }))
          await submitReconciliation(created.id, keyFor({ submit: created.id }))
        }
        await onDone('Đã gửi phiếu đối chiếu cho bác sĩ.', created?.id)
      } else {
        await onDone(`Đã lập phiếu đối chiếu thuốc, lý do ${REASONS[reason].toLowerCase()}.`, created?.id)
      }
    } catch (error) {
      setProblem(problemOf(error))
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
            Lập phiếu đối chiếu thuốc
          </DialogTitle>
          <DialogDescription className="text-xs">
            {residentName} · {isDoctor ? 'Bác sĩ lập trực tiếp' : 'Điều dưỡng phụ trách'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-4">
            <div className="grid gap-3 rounded-xl bg-slate-50 p-3.5 text-xs sm:grid-cols-3 dark:bg-slate-800/60">
              <div>
                <span className="text-muted-foreground">Họ và tên</span>
                <p className="mt-1 font-bold text-slate-900 dark:text-slate-100">{residentName}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Người lập phiếu</span>
                <p className="mt-1 font-bold text-slate-900 dark:text-slate-100">
                  {isDoctor ? 'Bác sĩ lập trực tiếp' : 'Điều dưỡng phụ trách'}
                </p>
              </div>
              <div>
                <FieldLabel htmlFor="reconciliation-reason" className="text-xs text-muted-foreground">Loại đối chiếu</FieldLabel>
                <select
                  id="reconciliation-reason"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                >
                  {Object.entries(REASONS).map(([value, label]) => {
                    const lockedAdmission = value === 'ADMISSION' && !canChooseAdmission
                    return (
                      <option key={value} value={value} disabled={lockedAdmission}>
                        {lockedAdmission ? `${label} (đã khóa)` : label}
                      </option>
                    )
                  })}
                </select>
              </div>
            </div>

            <ProblemAlert problem={problem} />

            <div className="flex flex-col gap-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Thông tin đơn thuốc đối chiếu</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={(submitted && facilityMissing) || undefined}>
                  <FieldLabel htmlFor="reconciliation-facility" className="text-xs font-semibold">
                    Cơ sở kê đơn {reason === 'HOSPITAL_RETURN' ? '*' : '(nếu có)'}
                  </FieldLabel>
                  <Input
                    id="reconciliation-facility"
                    value={facilityName}
                    onChange={(e) => setFacilityName(e.target.value)}
                    placeholder="Bệnh viện A"
                    aria-invalid={(submitted && facilityMissing) || undefined}
                    className="h-10 rounded-xl text-xs"
                  />
                  {submitted && facilityMissing && <FieldError>Nhập cơ sở kê đơn</FieldError>}
                </Field>
                <Field data-invalid={(submitted && prescriberMissing) || undefined}>
                  <FieldLabel htmlFor="reconciliation-prescriber" className="text-xs font-semibold">
                    Bác sĩ kê đơn {reason === 'HOSPITAL_RETURN' ? '*' : '(nếu có)'}
                  </FieldLabel>
                  <Input
                    id="reconciliation-prescriber"
                    value={prescriberName}
                    onChange={(e) => setPrescriberName(e.target.value)}
                    placeholder="Bác sĩ Nguyễn Văn B"
                    aria-invalid={(submitted && prescriberMissing) || undefined}
                    className="h-10 rounded-xl text-xs"
                  />
                  {submitted && prescriberMissing && <FieldError>Nhập bác sĩ kê đơn</FieldError>}
                </Field>
                <Field data-invalid={(submitted && prescribedAtMissing) || undefined}>
                  <FieldLabel htmlFor="reconciliation-prescribed-at" className="text-xs font-semibold">
                    Ngày kê đơn {reason === 'HOSPITAL_RETURN' ? '*' : '(nếu có)'}
                  </FieldLabel>
                  <Input
                    id="reconciliation-prescribed-at"
                    type="date"
                    value={prescribedAt}
                    onChange={(e) => setPrescribedAt(e.target.value)}
                    aria-invalid={(submitted && prescribedAtMissing) || undefined}
                    className="h-10 rounded-xl text-xs"
                  />
                  {submitted && prescribedAtMissing && <FieldError>Chọn ngày kê đơn</FieldError>}
                </Field>
                <Field>
                  <FieldLabel htmlFor="reconciliation-source" className="text-xs font-semibold">Nguồn đối chiếu</FieldLabel>
                  <PresetOrCustomInput
                    label="Nguồn đối chiếu"
                    value={comparisonSource}
                    options={COMPARISON_SOURCE_PRESETS}
                    placeholder="Ví dụ: Đơn thuốc ra viện BV Đa Khoa..."
                    onChange={setComparisonSource}
                  />
                </Field>
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-4 py-2.5 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/30">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {attachmentName ? `Đã chọn: ${attachmentName}` : 'Đính kèm đơn thuốc hoặc giấy ra viện'}
                </span>
                <span className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                  Chọn tệp (Ảnh / PDF)
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="sr-only"
                  aria-label="Đính kèm đơn thuốc hoặc giấy ra viện"
                  onChange={(e) => setAttachmentName(e.target.files?.[0]?.name ?? '')}
                />
              </label>
            </div>

            {reason === 'PROFESSIONAL_REQUEST' && (
              <Field data-invalid={(submitted && detailMissing) || undefined}>
                <FieldLabel htmlFor="reconciliation-detail" className="text-xs font-semibold">Chi tiết lý do (bắt buộc)</FieldLabel>
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  {['Rà soát lại thuốc định kỳ', 'Khám chuyên khoa ngoài viện', 'Điều chỉnh phác đồ điều trị'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDetail(preset)}
                      className="rounded-full border border-sky-200 bg-sky-50/70 px-2.5 py-0.5 text-[11px] font-medium text-sky-900 hover:bg-sky-100"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <Textarea
                  id="reconciliation-detail"
                  rows={2}
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                  aria-invalid={(submitted && detailMissing) || undefined}
                  className="rounded-xl text-xs"
                />
                {submitted && detailMissing && <FieldError>Nhập chi tiết lý do</FieldError>}
              </Field>
            )}

            {!isDoctor && (
              <div className="flex flex-col gap-4">
                <NurseReconciliationLines
                  rows={rows}
                  medications={sources?.medications ?? []}
                  onPatchRow={patchRow}
                  onAddRow={addNewMedRow}
                  onRemoveRow={removeNewRow}
                  isHospitalReturn={reason === 'HOSPITAL_RETURN'}
                />

                <Field>
                  <FieldLabel htmlFor="reconciliation-nurse-note" className="text-xs font-semibold">Ghi chú của điều dưỡng</FieldLabel>
                  <Textarea
                    id="reconciliation-nurse-note"
                    rows={2}
                    value={nurseNote}
                    onChange={(e) => setNurseNote(e.target.value)}
                    placeholder="Thuốc B có sự thay đổi liều lượng. Thuốc C không xuất hiện trong đơn mới, cần bác sĩ kiểm tra lại."
                    className="rounded-xl text-xs"
                  />
                </Field>
              </div>
            )}
          </div>

          <DialogFooter className="mx-0 mb-0 rounded-b-xl border-t bg-muted/40 px-6 py-3.5">
            <Button type="button" variant="outline" className="h-10 rounded-xl px-4 text-xs font-semibold" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" className="h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 text-xs font-bold shadow-xs" disabled={saving}>
              {isDoctor ? 'Lập phiếu' : 'Gửi bác sĩ đối chiếu'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function parseComparisonSummary(summary) {
  let clean = String(summary ?? '').trim()
  if (clean.startsWith('[')) {
    const endBracket = clean.indexOf(']')
    if (endBracket !== -1) clean = clean.slice(endBracket + 1).trim()
  }
  let note = ''
  const noteIdx = clean.indexOf('— Ghi chú:')
  if (noteIdx !== -1) {
    note = clean.slice(noteIdx + '— Ghi chú:'.length).trim()
    clean = clean.slice(0, noteIdx).trim()
  }
  const parts = clean
    .split(' · ')
    .map((s) => s.trim())
    .filter(Boolean)
  const splitFreq = (raw) => {
    const m = /^(.+?)\s*\(([^)]+)\)$/.exec((raw ?? '').trim())
    return m ? { freq: m[1].trim(), schedule: m[2].trim() } : { freq: (raw ?? '').trim(), schedule: '' }
  }
  if (parts.length === 0) return { conc: '', dose: '', route: '', freq: '', schedule: '', note }
  if (parts.length === 1) return { conc: '', dose: parts[0], route: '', freq: '', schedule: '', note }
  if (parts.length === 2) return { conc: parts[0], dose: parts[1], route: '', freq: '', schedule: '', note }
  const maybeRoute = parts[2]
  if (parts.length >= 4 && ROUTE_PRESETS.some((r) => r.toLowerCase() === maybeRoute.toLowerCase())) {
    return { conc: parts[0], dose: parts[1], route: maybeRoute, ...splitFreq(parts.slice(3).join(' · ')), note }
  }
  if (parts.length === 3 && ROUTE_PRESETS.some((r) => r.toLowerCase() === maybeRoute.toLowerCase())) {
    return { conc: parts[0], dose: parts[1], route: maybeRoute, freq: '', schedule: '', note }
  }
  return { conc: parts[0], dose: parts[1], route: '', ...splitFreq(parts.slice(2).join(' · ')), note }
}

function hydrateNurseRow(item, prescriptions = [], medications = []) {
  const pid = item.prescriptionId ? Number(item.prescriptionId) : null
  const p = pid ? prescriptions.find((x) => x.id === pid) : null
  const medId = p?.raw?.medicationId ?? p?.medicationId
  const m = medId ? medications.find((x) => x.id === medId) : null
  const isCurrent = item.source === 'CURRENT_PRESCRIPTION'
  const parsed = parseComparisonSummary(item.comparisonSummary)
  const info = isCurrent ? describeCurrentPrescription(p, m) : describeCurrentPrescription(null, null)
  const fallbackSource =
    item.source === 'OUTSIDE_PRESCRIPTION'
      ? 'Đơn ngoài viện'
      : item.source === 'ADMISSION_MEDICATION'
        ? 'Thuốc đang dùng khi tiếp nhận'
        : 'Đơn ra viện'

  return {
    ...item,
    prescriptionId: item.prescriptionId ?? '',
    medicationDescription: item.medicationDescription ?? '',
    currentName: item.currentName ?? (isCurrent ? (p ? info.currentName : `Đơn #${item.prescriptionId}`) : 'Không có'),
    currentConcentration: item.currentConcentration ?? info.currentConcentration,
    currentDosage: item.currentDosage ?? info.currentDosage,
    currentRoute: item.currentRoute ?? info.currentRoute,
    currentFrequency: item.currentFrequency ?? info.currentFrequency,
    currentSchedule: item.currentSchedule ?? info.currentSchedule,
    compareSource: item.compareSource ?? fallbackSource,
    compareName: item.compareName ?? (isCurrent ? (p ? info.currentName : '') : (item.medicationDescription ?? '')),
    compareConcentration: item.compareConcentration ?? parsed.conc,
    compareDosage: item.compareDosage ?? parsed.dose,
    compareRoute: item.compareRoute ?? parsed.route ?? '',
    compareFrequency: item.compareFrequency ?? parsed.freq,
    compareSchedule: item.compareSchedule ?? parsed.schedule ?? '',
    nurseFinding: item.nurseFinding || (isCurrent ? 'NO_CHANGE' : 'NEW_MEDICATION'),
    lineNote: item.lineNote || parsed.note || '',
    lastHospitalDoseAt: item.lastHospitalDoseAt ?? '',
    batchId: item.batchId ?? '',
    receivedQuantity: item.receivedQuantity ?? '',
    receivedUnit: item.receivedUnit ?? '',
    expiryDate: item.expiryDate ?? '',
    intake: intakeFromChecks(item.intakeChecks),
  }
}

function ReconciliationSummaryTable({ rows, isDoctor = false }) {
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Bảng tổng hợp kết quả đối chiếu</h4>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-xs">
          <thead className="border-b bg-slate-50/80 font-semibold text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <tr>
              <th className="px-3 py-2.5">Thuốc</th>
              <th className="px-3 py-2.5">Đơn hiện tại</th>
              <th className="px-3 py-2.5">Đơn đối chiếu</th>
              <th className="px-3 py-2.5">{isDoctor ? 'Quyết định của bác sĩ' : 'Khác biệt'}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-3 text-center text-muted-foreground">Chưa có dòng thuốc nào.</td>
              </tr>
            ) : (
              rows.map((r, idx) => {
                const highlight = r.nurseFinding === 'DOSE_CHANGED' || r.nurseFinding === 'UNCLEAR_INDICATION'
                const currentText =
                  r.source === 'CURRENT_PRESCRIPTION'
                    ? ([r.currentConcentration, r.currentFrequency].filter((v) => v && v !== '—').join(' · ') || 'Đang sử dụng')
                    : 'Không có'
                const summary = formatComparisonSummary(r) || r.comparisonSummary
                const doctorClass =
                  r.decision === 'DISCONTINUE'
                    ? 'px-3 py-2.5 font-semibold text-rose-700'
                    : r.decision === 'CHANGE_DOSE'
                      ? 'px-3 py-2.5 font-semibold text-amber-700'
                      : r.decision
                        ? 'px-3 py-2.5 font-semibold text-emerald-700'
                        : 'px-3 py-2.5 font-medium text-amber-700'
                return (
                  <tr key={`sum-${r.id ?? r.prescriptionId ?? idx}`}>
                    <td className="px-3 py-2.5 font-semibold">{r.compareName || r.currentName || r.medicationDescription || 'Thuốc mới'}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{currentText}</td>
                    <td className="px-3 py-2.5">{summary || 'Chưa nhập'}</td>
                    {isDoctor ? (
                      <td className={doctorClass}>{DECISIONS[r.decision] ?? 'Chưa quyết định'}</td>
                    ) : (
                      <td className={highlight ? 'px-3 py-2.5 font-semibold text-amber-700' : 'px-3 py-2.5'}>
                        {NURSE_FINDINGS[r.nurseFinding] ?? r.nurseFinding ?? 'Chưa đối chiếu'}
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const CONCENTRATION_PRESETS = ['5 mg', '10 mg', '20 mg', '40 mg', '100 mg', '250 mg', '500 mg', '1000 mg']
const DOSAGE_PRESETS = ['1 viên', '2 viên', '1/2 viên', '1 gói', '1 ống', '5 ml', '10 ml', '1 nhát xịt']
const ROUTE_PRESETS = ['Uống', 'Tiêm', 'Bôi ngoài da', 'Đặt', 'Nhỏ mắt/tai/mũi', 'Đường hô hấp', 'Ngậm dưới lưỡi']
const FREQUENCY_PRESETS = [
  '1 lần/ngày',
  '2 lần/ngày',
  '3 lần/ngày',
  'Mỗi 8 giờ',
  'Mỗi 12 giờ',
  'Khi cần (PRN)',
  'Trước khi ngủ',
  'Không đề cập trong đơn',
]
const SCHEDULE_PRESETS = ['08:00', '08:00, 20:00', '11:30, 20:30', '08:00, 11:30, 20:30', '21:00']
const PRN_SCHEDULE_PRESETS = [
  'Cách ít nhất 4 giờ, tối đa 3 lần/24h',
  'Cách ít nhất 6 giờ, tối đa 4 lần/24h',
  'Cách ít nhất 8 giờ, tối đa 2 lần/24h',
]

const DOCTOR_REASON_PRESETS = {
  CONTINUE: ['Tiếp tục theo đơn ra viện', 'Duy trì theo phác đồ ổn định', 'Đã hết đợt cấp, dùng lại đơn cũ'],
  DISCONTINUE: ['Ngừng do trùng hoạt chất', 'Ngừng theo chỉ định của bệnh viện', 'Ngừng do tác dụng phụ'],
  CHANGE_DOSE: ['Chỉnh liều theo đơn ra viện mới', 'Giảm liều theo dõi chức năng thận', 'Tăng liều kiểm soát triệu chứng'],
  ADD_NEW: ['Bổ sung theo đơn ra viện', 'Thêm thuốc điều trị phối hợp'],
}

function PresetOrCustomInput({ label, value, options, placeholder, onChange, className = '' }) {
  const listId = `preset-${label.replace(/\s+/g, '-').toLowerCase()}`
  return (
    <>
      <Input
        aria-label={label}
        list={listId}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`h-8 text-xs ${className}`.trim()}
      />
      <datalist id={listId}>
        {options.map((opt) => (
          <option key={opt} value={opt} />
        ))}
      </datalist>
    </>
  )
}

function NurseReconciliationLines({
  rows,
  medications = [],
  onPatchRow,
  onAddRow,
  onRemoveRow,
  isHospitalReturn,
  isDoctor = false,
  hasNurseSubmission = false,
  errors = [],
  onCollect,
}) {
  const [editingCompare, setEditingCompare] = useState({})
  const decidedCount = rows.filter((i) => Boolean(i.decision)).length
  return (
    <div className="flex flex-col gap-4">
      <datalist id="reconciliation-med-catalog">
        {medications.map((m) => (
          <option key={m.id} value={m.name}>{`${m.name} (${m.concentration})`}</option>
        ))}
      </datalist>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {isDoctor ? 'Chi tiết đối chiếu & quyết định của bác sĩ' : 'Chi tiết từng dòng đối chiếu'}
          </h4>
          {isDoctor && (
            <span className="text-xs font-semibold text-muted-foreground">
              Đã xử lý {decidedCount}/{rows.length} thuốc
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onAddRow}
          className="text-xs font-semibold text-sky-600 hover:underline"
        >
          + Thêm thuốc từ đơn mới
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
          Người cao tuổi chưa có đơn hiện tại. Bấm "+ Thêm thuốc từ đơn mới" nếu có đơn mới.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r, idx) => {
            const findingLabel = NURSE_FINDINGS[r.nurseFinding] ?? r.nurseFinding ?? 'Chưa đối chiếu'
            const highlight = r.nurseFinding === 'DOSE_CHANGED' || r.nurseFinding === 'UNCLEAR_INDICATION'
            const rowErr = errors[idx] ?? {}
            const n = idx + 1
            const rowKey = r.id ?? r.prescriptionId ?? r._localKey ?? `new-${idx}`
            return (
              <FieldSet
                key={rowKey}
                aria-label={`Thuốc ${n}`}
                className="flex flex-col gap-2.5 rounded-xl border p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {`#${n}: ${r.compareName || r.currentName || 'Thuốc mới'}`}
                  </span>
                  {!isDoctor ? (
                    <select
                      id={`nurse-finding-${idx}`}
                      aria-label={`Kết quả đối chiếu dòng ${idx + 1}`}
                      value={r.nurseFinding ?? 'NO_CHANGE'}
                      onChange={(e) => onPatchRow(idx, { nurseFinding: e.target.value })}
                      className="h-8 rounded-lg border bg-background px-2.5 text-xs font-semibold"
                    >
                      {Object.entries(NURSE_FINDINGS)
                        .filter(([val]) =>
                          r.source === 'CURRENT_PRESCRIPTION'
                            ? val !== 'NEW_MEDICATION'
                            : ['NEW_MEDICATION', 'CONTINUE', 'UNCLEAR_INDICATION'].includes(val),
                        )
                        .map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                    </select>
                  ) : (
                    hasNurseSubmission && (
                      <span
                        className={
                          highlight
                            ? 'rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800'
                            : 'rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700'
                        }
                      >
                        {`ĐD ghi nhận: ${findingLabel}`}
                      </span>
                    )
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr]">
                  <div className="flex flex-col gap-1 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                    <span className="text-[11px] font-bold uppercase text-muted-foreground">Đơn hiện tại</span>
                    <div><span className="text-muted-foreground">Tên thuốc:</span> <strong>{r.source === 'CURRENT_PRESCRIPTION' ? r.currentName : 'Không có'}</strong></div>
                    <div><span className="text-muted-foreground">Hàm lượng:</span> {r.source === 'CURRENT_PRESCRIPTION' ? r.currentConcentration : '—'}</div>
                    <div><span className="text-muted-foreground">Liều dùng:</span> {r.source === 'CURRENT_PRESCRIPTION' ? r.currentDosage : '—'}</div>
                    <div><span className="text-muted-foreground">Đường dùng:</span> {r.source === 'CURRENT_PRESCRIPTION' ? (r.currentRoute || '—') : '—'}</div>
                    <div><span className="text-muted-foreground">Tần suất:</span> {r.source === 'CURRENT_PRESCRIPTION' ? r.currentFrequency : '—'}</div>
                    <div><span className="text-muted-foreground">Khung giờ:</span> {r.source === 'CURRENT_PRESCRIPTION' ? (r.currentSchedule || '—') : '—'}</div>
                  </div>

                  <div className="flex flex-col gap-2 rounded-lg border bg-background p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase text-muted-foreground">
                        {isDoctor && hasNurseSubmission ? 'Đơn đối chiếu (ĐD đã nhập)' : 'Đơn đối chiếu'}
                      </span>
                      <div className="flex items-center gap-2">
                        {r.source === 'CURRENT_PRESCRIPTION' &&
                          (isDoctor
                            ? r.decision === 'CHANGE_DOSE' && (!hasNurseSubmission || editingCompare[rowKey])
                            : r.nurseFinding === 'DOSE_CHANGED') && (
                          <button
                            type="button"
                            onClick={() =>
                              onPatchRow(idx, {
                                ...(r.currentConcentration && r.currentConcentration !== '—' && { compareConcentration: r.currentConcentration }),
                                ...(r.currentDosage && r.currentDosage !== '—' && { compareDosage: r.currentDosage }),
                                ...(r.currentRoute && r.currentRoute !== '—' && { compareRoute: r.currentRoute }),
                                ...(r.currentFrequency && r.currentFrequency !== '—' && { compareFrequency: r.currentFrequency }),
                                ...(r.currentSchedule && r.currentSchedule !== '—' && { compareSchedule: r.currentSchedule }),
                              })
                            }
                            className="text-[11px] font-semibold text-sky-600 hover:underline"
                          >
                            Điền giống đơn hiện tại
                          </button>
                        )}
                        {(isDoctor && hasNurseSubmission) ||
                        (r.source === 'CURRENT_PRESCRIPTION' &&
                          (isDoctor
                            ? !hasNurseSubmission && r.decision === 'CONTINUE'
                            : ['NO_CHANGE', 'CONTINUE'].includes(r.nurseFinding ?? 'NO_CHANGE'))) ? (
                          <button
                            type="button"
                            onClick={() => setEditingCompare((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))}
                            className="text-[11px] font-semibold text-sky-600 hover:underline"
                          >
                            {isDoctor && hasNurseSubmission ? (editingCompare[rowKey] ? 'Xong' : 'Sửa thông tin đối chiếu') : editingCompare[rowKey] ? 'Thu gọn' : 'Nhập / sửa chi tiết'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {r.source === 'CURRENT_PRESCRIPTION' &&
                    !editingCompare[rowKey] &&
                    (isDoctor
                      ? !hasNurseSubmission && r.decision === 'CONTINUE'
                      : ['NO_CHANGE', 'CONTINUE'].includes(r.nurseFinding ?? 'NO_CHANGE')) ? (
                      <div className="flex flex-col gap-1.5 text-muted-foreground">
                        <span>
                          {!isDoctor && (r.nurseFinding ?? 'NO_CHANGE') === 'NO_CHANGE'
                            ? 'Giữ nguyên theo đơn hiện tại.'
                            : 'Tiếp tục dùng theo đơn hiện tại.'}
                        </span>
                        {isHospitalReturn && (
                          <div className="flex flex-col gap-1 pt-1">
                            <span className="text-[11px] text-muted-foreground">Liều cuối BV</span>
                            <DateTimeField
                              aria-label={`Liều cuối tại BV dòng ${idx + 1}`}
                              value={r.lastHospitalDoseAt ?? ''}
                              onChange={(e) => onPatchRow(idx, { lastHospitalDoseAt: e.target.value })}
                              className="h-8 text-[11px]"
                            />
                          </div>
                        )}
                      </div>
                    ) : !editingCompare[rowKey] &&
                      (isDoctor
                        ? !hasNurseSubmission && r.decision === 'DISCONTINUE'
                        : ['DISCONTINUE', 'NOT_FOUND_IN_NEW'].includes(r.nurseFinding)) ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                          <span className="text-[11px] text-muted-foreground">Nguồn</span>
                          <select
                            aria-label={`Nguồn đối chiếu dòng ${idx + 1}`}
                            value={r.compareSource ?? 'Đơn ra viện'}
                            onChange={(e) => onPatchRow(idx, { compareSource: e.target.value })}
                            className="h-8 rounded-md border bg-background px-2 text-xs"
                          >
                            <option value="Đơn ra viện">Đơn ra viện</option>
                            <option value="Đơn ngoài viện">Đơn ngoài viện</option>
                            <option value="Thuốc đang dùng khi tiếp nhận">Thuốc đang dùng khi tiếp nhận</option>
                          </select>
                        </div>
                        <div className="flex items-end pb-1 text-xs text-amber-800 dark:text-amber-300">
                          {isDoctor || r.nurseFinding === 'DISCONTINUE'
                            ? 'Ngừng sử dụng thuốc này.'
                            : 'Không tìm thấy thuốc này trong đơn mới.'}
                        </div>
                        {isHospitalReturn && (
                          <div className="flex flex-col gap-1 sm:col-span-2">
                            <span className="text-[11px] text-muted-foreground">Liều cuối BV</span>
                            <DateTimeField
                              aria-label={`Liều cuối tại BV dòng ${idx + 1}`}
                              value={r.lastHospitalDoseAt ?? ''}
                              onChange={(e) => onPatchRow(idx, { lastHospitalDoseAt: e.target.value })}
                              className="h-8 text-[11px]"
                            />
                          </div>
                        )}
                      </div>
                    ) : isDoctor && hasNurseSubmission && !editingCompare[rowKey] ? (
                      <div className="flex flex-col gap-1.5">
                        <div><span className="text-muted-foreground">Nguồn:</span> <strong>{r.compareSource || 'Đơn ra viện'}</strong></div>
                        <div><span className="text-muted-foreground">Tên thuốc:</span> <strong>{r.compareName || 'Chưa nhập'}</strong></div>
                        <div><span className="text-muted-foreground">Hàm lượng:</span> {r.compareConcentration || '—'}</div>
                        <div><span className="text-muted-foreground">Liều dùng:</span> {[r.compareDosage, r.compareRoute].filter(Boolean).join(' · ') || '—'}</div>
                        <div><span className="text-muted-foreground">Tần suất:</span> {[r.compareFrequency, r.compareSchedule && `(${r.compareSchedule})`].filter(Boolean).join(' ') || '—'}</div>
                        {isHospitalReturn && (
                          <div><span className="text-muted-foreground">Liều cuối BV:</span> {r.lastHospitalDoseAt ? formatDateTime(r.lastHospitalDoseAt) : '—'}</div>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                          <span className="text-[11px] text-muted-foreground">Nguồn</span>
                          <select
                            aria-label={`Nguồn đối chiếu dòng ${idx + 1}`}
                            value={r.compareSource ?? 'Đơn ra viện'}
                            onChange={(e) => onPatchRow(idx, { compareSource: e.target.value })}
                            className="h-8 rounded-md border bg-background px-2 text-xs"
                          >
                            <option value="Đơn ra viện">Đơn ra viện</option>
                            <option value="Đơn ngoài viện">Đơn ngoài viện</option>
                            <option value="Thuốc đang dùng khi tiếp nhận">Thuốc đang dùng khi tiếp nhận</option>
                          </select>
                        </div>

                        <div className="flex flex-col gap-1">
                          <span className="text-[11px] text-muted-foreground">Tên thuốc</span>
                          <Input
                            aria-label={`Tên thuốc đối chiếu dòng ${idx + 1}`}
                            list="reconciliation-med-catalog"
                            value={r.compareName ?? ''}
                            onChange={(e) => {
                              const name = e.target.value
                              const matched = medications.find((m) => m.name?.toLowerCase() === name.trim().toLowerCase())
                              onPatchRow(idx, {
                                compareName: name,
                                ...(matched && !r.compareConcentration ? { compareConcentration: matched.concentration } : {}),
                              })
                            }}
                            placeholder="Chọn hoặc nhập tên thuốc"
                            aria-invalid={!!rowErr.medicationDescription || undefined}
                            className="h-8 text-xs"
                          />
                          {rowErr.medicationDescription && <FieldError>{rowErr.medicationDescription}</FieldError>}
                        </div>

                        {(() => {
                          const isPrnFreq =
                            (r.compareFrequency ?? '').includes('PRN') ||
                            (r.compareFrequency ?? '').toLowerCase().includes('khi cần')
                          const isChanging = isDoctor ? r.decision === 'CHANGE_DOSE' : r.nurseFinding === 'DOSE_CHANGED'
                          const diff = (val, cur) =>
                            isChanging &&
                            Boolean(val?.trim()) &&
                            Boolean(cur && cur !== '—') &&
                            val.trim().toLowerCase() !== cur.trim().toLowerCase()
                              ? 'border-amber-400 bg-amber-50/40'
                              : ''
                          return (
                            <>
                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-muted-foreground">Hàm lượng</span>
                                <PresetOrCustomInput
                                  label={`Hàm lượng đối chiếu dòng ${idx + 1}`}
                                  value={r.compareConcentration ?? ''}
                                  options={
                                    r.currentConcentration &&
                                      r.currentConcentration !== '—' &&
                                      !CONCENTRATION_PRESETS.includes(r.currentConcentration)
                                      ? [r.currentConcentration, ...CONCENTRATION_PRESETS]
                                      : CONCENTRATION_PRESETS
                                  }
                                  placeholder="Ví dụ: 100 UI/ml"
                                  className={diff(r.compareConcentration, r.currentConcentration)}
                                  onChange={(val) => onPatchRow(idx, { compareConcentration: val })}
                                />
                              </div>

                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-muted-foreground">Liều dùng</span>
                                <PresetOrCustomInput
                                  label={`Liều dùng đối chiếu dòng ${idx + 1}`}
                                  value={r.compareDosage ?? ''}
                                  options={DOSAGE_PRESETS}
                                  placeholder="Ví dụ: 1 viên, 10 ml"
                                  className={diff(r.compareDosage, r.currentDosage)}
                                  onChange={(val) => onPatchRow(idx, { compareDosage: val })}
                                />
                              </div>

                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-muted-foreground">Đường dùng</span>
                                <PresetOrCustomInput
                                  label={`Đường dùng đối chiếu dòng ${idx + 1}`}
                                  value={r.compareRoute ?? ''}
                                  options={ROUTE_PRESETS}
                                  placeholder="Ví dụ: Uống, Tiêm"
                                  className={diff(r.compareRoute, r.currentRoute)}
                                  onChange={(val) => onPatchRow(idx, { compareRoute: val })}
                                />
                              </div>

                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-muted-foreground">Tần suất</span>
                                <PresetOrCustomInput
                                  label={`Tần suất đối chiếu dòng ${idx + 1}`}
                                  value={r.compareFrequency ?? ''}
                                  options={FREQUENCY_PRESETS}
                                  placeholder="Ví dụ: 2 lần/ngày"
                                  className={diff(r.compareFrequency, r.currentFrequency)}
                                  onChange={(val) => onPatchRow(idx, { compareFrequency: val })}
                                />
                              </div>

                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-muted-foreground">
                                  {isPrnFreq ? 'Điều kiện dùng (PRN)' : 'Khung giờ'}
                                </span>
                                <PresetOrCustomInput
                                  label={`Khung giờ đối chiếu dòng ${idx + 1}`}
                                  value={r.compareSchedule ?? ''}
                                  options={isPrnFreq ? PRN_SCHEDULE_PRESETS : SCHEDULE_PRESETS}
                                  placeholder={isPrnFreq ? 'Ví dụ: Cách ít nhất 4 giờ, tối đa 3 lần/24h' : 'Ví dụ: 08:00, 20:00'}
                                  className={diff(r.compareSchedule, r.currentSchedule)}
                                  onChange={(val) => onPatchRow(idx, { compareSchedule: val })}
                                />
                              </div>
                            </>
                          )
                        })()}

                        {isHospitalReturn && (
                          <div className="flex flex-col gap-1 sm:col-span-2">
                            <span className="text-[11px] text-muted-foreground">Liều cuối BV</span>
                            <DateTimeField
                              aria-label={`Liều cuối tại BV dòng ${idx + 1}`}
                              value={r.lastHospitalDoseAt ?? ''}
                              onChange={(e) => onPatchRow(idx, { lastHospitalDoseAt: e.target.value })}
                              className="h-8 text-[11px]"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Input
                    aria-label={`Ghi chú điều dưỡng dòng ${idx + 1}`}
                    value={r.lineNote ?? ''}
                    onChange={(e) => onPatchRow(idx, { lineNote: e.target.value })}
                    placeholder={
                      r.nurseFinding === 'UNCLEAR_INDICATION'
                        ? 'Ghi rõ nội dung chưa rõ cần hỏi lại bác sĩ / gia đình...'
                        : 'Ghi chú riêng cho dòng này (nếu có)...'
                    }
                    className={`h-8 flex-1 text-xs ${r.nurseFinding === 'UNCLEAR_INDICATION' && !r.lineNote?.trim() ? 'border-amber-400 bg-amber-50/40' : ''}`.trim()}
                  />
                  {(isDoctor || r.source !== 'CURRENT_PRESCRIPTION') && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => onRemoveRow(idx)} className="h-8 text-xs text-rose-600">
                      Xóa dòng
                    </Button>
                  )}
                </div>

                {isDoctor && (
                  <div className="flex flex-col gap-3 rounded-xl border border-sky-200/80 bg-sky-50/40 p-3.5 dark:border-sky-900/50 dark:bg-sky-950/20">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-sky-900 dark:text-sky-200">
                      Quyết định điều trị của bác sĩ
                    </span>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field data-invalid={!!rowErr.decision || undefined}>
                        <FieldLabel htmlFor={`line-${idx}-decision`} className="text-xs font-semibold">
                          Quyết định của bác sĩ *
                        </FieldLabel>
                        <select
                          id={`line-${idx}-decision`}
                          className="h-9 w-full rounded-lg border bg-background px-2.5 text-xs"
                          value={r.decision ?? ''}
                          onChange={(e) => onPatchRow(idx, { decision: e.target.value })}
                          aria-invalid={!!rowErr.decision || undefined}
                        >
                          <option value="">Chọn quyết định</option>
                          {Object.entries(DECISIONS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        {rowErr.decision && <FieldError>{rowErr.decision}</FieldError>}
                      </Field>

                      <Field data-invalid={!!rowErr.reason || undefined}>
                        <FieldLabel htmlFor={`line-${idx}-reason`} className="text-xs font-semibold">
                          Căn cứ / Lý do quyết định
                        </FieldLabel>
                        <PresetOrCustomInput
                          label={`Căn cứ lý do quyết định dòng ${idx + 1}`}
                          value={r.reason ?? ''}
                          options={DOCTOR_REASON_PRESETS[r.decision] ?? ['Tiếp tục theo đơn ra viện', 'Ngừng do trùng hoạt chất']}
                          placeholder="Ví dụ: Tiếp tục theo đơn ra viện / Ngừng do trùng..."
                          onChange={(val) => onPatchRow(idx, { reason: val })}
                        />
                        {rowErr.reason && <FieldError>{rowErr.reason}</FieldError>}
                      </Field>
                    </div>

                    {r.batchId && (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
                        <span className="font-semibold">{`Đã tiếp nhận sẵn lô thuốc #${r.batchId}`}</span>
                        {(r.receivedQuantity || r.expiryDate) && (
                          <span className="text-[11px]">
                            {[
                              r.receivedQuantity && `${r.receivedQuantity} ${r.receivedUnit || ''}`.trim(),
                              r.expiryDate && `Hạn ${r.expiryDate}`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </div>
                    )}

                    {needsPrescription(r) && (
                      <Field data-invalid={!!rowErr.newPrescription || undefined} className="gap-2">
                        {r.newPrescription && (
                          <div className="flex flex-col gap-0.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
                            <span className="font-semibold">
                              {`Đơn mới: ${r.newPrescriptionLabel ?? r.newPrescription.customMedicationName ?? medications.find((m) => m.id === r.newPrescription.medicationId)?.name ?? `thuốc mã ${r.newPrescription.medicationId}`}, liều ${r.newPrescription.dosage}, ${r.newPrescription.route}`}
                            </span>
                            <span className="text-[11px] text-emerald-800 dark:text-emerald-300">
                              {[
                                r.newPrescription.prescriptionType === 'PRN'
                                  ? 'Khi cần (PRN)'
                                  : r.newPrescription.frequency?.timedSlots?.join(', ') ||
                                  (r.newPrescription.frequency?.everyNHours ? `Mỗi ${r.newPrescription.frequency.everyNHours} giờ` : ''),
                                r.newPrescription.startedAt && r.newPrescription.endedAt
                                  ? `${String(r.newPrescription.startedAt).slice(0, 10)} → ${String(r.newPrescription.endedAt).slice(0, 10)}`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </div>
                        )}
                        <div>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-9 rounded-xl bg-background text-xs font-bold"
                            aria-label={`Lập đơn mới cho dòng ${n}`}
                            onClick={() => onCollect?.(idx)}
                          >
                            {isDoctor && !r.batchId ? 'Lập đơn mới & lô thuốc' : 'Lập đơn mới'}
                          </Button>
                        </div>
                        {rowErr.newPrescription && <FieldError>{rowErr.newPrescription}</FieldError>}
                        {isDoctor && !r.batchId && (
                          <div className="mt-1 flex flex-col gap-2 rounded-lg border border-dashed border-sky-300 bg-white/80 p-2.5 dark:border-sky-800 dark:bg-slate-900/60">
                            <span className="text-[11px] font-semibold text-sky-900 dark:text-sky-200">
                              Lô thuốc gia đình mang đến kèm đơn (tự có ở Tiếp nhận thuốc khi Bác sĩ xác nhận):
                            </span>
                            <fieldset className="flex flex-col gap-1">
                              <legend className="text-[11px] text-muted-foreground">
                                Kiểm tra khi tiếp nhận (Đạt = chọn). Có mục Không đạt thì lô chỉ được giữ hộ.
                              </legend>
                              <div className="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2">
                                {[...CHECKS, ...EXTRA_CHECKS].map(([field, label]) => (
                                  <label key={field} className="flex cursor-pointer items-center gap-2 text-xs">
                                    <input
                                      type="checkbox"
                                      aria-label={`${label} đạt dòng ${n}`}
                                      checked={(r.intake ?? INTAKE_ALL_PASS)[field]}
                                      onChange={(e) =>
                                        onPatchRow(idx, {
                                          intake: { ...(r.intake ?? INTAKE_ALL_PASS), [field]: e.target.checked },
                                        })
                                      }
                                    />
                                    {label} đạt
                                  </label>
                                ))}
                              </div>
                            </fieldset>
                            <div className="grid grid-cols-3 gap-2">
                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-muted-foreground">Số lượng nhận</span>
                                <Input
                                  aria-label={`Số lượng nhận dòng ${n}`}
                                  inputMode="decimal"
                                  placeholder="VD: 30"
                                  value={r.receivedQuantity ?? ''}
                                  onChange={(e) => onPatchRow(idx, { receivedQuantity: e.target.value })}
                                  className="h-8 text-xs"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-muted-foreground">Đơn vị</span>
                                <Input
                                  aria-label={`Đơn vị nhận dòng ${n}`}
                                  placeholder="viên"
                                  value={r.receivedUnit ?? ''}
                                  onChange={(e) => onPatchRow(idx, { receivedUnit: e.target.value })}
                                  className="h-8 text-xs"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-muted-foreground">Hạn dùng</span>
                                <Input
                                  aria-label={`Hạn dùng lô dòng ${n}`}
                                  type="date"
                                  value={r.expiryDate ?? ''}
                                  onChange={(e) => onPatchRow(idx, { expiryDate: e.target.value })}
                                  className="h-8 text-xs"
                                />
                              </div>
                            </div>
                            {rowErr.receivedQuantity && <FieldError>{rowErr.receivedQuantity}</FieldError>}
                          </div>
                        )}
                      </Field>
                    )}
                  </div>
                )}
              </FieldSet>
            )
          })}
        </div>
      )}

      <ReconciliationSummaryTable rows={rows} isDoctor={isDoctor} />
    </div>
  )
}

const editable = (items, prescriptions = [], medications = []) =>
  items.map((i) => hydrateNurseRow(i, prescriptions, medications))

function TicketDetail({ id, sources, residentId, residentName, isDoctor, onChanged, onDraftSaved, onCloseDetail }) {
  const staff = useStaffName()
  const [state, setState] = useState({ loading: true })
  const [items, setItems] = useState([])
  const [nurseNote, setNurseNote] = useState('')
  const [doctorConclusion, setDoctorConclusion] = useState('')
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState([])
  const [problem, setProblem] = useState(null)
  const [stale, setStale] = useState(null)
  const [issues, setIssues] = useState([])
  const [issueReasons, setIssueReasons] = useState({})
  const [saving, setSaving] = useState(false)
  const [action, setAction] = useState(null)
  const [collecting, setCollecting] = useState(null)
  const keyFor = useRef(idempotencyKeys()).current
  const alertRef = useRef(null)
  useEffect(() => {
    if (problem) alertRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [problem])

  const fetchTicket = useCallback(async () => {
    const { data, etag } = await getReconciliation(id)
    return { ticket: data, etag }
  }, [id])

  useEffect(() => {
    let cancelled = false
    fetchTicket().then(
      (loaded) => {
        if (cancelled) return
        setState(loaded)
        const existingItems = editable(loaded.ticket.items ?? [], sources?.prescriptions, sources?.medications)
        const auto =
          loaded.ticket.status === 'OPEN' && existingItems.length === 0 && (sources?.prescriptions ?? []).length > 0
            ? buildAutoRows(sources.prescriptions, sources.medications)
            : existingItems
        setItems(auto)
        if (loaded.ticket.status === 'OPEN' && existingItems.length === 0 && auto.length > 0) {
          setDirty(true)
        }
        setNurseNote(loaded.ticket.nurseNote ?? '')
        setDoctorConclusion(loaded.ticket.doctorConclusion ?? '')
      },
      (error) => !cancelled && setState({ failure: problemOf(error) }),
    )
    return () => {
      cancelled = true
    }
  }, [fetchTicket, sources?.prescriptions, sources?.medications])

  if (state.loading) return <Skeleton className="h-40 w-full" />
  if (state.failure) return <ProblemAlert problem={state.failure} />

  const { ticket, etag } = state
  const allowed = (command) => (ticket.allowedCommands ?? []).includes(command)
  const canDoctorEditPending = isDoctor && (ticket.status === 'PENDING_CONFIRMATION' || ticket.status === 'DRAFT')
  const canEdit = allowed('CAP_NHAT_DONG') || canDoctorEditPending
  const doctorMode = isDoctor
  const hasNurseSubmission = Boolean(ticket.submittedBy) && (ticket.status === 'CONFIRMED' || allowed('TRA_LAI'))
  const prescriptions = sources?.prescriptions ?? []
  const prescriptionOf = (pid) => prescriptions.find((p) => p.id === Number(pid))
  const decidedCount = items.filter((i) => Boolean(i.decision)).length
  const allDecided = items.length === 0 || decidedCount === items.length

  function update(index, patch) {
    setItems((list) => list.map((item, i) => (i === index ? { ...item, ...patch } : item)))
    setDirty(true)
  }

  function addLine() {
    setItems((list) => [
      ...list,
      {
        source: 'DISCHARGE_PRESCRIPTION',
        prescriptionId: '',
        medicationDescription: '',
        compareSource: 'Đơn ra viện',
        compareName: '',
        compareConcentration: '',
        compareDosage: '',
        compareRoute: '',
        compareFrequency: '',
        compareSchedule: '',
        nurseFinding: 'NEW_MEDICATION',
        comparisonSummary: '',
        lineNote: '',
        lastHospitalDoseAt: '',
        decision: isDoctor ? 'ADD_NEW' : '',
        reason: '',
      },
    ])
    setDirty(true)
  }

  function removeLine(index) {
    setItems((list) => list.filter((_, i) => i !== index))
    setErrors((list) => list.filter((_, i) => i !== index))
    setDirty(true)
  }

  async function run(command, message, key) {
    setSaving(true)
    setProblem(null)
    try {
      await command(key)
      await onChanged(message)
    } catch (error) {
      setProblem(problemOf(error))
      setSaving(false)
    }
  }

  async function save() {
    const found = itemErrors(items, { requireDecision: doctorMode })
    setErrors(found)
    if (found.some((e) => Object.keys(e).length > 0)) return
    const body = itemsBody(items, { withIntake: isDoctor })
    setSaving(true)
    setProblem(null)
    setStale(null)
    setIssues([])
    setIssueReasons({})
    try {
      const { etag: next } = await saveItems(id, etag, body, keyFor({ etag, body }))
      // Lỗi lưu ghi chú, kết luận phải hiện ra (trước đây bị nuốt, kết luận mất mà không báo; audit BF-07 2026-12-04)
      if (nurseNote.trim() || doctorConclusion.trim()) {
        await updateReconciliationNotes(id, {
          ...(nurseNote.trim() && { nurseNote: nurseNote.trim() }),
          ...(doctorConclusion.trim() && { doctorConclusion: doctorConclusion.trim() }),
        })
      }
      if (doctorMode && allowed('LUU_NHAP')) {
        await saveReconciliationDraft(id, keyFor({ draft: id, next })).catch(() => null)
      }
      const reloaded = await fetchTicket()
      setState({ ticket: reloaded.ticket, etag: reloaded.etag ?? next })
      setItems(editable(reloaded.ticket.items ?? [], sources?.prescriptions, sources?.medications))
      setDirty(false)
      if (doctorMode && onDraftSaved) {
        await onDraftSaved(`Đã lưu nháp ${body.length} dòng của phiếu đối chiếu.`)
      } else {
        await onChanged(`Đã lưu nháp ${body.length} dòng của phiếu đối chiếu.`)
      }
    } catch (error) {
      if (error?.problem?.errorCode === 'ISSUES_REQUIRE_CONFIRMATION') setIssues(error.problem.issues ?? [])
      setProblem(problemOf(error))
      if (error?.status === 412) {
        // Giữ các dòng đang gõ (DESIGN.md 9.2 điều 4); lấy ETag mới và hiện dòng đã lưu trên máy chủ
        const reloaded = await fetchTicket().catch(() => null)
        if (reloaded) {
          setState(reloaded)
          setStale(reloaded.ticket.items ?? [])
        }
      }
    }
    setSaving(false)
  }

  async function submitForConfirmation() {
    const found = itemErrors(items, { requireDecision: doctorMode })
    setErrors(found)
    if (found.some((e) => Object.keys(e).length > 0)) return
    if (dirty && !doctorMode) {
      setSaving(true)
      setProblem(null)
      try {
        const body = itemsBody(items, { withIntake: isDoctor })
        await saveItems(id, etag, body, keyFor({ etag, body }))
        if (nurseNote.trim()) await updateReconciliationNotes(id, { nurseNote: nurseNote.trim() })
        setDirty(false)
      } catch (error) {
        setProblem(problemOf(error))
        setSaving(false)
        return
      }
    }
    await run((key) => submitReconciliation(id, key), 'Đã gửi phiếu đối chiếu chờ xác nhận.', keyFor({ submit: id }))
  }

  // Bác sĩ xác nhận là áp dụng luôn (BF-07 bước 8, Q-461): lưu dòng, chuyển Bản nháp nếu phiếu còn Mở, rồi xác nhận;
  // không qua bước gửi duyệt, không quy tắc hai người
  async function confirmAndApply() {
    const found = itemErrors(items, { requireDecision: true })
    setErrors(found)
    if (found.some((e) => Object.keys(e).length > 0)) return
    setSaving(true)
    setProblem(null)
    setStale(null)
    setIssues([])
    setIssueReasons({})
    try {
      if (dirty) {
        const body = itemsBody(items, { withIntake: isDoctor })
        await saveItems(id, etag, body, keyFor({ etag, body }))
        setDirty(false)
      }
      if (doctorConclusion.trim()) {
        await updateReconciliationNotes(id, { doctorConclusion: doctorConclusion.trim() })
      }
      if (ticket.status === 'OPEN') await saveReconciliationDraft(id, keyFor({ draft: id }))
      await confirmReconciliation(id, keyFor({ confirm: id }))
    } catch (error) {
      if (error?.problem?.errorCode === 'ISSUES_REQUIRE_CONFIRMATION') setIssues(error.problem.issues ?? [])
      setProblem(problemOf(error))
      setSaving(false)
      return
    }
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
    await onChanged('Đã xác nhận phiếu đối chiếu thuốc; đơn thuốc và lô thuốc đang dùng đã được áp dụng ngay.')
  }

  async function confirmIssuesAndApply() {
    const missingReason = issues.some((i) => !issueReasons[i.issueCode]?.trim())
    if (missingReason) {
      setProblem((p) => ({
        ...(p ?? { status: 409, title: 'Cần nhập đủ lý do xác nhận' }),
        detail: 'Vui lòng nhập hoặc chọn lý do xác nhận cho tất cả cảnh báo bên dưới.',
      }))
      return
    }
    const nextItems = items.map((item, idx) => {
      if (!needsPrescription(item) || !item.newPrescription) return item
      const lineNo = item.itemOrder ?? idx + 1
      const matchingIssues = issues.filter((iss) => !iss.lineNumber || iss.lineNumber === lineNo)
      if (matchingIssues.length === 0) return item
      const existing = item.newPrescription.issueConfirmations ?? []
      const merged = new Map(existing.map((c) => [c.issueCode, c.reason]))
      for (const iss of matchingIssues) {
        merged.set(iss.issueCode, issueReasons[iss.issueCode].trim())
      }
      return {
        ...item,
        newPrescription: {
          ...item.newPrescription,
          issueConfirmations: [...merged.entries()].map(([issueCode, reason]) => ({ issueCode, reason })),
        },
      }
    })
    setItems(nextItems)
    setSaving(true)
    setProblem(null)
    try {
      const body = itemsBody(nextItems, { withIntake: isDoctor })
      const { etag: nextEtag } = await saveItems(id, etag, body, keyFor({ etag, body, confirmIssues: true }))
      setState((prev) => (prev?.ticket ? { ...prev, etag: nextEtag ?? prev.etag } : prev))
      setDirty(false)
      if (doctorConclusion.trim()) {
        await updateReconciliationNotes(id, { doctorConclusion: doctorConclusion.trim() })
      }
      if (ticket.status === 'OPEN') await saveReconciliationDraft(id, keyFor({ draft: id }))
      await confirmReconciliation(id, keyFor({ confirm: id, issueConfirmations: Date.now() }))
      setIssues([])
      setIssueReasons({})
      window.scrollTo?.({ top: 0, behavior: 'smooth' })
      await onChanged('Đã xác nhận lý do và áp dụng phiếu đối chiếu thuốc thành công.')
    } catch (error) {
      if (error?.problem?.errorCode === 'ISSUES_REQUIRE_CONFIRMATION') {
        setIssues(error.problem.issues ?? [])
      }
      setProblem(problemOf(error))
      setSaving(false)
    }
  }

  const lineText = (item) =>
    item.source === 'CURRENT_PRESCRIPTION'
      ? (prescriptionOf(item.prescriptionId)?.drug ?? item.medicationDescription ?? `đơn mã ${item.prescriptionId}`)
      : item.medicationDescription

  const statusTone =
    ticket.status === 'CONFIRMED'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
      : ticket.status === 'PENDING_CONFIRMATION'
        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
        : ticket.status === 'CANCELLED'
          ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'

  return (
    <section aria-labelledby={`reconciliation-${id}`} className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-card p-5 shadow-xs dark:border-slate-800">
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/80 pb-2.5 dark:border-slate-800">
          <div className="flex flex-col gap-0.5">
            {!canEdit && (
              <span className="text-[11px] font-bold tracking-wider text-primary uppercase">
                PHIẾU ĐỐI CHIẾU THUỐC
              </span>
            )}
            <h3 id={`reconciliation-${id}`} className="type-card-title text-slate-900 dark:text-slate-100">
              {`Phiếu đối chiếu #${ticket.id} · ${REASONS[ticket.reason] ?? ticket.reason}`}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone}`}>
              {STATUS[ticket.status] ?? ticket.status}
            </span>
            {onCloseDetail && (
              <Button type="button" variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs" onClick={onCloseDetail}>
                Thu gọn
              </Button>
            )}
          </div>
        </div>
        {(ticket.facilityName || ticket.prescriberName || ticket.prescribedAt || ticket.comparisonSource || ticket.attachmentName) && (
          <div className="grid gap-x-6 gap-y-1.5 text-xs text-slate-600 sm:grid-cols-2 dark:text-slate-300">
            {ticket.facilityName && <span>Cơ sở kê: <strong className="text-slate-900 dark:text-slate-100">{ticket.facilityName}</strong></span>}
            {ticket.prescriberName && <span>Bác sĩ kê: <strong className="text-slate-900 dark:text-slate-100">{ticket.prescriberName}</strong></span>}
            {ticket.prescribedAt && <span>Ngày kê đơn: <strong className="text-slate-900 dark:text-slate-100">{ticket.prescribedAt}</strong></span>}
            {ticket.comparisonSource && <span>Nguồn đối chiếu: <strong className="text-slate-900 dark:text-slate-100">{ticket.comparisonSource}</strong></span>}
            {ticket.attachmentName && <span>Tài liệu đính kèm: <strong className="text-slate-900 dark:text-slate-100">{ticket.attachmentName}</strong></span>}
          </div>
        )}
        {ticket.returnReason && (
          <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
            Phiếu bị trả lại: {ticket.returnReason}
          </p>
        )}
        {ticket.cancelReason && (
          <p className="rounded-md bg-rose-50 px-2.5 py-1.5 text-xs text-rose-900">
            Phiếu đã hủy: {ticket.cancelReason}
          </p>
        )}
        {ticket.reasonDetail && (
          <p className="text-xs text-slate-700 dark:text-slate-300">
            <span className="text-muted-foreground">Chi tiết lý do: </span>
            {ticket.reasonDetail}
          </p>
        )}
        {!canEdit && ticket.nurseNote && (
          <p className="text-xs text-slate-700 dark:text-slate-300">
            <span className="text-muted-foreground">Ghi chú điều dưỡng: </span>
            {ticket.nurseNote}
          </p>
        )}
        {ticket.deadlineAt && WORKING.includes(ticket.status) && (
          <span className={ticket.overdue ? 'type-label text-destructive' : 'type-body-sm'}>
            {`${ticket.overdue ? 'Quá hạn đối chiếu' : 'Hạn đối chiếu'} ${formatDateTime(ticket.deadlineAt)}`}
          </span>
        )}
        <span className="type-caption text-muted-foreground">
          {[
            staff(ticket.createdBy) && `Lập bởi ${staff(ticket.createdBy)}`,
            staff(ticket.submittedBy) && `gửi bởi ${staff(ticket.submittedBy)}`,
            staff(ticket.confirmedBy) && `xác nhận bởi ${staff(ticket.confirmedBy)}`,
          ]
            .filter(Boolean)
            .join(', ')}
        </span>
      </div>

      <div ref={alertRef}>
      <ProblemAlert problem={problem}>
        {issues.length > 0 && (
          <div className="mt-2 flex flex-col gap-2.5">
            {issues.map((issue, i) => (
              <div key={`${issue.issueCode}-${i}`} className="flex flex-col gap-1.5 rounded-lg border border-amber-300/80 bg-white/90 p-2.5 text-xs dark:border-amber-800 dark:bg-slate-900">
                <span className="font-semibold text-amber-950 dark:text-amber-100">
                  {`${issue.lineNumber ? `Dòng ${issue.lineNumber}: ` : ''}${issueText(issue)}`}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {['Bác sĩ đã đánh giá tổng liều an toàn', 'Dùng phối hợp theo phác đồ'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setIssueReasons((r) => ({ ...r, [issue.issueCode]: preset }))}
                      className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-900 hover:bg-sky-100"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <Input
                  aria-label={`Lý do xác nhận ${issue.issueCode}`}
                  placeholder="Nhập lý do xác nhận của bác sĩ..."
                  value={issueReasons[issue.issueCode] ?? ''}
                  onChange={(e) => setIssueReasons((r) => ({ ...r, [issue.issueCode]: e.target.value }))}
                  className="h-8 text-xs"
                />
              </div>
            ))}
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={confirmIssuesAndApply}
                className="h-8.5 rounded-lg bg-[#24496f] px-3 text-xs font-bold text-white hover:bg-[#193552]"
              >
                Xác nhận lý do &amp; Áp dụng lại
              </Button>
            </div>
          </div>
        )}
        {stale && (
          <div className="flex flex-col gap-1">
            <p>Các dòng đang lưu trên máy chủ:</p>
            <ul className="ml-4 list-disc">
              {stale.length === 0 && <li>Chưa có dòng</li>}
              {stale.map((item, i) => (
                <li key={item.id ?? i}>{`${lineText(item)}, ${DECISIONS[item.decision] ?? 'chưa có quyết định'}`}</li>
              ))}
            </ul>
            <p>Các dòng bạn đang gõ vẫn giữ nguyên; bấm Lưu các dòng để ghi đè.</p>
          </div>
        )}
      </ProblemAlert>
      </div>

      {canEdit ? (
        <div className="flex flex-col gap-3">
          <NurseReconciliationLines
            rows={items}
            medications={sources?.medications ?? []}
            onPatchRow={update}
            onAddRow={addLine}
            onRemoveRow={removeLine}
            isHospitalReturn={ticket.reason === 'HOSPITAL_RETURN'}
            isDoctor={doctorMode}
            hasNurseSubmission={hasNurseSubmission}
            errors={errors}
            onCollect={setCollecting}
          />
          {!doctorMode ? (
            <Field>
              <FieldLabel htmlFor={`nurse-note-${id}`} className="text-xs font-semibold">Ghi chú của điều dưỡng</FieldLabel>
              <Textarea
                id={`nurse-note-${id}`}
                rows={2}
                value={nurseNote}
                onChange={(e) => setNurseNote(e.target.value)}
                placeholder="Ghi nhận các khác biệt hoặc thuốc chưa rõ chỉ định..."
                className="rounded-xl text-xs"
              />
            </Field>
          ) : (
            <>
              {ticket.nurseNote && (
                <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs">
                  <strong>Ghi chú của điều dưỡng:</strong> {ticket.nurseNote}
                </p>
              )}
              <Field>
                <FieldLabel htmlFor={`doctor-conclusion-${id}`} className="text-xs font-semibold">Kết luận của bác sĩ</FieldLabel>
                <Textarea
                  id={`doctor-conclusion-${id}`}
                  rows={2}
                  value={doctorConclusion}
                  onChange={(e) => setDoctorConclusion(e.target.value)}
                  placeholder="Nhập kết luận chuyên môn..."
                  className="rounded-xl text-xs"
                />
              </Field>
            </>
          )}
          {doctorMode && (
            <div className="flex flex-col gap-1 text-xs text-muted-foreground">
              <p>
                Xác nhận là áp dụng ngay quyết định từng dòng vào đơn thuốc, không cần gửi ai duyệt; phiếu đã xác nhận chỉ
                sửa được bằng đính chính.
              </p>
              {ticket.reason === 'ADMISSION' && (
                <p>
                  So phiếu với thuốc đang dùng khi tiếp nhận ở trên: mỗi thuốc đang dùng khi tiếp nhận đã có một dòng. Hệ
                  thống không tự kiểm phần này.
                </p>
              )}
            </div>
          )}
          {errors.some((e) => Object.keys(e).length > 0) && (
            <p className="text-xs font-semibold text-destructive">
              Chưa thể xác nhận: vui lòng kiểm tra các dòng thuốc còn thiếu thông tin ở trên.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {doctorMode && (
              <Button variant="outline" className="h-9.5 rounded-xl border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-800 shadow-xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200" onClick={save} disabled={saving}>
                Lưu nháp
              </Button>
            )}
            {!doctorMode && allowed('GUI_XAC_NHAN') && (
              <Button className="h-9.5 rounded-xl bg-[#24496f] hover:bg-[#193552] text-white px-4 text-xs font-bold shadow-xs transition-all hover:shadow-md hover:-translate-y-0.5" onClick={submitForConfirmation} disabled={saving}>
                Gửi bác sĩ đối chiếu
              </Button>
            )}
            {doctorMode && (allowed('GUI_XAC_NHAN') || allowed('XAC_NHAN')) && (
              <Button className="h-9.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 text-xs font-bold shadow-xs transition-all hover:shadow-md hover:-translate-y-0.5" onClick={confirmAndApply} disabled={saving}>
                Xác nhận và áp dụng
              </Button>
            )}
            {allowed('HUY') && !allowed('TRA_LAI') && !allowed('XAC_NHAN') && !action && (
              <Button
                variant="outline"
                className="h-9.5 rounded-xl border-rose-300 bg-rose-50/50 text-rose-700 px-4 text-xs font-bold shadow-xs hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
                onClick={() => setAction('cancel')}
              >
                Hủy phiếu
              </Button>
            )}
          </div>
          {doctorMode && !allDecided && (
            <p className="text-xs text-amber-700">
              Còn {items.length - decidedCount} thuốc chưa có quyết định cuối cùng.
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ItemList items={ticket.items ?? []} lineText={lineText} />
          {ticket.doctorConclusion && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/40">
              <span className="font-bold text-slate-900 dark:text-slate-100">Kết luận chuyên môn của Bác sĩ: </span>
              <span className="text-slate-700 dark:text-slate-300">{ticket.doctorConclusion}</span>
            </div>
          )}
          <div className="grid gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 text-xs sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900/30">
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">Người lập phiếu</span>
              <strong className="text-slate-900 dark:text-slate-100">{staff(ticket.createdBy) ?? '—'}</strong>
              {ticket.createdAt && <span className="text-[11px] text-muted-foreground">{formatDateTime(ticket.createdAt)}</span>}
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">Người gửi đối chiếu</span>
              <strong className="text-slate-900 dark:text-slate-100">{staff(ticket.submittedBy) ?? '—'}</strong>
              {ticket.submittedAt && <span className="text-[11px] text-muted-foreground">{formatDateTime(ticket.submittedAt)}</span>}
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">Bác sĩ xác nhận</span>
              <strong className="text-slate-900 dark:text-slate-100">{staff(ticket.confirmedBy) ?? '—'}</strong>
              {ticket.confirmedAt && <span className="text-[11px] text-muted-foreground">{formatDateTime(ticket.confirmedAt)}</span>}
            </div>
          </div>
        </div>
      )}

      {((allowed('TRA_LAI') && hasNurseSubmission) || (isDoctor && allowed('XAC_NHAN')) || (!canEdit && allowed('HUY'))) && !action && (
        <div className="flex flex-wrap gap-2.5 pt-1">
          {allowed('TRA_LAI') && hasNurseSubmission && (
            <Button variant="outline" className="h-10 rounded-xl border-amber-300 bg-amber-50/50 text-amber-900 px-4 text-xs font-bold shadow-xs hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200" onClick={() => setAction('return')}>
              Trả lại phiếu
            </Button>
          )}
          {allowed('HUY') && (
            <Button variant="outline" className="h-10 rounded-xl border-rose-300 bg-rose-50/50 text-rose-700 px-4 text-xs font-bold shadow-xs hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200" onClick={() => setAction('cancel')}>
              Hủy phiếu
            </Button>
          )}
        </div>
      )}
      {action === 'return' && (
        <ReasonForm
          id={`return-${id}`}
          label="Lý do trả lại"
          missing="Nhập lý do trả lại"
          submitLabel="Xác nhận trả lại"
          saving={saving}
          onCancel={() => setAction(null)}
          onSubmit={(reason) =>
            run(
              (key) => returnReconciliation(id, reason, key),
              'Đã trả lại phiếu đối chiếu.',
              keyFor({ return: id, reason }),
            )
          }
        />
      )}
      {action === 'cancel' && (
        <ReasonForm
          id={`cancel-${id}`}
          label="Lý do hủy phiếu"
          missing="Nhập lý do hủy phiếu"
          submitLabel="Xác nhận hủy phiếu"
          saving={saving}
          onCancel={() => setAction(null)}
          onSubmit={(reason) =>
            run(
              (key) => cancelReconciliation(id, reason, key),
              'Đã hủy phiếu đối chiếu.',
              keyFor({ cancel: id, reason }),
            )
          }
        />
      )}

      {allowed('DE_NGHI_DINH_CHINH') &&
        (action === 'correct' ? (
          <CorrectionForm
            id={id}
            saving={saving}
            onCancel={() => setAction(null)}
            onSubmit={(body) =>
              run(
                (key) => proposeCorrection(id, body, key),
                'Đã gửi đề nghị đính chính phiếu, chờ một Bác sĩ hoặc Điều dưỡng khác xác nhận.',
                keyFor(body),
              )
            }
          />
        ) : (
          <div>
            <Button variant="outline" className="h-11" onClick={() => setAction('correct')}>
              Đề nghị đính chính
            </Button>
          </div>
        ))}

      {(ticket.corrections ?? []).length > 0 && (
        <CorrectionList
          corrections={ticket.corrections}
          staff={staff}
          saving={saving}
          onConfirm={(c) =>
            run(
              (key) => confirmCorrection(c.id, key),
              `Đã xác nhận đề nghị đính chính #${c.id}.`,
              keyFor({ confirmCorrection: c.id }),
            )
          }
          onReturn={(c, reason) =>
            run(
              (key) => returnCorrection(c.id, reason, key),
              `Đã trả lại đề nghị đính chính #${c.id}.`,
              keyFor({ returnCorrection: c.id, reason }),
            )
          }
        />
      )}

      {collecting !== null && sources && (
        <PrescriptionSheet
          open
          onOpenChange={(open) => !open && setCollecting(null)}
          residentId={residentId}
          resident={sources.resident ?? { name: residentName, allergies: [] }}
          medications={sources.medications}
          isDoctor={isDoctor}
          prefill={(() => {
            const cur = items[collecting] ?? {}
            const prev = cur.newPrescription
            const dosageMatch = String(cur.compareDosage ?? '')
              .trim()
              .match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/)
            const parsedDosage = prev?.dosage != null
              ? String(prev.dosage)
              : dosageMatch?.[1]?.replace(',', '.') || ''
            const parsedUnit =
              prev?.customUsageUnit ||
              dosageMatch?.[2]?.trim() ||
              cur.receivedUnit ||
              'viên'
            const rawSlots = Array.isArray(prev?.frequency?.timedSlots)
              ? prev.frequency.timedSlots.join(', ')
              : (String(cur.compareTimeSlots ?? '').match(/\b\d{1,2}:\d{2}\b/g) ?? [])
                  .map((s) => (s.length === 4 ? `0${s}` : s))
                  .join(', ')
            return {
              prescriberType: 'EXTERNAL',
              facilityName: prev?.prescriber?.facilityName ?? ticket.facilityName ?? '',
              prescriberName: prev?.prescriber?.prescriberName ?? ticket.prescriberName ?? '',
              prescribedAt: prev?.prescriber?.prescribedAt ?? ticket.prescribedAt ?? '',
              concentration: prev?.customConcentration || cur.compareConcentration || '',
              usageUnit: parsedUnit,
              dosage: parsedDosage,
              route: prev?.route || cur.compareRoute || '',
              timedSlots: rawSlots,
              prescriptionType: prev?.prescriptionType,
              medicationName:
                prev?.customMedicationName ||
                cur.compareName ||
                cur.currentName ||
                lineText(cur) ||
                '',
            }
          })()}
          onCollect={(body, medication) => {
            const currentItem = items[collecting]
            const resolvedName = medication?.name || body.customMedicationName || currentItem?.compareName
            update(collecting, {
              newPrescription: body,
              newPrescriptionLabel: [resolvedName, body.customConcentration || medication?.concentration]
                .filter(Boolean)
                .join(' '),
              ...(resolvedName && currentItem?.source !== 'CURRENT_PRESCRIPTION' && {
                compareName: resolvedName,
                medicationDescription: resolvedName,
              }),
              ...(!currentItem?.receivedUnit && (medication?.usageUnit || body.customUsageUnit) && {
                receivedUnit: medication?.usageUnit || body.customUsageUnit,
              }),
            })
          }}
        />
      )}
    </section>
  )
}

const DECISION_BADGE = {
  CONTINUE: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  DISCONTINUE: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  CHANGE_DOSAGE: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  ADD_NEW: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
}

function ItemList({ items, lineText }) {
  if (items.length === 0) return <p className="type-body-sm text-muted-foreground">Phiếu chưa có dòng.</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/90 dark:border-slate-800">
      <table aria-label="Các dòng của phiếu" className="w-full border-collapse text-left text-xs">
        <thead className="border-b bg-slate-50/90 text-[11px] font-bold text-slate-600 uppercase dark:bg-slate-800/60 dark:text-slate-300">
          <tr>
            <th className="px-3 py-2.5 w-10 text-center">STT</th>
            <th className="px-3 py-2.5">Thuốc & Nguồn</th>
            <th className="px-3 py-2.5">Ghi nhận Điều dưỡng</th>
            <th className="px-3 py-2.5">Quyết định của Bác sĩ</th>
            <th className="px-3 py-2.5">Lý do & Ghi chú</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((item, index) => (
            <tr key={item.id ?? index} className="align-top hover:bg-slate-50/50 dark:hover:bg-slate-900/30">
              <td className="px-3 py-2.5 text-center font-semibold text-slate-500 tabular-nums">{index + 1}</td>
              <td className="px-3 py-2.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100">{lineText(item)}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{SOURCES[item.source] ?? item.source}</div>
              </td>
              <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                <div>{item.nurseFinding ? (NURSE_FINDINGS[item.nurseFinding] ?? item.nurseFinding) : '—'}</div>
                {item.comparisonSummary && (
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{item.comparisonSummary}</div>
                )}
                {item.lastHospitalDoseAt && (
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{`Liều cuối BV: ${formatDateTime(item.lastHospitalDoseAt)}`}</div>
                )}
              </td>
              <td className="px-3 py-2.5">
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    DECISION_BADGE[item.decision] ?? 'border-slate-200 bg-slate-100 text-slate-700'
                  }`}
                >
                  {DECISIONS[item.decision] ?? 'Chưa có quyết định'}
                </span>
                {item.createdPrescriptionId && (
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {`Đã tạo đơn mã ${item.createdPrescriptionId}${item.createdBatchId ? ` · Lô #${item.createdBatchId} (Đang dùng)` : ''}`}
                  </div>
                )}
                {!item.createdPrescriptionId && item.batchId && (
                  <div className="mt-1 text-[11px] text-sky-700">{`Kèm lô #${item.batchId}`}</div>
                )}
              </td>
              <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                <div>{item.reason || '—'}</div>
                {item.medicationRemovedFromProfile && (
                  <div className="mt-0.5 text-[11px] text-warning-foreground">Thuốc này đã bỏ khỏi hồ sơ sức khỏe ban đầu.</div>
                )}
                {item.discontinuedOutsideTicket && (
                  <div className="mt-0.5 text-[11px] text-muted-foreground">Đơn đã ngừng ngoài phiếu.</div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const CORRECTION_STATUS = {
  PENDING_CONFIRMATION: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  REJECTED: 'Đã trả lại',
}

const contentText = (content) =>
  content?.description ?? (content && Object.keys(content).length > 0 ? JSON.stringify(content) : 'Không ghi nội dung')

// Đề nghị đính chính của phiếu (FR-039; 006 T077): người xác nhận là Bác sĩ hoặc Điều dưỡng khác người lập; nút theo
// allowedCommands của từng đề nghị, backend kiểm quy tắc hai người
function CorrectionList({ corrections, staff, saving, onConfirm, onReturn }) {
  const [returning, setReturning] = useState(null)
  return (
    <section aria-labelledby="reconciliation-corrections" className="flex flex-col gap-2 border-t pt-3">
      <h4 id="reconciliation-corrections" className="type-label">
        Đề nghị đính chính
      </h4>
      <ul aria-label="Đề nghị đính chính" className="flex flex-col gap-3">
        {corrections.map((c) => {
          const commands = c.allowedCommands ?? []
          return (
            <li key={c.id} className="flex flex-col gap-1 rounded-lg border p-3">
              <span className="type-body-sm">{`Đề nghị #${c.id}`}</span>
              <span className={c.status === 'CONFIRMED' ? 'type-label text-success-foreground' : 'type-label'}>
                {CORRECTION_STATUS[c.status] ?? c.status}
              </span>
              <span className="type-caption text-muted-foreground">Nội dung đúng</span>
              <span className="type-body-sm whitespace-pre-line">{contentText(c.correctedContent)}</span>
              <span className="type-body-sm">{`Lý do: ${c.reason}`}</span>
              <span className="type-caption text-muted-foreground">
                {[
                  c.createdBy && `Lập bởi ${staff(c.createdBy)}`,
                  c.createdAt && formatDateTime(c.createdAt),
                  c.confirmedBy && `xử lý bởi ${staff(c.confirmedBy)}`,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
              {c.returnReason && <span className="type-body-sm">{`Lý do trả lại: ${c.returnReason}`}</span>}
              {returning === c.id ? (
                <ReasonForm
                  id={`correction-return-${c.id}`}
                  label="Lý do trả lại đề nghị"
                  missing="Nhập lý do trả lại đề nghị"
                  submitLabel="Xác nhận trả lại đề nghị"
                  saving={saving}
                  onCancel={() => setReturning(null)}
                  onSubmit={(reason) => onReturn(c, reason)}
                />
              ) : (
                (commands.includes('CONFIRM') || commands.includes('RETURN')) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {commands.includes('CONFIRM') && (
                      <Button
                        className="h-11"
                        disabled={saving}
                        aria-label={`Xác nhận đính chính #${c.id}`}
                        onClick={() => onConfirm(c)}
                      >
                        Xác nhận đính chính
                      </Button>
                    )}
                    {commands.includes('RETURN') && (
                      <Button
                        variant="outline"
                        className="h-11"
                        aria-label={`Trả lại đề nghị #${c.id}`}
                        onClick={() => setReturning(c.id)}
                      >
                        Trả lại
                      </Button>
                    )}
                  </div>
                )
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ReasonForm({ id, label, missing, submitLabel, saving, onCancel, onSubmit }) {
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const empty = !reason.trim()
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
        if (!empty) onSubmit(reason.trim())
      }}
    >
      <Field data-invalid={(submitted && empty) || undefined}>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Textarea
          id={id}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-invalid={(submitted && empty) || undefined}
        />
        {submitted && empty && <FieldError>{missing}</FieldError>}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11" disabled={saving}>
          {submitLabel}
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </form>
  )
}

// Đề nghị đính chính (FR-039): chỉ sửa nội dung ghi trên phiếu, không đổi đơn thuốc; có hiệu lực khi người khác xác nhận
function CorrectionForm({ id, saving, onCancel, onSubmit }) {
  const [content, setContent] = useState('')
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const noContent = !content.trim()
  const noReason = !reason.trim()
  return (
    <form
      noValidate
      className="flex flex-col gap-3 border-t pt-3"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
        if (!noContent && !noReason)
          onSubmit({ correctedContent: { description: content.trim() }, reason: reason.trim() })
      }}
    >
      <p className="type-body-sm text-muted-foreground">
        Đính chính chỉ sửa nội dung ghi trên phiếu, không đổi đơn thuốc; thay đổi thuốc thực tế làm bằng lệnh đơn thuốc.
      </p>
      <Field data-invalid={(submitted && noContent) || undefined}>
        <FieldLabel htmlFor={`correction-content-${id}`}>Nội dung đúng</FieldLabel>
        <Textarea
          id={`correction-content-${id}`}
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          aria-invalid={(submitted && noContent) || undefined}
        />
        {submitted && noContent && <FieldError>Nhập nội dung đúng</FieldError>}
      </Field>
      <Field data-invalid={(submitted && noReason) || undefined}>
        <FieldLabel htmlFor={`correction-reason-${id}`}>Lý do đính chính</FieldLabel>
        <Textarea
          id={`correction-reason-${id}`}
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-invalid={(submitted && noReason) || undefined}
        />
        {submitted && noReason && <FieldError>Nhập lý do đính chính</FieldError>}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11" disabled={saving}>
          Gửi đề nghị đính chính
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </form>
  )
}
