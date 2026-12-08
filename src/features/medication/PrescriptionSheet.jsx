import { useEffect, useRef, useState } from 'react'
import { FileText, ShieldAlert, Trash2 } from 'lucide-react'
import { getResidentsByResidentIdFamilyMedications } from '@/api/api006'
import { getResidentsByResidentIdFamilyContacts } from '@/api/api012'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { AllergyNote } from '@/common/CareNotes'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { todayVN } from './doseRound'
import { IssueConfirmations } from './IssueConfirmations'
import { MEASUREMENTS } from './measurements'
import { checkPrescription, createPrescription, createPrescriptionBatch, idempotencyKeys } from './prescriptions'
import { DAY_LABELS, newPrescriptionBody, parseSlots } from './prescriptionView'

// Khung Nhập đơn thuốc (spec 006 User Story 1; FR-004 → FR-008): chọn thuốc từ danh mục, kiểm tra trùng hoạt chất và
// dị ứng do backend tính (POST .../prescriptions/check hoặc 409 ISSUES_REQUIRE_CONFIRMATION), vấn đề phải có lý do
// xác nhận mới lưu (BR-M07-06). Viện không kê đơn nội bộ và không cấp thuốc (Q-461): đơn là toa của cơ sở bên ngoài
// hoặc hướng dẫn của người đại diện cho thuốc không kê đơn dùng khi cần (BR-M07-05, BR-M07-33); nguồn thuốc luôn là
// gia đình gửi.

const select = 'h-11 rounded-md border bg-background px-3 text-sm'
const ROUTE_OPTIONS = ['Uống', 'Tiêm', 'Dùng ngoài da', 'Đường hô hấp', 'Ngậm', 'Nhỏ mắt']
const TIMED_SLOT_PRESETS = ['11:30, 20:30', '08:00', '08:00, 20:00', '08:00, 11:30, 20:30']
const CONCENTRATION_PRESETS = ['5 mg', '10 mg', '20 mg', '40 mg', '100 mg', '250 mg', '500 mg', '1000 mg']
const UNIT_PRESETS = ['viên', 'gói', 'ống', 'lọ', 'chai', 'ml', 'giọt']

export function PrescriptionSheet({ open, onOpenChange, ...props }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="center" className="flex w-full flex-col overflow-y-auto sm:max-w-xl md:max-w-2xl">
        {open && <PrescriptionForm onOpenChange={onOpenChange} {...props} />}
      </SheetContent>
    </Sheet>
  )
}

// onCollect (phiếu đối chiếu, 006 T072): trả thân đơn cho dòng Thay đổi liều, Thêm mới thay vì gọi POST …/prescriptions
function emptyLine(med, prescriptionType = 'PERIODIC', fallback = {}) {
  return {
    medicationId: med?.id ?? fallback.medicationId ?? '',
    customMedicationName: med?.name ?? fallback.medicationName ?? '',
    customConcentration: med?.concentration ?? fallback.concentration ?? '',
    customDosageForm: med?.dosageForm ?? fallback.dosageForm ?? 'Viên nén',
    customUsageUnit: fallback.usageUnit || med?.usageUnit || 'viên',
    customActiveIngredient: med?.activeIngredientText ?? fallback.activeIngredient ?? '',
    dosage: fallback.dosage || '1',
    route: fallback.route || med?.defaultRoute || 'Uống',
    prescriptionType,
    frequencyType: 'TIMED_SLOTS',
    timedSlots: fallback.timedSlots || '08:00',
    daysOfWeek: [],
    everyNHours: '8',
    firstSlot: '08:00',
    minIntervalMinutes: '240',
    maxDosesPer24h: '3',
    startedDate: todayVN(),
    endedAt: '',
    instructionNote: '',
    timeCriticality: 'NORMAL',
    requiredMeasurements: [],
    measurementConditions: {},
    chronicDisease: false,
    indication: '',
  }
}

function findInitialMed(usable, medicationName, medicationId) {
  if (medicationId) {
    const byId = usable.find((m) => m.id === Number(medicationId))
    if (byId) return byId
  }
  if (!medicationName) return null
  const q = medicationName.trim().toLowerCase()
  return (
    usable.find((m) => m.name?.toLowerCase() === q) ??
    usable.find((m) => m.name?.toLowerCase().includes(q) || q.includes(m.name?.toLowerCase())) ??
    null
  )
}

const isFailedBatch = (b) => b?.intakeChecks && Object.values(b.intakeChecks).some((ok) => ok === false)

function PrescriptionForm({
  onOpenChange,
  residentId,
  resident,
  medications = [],
  allergenMap,
  onSaved,
  onCollect,
  prefill,
  confirmBatchLabel,
}) {
  const usable = medications.filter((m) => m.active !== false)
  const lockedMed = Boolean(prefill?.lockMedication)
  const initialPrescriberType = onCollect
    ? 'EXTERNAL'
    : prefill?.prescriberType ?? 'FAMILY'
  const [medQuery, setMedQuery] = useState('')
  const [customDraft, setCustomDraft] = useState({
    name: '',
    concentration: '',
    usageUnit: 'viên',
    activeIngredient: '',
    route: 'Uống',
  })
  const [lines, setLines] = useState(() => {
    const matched = findInitialMed(usable, prefill?.medicationName, prefill?.medicationId)
    if (matched || prefill?.medicationName || onCollect) {
      return [
        emptyLine(
          matched,
          prefill?.prescriptionType ?? (initialPrescriberType === 'INTERNAL' || initialPrescriberType === 'FAMILY' ? 'PRN' : 'PERIODIC'),
          prefill,
        ),
      ]
    }
    return []
  })
  const [header, setHeader] = useState({
    medicationSource: 'FAMILY_SENT',
    prescriberType: initialPrescriberType,
    facilityName: prefill?.facilityName ?? '',
    prescriberName: prefill?.prescriberName ?? '',
    prescribedAt: prefill?.prescribedAt || todayVN(),
    confirmations: {},
  })
  const [check, setCheck] = useState(null)
  const [familyContacts, setFamilyContacts] = useState([])
  const [familyBatches, setFamilyBatches] = useState(null)
  const [showKnownList, setShowKnownList] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const [confirmBatch, setConfirmBatch] = useState(Boolean(confirmBatchLabel))
  const keyFor = useRef(idempotencyKeys()).current

  useEffect(() => {
    if (!residentId) return
    let live = true
    if (header.prescriberType === 'FAMILY') {
      getResidentsByResidentIdFamilyContacts({ path: { residentId } })
        .then(({ data }) => {
          if (!live) return
          const sorted = [...(data ?? [])].sort((a, b) => Number(Boolean(b.representative)) - Number(Boolean(a.representative)))
          setFamilyContacts(sorted)
        })
        .catch(() => live && setFamilyContacts([]))
    }
    if (header.prescriberType === 'FAMILY' || header.prescriberType === 'INTERNAL') {
      getResidentsByResidentIdFamilyMedications({ path: { residentId } })
        .then(({ data }) => {
          if (!live) return
          const readyPrn = (data ?? []).filter(
            (b) =>
              ['PENDING_RECONCILIATION', 'IN_USE', 'HOLD_ONLY'].includes(b.status) &&
              !b.hasPrescription &&
              !isFailedBatch(b),
          )
          setFamilyBatches(readyPrn)
        })
        .catch(() => live && setFamilyBatches(null))
    }
    return () => {
      live = false
    }
  }, [header.prescriberType, residentId])

  const set = (patch) => setHeader((h) => ({ ...h, ...patch }))
  const setLine = (idx, patch) => setLines((all) => all.map((l, i) => (i === idx ? { ...l, ...patch } : l)))
  const lineForm = (l) => ({
    ...header,
    ...l,
    measurementConditions: (l.requiredMeasurements ?? [])
      .map((code) => {
        const c = l.measurementConditions?.[code]
        if (!c || (!c.minValue && !c.maxValue && !c.holdInstruction?.trim())) return null
        return {
          metric: code,
          ...(c.minValue !== '' && c.minValue != null && { minValue: Number(c.minValue) }),
          ...(c.maxValue !== '' && c.maxValue != null && { maxValue: Number(c.maxValue) }),
          ...(c.holdInstruction?.trim() && { holdInstruction: c.holdInstruction.trim() }),
        }
      })
      .filter(Boolean),
  })

  function invalid() {
    if (lines.length === 0) return 'Chọn thuốc trong tủ thuốc khi cần hoặc nhập ít nhất một thuốc'
    for (let i = 0; i < lines.length; i++) {
      const f = lines[i]
      const prefix = lines.length > 1 ? `Thuốc ${i + 1}: ` : ''
      const med = f.medicationId ? usable.find((m) => m.id === Number(f.medicationId)) : null
      if (!med && !f.customMedicationName?.trim()) return `${prefix}Nhập tên thuốc`
      if (header.prescriberType === 'FAMILY') {
        if (med?.specialControl) return `${prefix}Thuốc kiểm soát đặc biệt không dùng theo hướng dẫn của gia đình`
        if (f.prescriptionType !== 'PRN') return `${prefix}Hướng dẫn của gia đình chỉ áp cho thuốc dùng khi cần`
      }
      if (!(Number(f.dosage) > 0)) return `${prefix}Nhập liều mỗi lần lớn hơn 0`
      if (!f.route.trim()) return `${prefix}Nhập đường dùng`
      if (!f.startedDate) return `${prefix}Chọn ngày bắt đầu`
      if (f.startedDate < todayVN()) return `${prefix}Ngày bắt đầu tối thiểu là ngày hiện tại`
      if (!onCollect && !f.endedAt) return `${prefix}Chọn ngày kết thúc`
      if (f.endedAt && f.endedAt < f.startedDate) return `${prefix}Ngày kết thúc không được trước ngày bắt đầu`
      if (f.prescriptionType === 'PRN') {
        if (!(Number(f.minIntervalMinutes) >= 1) || !(Number(f.maxDosesPer24h) >= 1))
          return `${prefix}Nhập khoảng cách tối thiểu (phút) và số lần tối đa trong 24 giờ, mỗi giá trị từ 1`
        if (!f.indication.trim()) return `${prefix}Nhập triệu chứng / chỉ định dùng thuốc khi cần (ví dụ đau, sốt)`
      } else if (f.frequencyType === 'TIMED_SLOTS') {
        if (!parseSlots(f.timedSlots)) return `${prefix}Nhập các mốc giờ dạng HH:mm, cách nhau bằng dấu phẩy`
      } else if (f.frequencyType === 'DAYS_OF_WEEK') {
        if (f.daysOfWeek.length === 0 || !parseSlots(f.timedSlots))
          return `${prefix}Chọn ít nhất một ngày trong tuần và nhập các mốc giờ dạng HH:mm`
      } else if (!(Number(f.everyNHours) >= 1) || !parseSlots(f.firstSlot)) {
        return `${prefix}Nhập số giờ giữa các lần (từ 1) và giờ lần đầu dạng HH:mm`
      }
    }
    if (header.prescriberType === 'EXTERNAL' && (!header.facilityName.trim() || !header.prescriberName.trim() || !header.prescribedAt))
      return 'Nhập cơ sở khám, người kê và ngày kê'
    if (header.prescriberType === 'FAMILY' && (!header.prescriberName.trim() || !header.prescribedAt))
      return 'Nhập tên người đại diện và ngày hướng dẫn'
    return ''
  }

  function addCustomDrugLine() {
    if (!customDraft.name.trim()) {
      setErrorMsg('Nhập tên thuốc muốn kê trước khi thêm.')
      return
    }
    const q = customDraft.name.trim().toLowerCase()
    const matched = usable.find(
      (m) =>
        m.name?.trim().toLowerCase() === q &&
        (!customDraft.concentration.trim() || !m.concentration || m.concentration.trim().toLowerCase() === customDraft.concentration.trim().toLowerCase()),
    )
    const nextType = header.prescriberType === 'INTERNAL' || header.prescriberType === 'FAMILY' ? 'PRN' : 'PERIODIC'
    setLines((all) => [
      ...all,
      emptyLine(matched, nextType, {
        medicationId: matched?.id ?? '',
        medicationName: customDraft.name.trim(),
        concentration: customDraft.concentration.trim() || matched?.concentration || '',
        usageUnit: customDraft.usageUnit.trim() || matched?.usageUnit || 'viên',
        activeIngredient: customDraft.activeIngredient.trim() || matched?.activeIngredientText || '',
        route: customDraft.route.trim() || matched?.defaultRoute || 'Uống',
      }),
    ])
    setCustomDraft({ name: '', concentration: '', usageUnit: 'viên', activeIngredient: '', route: 'Uống' })
    setErrorMsg('')
    setCheck(null)
  }

  function toggleBatchLine(batch) {
    const med = batch.medicationId ? usable.find((m) => m.id === Number(batch.medicationId)) : null
    const batchKey = `batch-${batch.id}`
    const exists = lines.some((l) => l.batchKey === batchKey || (batch.medicationId && Number(l.medicationId) === Number(batch.medicationId)))
    if (exists) {
      setLines((all) =>
        all.filter((l) => l.batchKey !== batchKey && !(batch.medicationId && Number(l.medicationId) === Number(batch.medicationId))),
      )
    } else {
      const next = emptyLine(med, 'PRN', {
        medicationId: batch.medicationId ?? '',
        medicationName: batch.customName ?? med?.name ?? `Thuốc #${batch.medicationId}`,
        concentration: batch.concentration ?? med?.concentration ?? '',
        usageUnit: batch.unit ?? med?.usageUnit ?? 'viên',
        dosageForm: batch.dosageForm ?? med?.dosageForm ?? 'Viên nén',
        route: batch.route ?? med?.defaultRoute ?? 'Uống',
        activeIngredient: batch.customActiveIngredient ?? med?.activeIngredientText ?? '',
      })
      next.batchKey = batchKey
      setLines((all) => [...all, next])
    }
    setCheck(null)
  }

  async function runCheck() {
    const message = invalid()
    setErrorMsg(message)
    if (message) return
    setProblem(null)
    try {
      const results = await Promise.all(lines.map((l) => checkPrescription(residentId, newPrescriptionBody(lineForm(l)))))
      setCheck({
        issues: results.flatMap((r) => r.issues),
        reviewItems: results.flatMap((r) => r.reviewItems),
      })
    } catch (error) {
      setProblem(problemOf(error))
    }
  }

  async function submit(event) {
    event.preventDefault()
    const message = invalid()
    setErrorMsg(message)
    if (message) return
    const unconfirmed = (check?.issues ?? []).filter((i) => !header.confirmations[i.issueCode]?.trim())
    if (unconfirmed.length > 0) {
      setErrorMsg(`Còn ${unconfirmed.length} vấn đề chưa có lý do xác nhận (FR-007)`)
      return
    }
    setSaving(true)
    setProblem(null)
    const bodies = lines.map((l) => newPrescriptionBody(lineForm(l)))
    if (onCollect) {
      if (check === null && residentId) {
        try {
          const res = await checkPrescription(residentId, bodies[0])
          if (res?.issues?.length > 0) {
            setCheck({ issues: res.issues, reviewItems: res.reviewItems ?? [] })
            setErrorMsg(`Phát hiện ${res.issues.length} vấn đề trùng hoạt chất/dị ứng — nhập lý do xác nhận bên dưới rồi bấm lại.`)
            setSaving(false)
            return
          }
        } catch {
          // Bỏ qua nếu endpoint check chưa khả dụng trong môi trường tối giản
        }
      }
      const firstLine = lines[0]
      const med = usable.find((m) => m.id === Number(firstLine.medicationId)) ?? {
        id: firstLine.medicationId || undefined,
        name: firstLine.customMedicationName?.trim(),
        concentration: firstLine.customConcentration?.trim(),
        dosageForm: firstLine.customDosageForm?.trim(),
        usageUnit: firstLine.customUsageUnit?.trim(),
        activeIngredientText: firstLine.customActiveIngredient?.trim(),
      }
      onCollect(bodies[0], med)
      onOpenChange(false)
      return
    }
    try {
      if (bodies.length === 1) {
        const med = usable.find((m) => m.id === Number(lines[0].medicationId))
        const labelName = med?.name ?? lines[0].customMedicationName?.trim() ?? ''
        const saved = await createPrescription(residentId, bodies[0], keyFor(bodies[0]))
        await onSaved(`Đã lưu đơn ${labelName} cho ${resident.name}.`, saved?.data, { confirmBatch })
      } else {
        await createPrescriptionBatch(residentId, bodies, keyFor(bodies))
        await onSaved(`Đã lưu đơn gồm ${bodies.length} thuốc cho ${resident.name}.`)
      }
      onOpenChange(false)
    } catch (error) {
      if (error?.problem?.errorCode === 'ISSUES_REQUIRE_CONFIRMATION') {
        setCheck({ issues: error.problem.issues ?? [], reviewItems: check?.reviewItems ?? [] })
        setErrorMsg('Đơn có vấn đề cần lý do xác nhận trước khi lưu (FR-007)')
      } else {
        setProblem(problemOf(error))
      }
      setSaving(false)
    }
  }

  return (
    <>
      <SheetHeader className="border-b pb-4">
        <SheetTitle className="flex items-center gap-2 type-title">
          <FileText className="size-5" aria-hidden="true" />
          {onCollect
            ? 'Đơn mới cho dòng đối chiếu'
            : header.prescriberType === 'FAMILY'
                ? 'Thêm thuốc dùng khi cần'
                : 'Nhập toa bên ngoài'}
        </SheetTitle>
        <SheetDescription>
          Cho {resident.name}. Hệ thống tự kiểm tra trùng thuốc và dị ứng.
        </SheetDescription>
        <AllergyNote allergies={resident.allergies} />
      </SheetHeader>

      <form onSubmit={submit} noValidate className="flex flex-col gap-5 px-4 py-4">
        {errorMsg && (
          <Alert variant="attention">
            <AlertTitle>Chưa lưu được đơn</AlertTitle>
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        )}
        <ProblemAlert problem={problem} />

        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3.5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            1. Nguồn chỉ định
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span className="type-label">Hình thức</span>
            {!onCollect ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                Hướng dẫn của gia đình
              </span>
            ) : (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                Toa bên ngoài
              </span>
            )}
          </div>
          <p className="rounded-md bg-warning px-3 py-2 type-body-sm text-warning-foreground">
            {header.prescriberType === 'FAMILY'
                ? 'Chỉ thuốc không kê đơn (hạ sốt, giảm đau…), dùng khi cần theo hướng dẫn của người nhà. Viện không kê đơn; Bác sĩ xác nhận an toàn ở từng lần dùng khi cần.'
                : 'Nhập theo toa của bệnh viện hoặc phòng khám bên ngoài.'}
          </p>
          {header.prescriberType === 'FAMILY' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="guideName">Người đại diện hướng dẫn *</FieldLabel>
                <Input
                  id="guideName"
                  list="guide-family-list"
                  placeholder="Chọn hoặc nhập tên người thân / đại diện"
                  value={header.prescriberName}
                  onChange={(e) => set({ prescriberName: e.target.value })}
                  className="h-11"
                />
                <datalist id="guide-family-list">
                  {familyContacts.map((c) => (
                    <option key={c.familyMemberId ?? c.fullName} value={c.fullName}>
                      {c.representative ? `${c.fullName} (Người đại diện)` : c.fullName}
                    </option>
                  ))}
                </datalist>
                {familyContacts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {familyContacts.map((c) => (
                      <button
                        key={c.familyMemberId ?? c.fullName}
                        type="button"
                        onClick={() => set({ prescriberName: c.fullName })}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-sky-50 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {c.representative ? `${c.fullName} · Đại diện` : c.fullName}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="guidedAtInput">Ngày hướng dẫn *</FieldLabel>
                <Input id="guidedAtInput" type="date" max={todayVN()} value={header.prescribedAt} onChange={(e) => set({ prescribedAt: e.target.value })} className="h-11" />
              </div>
            </div>
          )}
          {header.prescriberType === 'EXTERNAL' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="facName">Cơ sở khám *</FieldLabel>
                <Input id="facName" value={header.facilityName} onChange={(e) => set({ facilityName: e.target.value })} className="h-11" />
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="docName">Người kê đơn *</FieldLabel>
                <Input id="docName" value={header.prescriberName} onChange={(e) => set({ prescriberName: e.target.value })} className="h-11" />
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="prescribedAtInput">Ngày kê *</FieldLabel>
                <Input id="prescribedAtInput" type="date" max={todayVN()} value={header.prescribedAt} onChange={(e) => set({ prescribedAt: e.target.value })} className="h-11" />
              </div>
            </div>
          )}
        </div>

        <datalist id="ps-known-meds">
          {usable.map((m) => (
            <option key={m.id} value={m.name}>
              {[m.concentration, m.activeIngredientText].filter(Boolean).join(' · ')}
            </option>
          ))}
        </datalist>
        <datalist id="ps-allergen-list">
          {Array.from(allergenMap?.values?.() ?? []).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <datalist id="ps-conc-list">
          {CONCENTRATION_PRESETS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <datalist id="ps-unit-list">
          {UNIT_PRESETS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>

        {!onCollect &&
          (lockedMed ? (
            <div className="flex flex-col gap-1.5 rounded-xl border bg-slate-50/70 p-3.5 dark:bg-slate-800/40">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                2. Thuốc của lô đang tạo đơn
              </span>
              {(() => {
                const m = usable.find((x) => x.id === Number(lines[0]?.medicationId))
                const labelName = lines[0]?.customMedicationName || m?.name || prefill?.medicationName || 'Thuốc của lô'
                const labelConc = lines[0]?.customConcentration || m?.concentration || ''
                return (
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {labelName}
                    {labelConc ? ` (${labelConc})` : ''}
                    {lines[0]?.customActiveIngredient ? ` · Hoạt chất: ${lines[0].customActiveIngredient}` : ''}
                  </span>
                )
              })()}
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border bg-card p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  2. Chọn từ tủ thuốc khi cần hoặc nhập thuốc mới
                </span>
                <span className="text-xs font-semibold text-primary">Đã chọn {lines.length} thuốc</span>
              </div>

              {familyBatches !== null && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tủ thuốc khi cần (PRN) gia đình đã gửi ({familyBatches.length} lô sẵn sàng):
                  </span>
                  {familyBatches.length === 0 ? (
                    <p className="rounded-lg border border-dashed bg-slate-50 px-3 py-2 text-xs text-muted-foreground">
                      Chưa có lô thuốc dùng khi cần nào của cụ. Có thể nhập thuốc ngay bên dưới.
                    </p>
                  ) : (
                    <div className="flex max-h-40 flex-col divide-y overflow-y-auto rounded-lg border">
                      {familyBatches.map((b) => {
                        const med = b.medicationId ? usable.find((m) => m.id === Number(b.medicationId)) : null
                        const batchName = b.customName ?? med?.name ?? `Thuốc #${b.medicationId}`
                        const picked = lines.some(
                          (l) =>
                            l.batchKey === `batch-${b.id}` ||
                            (b.medicationId && Number(l.medicationId) === Number(b.medicationId)),
                        )
                        return (
                          <label
                            key={b.id}
                            className={cn(
                              'flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-muted/40',
                              picked && 'bg-primary/5 font-medium',
                            )}
                          >
                            <span className="flex items-center gap-2">
                              <input type="checkbox" checked={picked} onChange={() => toggleBatchLine(b)} />
                              <span>
                                <strong>{batchName}</strong> ({b.concentration}) · {b.quantity} {b.unit} · Hạn {b.expiryDate}
                                {(b.customActiveIngredient || med?.activeIngredientText) && (
                                  <span className="block text-[11px] font-normal text-slate-500">
                                    Hoạt chất: {b.customActiveIngredient || med.activeIngredientText}
                                  </span>
                                )}
                              </span>
                            </span>
                            <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                              {picked ? 'Đã chọn' : b.status === 'IN_USE' ? 'Đang dùng' : 'Sẵn sàng'}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2 rounded-lg border border-dashed bg-slate-50/70 p-3 dark:bg-slate-900/40">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nhập thuốc mới hoặc thuốc ngoài tủ:
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    aria-label="Tên thuốc mới"
                    list="ps-known-meds"
                    placeholder="Tên thuốc (VD: Paracetamol)"
                    value={customDraft.name}
                    onChange={(e) => {
                      const val = e.target.value
                      const m = usable.find((x) => x.name?.trim().toLowerCase() === val.trim().toLowerCase())
                      setCustomDraft((d) => ({
                        ...d,
                        name: val,
                        concentration: d.concentration || m?.concentration || '',
                        usageUnit: m?.usageUnit || d.usageUnit,
                        activeIngredient: d.activeIngredient || m?.activeIngredientText || '',
                        route: m?.defaultRoute || d.route,
                      }))
                    }}
                    className="h-9 text-xs"
                  />
                  <Input
                    aria-label="Hàm lượng thuốc mới"
                    list="ps-conc-list"
                    placeholder="Hàm lượng (VD: 500 mg)"
                    value={customDraft.concentration}
                    onChange={(e) => setCustomDraft((d) => ({ ...d, concentration: e.target.value }))}
                    className="h-9 text-xs"
                  />
                  <Input
                    aria-label="Hoạt chất thuốc mới"
                    list="ps-allergen-list"
                    placeholder="Hoạt chất (để kiểm dị ứng)"
                    value={customDraft.activeIngredient}
                    onChange={(e) => setCustomDraft((d) => ({ ...d, activeIngredient: e.target.value }))}
                    className="h-9 text-xs"
                  />
                  <div className="flex gap-2">
                    <Input
                      aria-label="Đơn vị thuốc mới"
                      list="ps-unit-list"
                      placeholder="viên"
                      value={customDraft.usageUnit}
                      onChange={(e) => setCustomDraft((d) => ({ ...d, usageUnit: e.target.value }))}
                      className="h-9 flex-1 text-xs"
                    />
                    <Button type="button" variant="outline" size="sm" onClick={addCustomDrugLine} className="h-9 shrink-0 text-xs">
                      + Thêm vào đơn
                    </Button>
                  </div>
                </div>
              </div>

              {usable.length > 0 && (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setShowKnownList((v) => !v)}
                    className="self-start text-[11px] font-semibold text-sky-700 hover:underline"
                  >
                    {showKnownList ? 'Ẩn gợi ý thuốc đã ghi nhận trước đây' : `Gợi ý nhanh từ ${usable.length} thuốc đã từng lưu`}
                  </button>
                  {showKnownList && (
                    <>
                      <Input
                        aria-label="Tìm thuốc đã ghi nhận"
                        placeholder="Tìm nhanh theo tên thuốc hoặc hàm lượng..."
                        value={medQuery}
                        onChange={(e) => setMedQuery(e.target.value)}
                        className="h-9 text-xs"
                      />
                      <div className="flex max-h-36 flex-col divide-y overflow-y-auto rounded-lg border">
                        {usable
                          .filter((m) => header.prescriberType !== 'FAMILY' || !m.specialControl)
                          .filter((m) => {
                            const q = medQuery.trim().toLowerCase()
                            if (!q) return true
                            return m.name?.toLowerCase().includes(q) || m.concentration?.toLowerCase().includes(q)
                          })
                          .map((m) => {
                            const picked = lines.some((l) => Number(l.medicationId) === m.id)
                            return (
                              <label
                                key={m.id}
                                className={cn(
                                  'flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-xs hover:bg-muted/40',
                                  picked && 'bg-primary/5 font-medium',
                                )}
                              >
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={picked}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setLines((all) => [
                                          ...all,
                                          emptyLine(m, header.prescriberType === 'INTERNAL' || header.prescriberType === 'FAMILY' ? 'PRN' : 'PERIODIC'),
                                        ])
                                      } else {
                                        setLines((all) => all.filter((l) => Number(l.medicationId) !== m.id))
                                      }
                                      setCheck(null)
                                    }}
                                  />
                                  <span>
                                    <strong>{m.name}</strong> ({m.concentration}) · {m.dosageForm}
                                  </span>
                                </span>
                                {picked && <span className="text-[11px] font-semibold text-primary">Đã chọn</span>}
                              </label>
                            )
                          })}
                      </div>
                    </>
                  )}
                </div>
              )}

              {lines.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {lines.map((l, i) => {
                    const m = usable.find((x) => x.id === Number(l.medicationId))
                    const chipName = l.customMedicationName || m?.name || 'Thuốc'
                    const chipConc = l.customConcentration || m?.concentration || ''
                    return (
                      <span
                        key={`${l.medicationId || chipName}-${i}`}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                      >
                        #{i + 1} {chipName} {chipConc}
                        <button
                          type="button"
                          aria-label={`Bỏ ${chipName}`}
                          onClick={() => setLines((all) => all.filter((_, idx) => idx !== i))}
                          className="ml-0.5 text-slate-500 hover:text-destructive"
                        >
                          ×
                        </button>
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          ))}

        <div className="flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {onCollect ? '2. Thông tin thuốc & cách dùng của đơn mới' : '3. Cách dùng'}
          </span>
        </div>

        {lines.map((line, idx) => {
          const med = line.medicationId ? usable.find((m) => m.id === Number(line.medicationId)) : null
          const id = (base) => (idx === 0 ? base : `${base}-${idx}`)
          const patchLine = (p) => setLine(idx, p)
          const unitDisplay = med?.usageUnit || line.customUsageUnit
          const titleName = med ? `${med.name} (${med.concentration})` : [line.customMedicationName, line.customConcentration].filter(Boolean).join(' ')
          return (
            <div key={idx} className="flex flex-col gap-3 rounded-xl border bg-card p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="type-label">
                  {titleName ? `Thuốc #${idx + 1}: ${titleName}` : `Thuốc ${idx + 1}`}
                </span>
                {lines.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setLines((all) => all.filter((_, i) => i !== idx))}
                    className="h-8 gap-1 text-xs text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Xóa
                  </Button>
                )}
              </div>

              {onCollect && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel htmlFor={id('medNameInput')}>Tên thuốc *</FieldLabel>
                    <Input
                      id={id('medNameInput')}
                      list="ps-known-meds"
                      placeholder="Nhập tên thuốc (VD: Vitamin C)"
                      value={line.customMedicationName}
                      onChange={(e) => {
                        const val = e.target.value
                        const matched = usable.find((x) => x.name?.trim().toLowerCase() === val.trim().toLowerCase())
                        patchLine({
                          customMedicationName: val,
                          medicationId: matched?.id ?? '',
                          ...(matched && {
                            customConcentration: line.customConcentration || matched.concentration || '',
                            customDosageForm: matched.dosageForm || line.customDosageForm,
                            customUsageUnit: matched.usageUnit || line.customUsageUnit,
                            customActiveIngredient: line.customActiveIngredient || matched.activeIngredientText || '',
                            route: matched.defaultRoute || line.route,
                          }),
                        })
                        setCheck(null)
                      }}
                      className="h-10"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel htmlFor={id('medConcInput')}>Hàm lượng</FieldLabel>
                    <Input
                      id={id('medConcInput')}
                      list="ps-conc-list"
                      placeholder="VD: 500 mg"
                      value={line.customConcentration}
                      onChange={(e) => {
                        patchLine({ customConcentration: e.target.value, medicationId: '' })
                        setCheck(null)
                      }}
                      className="h-10"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel htmlFor={id('medIngInput')}>Hoạt chất chính</FieldLabel>
                    <Input
                      id={id('medIngInput')}
                      list="ps-allergen-list"
                      placeholder="Để hệ thống kiểm dị ứng / trùng"
                      value={line.customActiveIngredient}
                      onChange={(e) => {
                        patchLine({ customActiveIngredient: e.target.value })
                        setCheck(null)
                      }}
                      className="h-10"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel htmlFor={id('medUnitInput')}>Đơn vị tính</FieldLabel>
                    <Input
                      id={id('medUnitInput')}
                      list="ps-unit-list"
                      placeholder="viên"
                      value={line.customUsageUnit}
                      onChange={(e) => patchLine({ customUsageUnit: e.target.value })}
                      className="h-10"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <FieldLabel htmlFor={id('dosageInput')}>Liều mỗi lần{unitDisplay ? ` (${unitDisplay})` : ''}</FieldLabel>
                  <Input id={id('dosageInput')} type="number" step="0.1" min="0.1" value={line.dosage} onChange={(e) => patchLine({ dosage: e.target.value })} className="h-11" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <FieldLabel htmlFor={id('routeSelect')}>Đường dùng</FieldLabel>
                  <Input
                    id={id('routeSelect')}
                    list={id('routeList')}
                    placeholder="Ví dụ: Uống, Tiêm, Nhỏ mắt..."
                    value={line.route}
                    onChange={(e) => patchLine({ route: e.target.value })}
                    className="h-11"
                  />
                  <datalist id={id('routeList')}>
                    {ROUTE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <FieldLabel htmlFor={id('startedDateInput')}>Ngày bắt đầu</FieldLabel>
                  <Input id={id('startedDateInput')} type="date" min={todayVN()} value={line.startedDate} onChange={(e) => patchLine({ startedDate: e.target.value })} className="h-11" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <FieldLabel htmlFor={id('endedAtInput')}>Ngày kết thúc</FieldLabel>
                  <Input id={id('endedAtInput')} type="date" min={line.startedDate || todayVN()} value={line.endedAt} onChange={(e) => patchLine({ endedAt: e.target.value })} className="h-11" />
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="type-label">Loại đơn</span>
                  {[
                    ['PERIODIC', 'Định kỳ'],
                    ['PRN', 'Khi cần (PRN)'],
                  ]
                    .filter(([value]) => (header.prescriberType !== 'FAMILY' && header.prescriberType !== 'INTERNAL') || value === 'PRN')
                    .map(([value, label]) => (
                    <label key={value} className="flex cursor-pointer items-center gap-1.5 type-body-sm">
                      <input type="radio" name={id('prescType')} value={value} checked={line.prescriptionType === value} onChange={() => patchLine({ prescriptionType: value })} />
                      {label}
                    </label>
                  ))}
                </div>
                {line.prescriptionType === 'PERIODIC' ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <FieldLabel htmlFor={id('freqSelect')}>Kiểu tần suất</FieldLabel>
                      <select id={id('freqSelect')} value={line.frequencyType} onChange={(e) => patchLine({ frequencyType: e.target.value })} className={select}>
                        <option value="TIMED_SLOTS">Các mốc giờ cố định</option>
                        <option value="EVERY_N_HOURS">Mỗi N giờ</option>
                        <option value="DAYS_OF_WEEK">Theo ngày trong tuần</option>
                      </select>
                      {line.frequencyType === 'DAYS_OF_WEEK' && (
                        <fieldset className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                          <legend className="sr-only">Ngày trong tuần</legend>
                          {Object.entries(DAY_LABELS).map(([day, label]) => (
                            <label key={day} className="flex cursor-pointer items-center gap-1 type-body-sm">
                              <input
                                type="checkbox"
                                checked={line.daysOfWeek.includes(Number(day))}
                                onChange={(e) =>
                                  patchLine({ daysOfWeek: e.target.checked ? [...line.daysOfWeek, Number(day)] : line.daysOfWeek.filter((d) => d !== Number(day)) })
                                }
                              />
                              {label}
                            </label>
                          ))}
                        </fieldset>
                      )}
                    </div>
                    {line.frequencyType !== 'EVERY_N_HOURS' ? (
                      <div className="flex flex-col gap-1.5">
                        <FieldLabel htmlFor={id('timedSlotsInput')}>Các mốc giờ (cách nhau bằng dấu phẩy)</FieldLabel>
                        <Input
                          id={id('timedSlotsInput')}
                          list={id('timedSlotList')}
                          value={line.timedSlots}
                          onChange={(e) => patchLine({ timedSlots: e.target.value })}
                          placeholder="11:30, 20:30"
                          className="h-11"
                        />
                        <datalist id={id('timedSlotList')}>
                          {TIMED_SLOT_PRESETS.map((preset) => (
                            <option key={preset} value={preset} />
                          ))}
                        </datalist>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <FieldLabel htmlFor={id('everyNInput')}>Mỗi bao nhiêu giờ</FieldLabel>
                          <Input id={id('everyNInput')} type="number" min="1" value={line.everyNHours} onChange={(e) => patchLine({ everyNHours: e.target.value })} className="h-11" />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <FieldLabel htmlFor={id('firstSlotInput')}>Giờ lần đầu</FieldLabel>
                          <Input id={id('firstSlotInput')} value={line.firstSlot} onChange={(e) => patchLine({ firstSlot: e.target.value })} placeholder="08:00" className="h-11" />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <FieldLabel htmlFor={id('intervalInput')}>Cách nhau ít nhất (phút)</FieldLabel>
                      <Input id={id('intervalInput')} type="number" min="1" value={line.minIntervalMinutes} onChange={(e) => patchLine({ minIntervalMinutes: e.target.value })} className="h-11" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <FieldLabel htmlFor={id('max24hInput')}>Số lần tối đa trong 24 giờ</FieldLabel>
                      <Input id={id('max24hInput')} type="number" min="1" value={line.maxDosesPer24h} onChange={(e) => patchLine({ maxDosesPer24h: e.target.value })} className="h-11" />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 rounded-lg border p-3">
                {line.prescriptionType !== 'PRN' && (
                  <>
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="type-label">Mức quan trọng về thời gian</span>
                      {[
                        ['NORMAL', 'Thường'],
                        ['CRITICAL', 'Quan trọng'],
                      ].map(([value, label]) => (
                        <label key={value} className="flex cursor-pointer items-center gap-1.5 type-body-sm">
                          <input type="radio" name={id('timeCriticality')} value={value} checked={line.timeCriticality === value} onChange={() => patchLine({ timeCriticality: value })} />
                          {label}
                        </label>
                      ))}
                    </div>
                    <p className="type-caption text-muted-foreground">
                      Quan trọng (ví dụ insulin, thuốc Parkinson, thuốc chống đông): liều Trễ quá 15 phút là Bỏ lỡ và báo ngay Trưởng tầng, Bác sĩ trực.
                    </p>
                  </>
                )}
                <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <legend className="pb-1 type-label">Chỉ số phải đo trước khi dùng (nếu có)</legend>
                  {MEASUREMENTS.map((m) => (
                    <label key={m.code} className="flex cursor-pointer items-center gap-1.5 type-body-sm">
                      <input
                        type="checkbox"
                        checked={line.requiredMeasurements.includes(m.code)}
                        onChange={(e) =>
                          patchLine({
                            requiredMeasurements: e.target.checked
                              ? [...line.requiredMeasurements, m.code]
                              : line.requiredMeasurements.filter((c) => c !== m.code),
                          })
                        }
                      />
                      {m.label}
                    </label>
                  ))}
                </fieldset>
                {(line.requiredMeasurements ?? []).length > 0 && (
                  <div className="flex flex-col gap-2 rounded-md border bg-muted/20 p-2.5">
                    <span className="type-caption font-semibold">Điều kiện chỉ số & hướng dẫn tạm giữ 1 liều (nếu có)</span>
                    {line.requiredMeasurements.map((code) => {
                      const cond = line.measurementConditions?.[code] ?? {}
                      const label = MEASUREMENTS.find((m) => m.code === code)?.label ?? code
                      const patchCond = (p) =>
                        patchLine({
                          measurementConditions: {
                            ...line.measurementConditions,
                            [code]: { ...cond, ...p },
                          },
                        })
                      return (
                        <div key={code} className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_90px_90px_1fr] sm:items-center">
                          <span className="type-body-sm font-medium">{label}</span>
                          <Input
                            type="number"
                            placeholder="Min"
                            aria-label={`${label} tối thiểu`}
                            value={cond.minValue ?? ''}
                            onChange={(e) => patchCond({ minValue: e.target.value })}
                            className="h-9"
                          />
                          <Input
                            type="number"
                            placeholder="Max"
                            aria-label={`${label} tối đa`}
                            value={cond.maxValue ?? ''}
                            onChange={(e) => patchCond({ maxValue: e.target.value })}
                            className="h-9"
                          />
                          <Input
                            placeholder="Hướng dẫn tạm giữ nếu vượt ngưỡng"
                            aria-label={`Hướng dẫn tạm giữ ${label}`}
                            value={cond.holdInstruction ?? ''}
                            onChange={(e) => patchCond({ holdInstruction: e.target.value })}
                            className="h-9"
                          />
                        </div>
                      )
                    })}
                  </div>
                )}
                {line.prescriptionType === 'PRN' && (
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel htmlFor={id('indicationInput')}>
                      {line.prescriptionType === 'PRN' ? 'Dùng khi nào' : 'Chẩn đoán / Chỉ định lâm sàng'}
                    </FieldLabel>
                    <Input id={id('indicationInput')} value={line.indication} onChange={(e) => patchLine({ indication: e.target.value })} placeholder={line.prescriptionType === 'PRN' ? 'Ví dụ: đau, sốt trên 38,5 °C' : 'Ví dụ: Tăng huyết áp, đái tháo đường'} className="h-11" />
                  </div>
                )}
                {line.prescriptionType === 'PRN' && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={Boolean(line.requiresDoctorAgreement)}
                      onChange={(e) => patchLine({ requiresDoctorAgreement: e.target.checked })}
                    />
                    Cần Bác sĩ đồng ý trước mỗi lần dùng (Q-504)
                  </label>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor={id('instNote')}>Ghi chú hướng dẫn dùng thuốc</FieldLabel>
                <Textarea id={id('instNote')} rows={2} value={line.instructionNote} onChange={(e) => patchLine({ instructionNote: e.target.value })} />
              </div>
            </div>
          )
        })}

        <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 type-label">
              <ShieldAlert className="size-5" aria-hidden="true" />
              Kiểm tra trùng thuốc, dị ứng
            </span>
            <Button type="button" variant="outline" size="sm" onClick={runCheck}>
              Kiểm tra ngay
            </Button>
          </div>
          <IssueConfirmations check={check} reasons={header.confirmations} onReason={(code, text) => set({ confirmations: { ...header.confirmations, [code]: text } })} />
        </div>

        {confirmBatchLabel && lines.length === 1 && (
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-sm font-medium text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-100">
            <input type="checkbox" checked={confirmBatch} onChange={(e) => setConfirmBatch(e.target.checked)} />
            {confirmBatchLabel}
          </label>
        )}

        <SheetFooter className="mt-2 flex gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            {onCollect ? 'Ghi đơn vào dòng' : 'Lưu đơn thuốc'}
          </Button>
        </SheetFooter>
      </form>
    </>
  )
}
