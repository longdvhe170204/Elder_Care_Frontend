// Nhãn và nhóm của cảnh báo theo api-007 `Alert` (spec 007 FR-027 → FR-036; DESIGN.md 3.5). Hàm thuần, không JSX.

export const LEVEL_LABEL = { CRITICAL: 'Khẩn cấp', MEDIUM: 'Trung bình', LOW: 'Nhẹ' }
export const LEVEL_ORDER = ['CRITICAL', 'MEDIUM', 'LOW']

export const STATUS_LABEL = {
  NEW: 'Mới',
  ESCALATED: 'Leo thang',
  RECEIVED: 'Đã tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  CLOSED: 'Đã đóng',
  CONVERTED_TO_INCIDENT: 'Chuyển sự cố',
}
export const OPEN_STATUSES = ['NEW', 'ESCALATED', 'RECEIVED', 'IN_PROGRESS']

// Loại cảnh báo do hệ thống tạo (mã loại trong api-007); cảnh báo thủ công mang mã loại sự cố đã chọn
const TYPE_LABEL = {
  CHI_SO: 'Chỉ số vượt ngưỡng',
  WEIGHT_LOSS: 'Sụt cân',
  MISSED_MEASUREMENT: 'Bỏ lỡ lần đo theo lịch',
  MEDICATION_REFUSAL: 'Từ chối thuốc liên tiếp',
  PROLONGED_INSOMNIA: 'Mất ngủ kéo dài',
  LOW_WATER_INTAKE: 'Uống nước chưa đủ',
  PROLONGED_POOR_EATING: 'Ăn kém kéo dài',
  PROLONGED_NEGATIVE_MOOD: 'Tâm trạng tiêu cực kéo dài',
  OVERDUE_CARE_TASK: 'Công việc Bắt buộc quá hạn',
  MISSING_ON_RETURN: 'Thiếu người khi về',
  BO_LO_LIEU: 'Bỏ lỡ liều thuốc',
  XUNG_DOT_DI_UNG: 'Xung đột dị ứng thuốc',
  PHAN_UNG_THUOC: 'Phản ứng thuốc',
  POSSIBLE_DUPLICATE_DOSE: 'Nghi dùng trùng liều',
  CHUA_DOI_CHIEU: 'Thuốc chưa đối chiếu',
  DIET_ALLERGY_CONFLICT: 'Xung đột dị ứng với chế độ ăn',
  CRITICAL_CONDITION: 'Tình trạng nguy kịch',
  RESIDENT_HELP_REQUEST: 'Người cao tuổi bấm nút SOS',
  STAFF_ASSIST_REQUEST: 'Nhân viên cần hỗ trợ',
}

const ORIGIN_LABEL = {
  SYSTEM: 'Hệ thống',
  MANUAL: 'Nhân viên tạo',
  SOS: 'Người cao tuổi bấm SOS',
  ASSIST_BUTTON: 'Nhân viên gọi hỗ trợ',
}

// Cảnh báo thủ công mang mã loại sự cố: tên lấy từ danh mục loại sự cố (api-007), nạp khi tải danh sách hoặc chi tiết
let incidentTypeNames = {}

export function setIncidentTypeNames(types) {
  incidentTypeNames = Object.fromEntries((types ?? []).map((t) => [t.code, t.name]))
}

export function typeLabel(type) {
  return TYPE_LABEL[type] ?? incidentTypeNames[type] ?? 'Cảnh báo'
}

// Nút bấm cố định tại chỗ dùng loại hỗ trợ khẩn cấp, phân biệt bằng khóa FIXED_BUTTON:<nút>; mô tả ghi sẵn vị trí
export function isFixedButton(alert) {
  return alert?.typeKey?.startsWith('FIXED_BUTTON:') ?? false
}

// Nơi xảy ra điền sẵn khi chuyển sự cố: nút cố định lấy chỗ gắn nút (mô tả "Nút khẩn cấp: <chỗ>"), còn lại ghép tầng + chỗ người gửi chọn
export function convertLocation(alert, placeLabel = {}) {
  if (isFixedButton(alert)) {
    const place = (alert.description ?? '').replace(/^Nút khẩn cấp:\s*/, '').trim()
    if (place) return place
  }
  return [alert?.floorName, placeLabel[alert?.chosenPlace], alert?.placeNote].filter(Boolean).join(', ')
}

export function alertTitle(alert) {
  return isFixedButton(alert) ? alert.description : typeLabel(alert?.type)
}

export function originLabel(origin) {
  return ORIGIN_LABEL[origin] ?? 'Hệ thống'
}

export function isOpen(alert) {
  return OPEN_STATUSES.includes(alert.status)
}

// Leo thang tối đa là việc gấp (DESIGN.md 3.5); leo thang thường ghi cấp
export function statusLabel(alert) {
  if (alert.status === 'ESCALATED') {
    return alert.maxEscalationReached ? 'Đã leo thang tối đa' : `Leo thang cấp ${alert.escalationLevel}`
  }
  return STATUS_LABEL[alert.status] ?? alert.status
}

export function statusTone(alert) {
  if (alert.status === 'ESCALATED' && alert.maxEscalationReached) return 'urgent'
  if (['NEW', 'ESCALATED'].includes(alert.status)) return 'attention'
  if (alert.status === 'CLOSED') return 'settled'
  return 'neutral'
}

// Ai lo cảnh báo, nói rõ đã nhận hay chưa: "Phụ trách" cũ bị hiểu là đã có người nhận (góp ý test demo 2026-11-23)
export function handlerText(alert) {
  if (alert.status === 'CONVERTED_TO_INCIDENT' && alert.incidentId != null)
    return `Đã thành sự cố SC-${alert.incidentId}`
  if (['NEW', 'ESCALATED'].includes(alert.status)) {
    if (alert.pressedByMe) return 'Bạn gửi, đang chờ người khác nhận'
    return alert.assignee ? `Chờ ${alert.assignee} nhận` : 'Chưa giao ai, người đang trực nhận được'
  }
  if (alert.status === 'RECEIVED') return `${alert.assignee ?? 'Có người'} đã tiếp nhận, chưa bắt đầu xử lý`
  if (isOpen(alert)) return `Đang xử lý: ${alert.assignee ?? 'chưa rõ người'}`
  return alert.assignee ? `Người xử lý: ${alert.assignee}` : 'Không có người xử lý'
}

const SHORT_TIME = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
})

// Một nhãn ngắn ở dòng cảnh báo thay cho "Hạn tiếp nhận …", "Chờ … nhận" (đề xuất 2026-11-24): việc cần biết ngay. Không
// tính "còn bao nhiêu phút" theo đồng hồ máy vì bản demo chạy đồng hồ giả lập ở backend; dựa vào trạng thái backend trả.
// tone: urgent | attention | neutral
export function timeChip(alert) {
  if (!isOpen(alert)) return { text: statusLabel(alert), tone: 'neutral' }
  if (['NEW', 'ESCALATED'].includes(alert.status)) {
    if (alert.maxEscalationReached) return { text: 'Quá hạn, đã báo Quản lý viện', tone: 'urgent' }
    if (alert.status === 'ESCALATED') return { text: `Quá hạn, đã lên cấp ${alert.escalationLevel}`, tone: 'attention' }
    if (alert.level === 'CRITICAL') return { text: 'Cần nhận ngay', tone: 'urgent' }
    if (alert.level === 'LOW') return { text: 'Nhận trong ca', tone: 'neutral' }
    if (alert.acknowledgementDeadline) {
      return { text: `Nhận trước ${SHORT_TIME.format(new Date(alert.acknowledgementDeadline))}`, tone: 'neutral' }
    }
    return { text: 'Chờ nhận', tone: 'neutral' }
  }
  return { text: alert.assignee ? `${alert.assignee} đang xử lý` : 'Đang xử lý', tone: 'neutral' }
}

export function isUrgent(alert) {
  return isOpen(alert) && (alert.level === 'CRITICAL' || alert.maxEscalationReached)
}

// Việc gấp còn chờ người nhận: lên dải "Cần làm ngay"; đã có người tiếp nhận thì nằm ở nhóm Đang được xử lý
export function needsReceiver(alert) {
  return isUrgent(alert) && ['NEW', 'ESCALATED'].includes(alert.status)
}

// Khẩn cấp trước, rồi leo thang tối đa, rồi mới nhất trước (DESIGN.md 7.2 alert-card)
export function sortAlerts(alerts) {
  return alerts.toSorted(
    (a, b) =>
      LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level) ||
      Number(!!b.maxEscalationReached) - Number(!!a.maxEscalationReached) ||
      String(b.latestAt).localeCompare(String(a.latestAt)),
  )
}

export function residentName(profile) {
  return profile?.personalInfo?.fullName ?? 'Người cao tuổi'
}

// Vì sao cảnh báo ở mức này (BF-06): mức do hệ thống đặt theo loại việc, người xem không phải đoán
const LEVEL_WHY = {
  OVERDUE_CARE_TASK: 'Việc chăm sóc bắt buộc đã quá hạn',
  LOW_WATER_INTAKE: 'Uống nước chưa đủ so với mức cần',
  PROLONGED_POOR_EATING: 'Ăn kém nhiều bữa liên tiếp',
  PROLONGED_NEGATIVE_MOOD: 'Tâm trạng xấu nhiều ngày liên tiếp',
}

export function levelWhy(alert) {
  return LEVEL_WHY[alert.type]
}
