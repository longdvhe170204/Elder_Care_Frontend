import { Fragment, useCallback, useEffect, useState } from 'react'
import { Calendar, CalendarPlus, Clock, FilePlus2, FileText, Pause, Play, Printer, RefreshCw, ShieldAlert, XCircle } from 'lucide-react'
import { getCatalogsByType } from '@/api/api001'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { AllergyNote } from '@/common/CareNotes'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { formatDate, formatDateTime } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { ChangeDosageSheet } from './ChangeDosageSheet'
import { CommandSheet } from './CommandSheet'
import { hhmm } from './doseRoundView'
import { DetailLayout } from '@/common/DetailLayout'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PrnActionSheets, PrnStatusSection } from './PrnActions'
import { PrnDoctorQueue } from './PrnDoctorQueue'
import { PrnOverview } from './PrnOverview'
import { measurementWithCondition } from './measurements'
import { loadPrescriptionBoard } from './prescriptions'
import { recordEffectiveness, recordPrn } from './prnApi'
import { STATUS_FILTERS, ingredientText } from './prescriptionView'
import { NewPrescriptionPanel } from './NewPrescriptionPanel'
import { ResidentPicker } from './ResidentPicker'
import { printMedicationList } from './printMedicationList'
import { OriginalPrescriptionDialog } from './OriginalPrescriptionDialog'

// Màn Đơn thuốc (spec 006 User Story 1; FR-004 → FR-017): bố cục Master-Detail 2 cột:
// - Cột trái: Tìm kiếm, phân trang tối đa 8 người và danh sách người cao tuổi.
// - Cột phải: Banner lâm sàng, thanh lọc trạng thái dạng pill, nút kê đơn nổi bật,
//   và lưới thẻ đơn thuốc với huy hiệu trạng thái và nút bấm thao tác trực quan.
// Viện không kê đơn nội bộ và không cấp thuốc (Q-461): Điều dưỡng nhập đơn dùng khi cần theo hướng dẫn gia đình, đơn
// theo toa ngoài đi qua phiếu đối chiếu; Bác sĩ đổi liều, tạm dừng, ngừng (BR-M07-05, BR-M07-07, BR-M07-33). Thẻ không viền đỏ (DESIGN.md 6.7).

const COMMAND_CONFIG = {
  SUSPEND: {
    label: 'Tạm dừng',
    Icon: Pause,
    className:
      'border-amber-300 bg-amber-50/80 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  },
  RESUME: {
    label: 'Tiếp tục',
    Icon: Play,
    className:
      'border-emerald-300 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  },
  RESUME_TEMPORARILY: {
    label: 'Tiếp tục tạm',
    Icon: Play,
    className:
      'border-emerald-300 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  },
  DISCONTINUE: {
    label: 'Ngừng',
    Icon: XCircle,
    className:
      'border-red-200 bg-red-50/80 text-red-700 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300',
  },
  EXTEND: {
    label: 'Gia hạn',
    Icon: CalendarPlus,
    className:
      'border-sky-300 bg-sky-50/80 text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200',
  },
}

const COMMAND_BUTTONS = [
  { command: 'SUSPEND', ...COMMAND_CONFIG.SUSPEND },
  { command: 'RESUME', ...COMMAND_CONFIG.RESUME },
  { command: 'RESUME_TEMPORARILY', ...COMMAND_CONFIG.RESUME_TEMPORARILY },
  { command: 'DISCONTINUE', ...COMMAND_CONFIG.DISCONTINUE },
  { command: 'EXTEND', ...COMMAND_CONFIG.EXTEND },
]

const STATUS_BADGE_STYLE = {
  'Hiệu lực': 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
  'Tạm dừng': 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
  'Đã ngừng': 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  'Chờ hiệu lực': 'bg-sky-50 text-sky-900 border-sky-300 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800',
  'Hết hạn': 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
}

const STATUS_DOT = {
  'Hiệu lực': 'bg-emerald-500',
  'Tạm dừng': 'bg-amber-500',
  'Đã ngừng': 'bg-slate-400',
  'Chờ hiệu lực': 'bg-sky-500',
  'Hết hạn': 'bg-rose-500',
}

function PrescriptionStatusBadge({ status }) {
  const style = STATUS_BADGE_STYLE[status] ?? 'bg-slate-100 text-slate-700 border-slate-300'
  const dot = STATUS_DOT[status] ?? 'bg-slate-400'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold shadow-xs tabular-nums',
        style,
      )}
    >
      <span className={cn('size-1.5 shrink-0 rounded-full', dot, status === 'Hiệu lực' && 'animate-pulse')} />
      {status}
    </span>
  )
}

// onReconcile(resident): mở chế độ Đối chiếu thuốc cho người đang chọn khi có đơn chờ đối chiếu (006 T074)
const PAGE_SIZE = 10

// Tình trạng dùng khi cần trên dòng bảng: việc cần làm trước (hết thuốc, chưa đủ giờ, chờ ghi hiệu quả)
function prnRowNote(order) {
  if (!order) return null
  if (!order.available) return 'Hết thuốc dùng được'
  if (!order.canAdministerNow) return order.earliest ? `Chưa đủ giờ, sớm nhất ${order.earliest}` : 'Chưa đủ giờ'
  if (order.awaitingEffect?.length > 0) return 'Chờ ghi hiệu quả'
  return null
}

// Đơn dùng khi cần (PRN) hay định kỳ: bảng lọc theo một loại, cột số lần dùng 24 giờ chỉ có ở thuốc khi cần
const isPrnRow = (p) => p.typeLabel === 'Khi cần (PRN)' || p.prescriptionType === 'PRN' || p.raw?.prescriptionType === 'PRN'

// Thuốc cùng một đơn: cùng mã nhóm (lập nhiều thuốc một lần) hoặc cùng giấy đơn tải lên (Nhận đơn thuốc mới)
const orderGroupKey = (p) =>
  p.prescriptionGroupId
    ? `g:${p.prescriptionGroupId}`
    : p.raw?.prescriber?.prescriptionFileId
      ? `f:${p.raw.prescriber.prescriptionFileId}`
      : `one:${p.id}`

// Xếp thuốc cùng đơn liền nhau để bảng hiện dạng cây theo đơn; đơn mới nhất (mã thuốc lớn nhất) lên đầu
function groupByOrder(list) {
  const groups = new Map()
  for (const p of list) {
    const key = orderGroupKey(p)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(p)
  }
  const newest = (items) => Math.max(...items.map((p) => Number(p.id) || 0))
  return [...groups.values()].sort((x, y) => newest(y) - newest(x)).flat()
}

function OrderGroupRow({ first, count, colSpan, onViewDoc }) {
  const prescriber = first.raw?.prescriber
  const info = [
    prescriber?.prescribedAt && `ngày ${formatDate(prescriber.prescribedAt)}`,
    first.prescriberText,
    `${count} thuốc`,
  ].filter(Boolean)
  return (
    <TableRow className="bg-slate-50/80 hover:bg-slate-50/80 dark:bg-slate-800/40">
      <TableCell colSpan={colSpan} className="py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <FileText className="size-4 text-[#24496f] dark:text-sky-300" aria-hidden="true" />
            Đơn · {info.join(' · ')}
          </span>
          {prescriber?.prescriptionFileId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-xl px-3 text-xs font-semibold"
              aria-label={`Xem đơn gốc của đơn ${count} thuốc`}
              onClick={() => onViewDoc(first)}
            >
              <FileText className="size-3.5" aria-hidden="true" />
              Đơn gốc
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  )
}

function PrescriptionTable({ rows, prnOrders, selectedId, canRecord, onOpen, onRecord, onViewDoc, prn = false }) {
  const sizes = new Map()
  for (const p of rows) sizes.set(orderGroupKey(p), (sizes.get(orderGroupKey(p)) ?? 0) + 1)
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Thuốc</TableHead>
            <TableHead>Loại</TableHead>
            <TableHead>Liều, giờ dùng</TableHead>
            <TableHead>{prn ? 'Dùng khi, chỉ định' : 'Chỉ định'}</TableHead>
            {prn && <TableHead>Đã dùng 24 giờ</TableHead>}
            <TableHead>Trạng thái</TableHead>
            <TableHead>
              <span className="sr-only">Thao tác</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p, i) => {
            const key = orderGroupKey(p)
            // Đơn có đơn gốc hoặc mã nhóm vẫn có dòng tiêu đề và thụt vào dù chỉ một thuốc; chỉ thuốc lẻ không có đơn mới phẳng
            const inGroup = sizes.get(key) > 1 || !key.startsWith('one:')
            const startsGroup = inGroup && orderGroupKey(rows[i - 1] ?? {}) !== key
            const order = prnOrders[p.id]
            const note = prnRowNote(order)
            const measure = p.measurements.map((m) => measurementWithCondition(m, p.measurementConditions)).join(', ')
            return (
              <Fragment key={p.id}>
              {startsGroup && <OrderGroupRow first={p} count={sizes.get(key)} colSpan={prn ? 7 : 6} onViewDoc={onViewDoc} />}
              <TableRow
                aria-selected={selectedId === p.id}
                className={cn('cursor-pointer align-top', selectedId === p.id && 'bg-sky-50/70 dark:bg-sky-950/30')}
                onClick={() => onOpen(p)}
              >
                <TableCell className={cn('min-w-40', inGroup && 'pl-8')}>
                  <button
                    type="button"
                    className="text-left font-bold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100"
                    onClick={(e) => {
                      e.stopPropagation()
                      onOpen(p)
                    }}
                  >
                    {p.drug}
                  </button>
                  <span className="block text-[11px] tabular-nums text-slate-500">
                    Thuốc {p.id}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">{p.typeLabel}</TableCell>
                <TableCell className="text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {p.dose} · {p.route}
                  </span>
                  <span className="block text-slate-600 dark:text-slate-400">
                    {p.frequencyText?.replace('Các mốc giờ:', '').trim()}
                  </span>
                </TableCell>
                <TableCell className="max-w-56 text-xs">
                  {p.indication && <span className="block text-slate-800 dark:text-slate-200">{p.indication}</span>}
                  {measure && <span className="block text-amber-800 dark:text-amber-300">Đo trước: {measure}</span>}
                </TableCell>
                {prn && (
                <TableCell className="whitespace-nowrap text-xs tabular-nums">
                  {order ? (
                    <>
                      {order.maxPer24h != null ? `${order.usesIn24h}/${order.maxPer24h}` : order.usesIn24h}
                      <span className="block text-slate-500">{order.lastUse ? `lần cuối ${order.lastUse}` : 'chưa dùng'}</span>
                    </>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </TableCell>
                )}
                <TableCell className="text-xs">
                  <PrescriptionStatusBadge status={p.status} />
                  {p.awaitingReconciliation && <span className="mt-1 block font-semibold text-amber-700">Chờ nhập đơn mới</span>}
                  {note && <span className="mt-1 block text-slate-600 dark:text-slate-400">{note}</span>}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                  {!inGroup && p.raw?.prescriber?.prescriptionFileId && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-xl px-3 text-xs font-semibold"
                      aria-label={`Xem đơn gốc của ${p.drug}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        onViewDoc(p)
                      }}
                    >
                      <FileText className="size-3.5" aria-hidden="true" />
                      Đơn gốc
                    </Button>
                  )}
                  {canRecord && order?.canAdministerNow && order.available && (
                    <Button
                      size="sm"
                      className="h-8 rounded-xl bg-[#24496f] px-3 text-xs font-bold text-white hover:bg-[#193552]"
                      onClick={(e) => {
                        e.stopPropagation()
                        onRecord(order)
                      }}
                    >
                      Ghi lần dùng
                    </Button>
                  )}
                  </div>
                </TableCell>
              </TableRow>
              </Fragment>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

export function PrescriptionPanel({
  role,
  canRecord = role === 'NURSING_STAFF',
  now,
  onSaved,
  focus,
  onResidentChange,
  canEnterNew = false,
  startNew = false,
}) {
  const isDoctor = role === 'DOCTOR'
  // Gộp tab "Nhận đơn thuốc mới" (D yêu cầu 2026-12-19): cột phải đổi thành form nhập đơn của cụ đang chọn
  const [enteringNew, setEnteringNew] = useState(canEnterNew && startNew)

  const [resident, setResident] = useState(focus?.resident ?? null)
  const [board, setBoard] = useState(null)
  const [problem, setProblem] = useState(null)
  const [statusFilter, setStatusFilter] = useState('Tất cả')
  const [typeFilter, setTypeFilter] = useState('PERIODIC')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState(focus?.prescriptionId ?? null)
  // D yêu cầu 2026-12-19: bỏ nút "Lập đơn dùng khi cần" ở đây; đơn dùng khi cần lập lúc tiếp nhận hoặc ở chi tiết lô của
  // tab Thuốc gia đình gửi (Q-512)
  const [changing, setChanging] = useState(null)
  const [commanding, setCommanding] = useState(null)
  const [recordingPrn, setRecordingPrn] = useState(null)
  const [effectingPrn, setEffectingPrn] = useState(null)
  // Thuốc đang mở popup xem đơn gốc (Q-520)
  const [viewingDoc, setViewingDoc] = useState(null)
  const [allergenMap, setAllergenMap] = useState(() => new Map())

  useEffect(() => {
    let cancelled = false
    getCatalogsByType({ path: { type: 'allergens' } })
      .then(({ data }) => {
        if (!cancelled && Array.isArray(data)) {
          setAllergenMap(new Map(data.map((a) => [a.id, a.name])))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const load = useCallback(async (id) => {
    try {
      setBoard(await loadPrescriptionBoard(id))
      setProblem(null)
    } catch (error) {
      setBoard({ prescriptions: [], medications: [], resident: null, prnOrders: {} })
      setProblem(problemOf(error))
    }
  }, [])

  function pick(r) {
    setEnteringNew(false)
    setResident(r)
    onResidentChange?.(r)
    setBoard(null)
    setProblem(null)
    setPage(1)
    setSelectedId(null)
    load(r.id)
  }

  // Đến từ cột "Dùng cho đơn" của tab Tiếp nhận thuốc: panel mới gắn với người cao tuổi, đơn chọn sẵn (state ban đầu), tải đơn
  useEffect(() => {
    if (!focus) return undefined
    let cancelled = false
    loadPrescriptionBoard(focus.resident.id)
      .then((b) => {
        if (cancelled) return
        setBoard(b)
        // Mở thẳng một thuốc khi cần: lọc sang Khi cần để dòng đó hiện trong bảng
        const target = (b.prescriptions ?? []).find((p) => p.id === focus.prescriptionId)
        if (target && isPrnRow(target)) setTypeFilter('PRN')
      })
      .catch((error) => !cancelled && setProblem(problemOf(error)))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function saved(message) {
    onSaved?.(message)
    await load(resident.id)
  }

  async function savePrn(order, entry) {
    await recordPrn(order, entry)
    setRecordingPrn(null)
    await saved(`Đã lưu lần dùng ${order.drug} lúc ${entry.time}.`)
  }

  async function savePrnEffect(order, use, text, key) {
    await recordEffectiveness(order, use.id, text, key)
    setEffectingPrn(null)
    await saved(`Đã ghi hiệu quả lần dùng ${order.drug} lúc ${use.time}.`)
  }

  const awaiting = (board?.prescriptions ?? []).filter((p) => p.awaitingReconciliation).length
  const residentName = resident?.personalInfo?.fullName ?? `người cao tuổi mã ${resident?.id}`
  const prescriptions = groupByOrder(
    (board?.prescriptions ?? []).filter((p) => {
      const matchStatus = statusFilter === 'Tất cả' || p.status === statusFilter
      const matchType = typeFilter === 'PRN' ? isPrnRow(p) : !isPrnRow(p)
      return matchStatus && matchType
    }),
  )
  const activeCount = (board?.prescriptions ?? []).filter((p) => p.status === 'ACTIVE' || p.status === 'Hiệu lực').length
  // Bảng đơn thuốc (mẫu Danh sách và khung chi tiết): 10 đơn mỗi trang, bấm dòng mở chi tiết và lệnh của đơn
  const totalPages = Math.max(1, Math.ceil(prescriptions.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedPrescriptions = prescriptions.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const selected = (board?.prescriptions ?? []).find((p) => p.id === selectedId) ?? null

    const renderCard = (p) => {
      // Tiếp tục tạm (BR-M07-28): Điều dưỡng cũng làm được với đơn bên ngoài, backend kiểm đơn nội bộ chỉ Bác sĩ (Q-413)
      const buttons = COMMAND_BUTTONS.filter(
        (b) => p.allowedCommands.includes(b.command) && (isDoctor || b.command === 'RESUME_TEMPORARILY'),
      )
      const canChange = isDoctor && p.allowedCommands.includes('CHANGE_DOSE')
      const prnOrder = board?.prnOrders?.[p.id]
      const med = (board?.medications ?? []).find((m) => m.id === p.raw?.medicationId)
      const ingredients = ingredientText(med?.allergenIds, allergenMap)
      return (
        <Card
          key={p.id}
          className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
        >
          <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-slate-100 p-4 pb-3 dark:border-slate-800">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                {p.drug}
              </span>
              {ingredients && (
                <span className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                  Hoạt chất: {ingredients}
                </span>
              )}
              <span className="text-xs text-slate-500 tabular-nums font-medium">
                Thuốc {p.id} · {p.typeLabel}
              </span>
            </div>
            <PrescriptionStatusBadge status={p.status} />
          </CardHeader>

          <CardContent className="flex flex-1 flex-col gap-3 p-4 pt-3">
            {/* Tầng 2: Thông tin cốt lõi khi phát thuốc (Liều + Giờ uống) */}
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {p.dose} · {p.route}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                <Clock className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                {p.frequencyText?.startsWith('Các mốc giờ:') ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.frequencyText
                      .replace('Các mốc giờ:', '')
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .sort()
                      .map((slot) => (
                        <span
                          key={slot}
                          className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-xs font-bold text-slate-800 tabular-nums shadow-2xs dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200"
                        >
                          {slot}
                        </span>
                      ))}
                  </div>
                ) : (
                  <span className="font-semibold">{p.frequencyText}</span>
                )}
              </div>
            </div>

            {/* Tầng 3: Cảnh báo an toàn lâm sàng */}
            {(p.critical || p.measurements.length > 0 || p.awaitingReconciliation) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {p.critical && (
                  <Badge variant="outline" className="rounded-full px-2.5 py-0.5 text-xs font-bold border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    Quan trọng về thời gian
                  </Badge>
                )}
                {p.measurements.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-bold text-amber-900 dark:bg-amber-950/40 dark:border-amber-900/50 dark:text-amber-200">
                    {`⚠️ Đo trước khi dùng: ${p.measurements.map((m) => measurementWithCondition(m, p.measurementConditions)).join(', ')}`}
                  </span>
                )}
                {p.awaitingReconciliation && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400">
                    <ShieldAlert className="size-3.5" />
                    Chờ đối chiếu thuốc
                  </span>
                )}
              </div>
            )}

            {/* Chỉ định, liên kết đơn & ghi chú */}
            <div className="flex flex-col gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              {p.indication && (
                <div>
                  <span className="font-semibold text-sky-700 dark:text-sky-400">Chỉ định: </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">{p.indication}</span>
                </div>
              )}
              {p.instructionNote && (
                <p className="italic text-slate-500 dark:text-slate-400">"{p.instructionNote}"</p>
              )}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {p.replacesId && (
                  <Badge variant="secondary" className="w-fit rounded-lg px-2 py-0.5 text-[11px] bg-slate-100 text-slate-700 font-semibold dark:bg-slate-800 dark:text-slate-300">
                    {`Thay thuốc ${p.replacesId} ${p.drug}`}
                  </Badge>
                )}
                {p.replacedById && (
                  <span className="text-[11px] text-slate-500">
                    Đã thay bằng thuốc <strong>{`${p.replacedById} ${p.drug}`}</strong>
                  </span>
                )}
                {p.raw?.prescriber?.prescriptionFileId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-lg px-2 text-[11px]"
                    onClick={(e) => {
                      e.stopPropagation()
                      setViewingDoc(p)
                    }}
                  >
                    Xem đơn gốc
                  </Button>
                )}
                {p.tempResumed && (
                  <span className="text-[11px] text-slate-500 italic">
                    Tiếp tục tạm theo giấy ra viện
                  </span>
                )}
              </div>
            </div>

            {/* Chân thông tin hiệu lực */}
            <div className="mt-auto flex items-center gap-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <Calendar className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span>
                {p.prescribedAt ? `Kê ngày ${p.prescribedAt.split('-').reverse().join('/')}, ` : p.startedAt ? `Hiệu lực từ ${formatDateTime(p.startedAt)}, ` : ''}
                {p.prescriberText}
              </span>
            </div>

            {prnOrder && (
              <PrnStatusSection
                compact
                order={prnOrder}
                canRecord={canRecord}
                onRecord={setRecordingPrn}
                onRecordEffect={(order, use) => setEffectingPrn({ order, use })}
              />
            )}

            {p.confirmedIssues.length > 0 && (
              <div className="flex flex-col gap-1 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
                <span className="flex items-center gap-1.5 font-bold">
                  <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
                  Đã xác nhận khi kê đơn:
                </span>
                {p.confirmedIssues.map((i) => (
                  <span key={i.issueCode} className="pl-5 text-[11px] font-medium">
                    • {i.text}
                  </span>
                ))}
              </div>
            )}
          </CardContent>

          {(buttons.length > 0 || canChange) && (
            <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-3 dark:border-slate-800 bg-slate-50/40">
              <div className="flex flex-wrap items-center gap-1.5">
                {buttons.map(({ command, label, Icon, className: btnClass }) => (
                  <Button
                    key={command}
                    variant="outline"
                    size="sm"
                    className={cn(
                      'h-8 gap-1 rounded-xl border px-2.5 text-xs font-bold shadow-xs transition-all hover:-translate-y-0.5',
                      btnClass,
                    )}
                    onClick={() => setCommanding({ command, prescription: p })}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {label}
                  </Button>
                ))}
              </div>
              {canChange && (
                <Button
                  size="sm"
                  className="h-8 gap-1.5 rounded-xl bg-[#24496f] hover:bg-[#193552] text-white px-3 text-xs font-bold shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5"
                  onClick={() => setChanging(p)}
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  Đổi liều
                </Button>
              )}
            </CardFooter>
          )}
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
          <ResidentPicker onPick={pick} selectedId={resident?.id} />
        </div>
      </div>

      {/* Cột phải: Banner cụ đang chọn, thanh lọc pill và lưới thẻ đơn thuốc */}
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        {enteringNew && resident ? (
          <NewPrescriptionPanel
            key={resident.id}
            embedded
            initialResident={resident}
            onCancel={() => setEnteringNew(false)}
            onDone={() => {
              setEnteringNew(false)
              load(resident.id)
            }}
          />
        ) : (
        <>
        <ProblemAlert problem={problem} />
        {isDoctor && <PrnDoctorQueue onSaved={onSaved} />}

        {/* Banner lâm sàng tóm tắt của người cao tuổi đang chọn */}
        {resident && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <ResidentAvatar
                name={resident.personalInfo?.fullName ?? ''}
                code={String(resident.id)}
                className="size-11 text-sm font-bold shadow-xs"
              />
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {residentName}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                    {resident.profileCode}
                  </span>
                </div>
                {board?.resident?.allergies?.length > 0 && (
                  <AllergyNote allergies={board.resident.allergies} />
                )}
              </div>
            </div>

            {board && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200 shadow-xs">
                <FileText className="size-3.5 text-emerald-600" />
                <span className="tabular-nums">{activeCount}</span> đơn thuốc đang hiệu lực
              </span>
            )}
          </div>
        )}

        {/* Thanh lọc trạng thái và Nút kê đơn mới */}
        {resident && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <ToggleGroup
              variant="default"
              size="sm"
              value={[statusFilter]}
              onValueChange={(val) => {
                if (val[0]) {
                  setStatusFilter(val[0])
                  setPage(1)
                }
              }}
              className="flex flex-wrap items-center gap-2"
              aria-label="Lọc theo trạng thái"
            >
              {STATUS_FILTERS.map((s) => {
                const isSelected = statusFilter === s
                const count = (board?.prescriptions ?? []).filter((p) => s === 'Tất cả' || p.status === s).length
                return (
                  <ToggleGroupItem
                    key={s}
                    value={s}
                    aria-label={s}
                    className={cn(
                      'inline-flex h-8.5 items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition-all shadow-xs border',
                      isSelected
                        ? 'bg-sky-100 text-sky-950 border-sky-400 ring-1 ring-sky-300 dark:bg-sky-950 dark:text-sky-200 dark:border-sky-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400',
                    )}
                  >
                    <span>{s}</span>
                    {board && (
                      <span className={cn('tabular-nums font-bold text-[11px]', isSelected ? 'text-sky-800 dark:text-sky-300' : 'text-slate-400')}>
                        ({count})
                      </span>
                    )}
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>

            <div className="flex flex-wrap items-center gap-2">
              {board && (
                <select
                  aria-label="Lọc theo loại đơn"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-9.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="PERIODIC">Loại: Định kỳ</option>
                  <option value="PRN">Loại: Khi cần (PRN)</option>
                </select>
              )}
              {canEnterNew && (
                <Button
                  onClick={() => setEnteringNew(true)}
                  className="h-9.5 gap-2 rounded-xl bg-[#24496f] hover:bg-[#193552] text-white px-4 text-xs font-bold shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5"
                >
                  <FilePlus2 className="size-4" aria-hidden="true" />
                  Nhận đơn thuốc mới
                </Button>
              )}
              {board && (
                <Button
                  variant="outline"
                  onClick={() =>
                    printMedicationList({
                      residentName,
                      profileCode: resident.profileCode,
                      allergies: (board.resident?.allergies ?? []).map((x) => x.name ?? x.label ?? String(x)),
                      prescriptions: board.prescriptions,
                    })
                  }
                  className="h-9.5 gap-2 rounded-xl border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 px-4 text-xs font-bold shadow-xs"
                >
                  <Printer className="size-4" aria-hidden="true" />
                  In danh sách thuốc mang đi khám
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Cảnh báo đơn chờ đối chiếu thuốc */}
        {awaiting > 0 && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-xs dark:border-amber-900/50 dark:bg-amber-950/40">
            <ShieldAlert className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
              {`${awaiting} thuốc của ${residentName} đang tạm dừng (trở về từ bệnh viện): bấm Nhận đơn thuốc mới để nhập giấy ra viện, hoặc Tiếp tục thuốc có căn cứ.`}
            </p>
          </div>
        )}

        {/* Trạng thái chưa chọn người cao tuổi */}
        {!resident && <PrnOverview onPick={(r) => (pick(r), setTypeFilter('PRN'))} />}

        {!resident && (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 p-12 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400">
              <FileText className="size-7" />
            </div>
            <h4 className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
              Chọn người cao tuổi từ danh sách
            </h4>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Chọn người cao tuổi ở danh sách bên trái để xem, theo dõi và quản lý các đơn thuốc.
            </p>
          </div>
        )}

        {resident && !board && !problem && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 text-center text-xs text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            Đang tải đơn thuốc…
          </div>
        )}

        {board && !problem && prescriptions.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 p-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <FileText className="mb-2 size-9 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Không có đơn thuốc nào</p>
            <p className="mt-0.5 text-xs text-slate-500">Đổi bộ lọc trạng thái hoặc nhập đơn mới.</p>
            {canEnterNew && (
              <Button type="button" className="mt-3 h-9 rounded-xl px-3 text-xs font-bold" onClick={() => setEnteringNew(true)}>
                <FilePlus2 className="size-4" aria-hidden="true" />
                Nhận đơn thuốc mới
              </Button>
            )}
          </div>
        )}

        {board && prescriptions.length > 0 && (
          <DetailLayout
            open={Boolean(selected)}
            detailKey={selected?.id}
            onClose={() => setSelectedId(null)}
            label="Chi tiết đơn thuốc"
            renderDetail={({ Title, Description }) =>
              selected && (
                <div className="flex flex-col gap-3">
                  <Title className="sr-only">{`Thuốc ${selected.id} · ${selected.drug}`}</Title>
                  <Description className="sr-only">{selected.typeLabel}</Description>
                  {renderCard(selected)}
                </div>
              )
            }
          >
            <PrescriptionTable
              rows={pagedPrescriptions}
              prnOrders={board?.prnOrders ?? {}}
              selectedId={selected?.id}
              canRecord={canRecord}
              onOpen={(p) => setSelectedId(p.id)}
              onRecord={setRecordingPrn}
              onViewDoc={setViewingDoc}
              prn={typeFilter === 'PRN'}
            />
            {prescriptions.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <span className="text-slate-500 font-medium">
                  Trang <strong className="text-slate-900 dark:text-slate-100">{safePage}</strong> / {totalPages} ({prescriptions.length} đơn)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-xl px-3 text-xs font-semibold"
                    disabled={safePage <= 1}
                    onClick={() => setPage((n) => Math.max(1, n - 1))}
                  >
                    Trước
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-xl px-3 text-xs font-semibold"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((n) => Math.min(totalPages, n + 1))}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </DetailLayout>
        )}
        </>
        )}
      </div>

      <ChangeDosageSheet
        prescription={changing}
        onClose={() => setChanging(null)}
        onDone={async (message) => {
          setChanging(null)
          await saved(message)
        }}
      />
      <CommandSheet
        target={commanding}
        onClose={() => setCommanding(null)}
        onDone={async (command, p) => {
          setCommanding(null)
          await saved(`Đã ${{ SUSPEND: 'tạm dừng', RESUME: 'tiếp tục', RESUME_TEMPORARILY: 'tiếp tục tạm', DISCONTINUE: 'ngừng', EXTEND: 'gia hạn' }[command]} đơn #${p.id} (${p.drug}).`)
        }}
      />
      <OriginalPrescriptionDialog order={viewingDoc} orders={board?.prescriptions ?? []} onClose={() => setViewingDoc(null)} />
      <PrnActionSheets
        recording={recordingPrn}
        effecting={effectingPrn}
        now={now ?? hhmm(new Date())}
        onCloseRecord={() => setRecordingPrn(null)}
        onCloseEffect={() => setEffectingPrn(null)}
        onSaveRecord={savePrn}
        onSaveEffect={savePrnEffect}
      />
    </div>
  )
}
