import { useCallback, useEffect, useState } from 'react'
import {
  CircleCheck,
  ClipboardCheck,
  FilePlus,
  Gauge,
  Hand,
  HandHelping,
  Play,
  Plus,
  Siren,
  UserPlus,
} from 'lucide-react'
import { getCareTasksById, postCareTasksByIdNotPerform, postCareTasksByIdRecord } from '@/api/api005'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { DetailLayout } from '@/common/DetailLayout'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { usePermissions } from '@/common/permissions/permissions'
import { formatDateTime } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { StaffSelectField } from '@/common/StaffSelectField'
import { CriticalCareSection } from '@/features/critical-care/CriticalCareSection'
import { FilterTabs } from '@/features/incidents/CaseFormParts'
import {
  CaseBadge,
  CaseBlock,
  CaseActionBar,
  CaseDialog,
  CaseFacts,
  CaseHeader,
  CaseMore,
  CasePage,
} from '@/features/incidents/CasePage'
import { IncidentTypeIcon, IncidentTypePicker } from '@/features/incidents/IncidentTypePicker'
import { STATUS_LABEL as INCIDENT_STATUS } from '@/features/incidents/incidentView'
import { loadOpenIncidents } from '@/features/incidents/incidents'
import { AssistButton, AssistSenderBlock, AssistStatus, ResidentSearch } from './AssistRequest'
import { EVENT_INCIDENT_TYPE, EVENT_LABEL, PLACE_LABEL } from './assistView'
import { Call115Panel } from './Call115Panel'
import { FixedButtonsEntry } from './FixedButtonsDialog'
import { ReportForm } from '@/features/incidents/ReportForm'
import { AlertFollowUps } from './AlertFollowUps'
import { PressedAlertPanel } from './PressedAlertPanel'
import { OverdueTaskChoice } from './OverdueTaskChoice'
import { TASK_CHOICE, choiceError, notPerformBody, recordBody } from './overdueTaskClose'
import { loadAlert, loadAlertBoard, loadIncidentTypes, receiveCreatedIncident, runAlertCommand } from './alerts'
import {
  LEVEL_LABEL,
  LEVEL_ORDER,
  isOpen,
  isUrgent,
  originLabel,
  alertTitle,
  isFixedButton,
  convertLocation,
  sortAlerts,
  statusLabel,
  timeChip,
  statusTone,
  handlerText,
  levelWhy,
} from './alertView'

// Màn Cảnh báo (spec 007 User Story 3, FR-027 → FR-036; T031 phần web): danh sách theo phạm vi đọc từ api-007
// `GET /alerts`, họ tên từ api-001. Nút lệnh chỉ theo `allowedCommands` backend trả (DESIGN.md 7.4); hạ từ Khẩn cấp,
// tiếp nhận của Quản lý viện ở Leo thang cấp 2 do backend quyết. Đóng cần kết quả, đổi mức cần lý do (FR-029).
// Q-418: nút Đóng chỉ hiện cho Trưởng tầng, Bác sĩ (backend trả trong allowedCommands). Q-419, FR-087: khi cảnh báo đang
// mở, nhân viên chăm sóc người đó ghi kết quả theo dõi; danh sách theo dõi hiện trong khung chi tiết.

const GROUPS = [
  ['open', 'Đang mở'],
  ['closed', 'Đã đóng'],
]

function AlertStatus({ alert }) {
  return <Badge variant={statusTone(alert)}>{statusLabel(alert)}</Badge>
}

const CHIP_TONE = {
  urgent: 'bg-destructive-subtle text-destructive',
  attention: 'bg-warning text-warning-foreground',
  neutral: 'bg-muted text-muted-foreground',
}

// Một dòng cảnh báo (đề xuất 2026-11-24, góp ý demo: quá nhiều chữ): biểu tượng loại, tên người, loại, một nhãn thời gian,
// đúng một nút chính. Vạch trái theo mức: đỏ khi Khẩn cấp hoặc đã leo thang tối đa, hổ phách khi Trung bình, xám khi Nhẹ
// (DESIGN.md 3.5). Bấm vào tên mở chi tiết (vùng bấm phủ cả dòng). onReconcile: cảnh báo "chưa đối chiếu thuốc" mở thẳng
// phiếu đối chiếu (006 T078), là lối chuyển màn, không phải lệnh trên cảnh báo
function AlertRow({ alert, name, busy, onReceive, onStart, onOpen, onReconcile }) {
  const urgent = isUrgent(alert)
  const commands = alert.allowedCommands ?? []
  // Người xử lý (không phải Quản lý viện) tiếp nhận xong thường xử lý ngay: một nút làm cả hai lệnh (FR-029 giữ hai trạng thái)
  const handler = commands.includes('activate-emergency')
  // Khẩn cấp: một chạm "Nhận" làm cả hai lệnh; cảnh báo thường giữ hai bước Tiếp nhận rồi Bắt đầu xử lý (BF-06)
  const oneTap = handler && alert.level === 'CRITICAL'
  const chip = timeChip(alert)
  const reconcile = onReconcile && alert.type === 'CHUA_DOI_CHIEU' && alert.residentId && isOpen(alert)
  return (
    <article
      aria-label={`${alertTitle(alert)}, ${name}`}
      className={cn(
        'relative flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-l-[6px] bg-card px-4 py-3',
        urgent ? 'border-l-destructive' : alert.level === 'MEDIUM' ? 'border-l-warning-foreground' : 'border-l-border',
      )}
    >
      <IncidentTypeIcon code={alert.type} />
      <div className="flex min-w-0 flex-1 basis-56 flex-col">
        <button
          type="button"
          id={`alert-row-${alert.id}`}
          onClick={() => onOpen(alert)}
          aria-label={`Chi tiết cảnh báo của ${name}`}
          className="text-left type-label outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {name}
        </button>
        <span className="type-body-sm text-muted-foreground">
          <span>
            {alertTitle(alert)}
            {alert.residentId == null && !isFixedButton(alert) && alert.floorName && `, ${alert.floorName}`}
          </span>
          {alert.eventType && EVENT_LABEL[alert.eventType] && (
            <span> · {[EVENT_LABEL[alert.eventType], PLACE_LABEL[alert.chosenPlace]].filter(Boolean).join(', ')}</span>
          )}
          {alert.occurrenceCount > 1 && <span> · {alert.occurrenceCount} lần gộp</span>}
        </span>
      </div>
      {chip && (
        <span
          className={cn('rounded-full px-3 py-1 type-caption font-semibold whitespace-nowrap', CHIP_TONE[chip.tone])}
        >
          {chip.text}
        </span>
      )}
      <div className="relative z-10 flex flex-wrap items-center gap-2">
        {reconcile && (
          <Button
            variant="outline"
            className="h-11"
            aria-label={`Mở đối chiếu thuốc của ${name}`}
            onClick={() => onReconcile(alert)}
          >
            Mở đối chiếu
          </Button>
        )}
        {commands.includes('receive') && (
          <Button
            variant={urgent ? 'default' : 'tonal'}
            className="h-11 px-5"
            disabled={busy}
            onClick={() => onReceive(alert, oneTap)}
            aria-label={oneTap ? `Nhận và xử lý cảnh báo của ${name}` : `Tiếp nhận cảnh báo của ${name}`}
          >
            {oneTap ? 'Nhận' : 'Tiếp nhận'}
          </Button>
        )}
        {commands.includes('start-handling') && (
          <Button
            variant="tonal"
            className="h-11"
            disabled={busy}
            onClick={() => onStart(alert)}
            aria-label={`Bắt đầu xử lý cảnh báo của ${name}`}
          >
            Bắt đầu xử lý
          </Button>
        )}
      </div>
    </article>
  )
}

// Chi tiết ở khung phải (cảnh báo nguy kịch mở cả trang): việc cần làm trước, thông tin sau; lệnh cần nhập kết quả hoặc lý do (Đóng, Đổi mức) mở hộp
const CRITICAL_CLOSE_MIN = 10
// Màn tự hỏi lại để thấy cảnh báo mới, cảnh báo vừa được người khác đóng mà không phải tải lại trang
const REFRESH_MS = 15000
// Bấm Tiếp nhận mà người khác đã nhận trước (409 hoặc 422): báo rõ rồi làm mới thay vì hiện lỗi (BF-06)
const takenByOther = (command, error) => [command].flat().includes('receive') && [409, 422].includes(error?.status)
// Yêu cầu hỗ trợ ghi Ngã hoặc Ngừng tim, ngất: thường phải ghi sự cố để theo dõi, nhắc khi đóng (chỉ nhắc, không chặn)
const FOLLOW_UP_EVENTS = ['FALL', 'CARDIAC_ARREST_OR_FAINTING']
const DIALOG_TITLE = {
  close: 'Đóng cảnh báo?',
  'close-false-alarm': 'Đóng là báo nhầm?',
  'convert-to-incident': 'Chuyển thành sự cố?',
  'activate-emergency': 'Kích hoạt khẩn cấp?',
  'change-level': 'Đổi mức',
  assign: 'Giao người phụ trách',
}
// Kết quả đóng hay gặp: bấm một ô là điền sẵn, sửa thêm được (đề xuất 2026-11-24: chọn thay vì gõ)
const CLOSE_RESULTS = ['Đã xử lý xong, cụ ổn định', 'Theo dõi tiếp trong ca', 'Báo nhầm, không có sự việc']
const DIALOG_HINT = {
  'convert-to-incident': 'Cảnh báo kết thúc ở đây, mọi việc tiếp theo làm ở sự cố.',
  'activate-emergency': 'Tạo ngay sự cố Khẩn cấp, báo Bác sĩ trực, Trưởng tầng và người liên hệ chính.',
  'change-level': 'Vẫn là cảnh báo, chưa tạo sự cố.',
}

function AlertDetail({ id, name, Title, tick = 0, onDone, onChanged, onNavigate }) {
  const [alert, setAlert] = useState(null)
  const [problem, setProblem] = useState(null)
  const [mode, setMode] = useState(null)
  const [text, setText] = useState('')
  const [falseAlarm, setFalseAlarm] = useState(false)
  const [level, setLevel] = useState('')
  const [incidentTypes, setIncidentTypes] = useState([])
  const [typeId, setTypeId] = useState('')
  const [staffId, setStaffId] = useState('')
  const [createdIncidentId, setCreatedIncidentId] = useState(null)
  const [blocked, setBlocked] = useState(null)
  const [openIncidents, setOpenIncidents] = useState([])
  const [target, setTarget] = useState(null)
  const [showAllLinks, setShowAllLinks] = useState(false)
  const [picked, setPicked] = useState(null)
  // Đóng cảnh báo chưa gắn ai: người đóng chọn cụ liên quan hoặc xác nhận không xác định
  const [noResident, setNoResident] = useState(false)
  const [location, setLocation] = useState('')
  const [addHelpers, setAddHelpers] = useState(true)
  const { can } = usePermissions()
  const [initialResponse, setInitialResponse] = useState('')
  // Đóng cảnh báo việc quá hạn: xử lý luôn việc đó (làm xong / không làm được / để sau)
  const [taskChoice, setTaskChoice] = useState({ choice: TASK_CHOICE.keep, reasonId: '' })
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    try {
      setAlert(await loadAlert(id))
    } catch (error) {
      setProblem(problemOf(error))
    }
  }, [id])

  useEffect(() => {
    let cancelled = false
    loadAlert(id).then(
      (data) => !cancelled && setAlert(data),
      (error) => !cancelled && setProblem(problemOf(error)),
    )
    return () => {
      cancelled = true
    }
  }, [id])

  // Lần hỏi lại của màn: cập nhật trạng thái, người đến giúp, tin nhắn mà không tính là thao tác của người dùng
  useEffect(() => {
    if (!tick) return undefined
    let cancelled = false
    loadAlert(id, { background: true }).then(
      (data) => !cancelled && setAlert(data),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [id, tick])

  if (!alert) {
    return problem ? <ProblemAlert problem={problem} /> : <Skeleton className="h-40 w-full" />
  }

  const commands = alert.allowedCommands ?? []
  const chip = timeChip(alert)
  const converting = mode === 'convert-to-incident' || mode === 'activate-emergency'
  const levelChoices = LEVEL_ORDER.filter((l) => l !== alert.level)
  // Đóng cảnh báo Khẩn cấp: kết quả phải nêu lý do không kích hoạt khẩn cấp, tối thiểu ít chữ để không đóng bằng "ok"
  // Nhân viên chăm sóc đóng và cảnh báo việc quá hạn cần lý do; dùng luôn dòng kết quả đã nhập
  const reasonNeeded =
    !can('INCIDENT_EMERGENCY', 'UPDATE') || ['OVERDUE_CARE_TASK', 'LOW_WATER_INTAKE'].includes(alert.type)
  const criticalClose = mode === 'close' && alert.level === 'CRITICAL' && !falseAlarm
  const textMissing = criticalClose ? text.trim().length < CRITICAL_CLOSE_MIN : !text.trim()
  const pressed = ['SOS', 'ASSIST_BUTTON'].includes(alert.origin)
  const waiting = alert.acknowledgementDeadline && ['NEW', 'ESCALATED'].includes(alert.status)
  const linkedIncidentId = createdIncidentId ?? alert.incidentId ?? null
  const mine = alert.pressedByMe === true
  const helpers = alert.helpers ?? []
  const residentId = picked?.id ?? null
  const followUpEvent = FOLLOW_UP_EVENTS.includes(alert.eventType)
  // Người xử lý (không phải Quản lý viện): tiếp nhận xong thường xử lý ngay nên một nút làm cả hai lệnh
  const handler = commands.includes('activate-emergency')
  const mayHandle = can('INCIDENT_EMERGENCY', 'UPDATE')
  // Chưa ở bước đóng được nhưng người xử lý đã làm xong: tiếp nhận, bắt đầu xử lý và đóng trong một lần (BF-06)
  const closeInOne =
    mayHandle &&
    !commands.includes('close') &&
    (commands.includes('receive') || commands.includes('start-handling')) &&
    alert.level !== 'CRITICAL' &&
    alert.criticalFlagId == null
  const oneTap = handler && alert.level === 'CRITICAL'
  // Thanh lệnh ở chân khung (đề xuất 2026-11-24, góp ý test demo): nút chính là bước kế tiếp của trạng thái; hai cách kết
  // thúc (chuyển sự cố, đóng) ngang nhau, người xử lý tự chọn. Kích hoạt khẩn cấp luôn thấy ở cảnh báo Khẩn cấp; lệnh ít
  // dùng gom vào "Thêm thao tác"
  const steps = [
    commands.includes('receive') && {
      icon: ClipboardCheck,
      label: oneTap ? 'Nhận và xử lý' : 'Tiếp nhận',
      hint: oneTap ? 'Báo đã nhận và bắt đầu xử lý ngay.' : 'Báo đã nhận để dừng leo thang.',
      primary: true,
      disabled: busy,
      onSelect: () =>
        oneTap
          ? quick(['receive', 'start-handling'], 'Đã tiếp nhận và bắt đầu xử lý')
          : quick('receive', 'Đã tiếp nhận cảnh báo'),
    },
    commands.includes('start-handling') && {
      icon: Play,
      label: 'Bắt đầu xử lý',
      hint: 'Chuyển sang Đang xử lý.',
      primary: true,
      disabled: busy,
      onSelect: () => quick('start-handling', 'Đã bắt đầu xử lý cảnh báo'),
    },
    commands.includes('assign') && {
      icon: UserPlus,
      label: 'Giao người phụ trách',
      hint: 'Người được giao nhận thông báo.',
      primary: true,
      onSelect: () => setMode('assign'),
    },
    commands.includes('join-help') && {
      icon: HandHelping,
      label: 'Tôi đến giúp',
      hint: 'Báo bạn đang tới phụ; người tiếp nhận vẫn lo chính.',
      disabled: busy,
      onSelect: () => quick('join-help', 'Đã báo bạn đến giúp'),
    },
    commands.includes('convert-to-incident') && {
      icon: FilePlus,
      label: 'Chuyển thành sự cố',
      hint: 'Cần ghi nhận chính thức để theo dõi, ghi diễn biến, chuyển viện.',
      onSelect: () => openConvert('convert-to-incident'),
    },
    closeInOne && {
      icon: CircleCheck,
      label: 'Đã xử lý, đóng',
      hint: 'Tiếp nhận, xử lý và đóng trong một bước, ghi kết quả.',
      onSelect: () => setMode('close'),
    },
    commands.includes('close') && {
      icon: CircleCheck,
      label: 'Đóng cảnh báo',
      hint: 'Đã xử lý xong, ghi kết quả.',
      onSelect: () => setMode('close'),
    },
    commands.includes('close-false-alarm') && {
      icon: CircleCheck,
      label: 'Báo nhầm, cụ bình thường',
      hint: 'Cụ bấm nhầm, bạn tới thấy bình thường: đóng ngay, Bác sĩ trực được báo.',
      onSelect: () => {
        setFalseAlarm(true)
        setMode('close')
      },
    },
    handler && {
      icon: Siren,
      label: 'Kích hoạt khẩn cấp',
      hint: 'Tạo ngay sự cố Khẩn cấp, báo Bác sĩ trực, Trưởng tầng, người liên hệ chính.',
      more: alert.level !== 'CRITICAL',
      onSelect: () => openConvert('activate-emergency'),
    },
    commands.includes('receive') &&
      handler && {
        icon: Hand,
        label: 'Chỉ tiếp nhận',
        hint: 'Báo đã nhận để dừng leo thang, xử lý sau.',
        more: true,
        disabled: busy,
        onSelect: () => quick('receive', 'Đã tiếp nhận cảnh báo'),
      },
    commands.includes('change-level') && {
      icon: Gauge,
      label: 'Đổi mức',
      hint: 'Nâng hoặc hạ mức, cần lý do. Vẫn là cảnh báo.',
      more: true,
      onSelect: () => setMode('change-level'),
    },
  ].filter(Boolean)
  const idleText =
    steps.length === 0 &&
    linkedIncidentId == null &&
    (!isOpen(alert)
      ? 'Cảnh báo đã đóng.'
      : mine
        ? 'Người tới nơi sẽ ghi kết quả. Bạn vẫn bổ sung, nhắn thêm được ở khối trên.'
        : 'Bạn chỉ xem được cảnh báo này.')

  function closeMode() {
    setMode(null)
    setFalseAlarm(false)
    setText('')
    setSubmitted(false)
    setProblem(null)
  }

  async function quick(command, message) {
    setBusy(true)
    try {
      for (const each of [command].flat()) await runAlertCommand(alert.id, each)
      await reload()
      onChanged(message, name)
    } catch (error) {
      if (takenByOther(command, error)) {
        // Người khác nhận trước vài giây: báo rõ và làm mới, nút Tiếp nhận biến mất (BF-06)
        setProblem(null)
        await reload().catch(() => null)
        onChanged('Đã có người nhận cảnh báo này, màn đã cập nhật', name)
      } else {
        setProblem(problemOf(error))
      }
    } finally {
      setBusy(false)
    }
  }

  function openConvert(next) {
    setMode(next)
    setTarget(null)
    setAddHelpers(true)
    // Yêu cầu hỗ trợ: điền sẵn nơi xảy ra và mô tả từ những gì người gửi đã chọn; người chuyển sửa được
    setLocation(convertLocation(alert, PLACE_LABEL))
    if (pressed) setText([EVENT_LABEL[alert.eventType], alert.placeNote].filter(Boolean).join(', '))
    // Cảnh báo thủ công mang mã loại sự cố: chọn sẵn đúng loại đó; yêu cầu hỗ trợ chọn theo "Chuyện gì" để chỉ còn bấm lưu
    loadIncidentTypes().then(
      (types) => {
        setIncidentTypes(types)
        const code = types.some((t) => t.code === alert.type) ? alert.type : EVENT_INCIDENT_TYPE[alert.eventType]
        const same = types.find((t) => t.code === code)
        if (same) setTypeId(String(same.id))
      },
      (error) => setProblem(problemOf(error)),
    )
    if (alert.residentId != null) loadOpenIncidents(alert.residentId).then(setOpenIncidents)
  }

  function pickResident(value) {
    setPicked(value)
    setTarget(null)
    setOpenIncidents([])
    if (value != null) loadOpenIncidents(value.id).then(setOpenIncidents)
  }

  // Cảnh báo Khẩn cấp (và Kích hoạt khẩn cấp) chỉ gắn được vào sự cố Khẩn cấp: sự cố mức thấp hơn chưa báo người (FR-029)
  const linkable = openIncidents.filter(
    (i) => i.level === 'CRITICAL' || (mode === 'convert-to-incident' && alert.level !== 'CRITICAL'),
  )
  const needsResident = converting && alert.residentId == null && residentId == null
  const needsTarget = converting && linkable.length > 0 && target == null
  const closingUnknown = mode === 'close' && alert.residentId == null
  const needsCloseResident = closingUnknown && residentId == null && !noResident
  const linking = converting && typeof target === 'number'

  // Gắn vào sự cố đang mở hoặc chuyển thành sự cố mới; ở lại chi tiết để thấy sự cố mang mã nào và mở được sang màn Sự cố
  async function convert(command, body) {
    setBusy(true)
    setProblem(null)
    try {
      const result = await runAlertCommand(alert.id, command, body)
      const created = result?.data?.incident ?? result?.data ?? null
      const incidentId = created?.id ?? body.existingIncidentId ?? null
      const taken = body.existingIncidentId ? false : await receiveCreatedIncident(created)
      setCreatedIncidentId(incidentId)
      setBlocked(null)
      setMode(null)
      await reload()
      const what = body.existingIncidentId
        ? 'Đã gắn vào sự cố'
        : command === 'activate-emergency'
          ? 'Đã kích hoạt khẩn cấp'
          : 'Đã chuyển thành sự cố'
      onChanged(
        `${what}${incidentId ? ` SC-${incidentId}` : ''}${taken ? ', bạn đang xử lý' : ''}`,
        picked?.name ?? name,
      )
      // Khẩn cấp: sang thẳng sự cố để thấy thẻ thông tin khẩn cấp và Gọi 115, không bắt tìm lại ở menu
      if (command === 'activate-emergency' && incidentId && onNavigate) onNavigate('incidents', { incidentId })
    } catch (error) {
      // FR-041: đang có sự cố Khẩn cấp mở mà chưa chọn cùng vụ hay khác vụ: chỉ ra sự cố đó, không tự gộp
      if (error?.problem?.errorCode === 'OPEN_EMERGENCY_INCIDENT_EXISTS' && error.problem.incidentId != null) {
        setBlocked({ incidentId: error.problem.incidentId, command, body })
        setMode(null)
      } else {
        setProblem(problemOf(error))
      }
    } finally {
      setBusy(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (converting) {
      if (needsResident || needsTarget || (!linking && !typeId)) return
      const helping = helpers.length > 0 ? { addHelpers } : {}
      await convert(
        mode,
        linking
          ? { existingIncidentId: target, ...helping }
          : {
              incidentTypeId: Number(typeId),
              ...(text.trim() && { description: text.trim() }),
              ...(initialResponse.trim() && { initialResponse: initialResponse.trim() }),
              ...(location.trim() && { location: location.trim() }),
              ...(residentId != null && { residentId }),
              ...(target === 'new' && { createDespiteOpen: true }),
              ...helping,
            },
      )
      return
    }
    if (textMissing || needsCloseResident || (mode === 'change-level' && !level) || (mode === 'assign' && !staffId))
      return
    if (mode === 'close' && taskSource && choiceError(taskChoice.choice, taskChoice.reasonId)) return
    setBusy(true)
    try {
      // Ghi việc quá hạn trước; ghi xong thì cảnh báo thường tự đóng theo việc, còn mở thì đóng tiếp ở dưới
      if (mode === 'close' && taskSource && taskChoice.choice !== TASK_CHOICE.keep) {
        const params = { path: { id: taskSource.sourceId }, headers: { 'Idempotency-Key': crypto.randomUUID() } }
        if (taskChoice.choice === TASK_CHOICE.done) await postCareTasksByIdRecord({ ...params, body: recordBody(text) })
        else await postCareTasksByIdNotPerform({ ...params, body: notPerformBody(taskChoice.reasonId, text) })
        const current = await loadAlert(alert.id).catch(() => null)
        if (current && current.status === 'CLOSED') {
          onDone('Đã ghi việc và đóng cảnh báo', name)
          return
        }
      }
      // Đóng một lần: làm nốt các bước còn thiếu trước khi đóng
      if (mode === 'close' && closeInOne) {
        if (commands.includes('receive')) await runAlertCommand(alert.id, 'receive')
        await runAlertCommand(alert.id, 'start-handling')
      }
      await runAlertCommand(
        alert.id,
        mode,
        mode === 'close'
          ? {
              resolution: text.trim(),
              ...(reasonNeeded && { reason: text.trim() }),
              ...(falseAlarm && { falseAlarm: true }),
              ...(closingUnknown && !noResident && residentId != null && { residentId }),
            }
          : mode === 'assign'
            ? { staffId: Number(staffId), note: text.trim() }
            : { newLevel: level, reason: text.trim() },
      )
      if (mode === 'close') {
        onDone('Đã đóng cảnh báo', name)
        return
      }
      // Đổi mức, giao người: cảnh báo vẫn mở nên ở lại chi tiết để làm tiếp
      closeMode()
      await reload()
      onChanged(
        mode === 'assign' ? 'Đã giao người phụ trách' : `Đã đổi mức sang ${LEVEL_LABEL[level].toLowerCase()}`,
        name,
      )
      setLevel('')
      setStaffId('')
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  // Cảnh báo quá hạn công việc: mở đúng việc ở Checklist ca
  const taskSource = (alert.sources ?? []).findLast((s) => s.sourceType === 'M04.TASK')
  async function openTask() {
    try {
      const { data } = await getCareTasksById({ path: { id: taskSource.sourceId } })
      onNavigate('care-tasks', { shiftId: data.shiftId, taskId: taskSource.sourceId })
    } catch (error) {
      setProblem(problemOf(error))
    }
  }

  return (
    <div className="@container flex flex-col gap-5">
      <CaseHeader
        code={alert.type}
        title={alertTitle(alert)}
        Title={Title}
        subtitle={[name, alert.residentId == null && alert.floorName].filter(Boolean).join(', ')}
        note={
          chip && (
            <span className={cn('self-start rounded-full px-3 py-1 type-caption font-semibold', CHIP_TONE[chip.tone])}>
              {chip.text}
            </span>
          )
        }
        badges={
          <>
            <CaseBadge label="Mức">
              <StatusBadge status={LEVEL_LABEL[alert.level]} />
            </CaseBadge>
            {/* Chờ nhận thì nhãn thời gian ở dưới đã nói trạng thái, không lặp */}
            {!waiting && (
              <CaseBadge label="Trạng thái">
                <AlertStatus alert={alert} />
              </CaseBadge>
            )}
          </>
        }
      />
      {problem && !mode && <ProblemAlert problem={problem} />}
      {blocked && (
        <Alert variant="attention" className="gap-3 p-4">
          <p>
            Người cao tuổi này đang có sự cố Khẩn cấp chưa đóng, mã <strong>SC-{blocked.incidentId}</strong>. Cùng vụ
            thì gắn cảnh báo vào sự cố đó; vụ khác (ví dụ một lần ngã khác) thì tạo sự cố riêng.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="h-11"
              disabled={busy}
              onClick={() => convert(blocked.command, { existingIncidentId: blocked.incidentId })}
            >
              Gắn vào sự cố SC-{blocked.incidentId}
            </Button>
            <Button
              variant="outline"
              className="h-11 text-foreground"
              disabled={busy}
              onClick={() => convert(blocked.command, { ...blocked.body, createDespiteOpen: true })}
            >
              Tạo sự cố riêng
            </Button>
            {onNavigate && (
              <Button
                variant="ghost"
                className="h-11 text-foreground"
                onClick={() => onNavigate('incidents', { incidentId: blocked.incidentId })}
              >
                Mở sự cố SC-{blocked.incidentId}
              </Button>
            )}
          </div>
        </Alert>
      )}
      {mode && (
        <CaseDialog
          title={falseAlarm ? DIALOG_TITLE['close-false-alarm'] : DIALOG_TITLE[mode]}
          description={
            falseAlarm ? 'Chỉ dùng khi cụ bình thường. Ghi một câu lý do; Bác sĩ trực sẽ được báo.' : DIALOG_HINT[mode]
          }
          problem={problem}
          onClose={closeMode}
        >
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            {mode === 'change-level' && (
              <Field data-invalid={(submitted && !level) || undefined}>
                <FieldLabel>Mức mới</FieldLabel>
                <ToggleGroup
                  variant="outline"
                  value={level ? [level] : []}
                  onValueChange={(n) => setLevel(n[0] ?? '')}
                  className="flex flex-wrap"
                >
                  {levelChoices.map((l) => (
                    <ToggleGroupItem key={l} value={l} className="h-11 px-4">
                      {LEVEL_LABEL[l]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {submitted && !level && <FieldError>Chọn mức mới</FieldError>}
              </Field>
            )}
            {mode === 'assign' && (
              <StaffSelectField
                id="alert-assignee"
                label="Người phụ trách"
                errorText="Chọn người phụ trách"
                positions={['Điều dưỡng', 'Trưởng tầng', 'Bác sĩ']}
                value={staffId}
                onChange={setStaffId}
                invalid={submitted && !staffId}
              />
            )}
            {closingUnknown && (
              <Field data-invalid={(submitted && needsCloseResident) || undefined}>
                <FieldLabel htmlFor="alert-close-resident">Người cao tuổi liên quan</FieldLabel>
                {!noResident && <ResidentSearch id="alert-close-resident" picked={picked} onPick={pickResident} />}
                <Button
                  type="button"
                  variant="outline"
                  aria-pressed={noResident}
                  className={cn('h-11 self-start px-3', noResident && 'border-2 border-primary bg-accent')}
                  onClick={() => setNoResident(!noResident)}
                >
                  Không xác định hoặc bấm nhầm
                </Button>
                {submitted && needsCloseResident && (
                  <FieldError>Chọn người cao tuổi, hoặc bấm "Không xác định hoặc bấm nhầm"</FieldError>
                )}
              </Field>
            )}
            {converting && alert.residentId == null && (
              <Field data-invalid={(submitted && needsResident) || undefined}>
                <FieldLabel htmlFor="alert-resident-search">Người cao tuổi</FieldLabel>
                <ResidentSearch id="alert-resident-search" picked={picked} onPick={pickResident} />
                {submitted && needsResident && <FieldError>Chọn người cao tuổi của yêu cầu này</FieldError>}
              </Field>
            )}
            {converting && linkable.length > 0 && (
              <Field data-invalid={(submitted && needsTarget) || undefined}>
                <FieldLabel>Đang có sự cố mở của người này</FieldLabel>
                <div className="flex flex-col gap-2" role="group" aria-label="Cùng vụ hay vụ khác">
                  {/* Cụ có nhiều sự cố mở: chỉ hiện 3 vụ gần nhất (và vụ đang chọn), còn lại ở "Xem thêm" */}
                  {[...linkable]
                    .sort((a, b) => b.id - a.id)
                    .filter((i, index) => showAllLinks || index < 3 || target === i.id)
                    .map((i) => (
                      <Button
                        key={i.id}
                        type="button"
                        variant="outline"
                        aria-pressed={target === i.id}
                        className={cn(
                          'h-auto min-h-11 justify-start rounded-lg px-4 py-2 text-left whitespace-normal',
                          target === i.id && 'border-2 border-primary',
                        )}
                        onClick={() => setTarget(i.id)}
                      >
                        Cùng vụ: gắn vào SC-{i.id}
                        {[
                          incidentTypes.find((t) => t.id === i.currentTypeId)?.name,
                          i.content?.discoveredAt && formatDateTime(i.content.discoveredAt),
                          INCIDENT_STATUS[i.status]?.toLowerCase(),
                        ]
                          .filter(Boolean)
                          .map((part) => `, ${part}`)
                          .join('')}
                      </Button>
                    ))}
                  {!showAllLinks && linkable.length > 3 && (
                    <Button type="button" variant="ghost" className="h-11" onClick={() => setShowAllLinks(true)}>
                      Xem thêm {linkable.length - 3} sự cố khác
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    aria-pressed={target === 'new'}
                    className={cn(
                      'h-auto min-h-11 justify-start rounded-lg px-4 py-2 text-left whitespace-normal',
                      target === 'new' && 'border-2 border-primary',
                    )}
                    onClick={() => setTarget('new')}
                  >
                    Vụ khác: tạo sự cố riêng
                  </Button>
                </div>
                {submitted && needsTarget && <FieldError>Chọn cùng vụ hay vụ khác</FieldError>}
              </Field>
            )}
            {converting && !linking && (
              <Field data-invalid={(submitted && !typeId) || undefined}>
                <FieldLabel>Loại sự cố</FieldLabel>
                <IncidentTypePicker
                  types={incidentTypes}
                  value={typeId}
                  onChange={setTypeId}
                  showDefaultLevel={false}
                />
                <p className="type-caption text-muted-foreground">
                  {mode === 'activate-emergency'
                    ? 'Sự cố sẽ ở mức Khẩn cấp.'
                    : `Sự cố sẽ ở mức ${LEVEL_LABEL[alert.level]}, theo mức của cảnh báo. Cần đổi thì dùng Đổi mức ở sự cố.`}
                </p>
                {submitted && !typeId && <FieldError>Chọn loại sự cố</FieldError>}
              </Field>
            )}
            {converting && !linking && (
              <Field>
                <FieldLabel htmlFor="alert-location">Nơi xảy ra (không bắt buộc)</FieldLabel>
                <Input
                  id="alert-location"
                  className="h-11"
                  maxLength={500}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </Field>
            )}
            {converting && helpers.length > 0 && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <Checkbox checked={addHelpers} onCheckedChange={(on) => setAddHelpers(on === true)} />
                <span className="type-body-sm">Thêm {helpers.join(', ')} vào người tham gia xử lý</span>
              </label>
            )}
            {converting && !linking && (
              <Field>
                <FieldLabel htmlFor="alert-initial-response">Xử lý ban đầu (không bắt buộc)</FieldLabel>
                <Textarea
                  id="alert-initial-response"
                  rows={2}
                  maxLength={2000}
                  value={initialResponse}
                  onChange={(e) => setInitialResponse(e.target.value)}
                />
              </Field>
            )}
            {mode === 'close' && followUpEvent && (
              <Alert role="note" variant="attention" className="gap-3 p-4">
                <p>
                  Yêu cầu này ghi "{EVENT_LABEL[alert.eventType]}". Sự việc như vậy thường phải ghi sự cố để theo dõi
                  sau, kể cả khi cụ có vẻ không sao.
                </p>
                {commands.includes('convert-to-incident') && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 self-start text-foreground"
                    onClick={() => {
                      closeMode()
                      openConvert('convert-to-incident')
                    }}
                  >
                    Chuyển thành sự cố
                  </Button>
                )}
              </Alert>
            )}
            {criticalClose && !followUpEvent && (
              <Alert role="note" variant="attention">
                Cảnh báo Khẩn cấp thường cần bấm "Kích hoạt khẩn cấp" hoặc "Chuyển thành sự cố". Chỉ đóng khi đã xác
                nhận không phải tình huống khẩn cấp thật.
              </Alert>
            )}
            {mode === 'close' && taskSource && (
              <OverdueTaskChoice
                taskId={taskSource.sourceId}
                value={taskChoice}
                onChange={setTaskChoice}
                onOpenTask={openTask}
                showError={submitted}
              />
            )}
            <Field hidden={linking} data-invalid={(!converting && submitted && textMissing) || undefined}>
              <FieldLabel htmlFor="alert-text">
                {converting
                  ? 'Mô tả (không bắt buộc)'
                  : mode === 'close'
                    ? criticalClose
                      ? 'Kết quả và lý do không kích hoạt khẩn cấp'
                      : 'Kết quả xử lý'
                    : mode === 'assign'
                      ? 'Ghi chú giao việc'
                      : 'Lý do đổi mức'}
              </FieldLabel>
              {mode === 'close' && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Kết quả hay gặp">
                  {CLOSE_RESULTS.map((result) => (
                    <Button
                      key={result}
                      type="button"
                      variant="outline"
                      aria-pressed={text === result}
                      className={cn('h-11 px-3', text === result && 'border-2 border-primary bg-accent')}
                      onClick={() => setText(result)}
                    >
                      {result}
                    </Button>
                  ))}
                </div>
              )}
              <Textarea
                id="alert-text"
                rows={3}
                maxLength={mode === 'close' ? (falseAlarm ? 190 : 200) : 2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-invalid={(!converting && submitted && textMissing) || undefined}
              />
              {!converting && submitted && textMissing && (
                <FieldError>
                  {mode === 'close'
                    ? criticalClose
                      ? `Nhập kết quả và lý do không kích hoạt khẩn cấp (ít nhất ${CRITICAL_CLOSE_MIN} ký tự)`
                      : 'Nhập kết quả xử lý'
                    : mode === 'assign'
                      ? 'Nhập ghi chú giao việc'
                      : 'Nhập lý do đổi mức'}
                </FieldError>
              )}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className="h-11" disabled={busy}>
                {linking
                  ? `Gắn vào SC-${target}`
                  : ({
                      close: 'Lưu và đóng cảnh báo',
                      'convert-to-incident': 'Lưu và chuyển sự cố',
                      'activate-emergency': 'Lưu và kích hoạt',
                      assign: 'Lưu và giao',
                    }[mode] ?? 'Lưu mức mới')}
              </Button>
              <Button type="button" variant="ghost" className="h-11" onClick={closeMode}>
                Quay lại
              </Button>
            </div>
          </form>
        </CaseDialog>
      )}
      {mine && isOpen(alert) && (
        <AssistSenderBlock
          alert={alert}
          onChanged={async (message) => {
            await reload()
            // Bổ sung có thể vừa gắn người cao tuổi: tên đang có là tên cũ
            onChanged(message, null)
          }}
          onDone={(message) => onDone(message, name)}
        />
      )}
      {pressed && (
        <Card>
          <CardContent>
            <PressedAlertPanel
              alert={alert}
              onChanged={reload}
              onAttached={async () => {
                await reload()
                // Cảnh báo vừa có người cao tuổi: tên đang có là tên cũ
                onChanged('Đã gắn người cao tuổi vào cảnh báo.', null)
              }}
            />
          </CardContent>
        </Card>
      )}
      <AlertFollowUps alert={alert} canRecord={commands.includes('follow-up')} onRecorded={reload} />
      {alert.type === 'CRITICAL_CONDITION' && alert.criticalFlagId != null && alert.residentId != null && (
        <CriticalCareSection
          residentId={alert.residentId}
          incidentId={alert.incidentId ?? null}
          defaultOpen
          onChanged={reload}
        />
      )}
      {linkedIncidentId != null && (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <p className="type-body">
              Đã chuyển thành sự cố <strong>SC-{linkedIncidentId}</strong>. Xử lý tiếp ở màn Sự cố.
            </p>
            {onNavigate && (
              <Button
                className="h-11 self-start"
                onClick={() => onNavigate('incidents', { incidentId: linkedIncidentId })}
              >
                Mở sự cố SC-{linkedIncidentId}
              </Button>
            )}
          </CardContent>
        </Card>
      )}
      <CaseBlock title="Thông tin cảnh báo">
        <CaseFacts
          rows={[
            ['Ghi nhận lúc', formatDateTime(alert.firstAt)],
            ['Mô tả', alert.description || undefined, true],
            ['Người xử lý', handlerText(alert)],
            ['Vì sao mức này', levelWhy(alert)],
            ['Kết quả', !isOpen(alert) ? alert.resolution || undefined : undefined, true],
            ['Người đóng', !isOpen(alert) ? alert.closedBy || undefined : undefined],
            [alert.chosenPlace ? 'Tầng của giường cụ' : 'Tầng', alert.floorName || undefined],
          ]}
        />
        {alert.noOnDutyDoctor && <p className="type-body-sm text-destructive">Không có bác sĩ trực</p>}
        {taskSource && isOpen(alert) && onNavigate && can('TASK_CHECKLIST', 'CONFIRM') && (
          <Button variant="outline" className="h-11 self-start" onClick={openTask}>
            Mở công việc quá hạn
          </Button>
        )}
        {!pressed && commands.includes('call-115') && (
          <div className="border-t pt-4">
            <Call115Panel subject="alerts" id={alert.id} />
          </div>
        )}
        {(alert.reports ?? []).length > 0 && (
          <section aria-label="Các lần báo sau" className="flex flex-col gap-2 border-t pt-4">
            <h3 className="type-caption text-muted-foreground">Các lần báo sau</h3>
            <ol className="flex flex-col gap-2 border-l-2 pl-3 type-body-sm">
              {alert.reports.map((r) => (
                <li key={`${r.at}:${r.reportedBy}`}>
                  <span className="text-muted-foreground tabular-nums">
                    {formatDateTime(r.at)}
                    {r.reportedBy && `, ${r.reportedBy}`}
                  </span>
                  <br />
                  {r.description}
                </li>
              ))}
            </ol>
          </section>
        )}
        <CaseMore>
          <CaseFacts
            rows={[
              ['Nguồn', isFixedButton(alert) ? 'Nút bấm tại chỗ' : originLabel(alert.origin)],
              ['Hạn tiếp nhận', waiting ? formatDateTime(alert.acknowledgementDeadline) : undefined],
              ['Lần gần nhất', alert.latestAt !== alert.firstAt ? formatDateTime(alert.latestAt) : undefined],
              ['Số lần gộp', alert.occurrenceCount > 1 ? String(alert.occurrenceCount) : undefined],
            ]}
          />
          {(alert.sources ?? []).length > 0 && (
            <section aria-label="Các lần ghi nhận" className="flex flex-col gap-2">
              <h3 className="type-caption text-muted-foreground">Các lần ghi nhận</h3>
              <ol className="flex flex-col gap-1.5 border-l-2 pl-3 type-body-sm">
                {alert.sources.map((s) => (
                  <li key={`${s.sourceType}:${s.sourceId}`} className="tabular-nums">
                    {formatDateTime(s.occurredAt)}, mức {LEVEL_LABEL[s.level]?.toLowerCase() ?? 'chưa ghi'}
                    {s.resolvedAt && `, nguồn đã xử lý ${formatDateTime(s.resolvedAt)}`}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </CaseMore>
      </CaseBlock>
      <CaseActionBar
        items={steps}
        note={idleText && <p className="type-body-sm text-muted-foreground">{idleText}</p>}
      />
    </div>
  )
}

// alertId: mở thẳng một cảnh báo (từ chi tiết sự cố "Mở cảnh báo gốc")
export function AlertsPage({ onNavigate, alertId = null } = {}) {
  const [board, setBoard] = useState(null)
  const [problem, setProblem] = useState(null)
  const [group, setGroup] = useState('open')
  const [openId, setOpenId] = useState(alertId)
  const [busy, setBusy] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [creating, setCreating] = useState(false)
  const [assist, setAssist] = useState(null)
  const [tick, setTick] = useState(0)
  const { can } = usePermissions()

  const load = useCallback(async () => {
    try {
      setBoard(await loadAlertBoard())
      setProblem(null)
    } catch (error) {
      setProblem(problemOf(error))
      setBoard((current) => current ?? { alerts: [], names: {} })
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    loadAlertBoard().then(
      (data) => !cancelled && setBoard(data),
      (error) => {
        if (cancelled) return
        setProblem(problemOf(error))
        setBoard({ alerts: [], names: {} })
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  // Tự làm mới mỗi REFRESH_MS và khi quay lại tab: cảnh báo mới, cảnh báo người khác vừa đóng hiện ra không cần tải lại
  useEffect(() => {
    const refresh = () => {
      loadAlertBoard({ background: true }).then(setBoard, () => {})
      setTick((n) => n + 1)
    }
    const timer = setInterval(refresh, REFRESH_MS)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (problem?.status === 403) return <PermissionDeniedState label="Cảnh báo" />

  const alerts = board?.alerts ?? []
  const nameOf = (a) => board?.names?.[a.residentId] ?? (a.residentId ? 'Người cao tuổi' : 'Chưa rõ người cao tuổi')
  // Yêu cầu hỗ trợ đang mở của chính mình đã có ở thanh "Yêu cầu hỗ trợ của bạn", không lặp ở danh sách
  const inGroup = alerts.filter((a) => (group === 'open' ? isOpen(a) && !a.pressedByMe : !isOpen(a)))
  const visible = sortAlerts(inGroup)
  // Đang mở chia hai nhóm theo việc cần làm: chưa ai nhận (cần tiếp nhận) và đã có người nhận (đang xử lý); đã đóng một nhóm
  const sections = (
    group === 'open'
      ? [
          {
            key: 'waiting',
            title: 'Chờ nhận',
            hint: null,
            items: visible.filter((a) => ['NEW', 'ESCALATED'].includes(a.status)),
          },
          {
            key: 'handling',
            title: 'Đang xử lý',
            hint: null,
            items: visible.filter((a) => !['NEW', 'ESCALATED'].includes(a.status)),
          },
        ]
      : [{ key: 'closed', title: 'Đã đóng', hint: null, items: visible }]
  ).filter((section) => section.items.length > 0)

  async function command(alert, name, cmd, message) {
    setBusy(true)
    try {
      for (const each of [cmd].flat()) await runAlertCommand(alert.id, each)
      setProblem(null)
      setAnnouncement(`${message}: ${alertTitle(alert)}, ${name}.`)
      await load()
    } catch (error) {
      if (takenByOther(cmd, error)) {
        // Người khác nhận trước vài giây: báo rõ và làm mới danh sách, nút Tiếp nhận biến mất (BF-06)
        setProblem(null)
        setAnnouncement(`Đã có người nhận cảnh báo của ${name}. Danh sách đã cập nhật.`)
        await load().catch(() => null)
      } else {
        setProblem(problemOf(error))
      }
    } finally {
      setBusy(false)
    }
  }

  async function created(message) {
    setCreating(false)
    setProblem(null)
    setAnnouncement(`${message}.`)
    await load()
  }

  async function done(message, name) {
    const alert = alerts.find((a) => a.id === openId)
    setOpenId(null)
    setAnnouncement(`${message}: ${alertTitle(alert)}, ${name}.`)
    await load()
  }

  // Không có tên (bổ sung vừa đổi người cao tuổi, tên cũ đã lỗi thời) thì chỉ báo việc đã làm
  async function changed(message, name) {
    const alert = alerts.find((a) => a.id === openId)
    setAnnouncement(name ? `${message}: ${alertTitle(alert)}, ${name}.` : `${message}.`)
    await load()
  }

  // Yêu cầu hỗ trợ của chính người gửi có thể nằm ngoài danh sách (đã đổi sang tầng khác phạm vi): vẫn mở theo mã
  const opened = alerts.find((a) => a.id === openId) ?? (openId != null && board ? { id: openId } : undefined)
  function open(id) {
    setAnnouncement('')
    setOpenId(id)
  }

  if (creating) {
    return (
      <ReportForm
        defaultKind="alert"
        onOpenAlert={(id) => {
          setCreating(false)
          setOpenId(id)
        }}
        onClose={() => setCreating(false)}
        onOpenIncident={onNavigate && ((incidentId) => onNavigate('incidents', { incidentId }))}
        onDone={({ kind, id, message }) => {
          // Sự cố mở ở màn Sự cố để thấy ngay thẻ khẩn cấp, Gọi 115; cảnh báo ở lại màn này và mở chi tiết
          if (kind === 'incident' && id != null && onNavigate) onNavigate('incidents', { incidentId: id })
          else {
            created(message)
            if (id != null) setOpenId(id)
          }
        }}
      />
    )
  }

  // Nguy kịch (BF-17) có khối xử lý dài nên mở cả trang; cảnh báo khác ở khung phải, danh sách vẫn thấy và bấm được
  const wholePage = opened?.type === 'CRITICAL_CONDITION' && opened.criticalFlagId != null
  const detail = opened && (
    <AlertDetail
      key={opened.id}
      id={opened.id}
      tick={tick}
      name={nameOf(opened)}
      onDone={done}
      onChanged={changed}
      onNavigate={onNavigate}
    />
  )
  if (wholePage) {
    return (
      <CasePage
        key={opened.id}
        label="Chi tiết cảnh báo"
        backLabel="Cảnh báo"
        here={alertTitle(opened)}
        onBack={() => setOpenId(null)}
        returnFocusId={`alert-row-${opened.id}`}
        announcement={announcement}
      >
        {detail}
      </CasePage>
    )
  }
  // Esc đang đóng hộp lệnh mở từ khung thì không đóng luôn khung
  function closePanel() {
    if (document.querySelector('[data-slot="dialog-content"]')) return
    setOpenId(null)
  }

  return (
    <DetailLayout
      open={!!opened}
      detailKey={openId}
      onClose={closePanel}
      label="Chi tiết cảnh báo"
      renderDetail={({ Title }) =>
        opened && (
          <AlertDetail
            key={opened.id}
            id={opened.id}
            tick={tick}
            name={nameOf(opened)}
            Title={Title}
            onDone={done}
            onChanged={changed}
            onNavigate={onNavigate}
          />
        )
      }
    >
      <PageHeader
        title="Cảnh báo"
        aside={
          <div className="flex flex-wrap gap-2">
            <FixedButtonsEntry />
            {can('EMERGENCY_ASSIST_BUTTON', 'CREATE') && (
              <AssistButton
                openAssists={alerts.filter(
                  (a) => a.type === 'STAFF_ASSIST_REQUEST' && !isFixedButton(a) && isOpen(a) && !a.pressedByMe,
                )}
                onSent={(data) => {
                  setAssist(data)
                  setAnnouncement('Đã gửi yêu cầu hỗ trợ.')
                  load()
                }}
                onOpenAlert={open}
                onJoined={(id) => {
                  setAnnouncement('Đã báo bạn đến giúp.')
                  load()
                  setOpenId(id)
                }}
              />
            )}
            {(can('ALERT_HANDLING', 'CREATE') || can('INCIDENT_EMERGENCY', 'CREATE')) && (
              <Button
                id="report-event"
                className="h-11"
                onClick={() => {
                  setAnnouncement('')
                  setOpenId(null)
                  setCreating(true)
                }}
              >
                <Plus aria-hidden="true" />
                Tạo cảnh báo
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:flex-wrap xl:gap-x-12">
          <FilterTabs
            label="Nhóm cảnh báo"
            value={group}
            onChange={setGroup}
            options={GROUPS.map(([value, label]) => [
              value,
              label,
              alerts.filter((a) => (value === 'open' ? isOpen(a) && !a.pressedByMe : !isOpen(a))).length,
            ])}
          />
        </div>
      </PageHeader>
      {can('EMERGENCY_ASSIST_BUTTON', 'CREATE') && (
        <AssistStatus
          key={assist?.pressId ?? 'current'}
          sent={assist}
          onOpen={open}
          onEnded={load}
          onNavigate={onNavigate}
        />
      )}
      <p role="status" aria-live="polite" className="empty:hidden rounded-xl border bg-card px-4 py-3 type-body-sm">
        {announcement}
      </p>
      {problem && <ProblemAlert problem={problem} />}
      {!board ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-3 *:max-w-[480px]">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : visible.length === 0 ? (
        <Card>
          <CardContent className="type-body-sm">
            {group === 'open' ? 'Không có cảnh báo đang mở trong phạm vi của bạn.' : 'Chưa có cảnh báo đã đóng.'}
          </CardContent>
        </Card>
      ) : (
        <div className="@container flex flex-col gap-6">
          {sections.map((section) => (
            <section key={section.key} aria-label={section.title} className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 className="type-card-title">
                  {section.title} <span className="tabular-nums text-muted-foreground">{section.items.length}</span>
                </h2>
                {section.hint && <p className="type-body-sm text-muted-foreground">{section.hint}</p>}
              </div>
              <div className="flex flex-col gap-2">
                {section.items.map((a) => (
                  <AlertRow
                    key={a.id}
                    alert={a}
                    name={nameOf(a)}
                    busy={busy}
                    onReceive={(x, andStart) =>
                      command(
                        x,
                        nameOf(x),
                        andStart ? ['receive', 'start-handling'] : 'receive',
                        andStart ? 'Đã tiếp nhận và bắt đầu xử lý' : 'Đã tiếp nhận cảnh báo',
                      )
                    }
                    onStart={(x) => command(x, nameOf(x), 'start-handling', 'Đã bắt đầu xử lý')}
                    onOpen={(x) => open(x.id)}
                    onReconcile={
                      onNavigate &&
                      ((x) => onNavigate('medication', { mode: 'reconciliation', residentId: x.residentId }))
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </DetailLayout>
  )
}
