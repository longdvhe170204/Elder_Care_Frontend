// Nhãn và hàm thuần của yêu cầu mua sắm (019 US7; spec FR-008 → FR-008c; api-019 ProcurementRequest; DESIGN.md 3.5;
// luồng BF-18). Loại "Thuốc" bỏ từ 2026-11-28 (Q-461, viện không cấp thuốc): không lập được, chỉ còn nhãn để đọc yêu cầu cũ.

export const PROCUREMENT_STATUS_LABELS = {
  DRAFT: 'Nháp',
  PENDING_APPROVAL: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  PENDING_RECONCILIATION: 'Chờ đối chiếu',
  // Q-543 bỏ Lệch; nhãn giữ để đọc yêu cầu cũ (Kế toán đóng bằng Xác nhận khớp)
  DISCREPANCY: 'Lệch',
  // Q-543: khớp xong còn tiền chênh thì chờ Kế toán trả người mua hoặc bộ phận trả lại
  AWAITING_REIMBURSEMENT: 'Chờ quyết toán',
  RECONCILED: 'Đã đối chiếu',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
}

// Loại lập được (Q-461: không còn loại thuốc)
export const PROCUREMENT_TYPES = [
  ['INGREDIENT', 'Nguyên liệu'],
  ['ASSET', 'Tài sản'],
  ['SERVICE', 'Dịch vụ sửa chữa, bảo trì'],
  ['OTHER', 'Khác'],
]

const TYPE_LABELS = { ...Object.fromEntries(PROCUREMENT_TYPES), MEDICATION: 'Thuốc (loại đã bỏ)' }

// Bộ lọc: "Cần tôi xử lý" là yêu cầu có lệnh người xem làm được (allowedCommands); Đã xong gộp các trạng thái cuối
export const MINE = 'MINE'
export const PROCUREMENT_FILTERS = [
  [MINE, 'Cần tôi xử lý', null],
  ['ALL', 'Tất cả', null],
  ['DRAFT', 'Nháp', ['DRAFT']],
  ['PENDING_APPROVAL', 'Chờ duyệt', ['PENDING_APPROVAL']],
  ['APPROVED', 'Đã duyệt', ['APPROVED']],
  ['PENDING_RECONCILIATION', 'Chờ đối chiếu', ['PENDING_RECONCILIATION']],
  ['AWAITING_REIMBURSEMENT', 'Chờ quyết toán', ['AWAITING_REIMBURSEMENT']],
  ['DONE', 'Đã xong', ['RECONCILED', 'REJECTED', 'CANCELLED']],
]

export function needsMe(request) {
  return (request.allowedCommands ?? []).length > 0
}

export function inFilter(key) {
  if (key === MINE) return needsMe
  const statuses = PROCUREMENT_FILTERS.find(([k]) => k === key)?.[2]
  return (r) => !statuses || statuses.includes(r.status)
}

// Hình thức đưa tiền, trả hoặc hoàn phần chênh (Q-470, Q-543)
export const METHODS = [
  ['CASH', 'Tiền mặt'],
  ['BANK_TRANSFER', 'Chuyển khoản'],
]

export function methodLabel(code) {
  return METHODS.find(([c]) => c === code)?.[1] ?? code
}

// Loại của mục trong bảng Hàng được phép mua gấp: không có tài sản mua mới (Q-469)
export const URGENT_ITEM_TYPES = PROCUREMENT_TYPES.filter(([code]) => ['INGREDIENT', 'SERVICE', 'OTHER'].includes(code))

export function typeLabel(code) {
  return TYPE_LABELS[code] ?? code
}

// Yêu cầu loại thuốc lập trước Q-461: chưa tới trạng thái cuối thì chỉ còn Hủy
export function legacyMedication(request) {
  return request.type === 'MEDICATION'
}

const FINAL = ['RECONCILED', 'REJECTED', 'CANCELLED']

export function isFinal(request) {
  return FINAL.includes(request.status)
}

const MONEY = new Intl.NumberFormat('vi-VN')

// Tiền theo đồng (NFR-11)
export function money(value) {
  return value === null || value === undefined ? '—' : `${MONEY.format(value)} đ`
}

// Thành tiền dòng = số lượng × đơn giá dự kiến, làm tròn tới đồng (plan 019, cách backend tính lại)
export function lineAmount(line) {
  const quantity = Number(line.quantity)
  const price = Number(line.estimatedUnitPrice)
  return Number.isFinite(quantity) && Number.isFinite(price) ? Math.round(quantity * price) : 0
}

// Q-543: người đi mua là người trả tiền hàng; phần chênh = số thực tế − số đã tạm ứng (chưa tạm ứng là 0; yêu cầu hủy sau
// khi tạm ứng thì số thực tế là 0); dương Kế toán trả người mua, âm bộ phận trả lại
export function settlementOf(request) {
  return (request.actualAmount ?? 0) - (request.advance?.amount ?? 0)
}

// Các bước của BF-18 cho thanh tiến trình: Lập → Duyệt → Mua, ghi đã mua → Đối chiếu (Q-543: trả, thu phần chênh cùng bước)
export function progressSteps(request) {
  const steps = [
    'Lập yêu cầu',
    request.approvalBasis === 'URGENT_LIST' ? 'Duyệt theo bảng mua gấp' : 'Quản lý viện duyệt',
    'Mua, ghi đã mua',
    'Kế toán đối chiếu',
  ]
  const current = {
    DRAFT: 0,
    PENDING_APPROVAL: 1,
    APPROVED: 2,
    PENDING_RECONCILIATION: 3,
    DISCREPANCY: 3,
    AWAITING_REIMBURSEMENT: 3,
    RECONCILED: steps.length,
  }[request.status]
  // Từ chối, Đã hủy: dừng ở bước đang làm, các bước sau không làm nữa
  const stoppedAt = request.status === 'REJECTED' ? 1 : request.status === 'CANCELLED' ? null : undefined
  return steps.map((label, index) => {
    if (current !== undefined) {
      return { label, state: index < current ? 'done' : index === current ? 'current' : 'todo' }
    }
    if (stoppedAt !== undefined && stoppedAt !== null) {
      return { label, state: index < stoppedAt ? 'done' : index === stoppedAt ? 'stopped' : 'skipped' }
    }
    return { label, state: 'skipped' }
  })
}

// Bước đang chờ ai: hiện ở danh sách và khung chi tiết để người mới biết việc tiếp theo; trạng thái cuối thì null
export function waitingFor(request) {
  switch (request.status) {
    case 'DRAFT':
      return 'Phụ trách bộ phận gửi duyệt'
    case 'PENDING_APPROVAL':
      return 'Quản lý viện duyệt'
    case 'APPROVED':
      if (request.type === 'ASSET') return 'Phụ trách bộ phận mua, ghi tăng tài sản rồi ghi đã mua'
      if (request.type === 'SERVICE') return 'Phụ trách bộ phận thuê làm, ghi kết quả bảo trì rồi ghi đã mua'
      return 'Phụ trách bộ phận mua rồi ghi đã mua'
    case 'PENDING_RECONCILIATION':
    case 'DISCREPANCY':
      return 'Kế toán đối chiếu chứng từ'
    case 'AWAITING_REIMBURSEMENT':
      return settlementLabel(settlementOf(request))
    default:
      return null
  }
}

// Chiều tiền của bước quyết toán (Q-543)
export function settlementLabel(difference) {
  return difference >= 0 ? `Kế toán trả người mua ${money(difference)}` : `bộ phận trả lại ${money(-difference)}`
}

// Hôm nay theo giờ Việt Nam, dạng yyyy-MM-dd cho thuộc tính max của ô ngày
export function todayVn(now = new Date()) {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10)
}
