// Nhãn tiếng Việt cho enum của api-017 (017; tên trạng thái theo nghiep-vu.md mục 15, DESIGN.md 3.5) và định dạng số
// tiền (NFR-11). Hàm thuần, không JSX.

import { formatDate, formatDateTime } from '@/common/dateTime'

export const TYPE_LABELS = {
  CASH_PAYMENT: 'Nộp tiền mặt',
  BANK_TRANSFER_PAYMENT: 'Nộp chuyển khoản',
  STATEMENT_PAYMENT: 'Thanh toán bảng chi phí',
  REFUND: 'Hoàn tiền',
  DEPOSIT_OFFSET: 'Cấn trừ tiền cọc',
  ADJUSTMENT: 'Điều chỉnh',
  DEPOSIT_RECEIPT: 'Thu tiền cọc',
  DEPOSIT_REFUND: 'Hoàn tiền cọc',
}

export const LEDGER_LABELS = { BALANCE: 'Số dư', DEPOSIT: 'Tiền cọc' }

export const TRANSACTION_STATUS_LABELS = {
  PENDING_APPROVAL: 'Chờ duyệt',
  CONFIRMED: 'Đã xác nhận',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
}

export const STATEMENT_TYPE_LABELS = {
  REGULAR: 'Bảng thường',
  SUPPLEMENTARY: 'Bảng bổ sung',
  FINAL_PERIOD: 'Bảng kỳ cuối',
}

export const BALANCE_STATUS_LABELS = { NORMAL: 'Bình thường', RUNNING_LOW: 'Sắp hết tiền', IN_DEBT: 'Còn nợ' }
// Còn nợ, Sắp hết tiền là việc cần theo dõi, không phải việc gấp: hổ phách, không đỏ (DESIGN.md 3.5, chủ dự án duyệt
// 2026-12-04; đỏ chỉ cho việc gấp)
export const BALANCE_STATUS_TONES = { NORMAL: 'settled', RUNNING_LOW: 'attention', IN_DEBT: 'attention' }

// Q-499: số cần nộp thêm = cọc còn thiếu + (chi phí chưa chốt − số dư, nhỏ nhất 0); cùng số popup Ghi nhận tiền nộp điền
// sẵn khi mở từ màn Số dư (PaymentSheet)
export function amountToPay(b) {
  const deposit = Math.max((b?.depositRequired ?? 0) - (b?.depositBalance ?? 0), 0)
  const shortfall = Math.max((b?.unfinalizedTotal ?? 0) - (b?.balance ?? 0), 0)
  return deposit + shortfall
}

// Số dư âm hiện là "Còn nợ" kèm số tiền (FR-002)
export const balanceText = (balance) => (balance < 0 ? `Còn nợ ${formatMoney(-balance)}` : formatMoney(balance))

export const DEPOSIT_STATUS_LABELS = {
  NOT_REQUIRED: 'Không yêu cầu đặt cọc',
  SATISFIED: 'Đã đáp ứng',
  NOT_SATISFIED: 'Chưa đáp ứng',
}

export const METHOD_LABELS = { CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản', INTERNAL: 'Nội bộ', OTHER: 'Khác' }

export const labelOf = (map, code) => map[code] ?? code

export function formatMoney(value) {
  return value === undefined || value === null ? '—' : `${Number(value).toLocaleString('vi-VN')} đ`
}

// Q-460: khoản nộp, khoản hoàn đã xác nhận có biên nhận (backend kiểm lại)
const PAYMENT_TYPES = ['CASH_PAYMENT', 'BANK_TRANSFER_PAYMENT', 'DEPOSIT_RECEIPT']
const REFUND_TYPES = ['REFUND', 'DEPOSIT_REFUND']
export const hasReceipt = (t) =>
  t.status === 'CONFIRMED' &&
  ((PAYMENT_TYPES.includes(t.type) && t.amount > 0) || (REFUND_TYPES.includes(t.type) && t.amount < 0))
// Khoản nộp chuyển khoản chỉ có ngày nhận (Q-483, form không có giờ; backend lưu 00:00): hiện ngày, không hiện "00:00" như
// giờ thật (BF-16 demo 2026-12-04, chủ dự án duyệt)
export const transactionTime = (t) =>
  t.method === 'BANK_TRANSFER' && PAYMENT_TYPES.includes(t.type) ? formatDate(t.at) : formatDateTime(t.at)
export const receiptName = (t) => `${t.amount > 0 ? 'BN' : 'HT'}-${String(t.id).padStart(6, '0')}.pdf`
