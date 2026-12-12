import { Badge } from '@/components/ui/badge'

// Ánh xạ trạng thái → tông theo DESIGN.md (mục Trạng thái → tông màu).
// Trạng thái chưa có trong bảng hiển thị tông neutral.
const STATUS_TONE = {
  'Đã thu hẹp': 'attention',
  'Quá hạn': 'urgent',
  'Trễ': 'urgent',
  'Bỏ lỡ': 'urgent',
  'Khẩn cấp': 'urgent',
  'Đã leo thang tối đa': 'urgent',
  'Đến hạn': 'attention',
  'Đến giờ': 'attention',
  'Trung bình': 'attention',
  'Leo thang': 'attention',
  'Vượt ngưỡng': 'attention',
  'Vượt ngưỡng nguy hiểm': 'urgent',
  'Chờ đo lại': 'attention',
  'Tạm vắng': 'attention',
  'Điều trị tại bệnh viện': 'attention',
  'Đang tiếp nhận': 'attention',
  'Chờ sẵn sàng': 'attention',
  'Có ý kiến': 'attention',
  'Chờ xác nhận': 'attention',
  'Chờ đồng ý': 'attention',
  'Mở lại': 'attention',
  'Đang xử lý': 'attention',
  'Thất lạc': 'attention',
  'Hư hỏng': 'attention',
  'Chờ duyệt': 'attention',
  'Áp dụng không thành': 'attention',
  'Chờ xem lại': 'attention',
  'Hoàn thành': 'settled',
  'Đã dùng': 'settled',
  'Đã đóng': 'settled',
  'Đang lưu trú': 'settled',
  'Đã duyệt': 'settled',
  'Đã áp dụng': 'settled',
  'Đã phản hồi': 'settled',
  'Đã đồng ý': 'settled',
  'Đã xác nhận': 'settled',
  'Hiệu lực': 'settled',
  'Đã vào': 'occupied',
  'Đang ở lại': 'occupied',
  'Đang giữ chỗ': 'held',
  'Đang sử dụng': 'occupied',
  // Thông báo, liên hệ trực tiếp, kênh (009; DESIGN.md 5.19.0): Chờ hết giờ yên tĩnh, Đã gửi, Không gửi, Không liên hệ
  // được, Đã tắt giữ neutral
  'Đã xem': 'settled',
  'Gửi thất bại': 'attention',
  'Không liên lạc được': 'attention',
  'Chờ liên hệ': 'attention',
  'Đã liên hệ': 'settled',
  'Chờ kết quả': 'attention',
  'Đã có kết quả': 'settled',
  'Đang bật': 'settled',
  // Tài khoản (002): Không hoạt động giữ neutral, Đã khóa viền xám để phân biệt
  'Hoạt động': 'settled',
  'Khóa tạm': 'attention',
  'Đã khóa': 'neutral-outline',
  // Buổi hoạt động (014 T009; DESIGN.md 6.8.2): Đã lên lịch, Đã hủy giữ neutral
  'Đã điểm danh': 'settled',
  'Không điểm danh': 'attention',
  // Yêu cầu mua sắm (019 T008; DESIGN.md 6.11.0): Nháp, Từ chối, Đã hủy giữ neutral; Đã duyệt dùng tông có sẵn
  'Chờ đối chiếu': 'attention',
  'Lệch': 'attention',
  'Đã đối chiếu': 'settled',
  // Tài sản (019 T018; DESIGN.md 6.12.0): Sẵn sàng, Đang bảo trì, Đã thanh lý giữ neutral; Đang sử dụng dùng tông có sẵn
  'Hỏng': 'attention',
  // Lịch xe (019 T022; DESIGN.md 6.13.0): Đã đặt, Đã hủy giữ neutral
  'Đang dùng': 'occupied',
  'Đã hoàn thành': 'settled',
  // Kế hoạch chăm sóc (005 Q-447): Bản sửa đang soạn, Đang soạn, Thường giữ neutral; Bắt buộc dùng attention vì đỏ chỉ
  // cho việc gấp (DESIGN.md mục 1 điều 4)
  'Chờ Bác sĩ duyệt': 'attention',
  'Quan trọng': 'attention',
  'Bắt buộc': 'attention',
  // Điều kiện kết thúc lưu trú (004 BF-10; DESIGN.md 6.26.1, yêu cầu 2026-11-24): Đạt xanh, Chưa đạt đỏ; Tự động giữ neutral
  'Đạt': 'settled',
  'Đạt (ngoại lệ)': 'settled',
  'Chưa đạt': 'urgent',
}

function statusTone(status) {
  return STATUS_TONE[status] ?? 'neutral'
}

export function StatusBadge({ status, className }) {
  return (
    <Badge variant={statusTone(status)} className={className}>
      {status}
    </Badge>
  )
}
