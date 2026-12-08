export { COST_TYPE } from '@/common/costLabels'
export const STATEMENT_STATUS = { OPEN: 'Đang mở', AWAITING_FINALIZATION: 'Chờ chốt', FINALIZED: 'Đã chốt' }
export const ITEM_STATUS = {
  DRAFT: 'Nháp',
  CHECKED: 'Đã kiểm tra',
  APPROVED: 'Đã duyệt',
  FINALIZED: 'Đã chốt',
  CANCELLED: 'Đã hủy',
}
export const ORIGIN = {
  EVENT_BASED: 'Từ dịch vụ đã dùng',
  MANUAL: 'Nhập tay',
  PURCHASE_ASSISTANCE: 'Mua hộ',
  ADJUSTMENT: 'Điều chỉnh',
}
export const FLAGS = {
  INCLUDED_IN_PACKAGE: 'Thuộc gói',
  MISSING_UNIT_PRICE: 'Thiếu đơn giá',
  NOT_YET_MOVED_IN: 'Chưa vào ở',
  CREATED_IN_ADVANCE: 'Lập trước',
  AFTER_FINALIZED_PERIOD: 'Thuộc kỳ đã chốt',
  EXCEEDS_CONSENT: 'Vượt số đã đồng ý',
  URGENT_EXCESS: 'Mua gấp vượt số đã đồng ý',
  AFFECTS_TERMINATION: 'Ảnh hưởng kết thúc lưu trú',
}
export const COMMAND = {
  CHECK: 'Kiểm tra',
  UNCHECK: 'Bỏ kiểm tra',
  APPROVE: 'Duyệt',
  RETURN: 'Trả lại',
  CANCEL: 'Hủy',
  FINALIZE: 'Chốt',
}
// Nguyên nhân của biến động sau chốt (FR-027): phần trước dấu ":" là mã, phần sau là mã bản ghi
const CHANGE_CAUSE = {
  END_DATE_CHANGED: 'Đổi ngày kết thúc hoặc hủy hồ sơ kết thúc lưu trú',
  RESIDENCY_ENDING_OVERDUE: 'Quá ngày kết thúc dự kiến',
  RECORD_DEATH: 'Ghi nhận qua đời',
  ADMISSION_CANCELLED: 'Hủy tiếp nhận',
  BED_RELEASED: 'Giải phóng giường khi tạm vắng',
  ABSENCE_CORRECTION: 'Đính chính lượt tạm vắng',
  ADDENDUM: 'Áp dụng phụ lục hợp đồng',
  ATTENDANCE: 'Điểm danh bán trú thay đổi',
  DAY_CARE_CLOSURE: 'Ngày nghỉ của khu bán trú thay đổi',
  DAY_CARE_ABSENCE: 'Báo nghỉ bán trú',
  'M06.CORRECTION': 'Đính chính ghi nhận thuốc',
  'M06.RETURNED': 'Nhận lại thuốc',
  CORRECTION: 'Đính chính điểm danh hoạt động',
}
export const changeCause = (event) => CHANGE_CAUSE[String(event ?? '').split(':')[0]] ?? 'Nguồn tính phí thay đổi'
const MONEY = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
export const money = (value) => (value == null ? 'Chưa có số tiền' : MONEY.format(value))
export const periodLabel = (value) => (value ? `${value.slice(5)}/${value.slice(0, 4)}` : '')
export const controlClass = 'min-h-11 rounded-md border border-input bg-popover px-3 type-body-sm'
export const excess = (item) => item?.flags?.some((flag) => ['EXCEEDS_CONSENT', 'URGENT_EXCESS'].includes(flag))
