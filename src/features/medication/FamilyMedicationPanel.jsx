import { useCallback, useEffect, useRef, useState } from 'react'
import { Eye, Package, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { getResidentsByResidentIdFamilyContacts } from '@/api/api012'
import { DetailLayout } from '@/common/DetailLayout'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { todayVN } from './doseRound'
import { IssueConfirmations } from './IssueConfirmations'
import { MEASUREMENTS } from './measurements'
import { PrescriptionSheet } from './PrescriptionSheet'
import { boundOrderSummary, prescriptionView } from './prescriptionView'
import {
  CHECKS,
  DISPOSE_KIND,
  STATUS,
  confirmUse,
  disposeBatch,
  holdOnly,
  loadFamilyMedicationExtras,
  loadFamilyMedications,
  loadMedicationCatalog,
  loadLeftovers,
  loadRecipientContacts,
  markDepleted,
  notifyRunningLow,
  receiveBatch,
  returnBatch,
  stopUse,
} from './familyMedicationApi'
import { ResidentPicker } from './ResidentPicker'

// Thuốc gia đình gửi (spec 006 US5; FR-040 → FR-046; BR-M07-10, 11, 19, 30): Điều dưỡng tiếp nhận một lô kèm bốn mục kiểm
// tra (nhãn, hạn dùng, bao bì, đúng tên); có mục Không đạt thì không chọn được "Được sử dụng". Hoàn trả, Hủy kèm người
// chứng kiến. Hệ thống không theo dõi số lượng còn (Q-393): Điều dưỡng tự báo gia đình sắp hết.

const select = 'h-11 rounded-md border bg-background px-3 text-sm'

const CONCENTRATION_PRESETS = ['5 mg', '10 mg', '20 mg', '40 mg', '100 mg', '250 mg', '500 mg', '1000 mg']
const UNIT_PRESETS = ['viên', 'gói', 'ống', 'lọ', 'chai', 'tuýp', 'ml', 'giọt']
const DOSAGE_FORM_PRESETS = ['Viên nén', 'Viên nang', 'Viên sủi', 'Gói bột', 'Siro', 'Dung dịch', 'Thuốc nhỏ', 'Kem bôi', 'Miếng dán']
const ROUTE_PRESETS = ['Uống', 'Ngậm', 'Bôi ngoài', 'Nhỏ mắt', 'Nhỏ tai', 'Xịt / Hít', 'Đặt', 'Tiêm dưới da']
const RELATIONSHIP_PRESETS = ['Con', 'Cháu', 'Vợ/Chồng', 'Anh/Chị/Em', 'Người giám hộ', 'Người quen']

const ACTIONS = {
  PENDING_RECONCILIATION: ['USE', 'HOLD', 'RETURN', 'DISPOSE'],
  HOLD_ONLY: ['USE', 'RETURN', 'DISPOSE'],
  IN_USE: ['LOW', 'DEPLETED', 'STOP'],
}
const CLINICAL_ACTIONS = new Set(['USE', 'HOLD', 'STOP'])
const LABEL = {
  USE: 'Xác nhận sử dụng',
  HOLD: 'Chỉ giữ hộ',
  RETURN: 'Hoàn trả',
  DISPOSE: 'Hủy',
  LOW: 'Báo gia đình sắp hết',
  DEPLETED: 'Ghi dùng hết',
  STOP: 'Ngừng sử dụng',
}

const VALID_SLOT = /^([01]\d|2[0-3]):[0-5]\d$/
const splitSlots = (text) =>
  String(text ?? '')
    .split(/[,\s;]+/)
    .map((s) => s.trim())
    .filter(Boolean)

// Lô chọn từ danh mục hoặc tự nhập: ưu tiên customName, dự phòng tra thuốc đã ghi nhận trước đó
const nameOf = (b, medications = []) => b.customName ?? medications.find((m) => m.id === b.medicationId)?.name ?? `Thuốc #${b.medicationId}`
const failed = (b) => b.intakeChecks && Object.values(b.intakeChecks).some((ok) => ok === false)

// Nhãn trạng thái của lô, dùng chung cho bảng và thẻ chi tiết
function BatchStatusBadge({ batch: b }) {
  const hasFailed = failed(b)
  const readyPrn = b.status === 'PENDING_RECONCILIATION' && b.hasPrescription === false && !hasFailed
  return (
    <Badge
      variant="outline"
      className={cn(
        'shrink-0 text-xs font-semibold px-2.5 py-0.5 rounded-full border',
        b.status === 'IN_USE'
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
          : b.status === 'PENDING_RECONCILIATION'
            ? readyPrn
              ? 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800'
              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
            : b.status === 'HOLD_ONLY'
              ? 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800'
              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
      )}
    >
      {readyPrn ? 'Tủ thuốc khi cần (Sẵn sàng)' : STATUS[b.status]}
      {b.status === 'DISPOSED' && b.disposeKind ? ` ${DISPOSE_KIND[b.disposeKind]}` : ''}
    </Badge>
  )
}

// Cột "Dùng cho đơn": tóm tắt đơn lô đang cấp thuốc (loại, liều, giờ) thay cho số đơn trần; bấm số đơn mở đơn đó
// ở tab Đơn thuốc. Đơn đã ngừng không có trong danh sách đã tải thì chỉ hiện số đơn.
function BoundOrders({ batch, prescriptions, onOpenOrder }) {
  // Q-520: chỉ hiện thuốc còn dùng (thuốc đã ngừng, thay thế không còn cấp từ lô này)
  const ids = (batch.boundPrescriptionIds ?? []).filter((pid) => {
    const p = prescriptions.find((x) => x.id === pid)
    return p && !['DISCONTINUED', 'EXPIRED'].includes(p.status)
  })
  if (ids.length === 0) return <span className="text-slate-500">Chưa gắn thuốc</span>
  return (
    <span className="flex flex-col gap-1.5">
      {ids.map((pid) => {
        const p = prescriptions.find((x) => x.id === pid)
        return (
          <span key={pid} className="flex flex-col">
            {p && <span className="font-semibold text-slate-800 dark:text-slate-200">{boundOrderSummary(p, batch.unit)}</span>}
            {onOpenOrder ? (
              <button
                type="button"
                aria-label={`Mở thuốc ${pid} ${nameOf(batch)}`}
                className="w-fit text-[11px] tabular-nums text-sky-700 underline-offset-2 hover:underline dark:text-sky-400"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenOrder(pid)
                }}
              >
                {`${pid} ${nameOf(batch)} ›`}
              </button>
            ) : (
              <span className="text-[11px] tabular-nums text-slate-500">{`${pid} ${nameOf(batch)}`}</span>
            )}
          </span>
        )
      })}
    </span>
  )
}

// Bảng lô thuốc gia đình gửi (mẫu Danh sách và khung chi tiết): đủ thông tin của thẻ cũ, lệnh ở khung chi tiết
const BATCH_PAGE_SIZE = 10

function BatchTable({ rows, medications, prescriptions = [], selectedId, onOpen, onOpenOrder }) {
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(rows.length / BATCH_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedRows = rows.slice((safePage - 1) * BATCH_PAGE_SIZE, safePage * BATCH_PAGE_SIZE)
  return (
    <div className="flex flex-col gap-3">
    <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">Số</TableHead>
            <TableHead>Thuốc</TableHead>
            <TableHead>Lúc nhận</TableHead>
            <TableHead>Hạn dùng</TableHead>
            <TableHead>Loại</TableHead>
            <TableHead>Dùng cho thuốc</TableHead>
            <TableHead>Trạng thái</TableHead>
            <TableHead className="w-14">
              <span className="sr-only">Xem</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pagedRows.map((b) => {
            const drug = nameOf(b, medications)
            return (
              <TableRow
                key={b.id}
                aria-selected={selectedId === b.id}
                className={cn('align-top', selectedId === b.id && 'bg-sky-50/70 dark:bg-sky-950/30')}
              >
                <TableCell className="text-xs tabular-nums text-slate-600">{b.id}</TableCell>
                <TableCell className="min-w-40">
                  <span className="font-bold text-slate-900 dark:text-slate-100">{drug}</span>
                  <span className="block text-[11px] text-slate-500">
                    {[b.concentration, b.customActiveIngredient && `Hoạt chất ${b.customActiveIngredient}`].filter(Boolean).join(' · ')}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs tabular-nums">
                  {b.quantity} {b.unit}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs tabular-nums">{b.expiryDate}</TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  {b.hasPrescription ? 'Theo đơn' : 'Dùng khi cần'}
                </TableCell>
                <TableCell className="min-w-44 text-xs">
                  <BoundOrders batch={b} prescriptions={prescriptions} onOpenOrder={onOpenOrder && ((pid) => onOpenOrder(b, pid))} />
                </TableCell>
                <TableCell>
                  <BatchStatusBadge batch={b} />
                </TableCell>
                <TableCell className="text-center">
                  <Button
                    type="button"
                    variant={selectedId === b.id ? 'default' : 'outline'}
                    size="icon"
                    className={cn(
                      'mx-auto size-9 rounded-xl shadow-2xs transition-all duration-200',
                      selectedId === b.id
                        ? 'bg-[#24496F] text-white shadow-sm hover:bg-[#1B365D]'
                        : 'border-border/80 text-muted-foreground hover:border-[#24496F] hover:bg-[#24496F]/10 hover:text-[#24496F]',
                    )}
                    aria-label={`Xem lô ${drug}`}
                    onClick={() => onOpen(b)}
                  >
                    <Eye aria-hidden className="size-4" />
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
    {rows.length > 0 && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <span className="font-medium text-slate-500">
          Trang <strong className="text-slate-900 dark:text-slate-100">{safePage}</strong> / {totalPages} ({rows.length} lô)
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-xl px-3 text-xs font-semibold"
            disabled={safePage <= 1}
            onClick={() => setPage(Math.max(1, safePage - 1))}
          >
            Trước
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-xl px-3 text-xs font-semibold"
            disabled={safePage >= totalPages}
            onClick={() => setPage(Math.min(totalPages, safePage + 1))}
          >
            Sau
          </Button>
        </div>
      </div>
    )}
    </div>
  )
}

// Phần riêng của một thuốc trong form tiếp nhận; "Lưu và tiếp nhận thuốc khác" đặt lại phần này, giữ người giao và toa
function drugDefaults() {
  return {
    medicationId: '',
    customName: '',
    customActiveIngredient: '',
    concentration: '',
    dosageForm: 'Viên nén',
    route: 'Uống',
    quantity: '',
    unit: 'viên',
    expiryDate: '',
    labelOk: true,
    expiryOk: true,
    packagingOk: true,
    nameOk: true,
    ingredientOk: true,
    concentrationOk: true,
    dosageFormOk: true,
    storageOk: true,
    dosage: '1',
    frequencyPerDay: '2',
    timedSlots: '08:00, 20:00',
    startedDate: todayVN(),
    endedAt: '',
    nurseNote: '',
    // Q-512: thuốc dùng khi cần chưa có đơn thì ghi luôn hướng dẫn của gia đình, lưu một lần là dùng được
    makePrnOrder: true,
    prnIndication: '',
    prnDosage: '1',
    prnMinHours: '4',
    prnMax24h: '3',
    prnMeasure: '',
    prnThreshold: '',
    prnNeedsDoctor: false,
  }
}

function ReceiveForm({
  residentId,
  resident,
  residentStatus,
  medications = [],
  allergens = [],
  prescriptions = [],
  onDone,
  onSavedOne,
  onClose,
}) {
  const canAdmission = residentStatus === 'ADMISSION_IN_PROGRESS'
  const [form, setForm] = useState(() => ({
    ...drugDefaults(),
    hasPrescription: false,
    deliverer: '',
    relationship: '',
    sendToReconcile: true,
    facilityName: '',
    prescriberName: '',
    prescribedAt: todayVN(),
  }))
  // Thuốc đã lưu trong lượt tiếp nhận này (gia đình mang nhiều thuốc một lần)
  const [received, setReceived] = useState([])
  // Trùng hoạt chất, dị ứng của đơn dùng khi cần (BR-M07-06): backend trả vấn đề, ghi lý do rồi lưu lại
  const [prnCheck, setPrnCheck] = useState(null)
  const [prnReasons, setPrnReasons] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [familyContacts, setFamilyContacts] = useState([])
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const key = useRef(crypto.randomUUID())

  useEffect(() => {
    if (!residentId) return
    let live = true
    getResidentsByResidentIdFamilyContacts({ path: { residentId } })
      .then(({ data }) => {
        if (!live) return
        const sorted = [...(data ?? [])].sort((a, b) => Number(Boolean(b.representative)) - Number(Boolean(a.representative)))
        setFamilyContacts(sorted)
      })
      .catch(() => live && setFamilyContacts([]))
    return () => {
      live = false
    }
  }, [residentId])
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  // Q-520: bỏ kiểm 8 tiêu chí khi nhận thuốc (kiểm ngoài hệ thống)
  const allChecksPass = true

  // Gia đình gửi thêm thuốc của đơn đang dùng (cùng thuốc, cùng hàm lượng): lô tự gắn vào đơn đó (PRN; định kỳ theo
  // Q-513), không cần đối chiếu lại
  const norm = (v) => (v ?? '').trim().toLowerCase().replace(/\s+/g, '')
  const matchingOrder = form.customName.trim()
    ? prescriptions.find((p) => {
        if (p.prescriptionType !== (form.hasPrescription ? 'PERIODIC' : 'PRN')) return false
        if (p.status !== 'ACTIVE' && p.status !== 'PENDING_EFFECTIVE') return false
        if (p.medicationSource && p.medicationSource !== 'FAMILY_SENT') return false
        const med = medications.find((m) => m.id === p.medicationId)
        return norm(med?.name) === norm(form.customName) && norm(med?.concentration) === norm(form.concentration)
      })
    : null
  // Q-513: lô khớp đơn đang dùng tự gắn vào đơn đó; toa tái khám đổi liều thì dùng "Đối chiếu toa ngoài" (Thay đổi liều)
  // Q-520: không còn phiếu đối chiếu; thuốc theo đơn chưa có thuốc khớp thì nhập ở tab "Nhận đơn thuốc mới"
  const willSendReconcile = false
  // Gửi thêm thuốc đang dùng: ô tên chỉ gợi ý thuốc theo đơn cụ đang dùng (Q-513)
  const currentMeds = prescriptions
    .filter(
      (p) =>
        p.prescriptionType === 'PERIODIC' &&
        (p.status === 'ACTIVE' || p.status === 'PENDING_EFFECTIVE') &&
        (!p.medicationSource || p.medicationSource === 'FAMILY_SENT'),
    )
    .map((p) => medications.find((m) => m.id === p.medicationId))
    .filter((m, k, all) => m && all.findIndex((x) => x?.id === m.id) === k)
  const needsNewRx = form.hasPrescription && !matchingOrder
  // Q-519 (thay ngoại lệ Q-517): thuốc theo toa chưa có đơn luôn gửi Bác sĩ đối chiếu, kể cả khi cụ chưa có đơn nào
  const willCreatePrn = !form.hasPrescription && allChecksPass && !matchingOrder && form.makePrnOrder
  const prnMissing =
    willCreatePrn &&
    (!form.prnIndication.trim() ||
      !(Number(form.prnDosage) > 0) ||
      !(Number(form.prnMinHours) > 0) ||
      !(Number(form.prnMax24h) >= 1) ||
      (form.prnThreshold.trim() !== '' && !Number.isFinite(Number(form.prnThreshold.replace(',', '.')))))
  const prnReasonMissing =
    willCreatePrn && (prnCheck?.issues ?? []).some((i) => !prnReasons[i.issueCode]?.trim())
  const parsedSlots = splitSlots(form.timedSlots)
  const reconMissing =
    willSendReconcile &&
    (!form.facilityName.trim() ||
      !form.prescriberName.trim() ||
      !form.prescribedAt ||
      !(Number(form.dosage) > 0) ||
      !(Number(form.frequencyPerDay) >= 1) ||
      parsedSlots.length === 0 ||
      parsedSlots.some((s) => !VALID_SLOT.test(s)) ||
      !form.startedDate)

  const missing =
    !form.customName.trim() ||
    !form.concentration.trim() ||
    !form.unit.trim() ||
    !(Number(form.quantity) > 0) ||
    !form.expiryDate ||
    !form.deliverer.trim() ||
    reconMissing ||
    prnMissing ||
    prnReasonMissing ||
    needsNewRx
  // Bấm lưu rồi thì ô nào thiếu hoặc sai tô đỏ và ghi lỗi ngay dưới ô đó (DESIGN.md 7.4)
  const requiredErrors = submitted
    ? {
        customName: !form.customName.trim() && 'Nhập tên thuốc',
        concentration: !form.concentration.trim() && 'Nhập hàm lượng',
        quantity: !(Number(form.quantity) > 0) && 'Số lượng lớn hơn 0',
        unit: !form.unit.trim() && 'Nhập đơn vị',
        expiryDate: !form.expiryDate && 'Chọn hạn dùng',
        deliverer: !form.deliverer.trim() && 'Nhập người giao',
        ...(willCreatePrn && {
          prnIndication: !form.prnIndication.trim() && 'Nhập khi nào thì dùng thuốc',
          prnDosage: !(Number(form.prnDosage) > 0) && 'Liều lớn hơn 0',
          prnMinHours: !(Number(form.prnMinHours) > 0) && 'Số giờ lớn hơn 0',
          prnMax24h: !(Number(form.prnMax24h) >= 1) && 'Ít nhất 1 lần',
          prnThreshold:
            form.prnThreshold.trim() !== '' &&
            !Number.isFinite(Number(form.prnThreshold.replace(',', '.'))) &&
            'Nhập số, ví dụ 38.5',
        }),
      }
    : {}
  // Q-513: lô sẽ tự gắn vào thuốc đang dùng nên phải khớp hết thuốc đó; khác thì báo ngay tại ô, chưa cần bấm lưu
  const orderMed = matchingOrder ? medications.find((m) => m.id === matchingOrder.medicationId) : null
  const differ = (key, label, expected) =>
    norm(form[key]) !== '' &&
    norm(expected) !== '' &&
    norm(form[key]) !== norm(expected) &&
    `Khác ${label} với thuốc ${matchingOrder.id} ${orderMed.name} (${expected.trim()})`
  const mismatchErrors = orderMed
    ? {
        customActiveIngredient: differ('customActiveIngredient', 'hoạt chất', orderMed.activeIngredientText),
        dosageForm: differ('dosageForm', 'dạng thuốc', orderMed.dosageForm),
        route: differ('route', 'đường dùng', matchingOrder.route || orderMed.defaultRoute),
        unit: differ('unit', 'đơn vị', orderMed.usageUnit),
      }
    : {}
  const mismatch = Object.values(mismatchErrors).some(Boolean)
  const fieldErrors = { ...mismatchErrors }
  for (const [k, v] of Object.entries(requiredErrors)) if (v) fieldErrors[k] = v
  const fieldsBad = Object.values(fieldErrors).some(Boolean)
  const invalid = (f) => (fieldErrors[f] ? true : undefined)
  const errorOf = (f) => fieldErrors[f] && <FieldError>{fieldErrors[f]}</FieldError>

  function handleNameChange(val) {
    const trimmed = val.trim().toLowerCase()
    // Chọn thuốc cụ đang dùng: điền đúng thông tin của thuốc đó để lô khớp đơn (cùng thuốc, cùng hàm lượng)
    const current = form.hasPrescription && trimmed ? currentMeds.filter((m) => m.name?.trim().toLowerCase() === trimmed) : []
    if (current.length === 1) {
      const med = current[0]
      set({
        customName: val,
        medicationId: String(med.id),
        concentration: med.concentration || '',
        unit: med.usageUnit || form.unit,
        dosageForm: med.dosageForm || form.dosageForm,
        route: med.defaultRoute || form.route,
        customActiveIngredient: med.activeIngredientText || form.customActiveIngredient,
      })
      return
    }
    const exactMed = trimmed
      ? medications.find((m) => m.active !== false && m.name?.trim().toLowerCase() === trimmed)
      : null
    if (exactMed) {
      set({
        customName: val,
        medicationId: String(exactMed.id),
        concentration: form.concentration || exactMed.concentration || '',
        unit: exactMed.usageUnit || form.unit,
        dosageForm: exactMed.dosageForm || form.dosageForm,
        route: exactMed.defaultRoute || form.route,
        customActiveIngredient: form.customActiveIngredient || exactMed.activeIngredientText || '',
      })
    } else {
      set({ customName: val, medicationId: '' })
    }
  }

  async function submit(event, another = false) {
    event.preventDefault()
    setSubmitted(true)
    if (missing || mismatch) return
    setSaving(true)
    setProblem(null)
    try {
      const unitTrimmed = form.unit.trim()
      const routeTrimmed = form.route.trim() || 'Uống'
      const matchedMed =
        form.medicationId &&
        medications.find(
          (m) =>
            String(m.id) === String(form.medicationId) &&
            m.name?.trim().toLowerCase() === form.customName.trim().toLowerCase() &&
            (!m.concentration || m.concentration.trim().toLowerCase() === form.concentration.trim().toLowerCase()),
        )
      const body = {
        ...(matchedMed && { medicationId: Number(matchedMed.id) }),
        customName: form.customName.trim(),
        ...(form.customActiveIngredient.trim() && { customActiveIngredient: form.customActiveIngredient.trim() }),
        concentration: form.concentration.trim(),
        ...(form.dosageForm.trim() && { dosageForm: form.dosageForm.trim() }),
        ...(routeTrimmed && { route: routeTrimmed }),
        quantity: Number(form.quantity),
        unit: unitTrimmed,
        expiryDate: form.expiryDate,
        hasPrescription: form.hasPrescription,
        deliverer: {
          type: 'FAMILY_MEMBER',
          fullName: form.deliverer.trim(),
          ...(form.relationship.trim() && { relationship: form.relationship.trim() }),
        },
        receivedAt: new Date().toISOString(),
        ...(willCreatePrn && {
          prnOrder: {
            dosage: Number(form.prnDosage),
            route: routeTrimmed,
            prescriptionType: 'PRN',
            minIntervalMinutes: Math.round(Number(form.prnMinHours) * 60),
            maxDosesPer24h: Number(form.prnMax24h),
            indication: form.prnIndication.trim(),
            ...(form.prnMeasure && { requiredMeasurements: [form.prnMeasure] }),
            ...(form.prnMeasure &&
              form.prnThreshold.trim() && {
                measurementConditions: [{ metric: form.prnMeasure, minValue: Number(form.prnThreshold.replace(',', '.')) }],
              }),
            ...(form.prnNeedsDoctor && { requiresDoctorAgreement: true }),
            startedAt: new Date().toISOString(),
            endedAt: form.expiryDate,
            medicationSource: 'FAMILY_SENT',
            prescriber: { type: 'FAMILY', prescriberName: form.deliverer.trim(), prescribedAt: todayVN() },
            ...(prnCheck?.issues?.length > 0 && {
              issueConfirmations: prnCheck.issues.map((i) => ({ issueCode: i.issueCode, reason: prnReasons[i.issueCode].trim() })),
            }),
          },
        }),
        ...(willSendReconcile && {
          // Q-518: loại phiếu do backend chọn theo hồ sơ (Đang tiếp nhận: phiếu "Mới tiếp nhận"; còn lại: đối chiếu toa mới)
          reconciliationOrder: {
            facilityName: form.facilityName.trim(),
            prescriberName: form.prescriberName.trim(),
            prescribedAt: form.prescribedAt,
            comparisonSource: 'Thuốc kèm toa gia đình gửi',
            ...(form.nurseNote.trim() && { nurseNote: form.nurseNote.trim() }),
            newPrescription: {
              ...(matchedMed && { medicationId: Number(matchedMed.id) }),
              customMedicationName: form.customName.trim(),
              customConcentration: form.concentration.trim(),
              ...(form.dosageForm.trim() && { customDosageForm: form.dosageForm.trim() }),
              customUsageUnit: unitTrimmed,
              ...(form.customActiveIngredient.trim() && { customActiveIngredient: form.customActiveIngredient.trim() }),
              dosage: Number(form.dosage),
              route: routeTrimmed,
              prescriptionType: 'PERIODIC',
              frequency: { type: 'TIMED_SLOTS', timedSlots: parsedSlots },
              startedAt: `${form.startedDate}T00:00:00+07:00`,
              ...(form.endedAt && { endedAt: form.endedAt }),
              medicationSource: 'FAMILY_SENT',
              prescriber: {
                type: 'EXTERNAL',
                facilityName: form.facilityName.trim(),
                prescriberName: form.prescriberName.trim(),
                prescribedAt: form.prescribedAt,
              },
              ...(form.nurseNote.trim() && { instructionNote: form.nurseNote.trim() }),
              ...(prnCheck?.issues?.length > 0 && {
                issueConfirmations: prnCheck.issues.map((i) => ({ issueCode: i.issueCode, reason: prnReasons[i.issueCode].trim() })),
              }),
            },
          },
        }),
      }
      // POST tiếp nhận trả 201 không có nội dung (api-006): câu báo theo điều form đã biết, backend làm cùng quy tắc
      await receiveBatch(residentId, body, key.current)
      const doneMessage =
          matchingOrder && allChecksPass
          ? `Đã tiếp nhận ${form.customName.trim()} và gắn vào thuốc ${form.hasPrescription ? 'theo đơn' : 'dùng khi cần'} đang dùng của ${resident}.`
          : willCreatePrn
            ? `Đã tiếp nhận ${form.customName.trim()} và lập đơn dùng khi cần cho ${resident}: dùng được ngay.`
          : willSendReconcile && canAdmission
            ? `Đã tiếp nhận ${form.customName.trim()}: thuốc vào phiếu đối chiếu khi vào viện, chờ Bác sĩ xác nhận.`
          : willSendReconcile
            ? `Đã tiếp nhận ${form.customName.trim()} và gửi phiếu đối chiếu toa mới cho Bác sĩ.`
            : !form.hasPrescription && allChecksPass
              ? `Đã đưa ${form.customName.trim()} vào Tủ thuốc khi cần (Sẵn sàng) của ${resident}.`
              : `Đã tiếp nhận thuốc ${form.customName.trim()} của ${resident}.`
      const names = [...received, form.customName.trim()]
      if (another) {
        // Giữ người giao, quan hệ, có toa, thông tin toa; xóa phần của thuốc vừa lưu
        setReceived(names)
        setForm((f) => ({ ...f, ...drugDefaults() }))
        setSubmitted(false)
        setPrnCheck(null)
        setPrnReasons({})
        key.current = crypto.randomUUID()
        setSaving(false)
        await onSavedOne?.(doneMessage)
        return
      }
      await onDone(names.length > 1 ? `Đã tiếp nhận ${names.length} thuốc cho ${resident}: ${names.join(', ')}.` : doneMessage)
    } catch (error) {
      if (error?.problem?.errorCode === 'ISSUES_REQUIRE_CONFIRMATION' || error?.problem?.issues?.length) {
        setPrnCheck({ issues: error.problem.issues ?? [], reviewItems: [] })
        key.current = crypto.randomUUID()
      }
      setProblem(problemOf(error))
      setSaving(false)
    }
  }

  // Ô tự điền theo danh mục khi chọn tên thuốc: bấm vào là chọn hết để gõ thay, không gõ nối vào giá trị có sẵn
  const selectAll = (e) => e.target.select()
  const text = (id, label, field, extra = {}) => (
    <Field data-invalid={invalid(field)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={form[field]} onChange={(e) => set({ [field]: e.target.value })} className="h-11" aria-invalid={invalid(field)} {...extra} />
      {errorOf(field)}
    </Field>
  )

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetHeader>
        <SheetTitle className="type-title">Tiếp nhận lô thuốc gia đình gửi</SheetTitle>
        <SheetDescription>Cho {resident}. Hệ thống tự lưu thông tin thuốc mới và kiểm tra trùng hoạt chất, dị ứng.</SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-3 overflow-y-auto px-4">
        {received.length > 0 && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
            {`Đã tiếp nhận trong lượt này: ${received.join(', ')}`}
          </p>
        )}
        <ProblemAlert problem={problem} />
        <datalist id="fm-med-list">
          {medications
            .filter((m) => m.active !== false)
            .map((m) => (
              <option key={m.id} value={m.name}>
                {[m.concentration, m.activeIngredientText].filter(Boolean).join(' · ')}
              </option>
            ))}
        </datalist>
        <datalist id="fm-current-list">
          {currentMeds.map((m) => (
            <option key={m.id} value={m.name}>
              {[m.concentration, m.activeIngredientText].filter(Boolean).join(' · ')}
            </option>
          ))}
        </datalist>
        <datalist id="fm-ingredient-list">
          {allergens.map((a) => (
            <option key={a.id ?? a.name} value={a.name} />
          ))}
        </datalist>
        <datalist id="fm-conc-list">
          {CONCENTRATION_PRESETS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <datalist id="fm-unit-list">
          {UNIT_PRESETS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <datalist id="fm-form-list">
          {DOSAGE_FORM_PRESETS.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
        <datalist id="fm-route-list">
          {ROUTE_PRESETS.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <datalist id="fm-rel-list">
          {RELATIONSHIP_PRESETS.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <datalist id="fm-deliverer-list">
          {familyContacts.map((c) => (
            <option key={c.familyMemberId ?? c.fullName} value={c.fullName}>
              {c.representative ? `${c.fullName} (Người đại diện)` : c.fullName}
            </option>
          ))}
        </datalist>

        <fieldset className="flex flex-col gap-2 rounded-lg border p-3">
          <legend className="px-1 type-label">Phân loại thuốc tiếp nhận</legend>
          <label
            className={cn(
              'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors',
              !form.hasPrescription ? 'border-[#24496f] bg-sky-50/70 dark:bg-sky-950/30' : 'border-slate-200 hover:bg-slate-50',
            )}
          >
            <input
              type="radio"
              name="fm-has-prescription"
              className="mt-0.5 shrink-0"
              checked={!form.hasPrescription}
              onChange={() => set({ hasPrescription: false })}
            />
            <span>
              <strong className="block text-slate-900 dark:text-slate-100">1. Thuốc khi cần (PRN)</strong>
              <span className="text-muted-foreground">
                Thuốc không kê đơn gia đình gửi phòng khi có triệu chứng (hạ sốt, giảm đau…): ghi luôn hướng dẫn dùng của
                gia đình, lưu xong là dùng được.
              </span>
            </span>
          </label>
          <label
            className={cn(
              'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors',
              form.hasPrescription ? 'border-[#24496f] bg-sky-50/70 dark:bg-sky-950/30' : 'border-slate-200 hover:bg-slate-50',
            )}
          >
            <input
              type="radio"
              name="fm-has-prescription"
              className="mt-0.5 shrink-0"
              checked={form.hasPrescription}
              onChange={() => set({ hasPrescription: true })}
            />
            <span>
              <strong className="block text-slate-900 dark:text-slate-100">2. Gửi thêm thuốc đang dùng (theo đơn)</strong>
              <span className="text-muted-foreground">Cùng thuốc, cùng hàm lượng với thuốc đang dùng: lô gắn ngay. Có đơn thuốc mới thì nhập ở tab Nhận đơn thuốc mới.</span>
            </span>
          </label>
          {matchingOrder && allChecksPass && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              Cụ đang dùng thuốc {matchingOrder.id} {form.customName.trim()} ({form.hasPrescription ? 'theo đơn' : 'dùng khi cần'}): lô
              gắn vào thuốc đó và <strong>Được sử dụng</strong> ngay.
            </div>
          )}
        </fieldset>

        <Field data-invalid={invalid('customName')}>
          <FieldLabel htmlFor="fm-name">Tên thuốc *</FieldLabel>
          <Input
            id="fm-name"
            list={form.hasPrescription ? 'fm-current-list' : 'fm-med-list'}
            placeholder={form.hasPrescription ? 'Chọn thuốc cụ đang dùng' : 'Nhập tên thuốc (VD: Paracetamol, Efferalgan…)'}
            value={form.customName}
            onChange={(e) => handleNameChange(e.target.value)}
            className="h-11"
            aria-invalid={invalid('customName')}
          />
          <FieldDescription>
            {form.hasPrescription
              ? currentMeds.length
                ? 'Chọn thuốc cụ đang dùng: hàm lượng, đơn vị, dạng thuốc tự điền theo thuốc đó.'
                : 'Cụ chưa có thuốc theo đơn đang dùng. Có đơn thuốc mới thì nhập ở tab Nhận đơn thuốc mới.'
              : 'Có thể gõ thuốc bất kỳ hoặc chọn từ thuốc đã tiếp nhận trước đó.'}
          </FieldDescription>
          {errorOf('customName')}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field data-invalid={invalid('customActiveIngredient')}>
            <FieldLabel htmlFor="fm-ingredient">Hoạt chất chính</FieldLabel>
            <Input
              id="fm-ingredient"
              list="fm-ingredient-list"
              placeholder="VD: Paracetamol, Amlodipin…"
              value={form.customActiveIngredient}
              onChange={(e) => set({ customActiveIngredient: e.target.value })}
              onFocus={selectAll}
              className="h-11"
              aria-invalid={invalid('customActiveIngredient')}
            />
            {errorOf('customActiveIngredient')}
          </Field>
          {text('fm-conc', 'Hàm lượng *', 'concentration', { placeholder: '500 mg', list: 'fm-conc-list', onFocus: selectAll })}
          <Field data-invalid={invalid('dosageForm')}>
            <FieldLabel htmlFor="fm-form">Dạng thuốc</FieldLabel>
            <Input
              id="fm-form"
              list="fm-form-list"
              placeholder="Viên nén"
              value={form.dosageForm}
              onChange={(e) => set({ dosageForm: e.target.value })}
              onFocus={selectAll}
              className="h-11"
              aria-invalid={invalid('dosageForm')}
            />
            {errorOf('dosageForm')}
          </Field>
          <Field data-invalid={invalid('route')}>
            <FieldLabel htmlFor="fm-route">Đường dùng</FieldLabel>
            <Input
              id="fm-route"
              list="fm-route-list"
              placeholder="Uống"
              value={form.route}
              onChange={(e) => set({ route: e.target.value })}
              onFocus={selectAll}
              className="h-11"
              aria-invalid={invalid('route')}
            />
            {errorOf('route')}
          </Field>
          {text('fm-qty', 'Số lượng lúc nhận *', 'quantity', { inputMode: 'decimal' })}
          {text('fm-unit', 'Đơn vị *', 'unit', { placeholder: 'viên', list: 'fm-unit-list', onFocus: selectAll })}
          {text('fm-exp', 'Hạn dùng *', 'expiryDate', { type: 'date' })}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {text('fm-deliverer', 'Người giao *', 'deliverer', { placeholder: 'Tên người thân / người giao', list: 'fm-deliverer-list' })}
          <Field>
            <FieldLabel htmlFor="fm-rel">Quan hệ</FieldLabel>
            <Input id="fm-rel" value={form.relationship} onChange={(e) => set({ relationship: e.target.value })} placeholder="Con..." list="fm-rel-list" className="h-11" />
          </Field>
        </div>



        {!form.hasPrescription && allChecksPass && !matchingOrder && (
          <fieldset className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
            <legend className="px-1 type-label text-emerald-950 dark:text-emerald-100">Hướng dẫn dùng của gia đình</legend>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={form.makePrnOrder}
                onChange={(e) => set({ makePrnOrder: e.target.checked })}
              />
              Lập đơn dùng khi cần ngay (bỏ chọn nếu gia đình chưa hướng dẫn, lô chờ lập đơn sau)
            </label>
            {form.makePrnOrder && (
              <>
                <Field data-invalid={invalid('prnIndication')}>
                  <FieldLabel htmlFor="fm-prn-indication">Dùng khi nào *</FieldLabel>
                  <Input
                    id="fm-prn-indication"
                    value={form.prnIndication}
                    onChange={(e) => set({ prnIndication: e.target.value })}
                    placeholder="Ví dụ: sốt từ 38.5°C; đau đầu"
                    aria-invalid={invalid('prnIndication')}
                  />
                  <FieldDescription>
                    Ghi đúng lời gia đình. Mỗi ý cách nhau bằng dấu chấm phẩy; khi ghi lần dùng sẽ chọn nhanh từ các ý này.
                  </FieldDescription>
                  {errorOf('prnIndication')}
                </Field>
                <div className="grid grid-cols-3 gap-3">
                  <Field data-invalid={invalid('prnDosage')}>
                    <FieldLabel htmlFor="fm-prn-dosage">Liều mỗi lần ({form.unit || 'viên'})</FieldLabel>
                    <Input id="fm-prn-dosage" inputMode="decimal" value={form.prnDosage} onChange={(e) => set({ prnDosage: e.target.value })} aria-invalid={invalid('prnDosage')} />
                    {errorOf('prnDosage')}
                  </Field>
                  <Field data-invalid={invalid('prnMinHours')}>
                    <FieldLabel htmlFor="fm-prn-min">Cách ít nhất (giờ)</FieldLabel>
                    <Input id="fm-prn-min" inputMode="decimal" value={form.prnMinHours} onChange={(e) => set({ prnMinHours: e.target.value })} aria-invalid={invalid('prnMinHours')} />
                    {errorOf('prnMinHours')}
                  </Field>
                  <Field data-invalid={invalid('prnMax24h')}>
                    <FieldLabel htmlFor="fm-prn-max">Tối đa / 24 giờ</FieldLabel>
                    <Input id="fm-prn-max" inputMode="numeric" value={form.prnMax24h} onChange={(e) => set({ prnMax24h: e.target.value })} aria-invalid={invalid('prnMax24h')} />
                    {errorOf('prnMax24h')}
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field>
                    <FieldLabel htmlFor="fm-prn-measure">Đo trước khi dùng</FieldLabel>
                    <select
                      id="fm-prn-measure"
                      value={form.prnMeasure}
                      onChange={(e) => set({ prnMeasure: e.target.value, ...(e.target.value ? {} : { prnThreshold: '' }) })}
                      className="h-9 rounded-md border bg-background px-2 text-xs"
                    >
                      <option value="">Không cần đo</option>
                      {MEASUREMENTS.map((m) => (
                        <option key={m.code} value={m.code}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {form.prnMeasure && (
                    <Field data-invalid={invalid('prnThreshold')}>
                      <FieldLabel htmlFor="fm-prn-threshold">Dùng khi từ (không bắt buộc)</FieldLabel>
                      <Input
                        id="fm-prn-threshold"
                        inputMode="decimal"
                        value={form.prnThreshold}
                        onChange={(e) => set({ prnThreshold: e.target.value })}
                        placeholder="Ví dụ 38.5"
                        aria-invalid={invalid('prnThreshold')}
                      />
                      {errorOf('prnThreshold')}
                    </Field>
                  )}
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={form.prnNeedsDoctor}
                    onChange={(e) => set({ prnNeedsDoctor: e.target.checked })}
                  />
                  Cần Bác sĩ đồng ý trước mỗi lần dùng
                </label>
                <FieldDescription>
                  Dưới ngưỡng vẫn dùng được nếu Bác sĩ đồng ý (hệ thống chỉ cảnh báo). Người hướng dẫn: {form.deliverer.trim() || 'người giao thuốc'}, hôm nay. Dùng tới hạn dùng của lô. Chỉ
                  thuốc không kê đơn trong danh mục.
                </FieldDescription>
                <IssueConfirmations
                  check={prnCheck}
                  reasons={prnReasons}
                  onReason={(code, reason) => setPrnReasons((r) => ({ ...r, [code]: reason }))}
                />
              </>
            )}
          </fieldset>
        )}

        {needsNewRx && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            Cụ chưa dùng thuốc nào cùng tên, cùng hàm lượng. Thuốc theo đơn mới (đơn khám, giấy ra viện) nhập cả đơn ở tab{' '}
            <strong>Nhận đơn thuốc mới</strong> (Q-520).
          </div>
        )}

        {submitted && (missing || mismatch) && (
          <FieldError>
            {needsNewRx
              ? 'Thuốc theo đơn chưa có trong Thuốc của cụ: nhập ở tab Nhận đơn thuốc mới.'
              : fieldsBad
                ? 'Còn ô thiếu hoặc sai: xem các ô tô đỏ ở trên.'
                : 'Ghi lý do xác nhận cho cảnh báo ở trên để lưu.'}
          </FieldError>
        )}
      </div>
      <SheetFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Hủy
        </Button>
        <Button type="button" variant="outline" className="h-11" disabled={saving} onClick={(e) => submit(e, true)}>
          Lưu và tiếp nhận thuốc khác
        </Button>
        <Button type="submit" className="h-11" disabled={saving}>
          Lưu tiếp nhận
        </Button>
      </SheetFooter>
    </form>
  )
}

function ActionForm({ action, batch, residentId, recipients, prescriptions, medications, onDone, onClose }) {
  const [selected, setSelected] = useState([])
  const [packagingRecognizable, setPackaging] = useState(true)
  const [contacts, setContacts] = useState([])
  const [form, setForm] = useState({
    reason: '',
    note: '',
    quantity: '',
    recipientId: '',
    witness: '',
    kind: 'FAMILY_REQUEST',
    representativeId: '',
    requestMethod: '',
  })
  const [submitted, setSubmitted] = useState(false)
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const key = useRef(crypto.randomUUID())
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  useEffect(() => {
    if (action !== 'RETURN') return
    let alive = true
    // Người đã rời viện: người nhận lấy theo danh sách chờ hoàn trả (Q-536)
    ;(recipients ? Promise.resolve(recipients) : loadRecipientContacts(residentId)).then(
      (list) => alive && setContacts(list),
      () => alive && setContacts([]),
    )
    return () => {
      alive = false
    }
  }, [action, residentId, recipients])

  const invalid = {
    USE: selected.length === 0 || failed(batch),
    HOLD: !form.reason.trim(),
    STOP: !form.reason.trim(),
    RETURN: !(Number(form.quantity) >= 0 && form.quantity !== '') || !form.recipientId || !form.witness.trim(),
    DISPOSE:
      !(Number(form.quantity) >= 0 && form.quantity !== '') ||
      !form.witness.trim() ||
      !form.reason.trim() ||
      (form.kind === 'FAMILY_REQUEST' && (!form.representativeId || !form.requestMethod.trim())),
    LOW: false,
    DEPLETED: false,
  }[action]

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (invalid) return
    setSaving(true)
    setProblem(null)
    const k = key.current
    try {
      if (action === 'USE') await confirmUse(batch, prescriptions, selected, packagingRecognizable, k)
      else if (action === 'HOLD') await holdOnly(batch.id, form.reason, k)
      else if (action === 'STOP') await stopUse(batch.id, form.reason, k)
      else if (action === 'RETURN') {
        const recipient = contacts.find((c) => String(c.familyMemberId) === form.recipientId)
        await returnBatch(batch.id, { quantity: form.quantity, witness: form.witness, recipient: { familyMemberId: recipient.familyMemberId, fullName: recipient.fullName } }, k)
      }
      else if (action === 'DISPOSE') await disposeBatch(batch.id, form, k)
      else if (action === 'LOW') await notifyRunningLow(batch.id, form.note, k)
      else await markDepleted(batch.id, k)
      await onDone(`${LABEL[action]}: ${nameOf(batch, medications)}.`)
    } catch (error) {
      setProblem(problemOf(error))
      setSaving(false)
    }
  }

  const field = (id, label, name, props = {}) => (
    <Field data-invalid={(submitted && !String(form[name]).trim() && true) || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={form[name]} onChange={(e) => set({ [name]: e.target.value })} className="h-11" {...props} />
    </Field>
  )

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetHeader>
        <SheetTitle className="type-title">{LABEL[action]}</SheetTitle>
        <SheetDescription>
          {[
            [nameOf(batch, medications), batch.concentration].filter(Boolean).join(' '),
            batch.quantity != null && `${batch.quantity} ${batch.unit || ''}`.trim(),
            batch.expiryDate && `Hạn ${batch.expiryDate}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-3 overflow-y-auto px-4">
        <ProblemAlert problem={problem} />
        {action === 'USE' && (
          <>
            {failed(batch) && <FieldError>Thuốc có mục kiểm tra tiếp nhận không đạt, không thể xác nhận sử dụng.</FieldError>}
            {(() => {
              const list = batch.medicationId
                ? prescriptions.filter((p) => p.medicationId === batch.medicationId)
                : prescriptions
              return (
                <fieldset className="flex flex-col gap-2">
                  <legend className="type-label">Đơn nguồn gia đình gửi cùng thuốc</legend>
                  {list.length === 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                      {`Chưa có đơn ${nameOf(batch, medications)} hiệu lực. Vui lòng đối chiếu toa hoặc nhờ Bác sĩ chỉ định dùng khi cần.`}
                    </div>
                  )}
                  {list.map((p) => {
                    const v = prescriptionView({
                      prescription: p,
                      medication: medications.find((m) => m.id === p.medicationId),
                    })
                    const summary = [
                      v.drug,
                      v.typeLabel,
                      v.frequencyText,
                      v.dose && `Liều ${v.dose}`,
                      v.indication,
                      v.status,
                      `Thuốc ${p.id}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                    return (
                      <label key={p.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200/80 px-2.5 py-2 type-body-sm hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
                        <input
                          type="checkbox"
                          className="mt-1 shrink-0"
                          checked={selected.includes(p.id)}
                          onChange={(e) => setSelected(e.target.checked ? [...selected, p.id] : selected.filter((x) => x !== p.id))}
                        />
                        <span className="leading-snug">{summary}</span>
                      </label>
                    )
                  })}
                  {submitted && selected.length === 0 && <FieldError>Chọn ít nhất một đơn</FieldError>}
                </fieldset>
              )
            })()}
            <label className="flex cursor-pointer items-center gap-2 type-body-sm">
              <input type="checkbox" checked={packagingRecognizable} onChange={(e) => setPackaging(e.target.checked)} />
              Bao bì nhận diện được thuốc
            </label>
          </>
        )}
        {(action === 'HOLD' || action === 'STOP') && (
          <Field data-invalid={(submitted && !form.reason.trim() && true) || undefined}>
            <FieldLabel htmlFor="fm-reason">Lý do</FieldLabel>
            <Textarea id="fm-reason" rows={3} value={form.reason} onChange={(e) => set({ reason: e.target.value })} />
          </Field>
        )}
        {action === 'LOW' && (
          <Field>
            <FieldLabel htmlFor="fm-note">Ghi chú gửi gia đình (không bắt buộc)</FieldLabel>
            <Textarea id="fm-note" rows={2} value={form.note} onChange={(e) => set({ note: e.target.value })} />
            <FieldDescription>Hệ thống thông báo người thân mức Trung bình và ghi vào lịch sử lô (Q-393).</FieldDescription>
          </Field>
        )}
        {action === 'DEPLETED' && <p className="type-body-sm">Lô chuyển Đã dùng hết và gỡ liên kết đơn.</p>}
        {action === 'RETURN' && (
          <>
            {field('fm-rq', 'Số lượng đếm thực tế lúc trả', 'quantity', { inputMode: 'decimal' })}
            <Field data-invalid={(submitted && !form.recipientId && true) || undefined}>
              <FieldLabel htmlFor="fm-recipient">Người nhận</FieldLabel>
              <select id="fm-recipient" value={form.recipientId} onChange={(e) => set({ recipientId: e.target.value })} className={select}>
                <option value="">Chọn người thân</option>
                {contacts.map((c) => (
                  <option key={c.familyMemberId} value={c.familyMemberId}>
                    {c.fullName}
                  </option>
                ))}
              </select>
              {submitted && !form.recipientId && <FieldError>Chọn người nhận</FieldError>}
            </Field>
            {field('fm-witness', 'Người chứng kiến', 'witness')}
          </>
        )}
        {action === 'DISPOSE' && (
          <>
            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="fm-kind">Loại hủy</FieldLabel>
              <select id="fm-kind" value={form.kind} onChange={(e) => set({ kind: e.target.value })} className={select}>
                <option value="FAMILY_REQUEST">Theo yêu cầu gia đình</option>
                <option value="EXPIRED" disabled={!batch.expiryDate || batch.expiryDate >= todayVN()}>
                  Do hết hạn dùng
                </option>
              </select>
            </div>
            {form.kind === 'FAMILY_REQUEST' && (
              <>
                {field('fm-rep', 'Mã người đại diện yêu cầu', 'representativeId', { inputMode: 'numeric' })}
                {field('fm-method', 'Hình thức yêu cầu', 'requestMethod', { placeholder: 'Gọi điện, văn bản…' })}
              </>
            )}
            {field('fm-dq', 'Số lượng đếm thực tế', 'quantity', { inputMode: 'decimal' })}
            {field('fm-dwitness', 'Người chứng kiến', 'witness')}
            <Field data-invalid={(submitted && !form.reason.trim() && true) || undefined}>
              <FieldLabel htmlFor="fm-dreason">Lý do</FieldLabel>
              <Textarea id="fm-dreason" rows={2} value={form.reason} onChange={(e) => set({ reason: e.target.value })} />
            </Field>
          </>
        )}
        {submitted && invalid && action !== 'USE' && <FieldError>Nhập đủ các ô bắt buộc</FieldError>}
      </div>
      <SheetFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button type="submit" className="h-11" disabled={saving}>
          {action === 'DISPOSE' ? 'Xác nhận hủy' : LABEL[action]}
        </Button>
      </SheetFooter>
    </form>
  )
}

export function FamilyMedicationPanel({ role, canRecord, onSaved, onReconcile, onOpenOrder, initialResident = null, onResidentChange }) {
  const isDoctor = role === 'DOCTOR'
  const canDecide = canRecord || isDoctor
  const [resident, setResident] = useState(initialResident)
  const [data, setData] = useState(null)
  const [problem, setProblem] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [prescribing, setPrescribing] = useState(null)
  const [extras, setExtras] = useState({ medications: [], allergens: [], resident: null })
  const [selectedBatchId, setSelectedBatchId] = useState(null)
  const [leftovers, setLeftovers] = useState([])

  useEffect(() => {
    if (!canRecord) return
    let cancelled = false
    loadLeftovers().then((items) => !cancelled && setLeftovers(items))
    return () => {
      cancelled = true
    }
  }, [canRecord])

  const load = useCallback(async (id, left) => {
    try {
      setData(await loadFamilyMedications(id, left))
      setProblem(null)
    } catch (error) {
      setData({ batches: [], prescriptions: [] })
      setProblem(problemOf(error))
    }
  }, [])

  useEffect(() => {
    if (!resident) return
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải lô khi chọn người cao tuổi
    load(resident.id, resident.left)
    const pending = loadFamilyMedicationExtras(resident.id)
    pending.medications.then((medications) => !cancelled && setExtras((e) => ({ ...e, medications })))
    pending.allergens.then((allergens) => !cancelled && setExtras((e) => ({ ...e, allergens })))
    pending.resident.then((profile) => !cancelled && setExtras((e) => ({ ...e, resident: profile })))
    return () => {
      cancelled = true
    }
  }, [resident, load])

  const name = resident?.personalInfo?.fullName ?? `người cao tuổi #${resident?.id}`
  const selectedBatch = (data?.batches ?? []).find((b) => b.id === selectedBatchId) ?? null

  // Sau mỗi lệnh: tải lại lô và danh mục thuốc (thuốc mới vừa vào danh mục khi tiếp nhận)
  async function reload() {
    loadMedicationCatalog().then((medications) => setExtras((e) => ({ ...e, medications })))
    await load(resident.id, resident.left)
  }

  async function done(message) {
    setSheet(null)
    onSaved(message)
    if (resident.left) {
      const items = await loadLeftovers()
      setLeftovers(items)
      // Trả hết thì người đó ra khỏi phạm vi: bỏ chọn, không tải lại lô
      if (!items.some((i) => i.residentId === resident.id)) {
        setData(null)
        setResident(null)
        return
      }
    }
    await reload()
  }

  // Thẻ đầy đủ của một lô: hiện trong khung chi tiết khi bấm một dòng của bảng
  const renderBatchCard = (b) => {
    const hasFailed = failed(b)
    return (
      <Card
        key={b.id}
        className="flex flex-col gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-slate-100 p-0 pb-3 dark:border-slate-800">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              {nameOf(b, extras.medications)}
            </span>
            <span className="text-xs text-slate-500">
              {b.concentration} • lúc nhận: <strong className="tabular-nums font-semibold text-slate-700 dark:text-slate-300">{b.quantity} {b.unit}</strong>
            </span>
            {b.customActiveIngredient && (
              <span className="text-[11px] text-slate-500">
                Hoạt chất: <strong className="font-medium text-slate-700 dark:text-slate-300">{b.customActiveIngredient}</strong>
              </span>
            )}
            <span className="text-[11px] text-slate-400 tabular-nums">
              Hạn dùng: {b.expiryDate}
            </span>
            <span className="mt-0.5">
              {b.hasPrescription ? (
                <Badge variant="outline" className="rounded-full border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300">
                  Theo đơn
                </Badge>
              ) : (
                <Badge variant="outline" className="rounded-full border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
                  Thuốc khi cần (PRN)
                </Badge>
              )}
            </span>
          </div>
          <BatchStatusBadge batch={b} />
        </CardHeader>

        <CardContent className="flex flex-1 flex-col gap-3 p-0 pt-1">
          {/* Hộp kiểm tra tiếp nhận 4 tiêu chí */}
          <div
            className={cn(
              'rounded-xl border p-3 text-xs',
              hasFailed
                ? 'border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200'
                : 'border-slate-100 bg-slate-50/70 text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300'
            )}
          >
            {b.intakeChecks ? (
              hasFailed ? (
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-amber-950 dark:text-amber-100">
                    Kiểm tra tiếp nhận: {CHECKS.map(([f, l]) => `${l} ${b.intakeChecks[f] ? 'đạt' : 'không đạt'}`).join('; ')}
                  </span>
                  <span className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                    Có mục không đạt: không thể chọn "Xác nhận sử dụng"
                  </span>
                </div>
              ) : (
                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                  ✓ Đạt kiểm tra tiếp nhận
                </span>
              )
            ) : (
              <span className="text-slate-500">Lô cũ chưa kiểm tra khi tiếp nhận.</span>
            )}
          </div>

          <div className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-300">
            <span>Dùng cho đơn:</span>
            <BoundOrders
              batch={b}
              prescriptions={data?.prescriptions ?? []}
              onOpenOrder={onOpenOrder && ((pid) => onOpenOrder(resident, pid))}
            />
          </div>

          {b.witness && (
            <div className="text-xs text-slate-500">
              Người chứng kiến: <strong className="text-slate-700 dark:text-slate-300">{b.witness}</strong>
            </div>
          )}

          {b.finalQuantity != null && (
            <div className="text-xs text-slate-500">
              Số đếm thực tế lúc trả, hủy: <strong className="tabular-nums text-slate-700 dark:text-slate-300">{b.finalQuantity}</strong>
            </div>
          )}

          {b.status === 'PENDING_RECONCILIATION' && !hasFailed && (() => {
            const matching = (data?.prescriptions ?? []).filter(
              (p) => p.status === 'ACTIVE' && (!b.medicationId || p.medicationId === b.medicationId),
            )
            if (matching.length > 0) {
              return (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                  Đã có đơn thuốc phù hợp đang Hiệu lực — bấm <strong>Xác nhận sử dụng</strong> để gắn lô này vào đơn.
                </div>
              )
            }
            return (
              <div
                className={cn(
                  'flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-2 text-xs',
                  b.hasPrescription
                    ? 'border-amber-200 bg-amber-50/60 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                    : 'border-sky-200 bg-sky-50/70 text-sky-950 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200',
                )}
              >
                <span>
                  {b.hasPrescription ? (
                    <>Thuốc theo đơn chưa gắn thuốc nào: nhập đơn ở tab Nhận đơn thuốc mới, hoặc Xác nhận sử dụng cho thuốc cụ đang dùng.</>
                  ) : (
                    <>Chưa có đơn dùng khi cần: bấm Lập đơn dùng khi cần để ghi hướng dẫn của gia đình.</>
                  )}
                </span>
                {onReconcile && b.hasPrescription !== false && (
                  <button
                    type="button"
                    onClick={() => onReconcile({ id: resident.id, name })}
                    className="font-bold text-sky-700 underline underline-offset-2 hover:text-sky-900 dark:text-sky-300"
                  >
                    Đi tới Đối chiếu thuốc
                  </button>
                )}
              </div>
            )
          })()}

          {/* Nút hành động: quyết định chuyên môn (USE, HOLD, STOP) mở cho cả Bác sĩ và Điều dưỡng (11.4); Điều dưỡng KHÔNG tự kê đơn PRN (Cách 1); Bác sĩ kê PRN ngay khi có triệu chứng */}
          {(() => {
            const hasMatchingOrder = (data?.prescriptions ?? []).some(
              (p) => p.status === 'ACTIVE' && (!b.medicationId || p.medicationId === b.medicationId),
            )
            const hidePrematureUse =
              canRecord &&
              b.status === 'PENDING_RECONCILIATION' &&
              !hasFailed &&
              !hasMatchingOrder &&
              (b.hasPrescription === true || b.hasPrescription === false)
            const cardActions = (ACTIONS[b.status] ?? []).filter(
              (a) => (CLINICAL_ACTIONS.has(a) ? canDecide : canRecord) &&
                !(a === 'USE' && hidePrematureUse) &&
                // Đã rời viện: chỉ hoàn trả hoặc hủy; lô đang dùng phải Ngừng sử dụng trước
                (!resident.left || a === 'RETURN' || a === 'DISPOSE' || a === 'STOP'),
            )
            // Q-512: đơn dùng khi cần lập theo hướng dẫn gia đình, Bác sĩ hoặc Điều dưỡng đều lập được
            const canDoctorPrescribePrn =
              canDecide &&
              !resident.left &&
              (b.status === 'PENDING_RECONCILIATION' || b.status === 'HOLD_ONLY') &&
              !hasFailed &&
              !b.hasPrescription
            if (cardActions.length === 0 && !canDoctorPrescribePrn) return null
            return (
              <div className="mt-auto flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                {canDoctorPrescribePrn && (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => setPrescribing(b)}
                    className="h-8.5 rounded-xl bg-[#24496f] px-3 text-xs font-bold text-white shadow-xs hover:bg-[#193552]"
                  >
                    Lập đơn dùng khi cần
                  </Button>
                )}
                {cardActions.map((a) => {
                  const isUse = a === 'USE'
                  const isDestructive = a === 'RETURN' || a === 'DISPOSE' || a === 'STOP'
                  const isHold = a === 'HOLD'
                  const isDisabled = isUse && hasFailed

                  return (
                    <Button
                      key={a}
                      variant={isUse ? 'default' : 'outline'}
                      size="sm"
                      disabled={isDisabled}
                      onClick={() => setSheet({ type: a, batch: b })}
                      className={cn(
                        'h-8.5 rounded-xl px-3 text-xs font-bold shadow-xs transition-all',
                        isUse && 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs',
                        isHold &&
                          'border-sky-300 text-sky-900 bg-sky-50/50 hover:bg-sky-100 dark:border-sky-800 dark:text-sky-200 dark:bg-sky-950/30',
                        isDestructive &&
                          'border-red-200 text-red-700 bg-red-50/50 hover:bg-red-100 dark:border-red-900 dark:text-red-300 dark:bg-red-950/30',
                        !isUse &&
                          !isHold &&
                          !isDestructive &&
                          'border-slate-200 text-slate-700 bg-white hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:bg-slate-800',
                      )}
                    >
                      {LABEL[a]}
                    </Button>
                  )
                })}
              </div>
            )
          })()}
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      {/* Cột trái: Danh sách tối đa 8 người cao tuổi có phân trang */}
      <div className="w-full lg:w-80 lg:shrink-0">
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Danh sách người cao tuổi
            </h3>
          </div>
          <ResidentPicker onPick={(r) => (setData(null), setResident(r), onResidentChange?.(r))} selectedId={resident?.id} />
        </div>
        {leftovers.length > 0 && (
          <section
            aria-label="Đã rời viện, còn thuốc chưa trả"
            className="mt-4 flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/30"
          >
            <h3 className="text-sm font-bold text-foreground">Đã rời viện, còn thuốc chưa trả</h3>
            {leftovers.map((l) => (
              <Button
                key={l.residentId}
                type="button"
                variant="outline"
                aria-pressed={resident?.id === l.residentId}
                className="h-auto min-h-11 flex-col items-start gap-0 bg-card py-2 text-left"
                onClick={() => {
                  setData(null)
                  setResident({
                    id: l.residentId,
                    profileCode: l.profileCode,
                    personalInfo: { fullName: l.fullName },
                    recipients: l.recipients,
                    left: true,
                  })
                }}
              >
                <span className="font-semibold">{l.fullName}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{l.profileCode}</span>
              </Button>
            ))}
          </section>
        )}
      </div>

      {/* Cột phải: Banner cụ đang chọn, nút tiếp nhận lô mới và danh sách các lô thuốc */}
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <ProblemAlert problem={problem} />

        {/* Banner tóm tắt người cao tuổi đang chọn */}
        {resident && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <ResidentAvatar
                name={name}
                code={String(resident.id)}
                className="size-11 text-sm font-bold shadow-xs"
              />
              <div className="flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {name}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                    {resident.profileCode ?? `Mã #${resident.id}`}
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  Thuốc do người thân/gia đình gửi vào viện
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {data && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-bold text-sky-900 dark:bg-sky-950/40 dark:border-sky-800 dark:text-sky-200 shadow-xs">
                  <Package className="size-3.5 text-sky-600" />
                  <span className="tabular-nums">{data.batches?.length ?? 0}</span> lô thuốc
                </span>
              )}
              {canRecord && !resident.left && (
                <Button
                  onClick={() => setSheet({ type: 'RECEIVE' })}
                  className="h-9.5 gap-1.5 rounded-xl bg-[#24496f] hover:bg-[#193552] text-white px-4 text-xs font-bold shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5"
                >
                  <Plus className="size-4" />
                  Tiếp nhận lô thuốc mới
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Trạng thái chưa chọn người cao tuổi */}
        {!resident && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/50 p-12 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <div className="rounded-full bg-slate-100 p-3.5 dark:bg-slate-800">
              <Package className="size-6 text-slate-400" />
            </div>
            <h4 className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-200">
              Chưa chọn người cao tuổi
            </h4>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Chọn người cao tuổi từ danh sách bên trái để xem các lô thuốc gia đình gửi hoặc tiếp nhận lô thuốc mới.
            </p>
          </div>
        )}

        {resident && !data && !problem && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-xs text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            Đang tải thuốc gia đình gửi…
          </div>
        )}

        {resident && data?.batches.length === 0 && !problem && (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center text-xs text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            Người cao tuổi này chưa có lô thuốc gia đình gửi.
          </div>
        )}

        {/* Bảng lô thuốc gia đình gửi; bấm dòng mở khung chi tiết (mẫu Danh sách và khung chi tiết) */}
        {resident && (data?.batches?.length ?? 0) > 0 && (
          <DetailLayout
            open={Boolean(selectedBatch)}
            detailKey={selectedBatch?.id}
            onClose={() => setSelectedBatchId(null)}
            label="Chi tiết lô thuốc"
            renderDetail={({ Title, Description }) =>
              selectedBatch && (
                <div className="flex flex-col gap-3">
                  <Title className="sr-only">{`Lô ${selectedBatch.id} · ${nameOf(selectedBatch, extras.medications)}`}</Title>
                  <Description className="sr-only">Thuốc gia đình gửi</Description>
                  {renderBatchCard(selectedBatch)}
                </div>
              )
            }
          >
            <BatchTable
              key={resident.id}
              rows={data.batches}
              prescriptions={data.prescriptions ?? []}
              onOpenOrder={onOpenOrder && ((_, pid) => onOpenOrder(resident, pid))}
              medications={extras.medications}
              selectedId={selectedBatch?.id}
              onOpen={(b) => setSelectedBatchId(b.id)}
            />
          </DetailLayout>
        )}

        <Sheet open={!!sheet} onOpenChange={(open) => !open && setSheet(null)}>
          <SheetContent side="center" className="sm:max-w-lg">
            {sheet?.type === 'RECEIVE' && (
              <ReceiveForm
                residentId={resident.id}
                resident={name}
                residentStatus={resident.status}
                medications={extras.medications}
                allergens={extras.allergens}
                prescriptions={data?.prescriptions ?? []}
                onDone={done}
                onSavedOne={async (message) => {
                  onSaved(message)
                  await reload()
                }}
                onClose={() => setSheet(null)}
              />
            )}
            {sheet && sheet.type !== 'RECEIVE' && (
              <ActionForm
                key={`${sheet.type}-${sheet.batch.id}`}
                action={sheet.type}
                batch={sheet.batch}
                residentId={resident.id}
                recipients={resident.recipients}
                prescriptions={data?.prescriptions ?? []}
                medications={extras.medications}
                onDone={done}
                onClose={() => setSheet(null)}
              />
            )}
          </SheetContent>
        </Sheet>
        {resident && (
          <PrescriptionSheet
            open={!!prescribing}
            onOpenChange={(open) => !open && setPrescribing(null)}
            residentId={resident.id}
            resident={extras.resident ?? { name, allergies: [] }}
            medications={extras.medications}
            isDoctor={isDoctor}
            prefill={
              prescribing
                ? {
                    medicationId: prescribing.medicationId,
                    medicationName: prescribing.customName,
                    concentration: prescribing.concentration,
                    dosageForm: prescribing.dosageForm,
                    usageUnit: prescribing.unit,
                    route: prescribing.route,
                    activeIngredient: prescribing.customActiveIngredient,
                    prescriberType: 'FAMILY',
                    prescriberName: prescribing.deliverer?.fullName ?? '',
                    prescriptionType: 'PRN',
                    lockMedication: true,
                  }
                : undefined
            }
            confirmBatchLabel={
              prescribing && !failed(prescribing)
                ? 'Xác nhận lô thuốc này Được sử dụng ngay sau khi lưu đơn'
                : undefined
            }
            onSaved={async (message, created, opts) => {
              const batch = prescribing
              setPrescribing(null)
              if (batch && opts?.confirmBatch && created?.id && !failed(batch)) {
                try {
                  await confirmUse(batch, [created], [created.id], true, crypto.randomUUID())
                  await done('Đã lưu đơn và xác nhận lô thuốc Được sử dụng.')
                  return
                } catch (error) {
                  setProblem(problemOf(error))
                }
              }
              await done(message)
            }}
          />
        )}
      </div>
    </div>
  )
}
