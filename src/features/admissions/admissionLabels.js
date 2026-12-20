import { formatDate, formatDateTime } from '@/common/dateTime'
import { arrivalScheduleLabel, serviceBeforeLabel, serviceListLabel } from './arrivalSchedule'

// Nhãn tiếng Việt của enum feature 004 (api-004; glossary mục 10; thuật ngữ nghiep-vu.md mục 2.4).

export const RESIDENCE_TYPES = [
  ['LONG_TERM_RESIDENTIAL', 'Nội trú dài hạn'],
  ['SHORT_TERM_RESIDENTIAL', 'Nội trú ngắn ngày'],
  ['DAY_CARE', 'Bán trú'],
]

export const CARE_LEVELS = [
  ['BASIC', 'Cơ bản'],
  ['REGULAR', 'Thường xuyên'],
  ['SPECIAL', 'Đặc biệt'],
]

export const APPLICATION_STATUS = {
  IN_PROGRESS: 'Đang tiếp nhận',
  WAITING: 'Chờ giường',
  ADMITTED: 'Đã tiếp nhận',
  CANCELLED: 'Đã hủy',
}

export const WAITING_STATUS = {
  WAITING: 'Đang chờ',
  CONTACTED: 'Đã liên hệ',
  ADMITTED: 'Đã tiếp nhận',
  DECLINED: 'Từ chối',
  WAITING_CANCELLED: 'Đã hủy chờ',
}

export const CONTRACT_STATUS = {
  DRAFT: 'Nháp',
  ACTIVE: 'Hiệu lực',
  ENDED: 'Kết thúc',
  TERMINATED: 'Chấm dứt',
  CANCELLED: 'Đã hủy',
}

export const BILLING_PERIODS = [
  ['MONTH', 'Theo tháng'],
  ['DAY', 'Theo ngày'],
  ['SESSION', 'Theo buổi'],
]

// Q-462: kỳ tính phí lưu trú được phép theo loại lưu trú (backend chặn tổ hợp khác, 422 BILLING_PERIOD_NOT_ALLOWED)
export const PERIODS_OF_RESIDENCE = {
  LONG_TERM_RESIDENTIAL: ['MONTH'],
  SHORT_TERM_RESIDENTIAL: ['MONTH', 'DAY'],
  DAY_CARE: ['MONTH', 'SESSION'],
}

export const CONDITION_STATUS = {
  MET: 'Đạt',
  NOT_MET: 'Chưa đạt',
  NOT_APPLICABLE: 'Không áp dụng',
  MET_BY_EXCEPTION: 'Đạt (ngoại lệ)',
  AUTOMATIC: 'Tự động',
}

export const OPINIONS = [
  ['AGREE', 'Đồng ý'],
  ['DISAGREE', 'Không đồng ý'],
  ['UNABLE_TO_EXPRESS', 'Không bày tỏ được'],
]

export const OPINION_SOURCES = [
  ['RESIDENT', 'Người cao tuổi'],
  ['FAMILY_MEMBER', 'Người thân'],
  ['OBSERVING_STAFF', 'Nhân viên quan sát'],
]

export const PROGRESS_STEPS = {
  APPLICATION: 'Đăng ký',
  INFORMATION_COLLECTION: 'Thu thập thông tin',
  ASSESSMENT: 'Đánh giá',
  RESIDENCE_TYPE_DETERMINATION: 'Xác định loại lưu trú',
  CARE_DETERMINATION: 'Xác định chăm sóc',
  SERVICE_DETERMINATION: 'Xác định dịch vụ',
  CONDITION_CHECK: 'Kiểm tra điều kiện',
  ADMISSION: 'Hoàn tất tiếp nhận',
}

export const SERVICE_TYPES = [
  ['CARE', 'Chăm sóc'],
  ['CARE_SUPPLEMENT', 'Phụ phí chăm sóc'],
  ['RESIDENCY_FEE', 'Phí lưu trú'],
  ['DAY_CARE_SESSION', 'Buổi bán trú'],
  ['REHABILITATION', 'Phục hồi chức năng'],
  ['ACTIVITY', 'Hoạt động'],
  ['MEDICAL_ESCORT', 'Đưa đi khám'],
  ['INJECTION', 'Tiêm (không dùng)'],
  ['FAMILY_STAY', 'Người thân ở lại'],
  ['MEAL', 'Bữa ăn'],
  ['FACILITY_SUPPLIED_MEDICATION', 'Thuốc viện cấp'],
  ['CONSUMABLE', 'Vật phẩm tiêu hao'],
  ['MEDICAL_SUPPLY', 'Vật tư y tế'],
  ['OTHER', 'Khác'],
]

// Q-464: viện không khám chữa bệnh; loại tiêm chỉ còn ở dữ liệu cũ, không tạo mới (backend trả 422)
export const RETIRED_SERVICE_TYPES = ['INJECTION']

export const SERVICE_BILLING_PERIODS = [
  ['MONTH', 'Tháng'],
  ['DAY', 'Ngày'],
  ['SESSION', 'Buổi'],
  ['OCCURRENCE', 'Lần'],
  ['UNIT', 'Đơn vị'],
]

export const CHANGE_TYPES = [
  ['RESIDENCE_TYPE', 'Loại lưu trú'],
  ['CARE_LEVEL', 'Mức chăm sóc'],
  ['SERVICE', 'Dịch vụ'],
  ['DURATION', 'Ngày kết thúc'],
  ['BED', 'Loại phòng'],
  ['ARRIVAL_SCHEDULE', 'Lịch đến'],
]

// Trạng thái yêu cầu thay đổi lưu trú là trạng thái yêu cầu phê duyệt (000, glossary mục 6.2)
export const REQUEST_STATUS = {
  DRAFT: 'Nháp',
  PENDING_APPROVAL: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  APPLIED: 'Đã áp dụng',
  APPLY_FAILED: 'Áp dụng không thành',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
  SUPERSEDED: 'Đã thay thế',
}

export const ADDENDUM_STATUS = {
  PENDING_SIGNATURE: 'Chờ ký',
  PENDING_EFFECTIVE: 'Chờ hiệu lực',
  APPLIED: 'Đã áp dụng',
  NOT_APPLICABLE: 'Áp dụng không thành',
  CANCELLED: 'Đã hủy',
}

export const ABSENCE_TYPES = {
  HOME_VISIT: 'Về nhà',
  FAMILY_OUTING: 'Đi chơi với gia đình',
  SAME_DAY_MEDICAL_VISIT: 'Khám trong ngày',
  OTHER: 'Lý do khác',
  HOSPITAL: 'Chuyển viện',
}

export const ABSENCE_STATUS = { OPEN: 'Tạm vắng', CLOSED: 'Đã đóng' }

export const END_CASES = [
  ['CONTRACT_EXPIRED', 'Hết hạn hợp đồng'],
  ['DISCHARGE', 'Xuất viện'],
  ['TRANSFER_TO_ANOTHER_FACILITY', 'Chuyển cơ sở'],
  ['CONTRACT_TERMINATION', 'Chấm dứt hợp đồng'],
]

export const ENDING_STATUS = { PREPARING: 'Đang chuẩn bị', COMPLETED: 'Đã kết thúc', CANCELLED: 'Đã hủy' }

// Điều kiện, việc quyết toán do Kế toán làm, hiện cho vai trò khác (nhóm chốt 2026-12-19)
export const WAIT_ACCOUNTANT = 'Chờ Kế toán quyết toán'
export const POST_DEATH_ITEMS = {
  BELONGINGS: 'Đồ gửi',
  STORED_MEDICATION: 'Thuốc gia đình gửi',
  FINAL_PERIOD_COSTS: 'Chi phí kỳ cuối',
  SETTLEMENT: 'Quyết toán số dư và tiền cọc',
}

export const POST_DEATH_STATUS = { NOT_COMPLETED: 'Chưa đạt', COMPLETED: 'Đạt', NOT_APPLICABLE: 'Không áp dụng' }

export function labelOf(options, code) {
  return options.find(([key]) => key === code)?.[1] ?? code
}

// Ô datetime-local là giờ Việt Nam (không đổi giờ theo mùa)
export function vietnamIso(local) {
  return local ? `${local}:00+07:00` : ''
}

// Giá trị của một loại thay đổi lưu trú thành chữ: trước, sau của yêu cầu và của phụ lục (giường lưu bedId hoặc newBedId;
// loại "Loại phòng" có giá trị trước là roomTypeId, Q-445). `names` từ useBedChangeNames; chưa có tên thì ghi mã. Lịch đến
// ghi thứ và giờ, dịch vụ ghi tên (arrivalSchedule.js). `other` là giá trị bên kia (sau, với giá trị trước): dịch vụ bên trước
// ghi theo từng dòng thêm, bớt ("Chưa có A", "Đang có B"). Không có giá trị thì ghi "Chưa có …", không dùng dấu gạch.
export function changeValueText(type, value, names = {}, other) {
  if (type === 'SERVICE' && other?.services?.some((s) => s.action)) return serviceBeforeLabel(other.services, names.services)
  if (!value) return 'Chưa có'
  switch (type) {
    case 'RESIDENCE_TYPE':
      return labelOf(RESIDENCE_TYPES, value.residenceType)
    case 'CARE_LEVEL':
      return labelOf(CARE_LEVELS, value.careLevel)
    case 'DURATION':
      return value.endDate ? formatDate(value.endDate) : 'Chưa có ngày kết thúc'
    case 'BED': {
      const bed = value.newBedId ?? value.bedId
      if (bed) {
        const label = names.beds?.[bed] ?? `Giường mã ${bed}`
        const type = names.roomTypes?.[names.bedRoomTypes?.[bed]]
        return type ? `${type} · ${label}` : label
      }
      if (value.roomTypeId) return names.roomTypes?.[value.roomTypeId] ?? `Loại phòng mã ${value.roomTypeId}`
      return 'Chưa có giường'
    }
    case 'SERVICE':
      return serviceListLabel(value.services, names.services, names.serviceTypes)
    default:
      return arrivalScheduleLabel(value.arrivalSchedule)
  }
}

// Khoản trong "ảnh hưởng chi phí" của yêu cầu thay đổi lưu trú (FR-038): CARE_SERVICE, RESIDENCY_FEE, SERVICE:<mã dịch vụ>
export function costItemLabel(item, serviceNames = {}) {
  if (item === 'CARE_SERVICE') return 'Dịch vụ chăm sóc'
  if (item === 'RESIDENCY_FEE') return 'Phí lưu trú'
  if (item?.startsWith('SERVICE:')) {
    const id = item.slice('SERVICE:'.length)
    return serviceNames[id] ?? serviceNames[Number(id)] ?? `Dịch vụ mã ${id}`
  }
  return item
}

export function money(value) {
  return value === undefined || value === null ? 'Chưa có giá' : `${Number(value).toLocaleString('vi-VN')} đ`
}

export const SELECT =
  'h-11 w-full rounded-md border border-input bg-transparent px-3 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground'

export const newKey = () => ({ 'Idempotency-Key': crypto.randomUUID() })

export function absenceLabel(absence) {
  const type = ABSENCE_TYPES[absence.absenceType] ?? absence.absenceType
  return absence.status === 'OPEN'
    ? `${type}, dự kiến trở lại ${absence.expectedReturnAt ? formatDateTime(absence.expectedReturnAt) : 'chưa có'}`
    : `${type}, Đã đóng`
}

// Lượt đăng ký còn mở: được cập nhật, ghi ý kiến
export const OPEN_STATUSES = ['IN_PROGRESS', 'WAITING']

// Chuẩn hóa chuỗi tìm kiếm tiếng Việt không phân biệt hoa thường và dấu
export const plain = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
