// Menu theo quyền. Mỗi mục ghi dòng của Phụ lục 27 (docs/business/nghiep-vu.md) làm căn cứ: `functions` là mã
// chức năng của dòng đó (002 `Function`), `roles` là các vai trò có quyền khác "—" ở dòng đó. Có phiên thật thì mục
// hiện khi tài khoản có ít nhất một quyền của chức năng ở GET /me/permissions (hợp mọi vai trò, sau thu hẹp; 002
// FR-042); mục không có `functions` (Yêu cầu phê duyệt, Thông báo) hiện cho mọi tài khoản nhân viên. Bản mẫu không có
// backend thì lọc theo `roles`. Mục chưa có màn (không có trong `built`) thì ẩn, có màn thì tự hiện. Chỉ để hiển thị,
// backend vẫn kiểm mọi lệnh.
// Mục có `byRole` thì khi có phiên thật còn phải đúng vai trò chính ở `roles`: chức năng của Phụ lục 27 rộng hơn
// nhóm người dùng màn đó (spec của feature), nên chỉ lọc theo chức năng sẽ hiện thừa.
// Mục mà màn của nó báo không có quyền với một vai trò thì không hiện cho vai trò đó (chủ dự án 2026-12-14).
// Bác sĩ chỉ thấy mục lâm sàng (chủ dự án 2026-12-11): ẩn danh mục chăm sóc, suất ăn, tài sản, xe, mua sắm, nhật ký, đổi ca, bàn giao, phòng giường, điều chỉnh và kết thúc lưu trú.
// Mục có `hiddenFor` thì ẩn với các vai trò chính đó dù có quyền (chủ dự án 2026-12-08: Quản lý viện không thấy
// Checklist ca, Công việc quá hạn, Phân công ca, Kế hoạch chăm sóc, Điểm danh bán trú; màn vẫn mở được, backend không đổi).
// Chủ dự án 2026-12-14: Trưởng tầng không thấy Danh mục chăm sóc, Điểm danh bán trú, Kiểm soát lây nhiễm, Nhân sự (bỏ
// khỏi `roles` cho bản mẫu, thêm `hiddenFor` cho phiên thật).
// Nhóm theo vùng nghiệp vụ (`id` tiếng Anh, `label` hiển thị); khối đầu `general` không tên, luôn hiện; các nhóm khác
// đóng mở được ở AppShell. Nhóm không còn mục sau khi lọc thì ẩn.

export const ROLES = [
  { code: 'NURSING_HOME_MANAGER', label: 'Quản lý viện' },
  { code: 'FLOOR_MANAGER', label: 'Trưởng tầng' },
  { code: 'DOCTOR', label: 'Bác sĩ' },
  { code: 'NURSING_STAFF', label: 'Điều dưỡng' },
  { code: 'CAREGIVER', label: 'Nhân viên chăm sóc' },
  { code: 'KITCHEN_STAFF', label: 'Nhân viên bếp' },
  { code: 'OFFICE_STAFF', label: 'Hành chính' },
  { code: 'ACCOUNTANT', label: 'Kế toán' },
  { code: 'FAMILY_MEMBER', label: 'Người thân' },
]

const QL = 'NURSING_HOME_MANAGER'
const TT = 'FLOOR_MANAGER'
const BS = 'DOCTOR'
const DD = 'NURSING_STAFF'
const CS = 'CAREGIVER'
const BEP = 'KITCHEN_STAFF'
const HC = 'OFFICE_STAFF'
const KT = 'ACCOUNTANT'
const NT = 'FAMILY_MEMBER'

export const NAV_GROUPS = [
  // Khối đầu cố định (chủ dự án 2026-11-29): chỉ Tổng quan, Báo cáo, Thông báo; mọi mục khác ở đúng nhóm nghiệp vụ
  {
    id: 'general',
    label: null,
    items: [
      // Dòng "Dashboard, báo cáo"
      {
        key: 'dashboard',
        label: 'Tổng quan',
        icon: 'LayoutDashboard',
        functions: ['DASHBOARD_REPORT'],
        roles: [QL, TT, BS, DD, HC, KT],
      },
      // Dòng "Dashboard, báo cáo" (016; tab theo bảng FR-010 trong màn)
      {
        key: 'reports',
        label: 'Báo cáo',
        icon: 'ChartColumn',
        functions: ['DASHBOARD_REPORT'],
        roles: [QL, TT, BS, DD, HC, KT],
      },
      // Thông báo (009 T035, T028): mọi vai trò nhân viên có hộp thông báo; tab khác theo bảng quyền FR-039 của spec 009
      // vì Phụ lục 27 không có dòng thông báo
      { key: 'notifications', label: 'Thông báo', icon: 'Inbox', roles: [QL, TT, BS, DD, CS, BEP, HC, KT] },
      // Bỏ "Chờ xem lại" (002 T059, FR-041c) trên web theo chủ dự án 2026-11-29
    ],
  },
  {
    id: 'daily-care',
    label: 'Chăm sóc hằng ngày',
    items: [
      // Dòng "Checklist, ghi nhận công việc"
      {
        key: 'care-tasks',
        label: 'Checklist ca',
        icon: 'ListChecks',
        functions: ['TASK_CHECKLIST'],
        roles: [TT, DD, CS],
        hiddenFor: [QL, BS],
      },
      // Dòng "Xử lý việc quá hạn", Phụ lục 27 (005 T046).
      {
        key: 'overdue-care-tasks',
        label: 'Công việc quá hạn',
        icon: 'ListChecks',
        functions: ['OVERDUE_TASK_HANDLING'],
        roles: [TT],
        hiddenFor: [QL],
      },
      // FR-048 (005 T058): Trưởng tầng, Điều dưỡng xem thời khóa biểu theo ngày; `byRole` vì "Kế hoạch chăm sóc" còn
      // cấp cho Quản lý viện, Bác sĩ, Nhân viên chăm sóc.
      {
        key: 'care-timetable',
        label: 'Thời khóa biểu',
        icon: 'CalendarDays',
        functions: ['CARE_PLAN'],
        roles: [TT, DD],
        byRole: true,
      },
      {
        key: 'care-task-planning',
        // Q-478: màn Phân công chăm sóc trong ca (thiết kế Figma của chủ dự án 2026-12-01)
        label: 'Phân công ca',
        icon: 'ClipboardCheck',
        functions: ['SHIFT_TASK_PLANNING'],
        // Q-420: chỉ Trưởng tầng lập công việc của ca; Điều dưỡng chỉ còn quyền xem (P⁴¹) nên không hiện menu.
        roles: [TT],
        byRole: true,
      },
      // Điều dưỡng theo dõi công việc trên Checklist ca và Thời khóa biểu.
      {
        key: 'care-plans',
        label: 'Kế hoạch chăm sóc',
        icon: 'ClipboardCheck',
        functions: ['CARE_PLAN'],
        roles: [TT, BS, CS],
        byRole: true,
      },
      // Dòng "Danh mục loại công việc chăm sóc" (005 T017, Phụ lục 27).
      {
        key: 'care-catalogs',
        label: 'Danh mục chăm sóc',
        icon: 'BookOpen',
        functions: ['CARE_TASK_CATALOG'],
        roles: [QL, BS, DD, CS],
        hiddenFor: [TT, BS],
      },
      {
        key: 'day-care-attendance',
        label: 'Điểm danh bán trú',
        icon: 'ClipboardCheck',
        functions: ['DAY_CARE_ATTENDANCE'],
        roles: [DD, CS, HC],
        hiddenFor: [QL, TT],
      },
      // Khai báo hoạt động (014 US1, UC-44): Trưởng tầng lập.
      {
        key: 'activities',
        label: 'Khai báo hoạt động',
        icon: 'CalendarDays',
        functions: ['ACTIVITY_OUTING'],
        roles: [TT],
      },
      // Dòng "Hoạt động, ngoài viện", Phụ lục 27 (014 T009).
      {
        key: 'activity-sessions',
        label: 'Buổi hoạt động',
        icon: 'CalendarDays',
        functions: ['ACTIVITY_OUTING'],
        roles: [QL, TT, DD, CS],
      },
      // Dòng "Danh mục loại hoạt động, nhóm sở thích", Phụ lục 27 (014 FR-051, thêm 2026-11-15); chỉ Quản lý viện có lệnh.
      {
        key: 'interest-groups',
        label: 'Nhóm sở thích',
        icon: 'BookOpen',
        functions: ['ACTIVITY_CATALOG'],
        roles: [QL, TT, DD, CS],
      },
      // Dòng "Kiểm tra chất lượng", Phụ lục 27 (014 T025, bố cục duyệt 2026-11-07); Người phụ trách ca theo nhiệm vụ.
      {
        key: 'quality-checks',
        label: 'Kiểm tra chất lượng',
        icon: 'ClipboardCheck',
        functions: ['QUALITY_CHECK'],
        roles: [QL, TT],
      },
    ],
  },
  {
    id: 'medication-health',
    label: 'Thuốc và sức khỏe',
    items: [
      // Dòng "Phát thuốc, thuốc khi cần"
      {
        key: 'medication',
        label: 'Phát thuốc',
        icon: 'Pill',
        functions: ['MEDICATION_ADMINISTRATION'],
        roles: [QL, TT, BS, DD],
      },
      // Dòng "Xử lý cảnh báo"
      { key: 'alerts', label: 'Cảnh báo', icon: 'Bell', functions: ['ALERT_HANDLING'], roles: [QL, TT, BS, DD, CS] },
      // Dòng "Sự cố, khẩn cấp"
      {
        key: 'incidents',
        label: 'Sự cố',
        icon: 'TriangleAlert',
        functions: ['INCIDENT_EMERGENCY'],
        roles: [QL, TT, BS, DD, CS, BEP, HC, NT, KT],
      },
      // Dòng "Ngưỡng cảnh báo" (007 T024); không theo "Chỉ số sức khỏe" vì dòng đó còn cấp cho Nhân viên chăm sóc
      {
        key: 'measurement-schedules',
        label: 'Lịch đo và ngưỡng',
        icon: 'CalendarDays',
        functions: ['ALERT_THRESHOLD'],
        roles: [QL, TT, BS, DD],
      },
      // Danh mục sức khỏe (007 T009): backend cho xem theo "Chỉ số sức khỏe" (X) phạm vi FACILITY (Quản lý viện, Bác
      // sĩ); Điều dưỡng, Trưởng tầng, Nhân viên chăm sóc chỉ có phạm vi ASSIGNED nên vào /vital-sign-catalog bị 403.
      {
        key: 'health-catalog',
        label: 'Danh mục sức khỏe',
        icon: 'BookOpen',
        functions: ['VITAL_SIGN'],
        roles: [QL, BS],
        byRole: true,
      },
      // Dòng "Danh sách tiếp xúc", "Khoanh vùng" (007 T054)
      {
        key: 'infection-control',
        label: 'Kiểm soát lây nhiễm',
        icon: 'ClipboardCheck',
        functions: ['CONTACT_LIST', 'INFECTION_CONTAINMENT'],
        roles: [QL, BS, DD, HC],
        hiddenFor: [TT],
      },
      // Dòng "Khám và điều trị" (007 T057; Trưởng tầng P); không theo "Tài khoản, phân quyền, tham số" vì dòng đó còn
      // cấp cho Hành chính (¹²), Quản lý viện đã có "Khám và điều trị" X
      {
        key: 'facility-license',
        label: 'Giấy phép và khám',
        icon: 'FileSignature',
        functions: ['EXAM_TREATMENT'],
        roles: [QL, TT, BS, DD],
      },
    ],
  },
  {
    id: 'nutrition',
    label: 'Dinh dưỡng, bữa ăn',
    items: [
      // Dòng "Món ăn, thực đơn", "Chế độ ăn", "Danh mục bữa ăn, loại đồ ăn cấm" (011 T011, T020; bố cục duyệt 2026-11-08)
      {
        key: 'nutrition',
        label: 'Dinh dưỡng',
        icon: 'Salad',
        functions: ['DISH_MENU', 'DIET', 'NUTRITION_CATALOG'],
        roles: [QL, BS, DD, BEP],
      },
      // Dòng "Đối chiếu đồ ăn gia đình" (bản gán và đồ ăn gia đình của từng người; 011 T015, T035): Nhân viên bếp có
      // "Chế độ ăn" X nhưng không xem bản gán nên mục theo dòng này
      {
        key: 'resident-diets',
        label: 'Chế độ ăn từng người',
        icon: 'ClipboardList',
        functions: ['FAMILY_FOOD_CHECK', 'DIET'],
        // Q-523: Nhân viên chăm sóc xem chế độ ăn của người được phân công để đối chiếu khi phục vụ (BR-M08-14)
        roles: [QL, BS, DD, CS],
        // Nhân viên bếp có "Chế độ ăn" X cho danh mục chế độ ăn nhưng không xem bản gán của từng người
        byRole: true,
      },
      // Dòng "Suất ăn đã chốt, phiếu bữa ăn", "Chuẩn bị, giao phiếu, lưu mẫu", "Nhận phiếu, báo sai lệch", "Xác nhận phục vụ suất
      // đặc biệt" (011 T027, T031, T039)
      {
        key: 'meals',
        label: 'Suất ăn',
        icon: 'Utensils',
        functions: ['MEAL_COUNT_TICKET', 'MEAL_PREPARATION', 'MEAL_RECEIPT', 'SPECIAL_MEAL_SERVICE'],
        roles: [QL, TT, BS, DD, CS, BEP],
        hiddenFor: [BS],
        // Người nhận tại tầng được nhận phiếu theo ca (chú thích 15), quyền này không có ở /me/permissions
        alsoFor: [DD, CS],
      },
    ],
  },
  {
    id: 'residency',
    label: 'Người cao tuổi, lưu trú',
    items: [
      // Dòng "Hồ sơ người cao tuổi"
      {
        key: 'residents',
        label: 'Người cao tuổi',
        icon: 'Users',
        functions: ['RESIDENT_PROFILE'],
        roles: [QL, TT, BS, DD, CS, HC, NT, KT],
      },
      // Dòng "Tiếp nhận, hợp đồng, đặt cọc" (004 T019, T038; Hành chính lập, Quản lý viện xem và duyệt; Kế toán không có
      // quyền ở dòng này, thu tiền ban đầu ở Số dư, Q-485)
      {
        key: 'admission-applications',
        label: 'Đăng ký tiếp nhận',
        icon: 'ClipboardCheck',
        functions: ['ADMISSION_CONTRACT_DEPOSIT'],
        roles: [QL, HC],
      },
      // Dòng "Danh sách chờ, dấu ưu tiên" (004 T028)
      { key: 'waiting-list', label: 'Danh sách chờ', icon: 'ListChecks', functions: ['WAITING_LIST'], roles: [QL, HC] },
      { key: 'contracts', label: 'Hợp đồng', icon: 'FileSignature', functions: ['ADMISSION_CONTRACT_DEPOSIT'], roles: [QL, HC] },
      // Dòng "Phân bổ, chuyển giường" và "Cách ly phòng"
      {
        key: 'beds',
        label: 'Phòng, giường',
        icon: 'BedDouble',
        functions: ['BED_ALLOCATION', 'ROOM_ISOLATION'],
        roles: [QL, TT, HC, BS],
        hiddenFor: [BS],
      },
      // Dòng "Yêu cầu thay đổi lưu trú" (004 T047)
      {
        key: 'residency-changes',
        label: 'Điều chỉnh hợp đồng',
        icon: 'ArrowLeftRight',
        functions: ['RESIDENCY_CHANGE_REQUEST'],
        roles: [QL, BS, HC],
        hiddenFor: [BS],
      },
      // Dòng "Tạm vắng, trở về" (004 T056)
      { key: 'absences', label: 'Tạm vắng, bán trú', icon: 'DoorOpen', functions: ['ABSENCE_RETURN'], roles: [QL, TT, DD, HC] },
      // Dòng "Kết thúc lưu trú, qua đời" (004 T061, T065)
      {
        key: 'residency-endings',
        label: 'Kết thúc lưu trú',
        icon: 'History',
        functions: ['RESIDENCY_END_DEATH'],
        roles: [QL, BS, HC, KT],
        hiddenFor: [BS],
      },
      { key: 'deaths', label: 'Qua đời', icon: 'HeartHandshake', functions: ['RESIDENCY_END_DEATH'], roles: [QL, BS, HC, KT] },
      // Dòng "Khai báo tạm trú, lưu trú" (018 K1): Hành chính thao tác, Quản lý viện xem
      {
        key: 'residence-registrations',
        label: 'Khai báo cư trú',
        icon: 'ClipboardCheck',
        functions: ['RESIDENCE_REGISTRATION'],
        roles: [QL, HC],
      },
    ],
  },
  {
    id: 'family',
    label: 'Người thân, khách thăm',
    items: [
      // Dòng "Hồ sơ, quan hệ, vai trò người thân" (FR-067 của 012; Phụ lục 27 "Người thân và quyền"): Hành chính lập, Quản lý viện xem
      {
        key: 'family-members',
        label: 'Người thân và quyền',
        icon: 'Users',
        functions: ['FAMILY_MEMBER_PERMISSION'],
        roles: [QL, HC],
      },
      // Dòng "Mong muốn về khách thăm, người đón" (Q-364)
      {
        key: 'relatives',
        label: 'Mong muốn khách thăm, người đón',
        icon: 'HeartHandshake',
        functions: ['VISITOR_PREFERENCE'],
        roles: [QL, TT, DD, HC],
      },
      // Dòng "Đăng ký thăm"
      {
        key: 'visits',
        label: 'Đăng ký thăm',
        icon: 'CalendarCheck',
        functions: ['VISIT_REGISTRATION'],
        roles: [QL, TT, HC, NT],
      },
      // Dòng "Quy trình đón, ngoại lệ đón" (012 T021): người có quyền lệnh nguồn ghi đón, Quản lý viện duyệt ngoại lệ
      {
        key: 'pickups',
        label: 'Quy trình đón',
        icon: 'DoorOpen',
        functions: ['PICKUP'],
        roles: [QL, TT, DD, CS, HC],
      },
      // Dòng "Người thân ở lại" (012 T035; chú thích 20: Hành chính đăng ký, Trưởng tầng xác nhận, Quản lý viện xác nhận thay)
      {
        key: 'family-stays',
        label: 'Người thân ở lại',
        icon: 'BedDouble',
        functions: ['FAMILY_STAY'],
        roles: [QL, TT, HC],
      },
      // Dòng "Phản hồi" (012 T030): người phụ trách xử lý, Quản lý viện xem mọi phản hồi; người thân dùng cổng
      { key: 'feedback', label: 'Phản hồi', icon: 'MessageSquare', functions: ['FEEDBACK'], roles: [QL, TT, DD, HC] },
      // Dòng "Đồ gửi" (013): Hành chính, Điều dưỡng thực hiện; Quản lý viện, Trưởng tầng xem; người thân xem ở cổng
      { key: 'belongings', label: 'Đồ gửi', icon: 'ClipboardCheck', functions: ['BELONGINGS'], roles: [QL, TT, DD, HC] },
    ],
  },
  {
    id: 'staff-shifts',
    label: 'Nhân sự, ca trực',
    items: [
      // Dòng Hồ sơ nhân viên, chứng chỉ (Phụ lục 27): Quản lý viện T, Trưởng tầng X.
      { key: 'staff', label: 'Nhân sự', icon: 'Users', functions: ['STAFF_PROFILE'], roles: [QL], hiddenFor: [TT] },
      // Dòng "Lịch ca, phân công"
      {
        key: 'shifts',
        label: 'Lịch ca',
        icon: 'CalendarDays',
        functions: ['SHIFT_SCHEDULE'],
        roles: [QL, TT, BS, DD, CS, BEP, HC],
      },
      // Dòng "Yêu cầu đổi ca" (015, UC-54): nhân viên lập, Trưởng tầng duyệt, Quản lý viện duyệt ca toàn viện
      {
        key: 'shift-swaps',
        label: 'Đổi ca, nghỉ',
        icon: 'CalendarDays',
        functions: ['SHIFT_SWAP_REQUEST'],
        roles: [QL, TT, BS, DD, CS, BEP, HC],
        hiddenFor: [BS],
      },
      // Dòng "Bàn giao ca"
      {
        key: 'handovers',
        label: 'Bàn giao việc còn lại',
        icon: 'ArrowLeftRight',
        functions: ['SHIFT_HANDOVER'],
        roles: [QL, TT, BS, DD, CS],
        hiddenFor: [BS],
      },
    ],
  },
  {
    id: 'finance',
    label: 'Chi phí, dịch vụ',
    items: [
      // Dòng "Tiếp nhận, hợp đồng, đặt cọc"
      {
        key: 'admissions',
        label: 'Tiếp nhận, hợp đồng',
        icon: 'FileSignature',
        functions: ['ADMISSION_CONTRACT_DEPOSIT'],
        roles: [QL, HC, NT],
      },
      // Dòng "Chi phí, khoản điều chỉnh"
      { key: 'charges', label: 'Chi phí', icon: 'Receipt', functions: ['COST_ADJUSTMENT'], roles: [QL, HC, NT, KT] },
      // Dòng "Số dư" (017; trước Q-500 là "Số dư, thu chi"): Kế toán thực hiện, Quản lý viện duyệt và xem, Hành chính xem số dư
      { key: 'balance', label: 'Số dư', icon: 'Banknote', functions: ['BALANCE_LEDGER'], roles: [QL, HC, KT] },
      // Dòng "Dịch vụ, đơn giá" (004 T068)
      { key: 'services', label: 'Dịch vụ, đơn giá', icon: 'Receipt', functions: ['SERVICE_PRICE'], roles: [QL, HC] },
    ],
  },
  {
    // Tài sản, xe và mua sắm của bộ phận, không phải chi phí của người cao tuổi (chủ dự án 2026-12-14)
    id: 'assets-procurement',
    label: 'Tài sản, mua sắm',
    items: [
      // Dòng "Yêu cầu mua sắm" (019 T008): mọi nhân viên khi giữ nhiệm vụ Phụ trách bộ phận (³⁷), Điều dưỡng loại thuốc (⁴⁴),
      // Quản lý viện duyệt, Kế toán đối chiếu (³⁸)
      // Dòng "Tài sản, lịch xe" (019 T018): Phụ trách bộ phận (³⁷), Trưởng tầng theo tầng (³³)
      {
        key: 'assets',
        label: 'Tài sản',
        icon: 'Package',
        functions: ['ASSET_VEHICLE'],
        roles: [QL, TT, BS, DD, CS, BEP, HC, KT],
        hiddenFor: [BS],
      },
      // Dòng "Tài sản, lịch xe" (019 T022): Trưởng tầng, Hành chính, Quản lý viện đặt lịch (FR-017); người khác xem
      {
        key: 'vehicles',
        label: 'Lịch xe',
        icon: 'Car',
        functions: ['ASSET_VEHICLE'],
        roles: [QL, TT, BS, DD, CS, BEP, HC, KT],
        hiddenFor: [BS],
      },
      {
        key: 'procurement',
        label: 'Yêu cầu mua sắm',
        icon: 'ShoppingCart',
        functions: ['PURCHASE_REQUEST'],
        roles: [QL, TT, BS, DD, CS, BEP, HC, KT],
        hiddenFor: [BS],
      },
    ],
  },
  {
    id: 'admin',
    label: 'Quản trị',
    items: [
      // Yêu cầu phê duyệt (000 US5): mọi vai trò nhân viên lập hoặc duyệt được tùy loại yêu cầu; danh sách do backend lọc theo phạm vi
      {
        key: 'approval-requests',
        label: 'Yêu cầu phê duyệt',
        icon: 'ClipboardCheck',
        roles: [QL, TT, BS, DD, CS, BEP, HC, KT],
      },
      // Dòng "Tài khoản, phân quyền, tham số"
      {
        key: 'admin',
        label: 'Tài khoản, tham số',
        icon: 'Settings',
        functions: ['ACCOUNT_PERMISSION_PARAMETER'],
        roles: [QL, HC],
      },
      // Dòng "Nhật ký thay đổi"
      {
        key: 'audit-log',
        label: 'Nhật ký thay đổi',
        icon: 'History',
        functions: ['AUDIT_LOG'],
        // Màn này tra nhật ký toàn viện; vai trò khác xem lịch sử ở màn của từng đối tượng
        roles: [QL],
        byRole: true,
      },
    ],
  },
]

// hasFunction: (mã chức năng) => có quyền theo /me/permissions; null khi chạy bản mẫu (lọc theo vai trò).
// built: tập khóa mục đã có màn; null thì không lọc.
// Trang Tài khoản của tôi: mở từ khối người dùng, không thuộc menu, mọi tài khoản nhân viên mở được
export const ACCOUNT_PAGE = 'my-account'

export function canSee(item, role, hasFunction = null, built = null) {
  if (built && !built.has(item.key)) return false
  if (!hasFunction) return item.roles.includes(role)
  if (role === TT && item.key === 'care-catalogs') {
    return hasFunction('CARE_TASK_CATALOG', 'CREATE') || hasFunction('CARE_TASK_CATALOG', 'UPDATE')
  }
  if (item.hiddenFor?.includes(role)) return false
  if (item.byRole && !item.roles.includes(role)) return false
  if (item.alsoFor?.includes(role)) return true
  return item.functions ? item.functions.some(hasFunction) : role !== 'FAMILY_MEMBER'
}

export function navForRole(role, hasFunction = null, built = null) {
  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canSee(item, role, hasFunction, built)),
  }))
  // Mỗi mục ở đúng nhóm nghiệp vụ của nó (bỏ nhóm ghim "Việc chính" theo chủ dự án 2026-11-29)
  return groups.filter((group) => group.items.length > 0)
}

export function groupOfPage(page) {
  return NAV_GROUPS.find((group) => group.items.some((item) => item.key === page))?.id
}
