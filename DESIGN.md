---
name: Elder_Care
version: 6.47.0
status: Đã duyệt (chủ dự án, 2026-10-16; mục 2.2 duyệt 2026-10-18; mục 15 duyệt 2026-10-18; mục 15.6 duyệt 2026-10-19; 6.0.0 hướng "Dòng thời gian ca" duyệt 2026-10-28)
platforms: { web: frontend/, mobile: mobile/ }
updated: 2026-11-30
direction: Dòng thời gian ca (hướng 3): nền trơn, menu xanh đêm đậm, trạng thái là chữ màu
colors:
  light:
    canvas: "#EEF2F6"        # nền trang, màu trơn
    menu: "#142B45"          # nền menu, màu trơn
    menu-ink: "#C9D6E5"      # chữ mục menu
    menu-ink-strong: "#FFFFFF"  # logo, tên vai trò
    menu-ink-muted: "#9FB3CA"   # nhãn nhóm, chữ phụ trong menu
    menu-selected: "#FFFFFF/#142B45"   # viên thuốc trắng, chữ xanh đêm đậm
    menu-hover: "#FFFFFF1F"
    menu-line: "#FFFFFF1F"
    card: "#FFFFFF"
    surface: "#FFFFFF"       # ô nhập, nút lọc, lớp nổi
    ink: "#0F2235"           # chữ chính, xanh đêm
    ink-muted: "#50627A"     # chữ phụ, chỉ trên nền trắng hoặc nền phụ
    muted: "#F5F7FA"         # nền phụ, rãnh thanh tiến độ
    line: "#DDE3EA"
    control-line: "#7E8591"  # viền ô nhập
    primary: "#24496F"       # nút chính, mục lọc đang chọn, tiêu đề trang, focus
    on-primary: "#FFFFFF"
    accent-ink: "#0B5F8A"    # chữ nhấn: giờ hiện tại, nút tonal, giữ chỗ
    accent-wash: "#C0EAFF"
    brand-graphic: "#2597D0" # chỉ đồ họa
    green-wash: "#E2F4EA"
    green-ink: "#1F6B45"
    amber-wash: "#FFECC0"
    amber-ink: "#8A5300"
    red: "#B42318"           # chỉ việc gấp
    red-wash: "#FFECEC"
    info-wash: "#C0D5FF"
    info-ink: "#2A4A8F"
    avatar: ["#C0EAFF/#0B5F8A", "#C0D5FF/#2A4A8F", "#E2F4EA/#1F6B45", "#EFEFF1/#4A4A55"]
    bed: { occupied: "#4A6FD6", held: "#1A8CC4", pending: "#C77A12", maintenance: "#7A8699" }  # chỉ sơ đồ giường
  dark:
    canvas: "#0F1A2A"
    menu: "#0B1320"
    menu-ink: "#B8C6DA"
    menu-ink-strong: "#FFFFFF"
    menu-ink-muted: "#B8C6DA"
    menu-selected: "#E6EDF6/#0B1320"
    menu-hover: "#FFFFFF1F"
    menu-line: "#FFFFFF26"
    card: "#18243A"
    surface: "#1E2B44"
    ink: "#E6EDF6"
    ink-muted: "#9AABC2"
    muted: "#1E2B44"
    line: "#2A3A52"
    control-line: "#7E8591"
    primary: "#E6EDF6"
    on-primary: "#0F1A2A"
    accent-ink: "#8DB4E2"
    accent-wash: "#22344F"
    brand-graphic: "#6F9FD6"
    green-wash: "#173A2A"
    green-ink: "#7FD3A3"
    amber-wash: "#3A2C10"
    amber-ink: "#FFCB6B"
    red: "#FF7A7E"
    red-wash: "#3A1A1C"
    info-wash: "#16273D"
    info-ink: "#9CC3FF"
    avatar: ["#16273D/#9CC3FF", "#2A2340/#C9B8FF", "#173A2A/#7FD3A3", "#2E2A20/#E2D3AE"]
    bed: { occupied: "#7B9BF0", held: "#4FB6E6", pending: "#F2A646", maintenance: "#8A97AD" }
typography:
  family: "Be Vietnam Pro"   # @fontsource/be-vietnam-pro, nạp 400, 500, 600
  weights: [400, 500, 600]
  numerals: tabular-nums
  scale:
    caption: { size: 12px, line: 16px, weight: 500 }
    body-sm: { size: 14px, line: 20px, weight: 400 }
    label:   { size: 14px, line: 20px, weight: 500 }
    body:    { size: 15px, line: 22px, weight: 400 }
    card-title: { size: 16px, line: 22px, weight: 600 }
    title:   { size: 18px, line: 24px, weight: 600 }
    metric:  { size: 24px, line: 28px, weight: 600, tracking: -0.01em, numerals: tabular-nums }
    page:    { size: 26px, line: 32px, weight: 600, tracking: -0.01em }
    clock:   { size: 32px, line: 36px, weight: 600 }
    # chỉ trang giới thiệu cổng người thân (mục 2.1)
    display: { size: 38px→56px, line: 46px→64px, weight: 600, tracking: -0.02em }
    section: { size: 24px→28px, line: 32px→36px, weight: 600, tracking: -0.01em }
    lead:    { size: 18px, line: 28px, weight: 400 }
    reading: { size: 16px, line: 26px, weight: 400 }
rounded:
  sm: 6px      # điểm nhấn nhỏ
  md: 10px     # ô giường, ô nhập, khối việc, khối dị ứng
  lg: 12px     # bề mặt: bảng, khối, dải cần làm ngay, hộp thoại
  menu: 8px    # mục menu
  pill: 9999px # nút, chip lọc, nhãn nguồn, ảnh đại diện
spacing:
  base: 4px
  steps: [4, 8, 12, 16, 20, 24, 32]
  control-height: 40px
  touch-target: 44px
  menu-width: 240px
  detail-width: 420px  # khung chi tiết cố định bên phải, từ 1280px
  content-max: 1600px  # màn nhân viên; cổng người thân theo mục 2.3
components:
  page-header: đầu màn đặt thẳng trên nền trang, tiêu đề, dòng phụ, ô phải (giờ hoặc ô tìm)
  now-strip: dải "Cần làm ngay" ngay dưới đầu màn (Phát thuốc)
  status-pill: chữ màu không nền, tông urgent | attention | settled | held | occupied | neutral | neutral-outline
  shift-timeline: dòng thời gian ca, mỗi giờ một hàng, vạch "Bây giờ"
  task-block: khối việc gọn trong dòng thời gian ca
  task-detail: khung chi tiết của một công việc, có form ghi nhận và nút chính
  room-card: Card, một phòng, chứa các ô giường
  resident-avatar: vòng tròn chữ cái của tên gọi
  filter-bar: tab gạch chân kèm số đếm (web), chip cuộn ngang (mobile)
  shift-bar: giờ hiện tại, thời gian còn lại của ca, thanh tiến độ
  detail-panel: khung cố định bên phải từ 1280px, Sheet bên phải khi hẹp hơn
  care-notes: AllergyNote, ChoiceNote, CareNote
  source-tag: SourceTag, nhãn người nói (resident | family | staff | done)
  page-state: NotDesignedState, PermissionDeniedState
---

# DESIGN.md: quy tắc giao diện Elder_Care (web và mobile)

Đây là **nguồn quy tắc duy nhất** cho giao diện web (`frontend/`) và ứng dụng di động (`mobile/`), áp dụng cho cả nhóm và cho agent. Đọc hết file này trước khi thiết kế, thêm hay sửa màn hình trên nền tảng nào. Sửa bố cục một màn web thì đọc mục 0 "Mẫu màn" trước, rồi các mục mà mẫu đó trỏ tới (từ 6.18.0).

- **Vị trí** (từ 6.18.0, chủ dự án quyết 2026-11-20): file nằm ở gốc kho Elder_Care_Frontend; trước đó ở kho Elder_Care, lịch sử sửa tới 6.17.0 xem bằng `git log -- DESIGN.md` ở kho đó, kho đó giữ một file `DESIGN.md` trỏ sang đây. Kho app đọc file này ở `../Elder_Care_Frontend/DESIGN.md` (ba kho đặt cạnh nhau). Đường dẫn `frontend/…` trong file là gốc kho web, `mobile/…` là gốc kho app; `docs/business/…`, `specs/…`, `CLAUDE.md`, `AGENTS.md` là của kho Elder_Care (`../Elder_Care/…`).
- File này thắng skill `frontend-design` và mặc định của shadcn khi khác nhau.
- File này không đổi nghiệp vụ. Tên, trạng thái, quyền, quy tắc lấy từ `docs/business/nghiep-vu.md` và spec của feature; thấy thiếu hay mâu thuẫn thì dừng và báo lại, không đoán.
- Mọi giá trị màu, chữ, bo góc khai báo một lần ở mỗi nền tảng: `frontend/src/index.css` (web) và theme của `mobile/` (mục 15.2). File này và hai nơi đó phải luôn khớp nhau.
- Hai nền tảng dùng chung một bộ màu, chữ, trạng thái, công thức và câu chữ; chỉ cách cài khác nhau. Bảng dưới cho biết mục nào chung, mục nào riêng.
- **Căn cứ** (từ 6.0.0): quy định mới hay sửa ghi căn cứ ngay cạnh nó, trong ngoặc. Hai nguồn nói khác nhau thì nguồn đứng trước thắng: (1) nghiệp vụ và quyết định chủ dự án (`nghiep-vu.md`, mục 2.2; ghi "CĐA" kèm ngày khi chỉ là lựa chọn thẩm mỹ); (2) WCAG 2.2 mức AA; (3) hệ thiết kế của nền tảng: NHS Design System cho web, Material Design 3 cho Flutter; (4) 10 heuristics của Nielsen Norman Group (NN/g), nguyên lý Gestalt.

| Mục | Áp cho |
| --- | --- |
| 0. Mẫu màn | Web; mobile theo 15.4 |
| 1. Quy tắc cốt lõi | Chung; điều 9 là cách làm ở web, mobile theo mục 15.3 |
| 2. Hướng thiết kế, 2.2 Nhân văn | Chung |
| 2.1 Trang chủ cổng người thân (giới thiệu viện) | Web |
| 2.3 Cổng người thân | Chung (cổng web và app người thân cùng chức năng, Q-305); khung điện thoại ở 2.3 là bản web, app theo 15.4 |
| 3.1 Bảng màu, 3.4 Độ tương phản, 3.5 Trạng thái, 3.6 Ảnh đại diện | Chung |
| 3.2 Menu trái | Web |
| 3.3 Sáng, tối | Chung; cách lưu ở web ghi tại 3.3, ở mobile tại 15.2 |
| 4. Chữ | Chung; cách nạp font và utility `type-*` là của web, mobile theo 15.2 |
| 5. Bố cục, 5.1 Lưới thẻ hay bảng | Web; mobile theo 15.4 |
| 6. Hình khối, độ nổi | Chung |
| 7. Component | Công thức 7.2, trạng thái màn 7.3, lệnh và lỗi 7.4 là chung; tên component shadcn, `cva`, `Sheet` là của web, mobile theo 15.3 |
| 8. Câu chữ, 11. Nên và không nên | Chung |
| 9. Trợ năng | Chung; thuộc tính `aria-*`, focus bàn phím là của web, mobile theo 15.5 |
| 10. Co giãn theo màn hình, 12. Công cụ và skill, 14. Hiện trạng | Web; mobile theo 15.1, 15.4, 15.7 |
| 13. Quy trình | Chung |
| 15. Ứng dụng di động | Mobile |

## 0. Mẫu màn

Các màn web giống nhau nhờ dùng chung một số kiểu bố cục đã duyệt (CĐA 2026-11-20, 6.18.0; NN/g heuristic 4 "nhất quán và chuẩn"). Màu, chữ, trạng thái đã khóa ở các mục sau; mục này khóa thêm **cách xếp màn**.

| Mẫu | Dùng khi | Khung, component | Màn tham chiếu (kho web) | Chi tiết |
| --- | --- | --- | --- | --- |
| Danh sách và khung chi tiết | Nhiều đối tượng cần tìm, lọc, so sánh; thao tác trên từng đối tượng | `PageHeader`, `FilterBar`, `Table`, `DetailLayout` (khung phải từ 1280px, `Sheet` khi hẹp) | `approval-requests/`, `admin/AdminPage.jsx` (Tài khoản), `activities/`, `balance/BalancePage.jsx` (Theo người cao tuổi) | Mục 5 "Khung chi tiết", 5.1, 7.2 `detail-panel` |
| Dòng thời gian ca | Việc trong ca xếp theo giờ dự kiến | Nhóm "Quá hạn (n)", `shift-timeline`, `task-block`, `FilterBar`, `DetailLayout` | `care-tasks/ShiftChecklistPage.jsx` | Mục 5.1 dòng Checklist, 7.2 `shift-timeline` |
| Lưới thẻ theo giờ, dải cần làm ngay | Mỗi thẻ là một người trong một giờ, thao tác nhanh tại chỗ | `NowStrip`, lưới `Card` theo giờ | `medication/MedicationPage.jsx` | Mục 5 "Dải cần làm ngay", 5.1 dòng Phát thuốc |
| Màn theo luồng | Một hồ sơ đi qua nhiều bước có thứ tự | Một tờ rộng hết khung (từ 6.40.0; từ 1280px các giai đoạn xếp lưới hai cột), lưới ba cột cố định (dấu trạng thái, nội dung, thao tác): đầu màn, thanh tiến độ, bốn chip lọc, danh sách bước theo giai đoạn (bước bắt buộc có dấu *), nút Hoàn tất dính chân màn khi đủ bước bắt buộc; mỗi bước mở form trong popup giữa màn (từ 6.32.0; 6.31.0 là `Sheet` bên phải) | `admissions/AdmissionWorkspacePage.jsx` | Mục 5.3 |
| Bảng chỉ tiêu | Số liệu theo khoảng thời gian, có lọc | Danh sách nhóm dọc, thanh lọc một hàng, `report-table`, `metric-detail-sheet` | `reports/ReportsPage.jsx` | Mục 5.2, 7.2 `report-table` |

- Làm hay sửa một màn: chọn một mẫu trong bảng và ghi tên mẫu trong mô tả PR. Trong một mẫu được đổi thứ tự khối, cột, nhóm lọc, câu chữ; không đổi khung, component dùng chung, cách mở chi tiết.
- Không mẫu nào hợp, hoặc muốn lai hai mẫu: đề xuất phương án (trang so sánh, mục 13 điều 2) → chủ dự án duyệt → thêm dòng vào bảng này, tăng phiên bản → mới sửa mã. Bố cục chỉ một màn dùng thì ghi là bố cục riêng của màn đó, chưa thành mẫu; khi màn thứ hai cần thì mới thêm vào bảng và tách component ra `src/common`.
- Bố cục riêng đã duyệt, chưa là mẫu: hồ sơ xử lý cả trang của Sự cố và form ghi theo bước của Sự cố, Cảnh báo (mục 5.4; đề xuất 6.23.0 của Đức Anh, chủ dự án duyệt 2026-11-28, Q-463); Tổng quan "Cột chú ý" (`dashboard/DashboardPage.jsx`, mục 5.1, 7.2 `dashboard-attention`); cổng người thân (mục 2.1, 2.3); Đăng nhập `/login` (`auth/LoginPage.jsx`, thiết kế Figma "Đăng nhập · Web · Minh họa cắt giấy" của chủ dự án 2026-11-26): hai cột, trái nền `--sidebar-primary` có hình minh họa nét trắng đặt giữa theo chiều dọc, mép dưới mờ dần (giữ nền xanh ở chế độ tối), phải form rộng tối đa 356px, phải form không viền thẻ với chữ "Elder_Care", tiêu đề lớn, nút hiện mật khẩu 44 × 44, liên kết "Quên mật khẩu?" căn phải trên nút chính (chỉ khi kênh tin nhắn đã cấu hình, Q-06); dưới 1024px ẩn cột minh họa; Kế hoạch chăm sóc (`care-tasks/CarePlanPage.jsx`, Q-456, thiết kế Figma của chủ dự án 2026-11-26): ô tìm người cao tuổi có gợi ý; chưa chọn người thì hiện bảng hàng chờ "Cần lập hoặc sửa kế hoạch" (`CarePlanQueue.jsx`, Q-457: người cao tuổi, lý do, thời gian đã chờ, nút "Mở kế hoạch"); đã chọn người thì dải "Cần xem xét kế hoạch" cùng kiểu dải bản nháp, có nút phụ "Không cần thay đổi" (`CarePlanReviewNotice.jsx`), bảng kế hoạch hiện hành, bản sửa mở trong `Dialog` giữa màn rộng tối đa 960px, cao tối đa 90% màn hình, cuộn bên trong (đầu hộp thoại có tab, thân nền trang, thanh lệnh cố định cuối hộp thoại) thay cho khung phải 420px của `DetailLayout`; Figma vẽ panel trượt phải, chủ dự án đổi sang hộp thoại giữa màn 2026-11-26. Màn này không có phần thỏa thuận lựa chọn có rủi ro (chủ dự án bỏ 2026-11-26); dữ liệu cũ vẫn hiện ở checklist và màn quyết định mức chăm sóc.
- Bố cục riêng đã duyệt, chưa là mẫu (6.45.0, chủ dự án 2026-11-29): Điều chỉnh hợp đồng (`admissions/ChangeRequestsPage.jsx`): bấm dòng mở chi tiết yêu cầu trong `Dialog` giữa màn rộng tối đa 768px; Lập, Sửa yêu cầu 672px; Ghi xác nhận, Ký phụ lục, Gửi duyệt, Trả về nháp, Hủy 512px; mọi hộp cao tối đa 90% màn hình, cuộn bên trong, đầu và chân cố định. Mở Lập, Sửa, Ghi xác nhận thì hộp chi tiết tạm ẩn, đóng form thì trở lại chi tiết.
- Lệch mẫu chờ chủ dự án duyệt (6.47.0, E 2026-11-30, góp ý demo BF-10 và Q-473, Q-474): chi tiết bảng chi phí (`charges/ChargesPage.jsx`), chi tiết Yêu cầu phê duyệt (`approval-requests/ApprovalInbox.jsx`) và chi tiết Thông báo (`notifications/NotificationsPage.jsx`) mở bằng hộp thoại giữa màn ở mọi khổ (`DetailLayout` tuỳ chọn `popup`: `Dialog` `sm:max-w-3xl`, cao tối đa 90%) thay khung phải; form Thêm nhân viên (`shifts/StaffPage.jsx`) mở bằng hộp thoại giữa màn. Các màn khác giữ mặc định của mẫu. Không duyệt thì bỏ `popup` ở ba màn.
- Chưa có màn tham chiếu: Phòng, giường dạng thẻ phòng (`room-card`, mục 14 "Chưa thiết kế"). Màn chưa áp 6.x (mục 14) không lấy làm mẫu để chép.
- Skill `/ui-redesign` (mục 12) đi theo mục này khi dùng AI sửa bố cục.

## 1. Quy tắc cốt lõi

Mười điều phải giữ ở mọi màn hình:

1. Chỉ dùng biến (`bg-primary`, `text-muted-foreground`, `bg-(--avatar-1)`), không viết mã màu thô trong JSX.
2. Mọi thứ màu trơn: nền trang, menu, bề mặt, nút. Không gradient (CĐA 2026-10-28).
3. Trên nền trang chỉ dùng chữ chính và chữ phụ; chữ trắng chỉ đặt trên xanh đêm hoặc menu.
4. Đỏ chỉ cho việc gấp: Quá hạn, Khẩn cấp, "đã leo thang tối đa".
5. Xanh thương hiệu `#2597D0` chỉ dùng cho đồ họa, không dùng cho chữ hay làm nền nút chữ trắng.
6. Trạng thái luôn có chữ đi kèm; màu không bao giờ là tín hiệu duy nhất.
7. Mỗi màn có một việc chính và một nút chính (xanh đêm `#24496F`).
8. Nút lệnh và mục menu lấy theo quyền: menu theo ma trận quyền (Phụ lục 27, mục 19.3 `nghiep-vu.md`), nút lệnh theo danh sách lệnh được phép do backend trả.
9. Dùng component có sẵn trước, đổi giao diện ở một chỗ: web dùng shadcn và biến thể `cva` trong file component, không ghi đè màu bằng `className`; mobile dùng widget Material 3 và theme (mục 15.3).
10. Màu, cặp chữ/nền mới phải kiểm độ tương phản trước khi dùng (mục 3.4).

## 2. Hướng thiết kế

- **Chủ đề:** một tầng của viện dưỡng lão trong một ca trực.
- **Người dùng chính trên web:** điều dưỡng, nhân viên chăm sóc, trưởng tầng ở quầy trực (máy tính, máy tính bảng). Quản lý viện, bác sĩ, hành chính, kế toán, nhân viên bếp dùng cùng bộ khung. Người thân dùng cổng người thân trên điện thoại (NFR-10).
- **Việc chính:** biết ngay ai cần gì lúc này, ghi nhận nhanh và đúng loại kết quả.
- **Tính cách:** hiện đại, trẻ trung, sáng, thanh lịch, gọn gàng, phục vụ vận hành; không theo khuôn dashboard SaaS chung chung, không ồn ào.
- **Hình ảnh chung:** nền trơn xám xanh, menu trơn xanh đêm đậm, bề mặt trắng viền mảnh, nút chính xanh đêm; trạng thái là chữ màu, không nhãn màu phấn. Chỉ dị ứng có khối tô màu (CĐA 2026-10-28; NN/g heuristic 8).
- **Điểm nhấn:** giờ hiện tại và dòng thời gian ca có vạch "Bây giờ"; dải "Cần làm ngay" ngay dưới đầu màn; ảnh đại diện chữ cái giúp nhận ra người cao tuổi. Không thêm điểm nhấn trang trí khác.
- **Ưu tiên nội dung:** danh sách người cao tuổi, lịch chăm sóc, công việc thuốc, sự cố, bàn giao, tình trạng phòng/giường. Dùng bảng, dòng thời gian, danh sách việc, khung chi tiết bên cạnh khi hợp luồng làm việc hơn thẻ.
- **Định hướng:** Clinical & Calm, Enterprise Admin, Human-centered Care. Chính xác, an toàn đứng trước trang trí, nhất là phát thuốc, xử lý cảnh báo, bàn giao ca.
- **Nhân văn thể hiện qua nghiệp vụ, không qua trang trí:** người cao tuổi là một con người, không chỉ là hồ sơ. Hồ sơ cho thấy nhu cầu chăm sóc, người phụ trách chính, sở thích đã ghi nhận kèm người nói; danh sách việc luôn cho biết việc cho ai, ai phụ trách và lựa chọn của người đó. Chỉ hiện dữ liệu đã được ghi; không tự tính điểm, không tự suy ra hay gợi ý (Q-306, Q-307). Quy tắc chi tiết ở mục 2.2.
- **Hình ảnh:** chỉ dùng ảnh nhận diện người cao tuổi (5.1) ở chỗ cần xác định đúng người (hồ sơ; sau này là phát thuốc). Không dùng ảnh trang trí, ảnh kho, ảnh hoạt động làm như chức năng đã chạy. Chưa có ảnh thì hiện chữ cái và ghi "Chưa có ảnh". Người thân có quan hệ Hiệu lực thấy ảnh ở loại thông tin chung (spec 012 FR-046); các vai trò nhân viên theo quyền backend trả.
- **Không giả lập:** không làm như tích hợp IoT, bệnh viện, API đã hoạt động khi chưa triển khai; màn chưa thiết kế ghi rõ là chưa có.

### 2.1 Trang chủ cổng người thân (giới thiệu viện)

Trang chủ của cổng người thân (`src/features/family-portal/HomePage.jsx`), mở ra ngay khi người thân đăng nhập (mục 2.3). Trang giới thiệu viện trước, giá trị chăm sóc tiếp theo, rồi mới tới cách Elder_Care giúp gia đình đồng hành. Không còn trang giới thiệu công khai riêng. Phong cách Modern Healthcare Editorial: nhiều khoảng trắng, căn trái, ít thẻ; không gradient, không bóng đổ, không hiệu ứng tự chạy. Ý tưởng "Một nơi để sống, một nơi để an tâm"; ba giá trị Tôn trọng, An tâm, Đồng hành.

- **Thứ tự section:** đầu trang của cổng (mục 2.3); mở đầu (thông điệp, nút "Xem thông tin của <họ tên>" và "Tìm hiểu về viện", ảnh toàn cảnh); 01 Không gian sống và môi trường chăm sóc (phòng ở, sinh hoạt chung, sân vườn, khu vận động, thiết bị hỗ trợ, giường sẵn sàng, khi có dịch); 02 Con người và đội ngũ chăm sóc (vai trò từng vị trí, bảng "Gia đình liên hệ với ai" theo spec 012 FR-059); 03 Đời sống hằng ngày; 04 Quy trình chăm sóc và bảo đảm an toàn (đánh giá, kế hoạch, theo dõi sức khỏe, thuốc, bàn giao ca, sự cố); 05 Viện và gia đình cùng chăm sóc; Elder_Care giúp gia đình đồng hành (lối vào Hôm nay, Thăm, Phản hồi; quyền riêng tư); Cần trao đổi với viện. Tiêu đề 01 → 05 có số thứ tự màu xanh đêm.
- **Nền section** (token `--landing-*` trong `index.css`): trời `#9ABFDA` cho đầu trang, mở đầu và Elder_Care; trắng ngà `#FBF9F4` cho 01; trắng cho 02 và 04; be ấm `#F2EADF` cho 03 và 05; xanh đêm `#24496F` cho Cần trao đổi với viện. Ô ảnh giữ chỗ `#E4D8C6`.
- **Độ tương phản đã kiểm:** chữ chính trên trời 8,33:1, trên be 13,54:1, trên trắng ngà 15,35:1; chữ phụ trên be 5,23:1, trên trắng ngà 5,92:1; chữ trắng trên xanh đêm 9,30:1. Trên nền trời chỉ dùng chữ chính (chữ phụ chỉ 3,22:1).
- **Giá trị nói bằng việc làm:** mô tả công việc bằng hành động, quy trình, người chịu trách nhiệm; không hứa an toàn tuyệt đối; không số liệu, chứng nhận, thông tin đội ngũ chưa xác minh; không lời làm gia đình áy náy.
- **Tiếng nói có chủ là dấu nhận diện:** mỗi điều ghi về người cao tuổi mang nhãn người nói (`SourceTag`, mục 2.2): "Theo lời bà" (xanh trời), "Theo con gái" (xanh chàm), "Nhân viên ghi nhận" (nền phụ); việc đã xong mang nhãn xanh lá ("Viện đã xử lý", "Đã đặt").
- **Không có "Một tuần mẫu":** người thân đã đăng nhập xem trực tiếp ở các màn của cổng (Q-396 bỏ bản tin tuần).
- **Ảnh:** chỉ ảnh thực tế được phép sử dụng. Khi chưa có, dùng ô giữ chỗ ghi "Chờ ảnh thực tế được phép sử dụng" kèm chú thích; không ảnh kho, không ảnh thương hại hay vui vẻ giả tạo.
- **Không giả lập:** điều chưa có trong nghiệp vụ (sân vườn, khu vận động) ghi "chờ viện xác nhận"; kênh liên hệ ghi "chờ viện xác nhận"; quy trình, vai trò nêu trên trang phải có trong nghiệp vụ (2.3, 2.4, 5.3, 7.1, 7.5, 8.1 → 8.10, 9.x, 10.x, 11.x, 12.x, 13.1a, 13.5, 14.1 → 14.7).
- Chữ lớn dùng thang riêng của trang (mục 4); một họ font Be Vietnam Pro.

### 2.2 Nhân văn trong màn nghiệp vụ

Ba nguyên tắc đã chốt ở `nghiep-vu.md` (1.3; Q-347 → Q-364) hiện ra trên màn hình bằng các quy tắc dưới đây. Câu hỏi kiểm cho mọi màn có mong muốn hay quyết định của người cao tuổi: **ai nói, ai quyết, có hiệu lực tới khi nào**. Màn chưa trả lời được ba câu đó thì chưa xong.

**Tiếng nói có chủ (Q-347, BR-M01-14, 001 FR-023g)**

- Mỗi mong muốn, sở thích, thói quen, lựa chọn, ý kiến hiện kèm `source-tag` (nhãn người nói) và một dòng `caption` "Ghi bởi <người ghi>, <dd/MM/yyyy>". Nhãn: "Theo lời người cao tuổi" (xanh trời), "Theo <quan hệ>, <họ tên người thân>" (xanh chàm, luôn ghi rõ người nào), "Nhân viên quan sát" (nền phụ). Trang giới thiệu (2.1) dùng cùng component, chữ theo câu chuyện ("Theo lời bà").
- Thứ tự: tiếng người cao tuổi trước, rồi người thân, rồi nhân viên.
- Người cao tuổi và người thân nói khác nhau thì hiện hai dòng riêng cạnh nhau; không gộp, không chọn hộ, không gạch, không làm mờ ý kiến không được chọn.
- Mục đã ghi không có nút Sửa, Xóa. Thay đổi bằng nút "Ghi ý kiến mới"; mục cũ vẫn xem được ở "Lịch sử" của chính nhóm đó.
- Sở thích: mỗi nhóm một khối, trong khối mỗi nguồn tối đa một dòng hiện hành (Q-363).
- Quyết định có người quyết khác người nói (phiếu nguyện vọng, thỏa thuận lựa chọn có rủi ro, ý kiến vào ở) ghi riêng dòng "Người quyết định: …" theo BR-M01-15, tách khỏi danh sách ý kiến.

**Năng lực xét theo từng quyết định (Q-348, 001 FR-023h)**

- Không có nhãn, cột, bộ lọc, biểu tượng hay màu nào nói về năng lực của người cao tuổi ở danh sách, hồ sơ, thẻ việc, sơ đồ giường, menu.
- Nhận định "tự quyết được việc này hay không" chỉ hiện bên trong chính quyết định đó (phiếu nguyện vọng cuối đời, thỏa thuận lựa chọn có rủi ro), kèm Bác sĩ ghi, thời điểm, cách đã hỗ trợ người cao tuổi hiểu thông tin và ngày xem lại.
- Màn đời sống hằng ngày (sở thích, hoạt động, khách thăm, người đón) không có ô nhập hay dòng hiển thị về năng lực.
- Tình trạng do Tòa án tuyên chỉ hiện ở bản đồng ý và hồ sơ người đại diện theo pháp luật (người thân quan hệ "Khác", Q-359), kèm quyết định của Tòa án làm bằng chứng.

**Lựa chọn của người cao tuổi (Q-349, Q-350, Q-356, Q-360, Q-361)**

- Thỏa thuận lựa chọn có rủi ro hiện bằng `choice-note` trên mọi thẻ việc và khung ghi nhận của người đó (005 FR-030): "Lựa chọn của người cao tuổi: … Đã trao đổi rủi ro, xem lại dd/MM/yyyy." Chữ thường có nhãn, không nền (mục 7.2 `care-notes`); không dùng hổ phách, đỏ (đây không là cảnh báo); không chặn việc, không có nút. Thứ tự trên thẻ: dị ứng, lựa chọn, lưu ý chăm sóc.
- "Không thực hiện" có loại lý do bắt buộc, chọn bằng danh sách nút; "Người cao tuổi từ chối" luôn đứng đầu; ghi chú tùy chọn, gợi ý ghi điều người cao tuổi nói. Kết quả hiện tông `neutral` như mọi việc Không thực hiện, không tô màu riêng cho từ chối.
- Ý kiến vào ở: lệnh Hoàn tất tiếp nhận hiện ý kiến hiện hành của người cao tuổi kèm nhãn người nói trước khi bấm. Chưa ghi ý kiến thì `Alert` tông `attention` cảnh báo, không chặn. Ý kiến "Không đồng ý" thì ô lý do của lệnh bắt buộc và đặt ngay dưới dòng ý kiến.
- Nhắc ngày xem lại là thông báo mức Nhẹ, không đổi màu thẻ, không thêm dấu trên hồ sơ.

**Riêng tư và phạm vi thông báo (Q-351 → Q-354, Q-357, Q-358, Q-362, Q-364)**

- Thông báo sự cố chia hai khối có tiêu đề: "Phần chung" (có sự cố, loại, mức, thời điểm, viện đã xử lý) và "Phần sức khỏe" (biểu tượng khóa). Thông báo sự cố cho người thân do hệ thống tự gửi theo phạm vi đồng ý (009, 007 FR-082), nhân viên không soạn: chi tiết sự cố hiện người thân nhận từng phần và bản ghi gửi. Người thân chưa được đồng ý chỉ thấy dòng khóa "Phần sức khỏe chỉ hiện với người thân được người cao tuổi đồng ý chia sẻ", không lộ tiêu đề hay độ dài của nội dung bị ẩn.
- Gửi ngoài phạm vi đồng ý (Q-354): bản ghi gửi hiện tên trường hợp áp dụng (ví dụ "Khẩn cấp, người liên hệ chính, nội dung tối thiểu").
- Mong muốn về khách thăm, người đón: màn lượt thăm, lượt đón và danh sách người được phép đón hiện mong muốn đang hiệu lực của người cao tuổi cạnh tên người thân, kèm nhãn người nói. Yêu cầu trái mong muốn hiện `Alert` tông `attention` "Trái mong muốn của người cao tuổi" và trạng thái chờ Quản lý viện duyệt; khung duyệt bắt buộc lý do và ô xác nhận "Đã trao đổi với người cao tuổi". Yêu cầu bỏ người được phép đón không có cảnh báo này.
- Giao diện không tự đổi quyền hay tự ẩn người theo mong muốn (Q-307); chỉ hiện và để người có quyền ra lệnh.

**Lời văn**

- Gọi người cao tuổi bằng họ tên (hoặc "người cao tuổi" khi không có tên); không gọi bằng bệnh hay số giường ("bệnh nhân sa sút trí tuệ", "giường 202-A").
- Mô tả việc đã xảy ra, không gắn nhãn con người: "từ chối", không "không hợp tác", "chống đối".
- Không có chữ, biểu tượng hay màu nào ngụ ý người cao tuổi là gánh nặng hay đối tượng bị quản lý.

### 2.3 Cổng người thân

Cổng người thân là bản web (`src/features/family-portal/`, đường dẫn `/family`; đăng nhập ở `/login`, màn chung với nhân viên từ 002 T045), khung riêng, không dùng `AppShell` và menu trái của nhân viên. Đăng nhập xong vào Trang chủ (mục 2.1). Trong bản mẫu nhân viên, chọn vai trò Người thân cũng mở cổng này. App người thân trên mobile làm theo mục 15. Các màn P1 → P11 ở `docs/thiet-ke/man-hinh-theo-actor.md` (M37).

- **Đầu trang:** cùng kiểu đầu trang của trang chủ: dải nền trời dính đầu, logo (về Trang chủ), các mục, tên người đăng nhập, nút Đăng xuất.
- **Máy tính (từ 1024px):** 5 mục trên đầu trang dạng viên thuốc (Trang chủ, Hôm nay, Thăm, Thông báo, Thêm; Q-396 bỏ Bản tin). Trang chủ rộng toàn màn như mục 2.1; các màn khác rộng tối đa 960px; Hôm nay chia hai cột, thẻ người cao tuổi chiếm cả hàng.
- **Điện thoại:** thanh dưới 4 mục (Trang chủ, Hôm nay, Thăm, Thêm), cao 56px, mục đang chọn có nền xanh trời quanh biểu tượng; Thông báo là nút chuông ở đầu trang. Một cột.
- Số việc chờ người xem (thông báo cần xác nhận đã nhận, việc chờ người đại diện quyết định) hiện trên Thông báo bằng viên xanh đêm, không dùng đỏ.
- **Hiện theo quyền:** mục người thân không có quyền thì không hiện (spec 012 User Story 5): không có quyền xem sức khỏe thì không có mục Sức khỏe, lịch không có giờ thuốc; mục "Lịch chăm sóc hằng ngày" (ở "Thêm", spec 012 FR-076, Q-440) hiện cho mọi người thân có quan hệ Hiệu lực: mốc chung, giờ bữa, hoạt động chỉ giờ và tên, công việc chăm sóc có tên và trạng thái Hoàn thành / Chưa hoàn thành / Không thực hiện, giá trị đo chỉ khi có quyền xem sức khỏe có tác dụng; trong sự cố, phần sức khỏe thay bằng dòng khóa của mục 2.2. Chi phí cho người có quyền xem chi phí; hợp đồng, việc chờ quyết định cho người đại diện; đồ gửi cho người đại diện và người được phép đón. Khoản thuốc chỉ hiện mã vật phẩm khi người xem không có quyền xem sức khỏe.
- **Trang Tài khoản** liệt kê đủ sáu quyền của người xem (Có, Không) để người thân biết mình được xem gì; không sửa quyền ở đây.
- **Gia đình và quyền** (6.27.0, chủ dự án chọn phương án A 2026-11-24 khi test BF-12; spec 012 FR-013, FR-014, FR-015 (a), FR-050): mục ở "Thêm", ngay dưới Tài khoản, cho mọi người thân. Mỗi người thân một thẻ: họ tên (thêm "(bạn)" với người xem), quan hệ và vai trò, "Đang bật: …", yêu cầu Chờ xác nhận của người đó, nút `outline` "Đề nghị đổi quyền". Người đại diện thấy mọi người thân Hiệu lực và có nút chính "Thêm người được phép đón"; người thân khác chỉ thấy thẻ của mình và chỉ chọn được "Tắt …" quyền đang bật. Form mở bằng `Sheet`: chọn một quyền (nhãn "Bật …" hoặc "Tắt …" theo giá trị hiện tại; không có "Được yêu cầu thay đổi dịch vụ", không có "Nhận thông báo khẩn" của người liên hệ chính), lý do bắt buộc, nút "Gửi đề nghị". Sau khi gửi báo một câu theo kết quả: có hiệu lực ngay; trái mong muốn của người cao tuổi nên chờ Quản lý viện duyệt; chờ người đại diện xác nhận. Đặt, thôi người đại diện và dấu "được tự về" vẫn lập tại quầy.
- **Lệnh của người thân** theo cùng quy tắc form (mục 7.2): từ chối, mở lại bắt buộc lý do; đăng ký thăm từ chối ngay kèm lý do cụ thể, không tạo lượt.
- **Bản mẫu:** hiện theo một người thân có đủ quyền (người đại diện, người liên hệ chính, có tên trong bản đồng ý) để thấy mọi phần; quy tắc ẩn theo quyền vẫn có trong mã.

## 3. Màu

### 3.1 Bảng màu

| Tên | Sáng | Tối | Dùng cho | Biến |
| --- | --- | --- | --- | --- |
| Nền trang | `#EEF2F6` | `#0F1A2A` | Nền toàn trang, màu trơn | `--background` |
| Bề mặt | `#FFFFFF` | `#18243A` | Bảng, khối, dải cần làm ngay, khung chi tiết, khối việc | `--card` |
| Mặt nổi | `#FFFFFF` | `#1E2B44` | Ô nhập, nút lọc, menu nổi, khung ghi nhận | `--popover` |
| Chữ | `#0F2235` | `#E6EDF6` | Chữ chính | `--foreground` |
| Chữ phụ | `#50627A` | `#9AABC2` | Chữ phụ, nhãn; trên bề mặt, nền phụ hoặc nền trang | `--muted-foreground` |
| Nền phụ | `#F5F7FA` | `#1E2B44` | Nhãn trung tính, ô số nhỏ, rãnh thanh tiến độ | `--muted`, `--secondary` |
| Đường kẻ | `#DDE3EA` | `#2A3A52` | Viền bề mặt, đường chia (đậm hơn bản cũ để bề mặt trắng còn tách khỏi nền trang; Gestalt vùng chung) | `--border` |
| Viền điều khiển | `#7E8591` | `#7E8591` | Viền ô nhập (đạt 3:1 trên cả bề mặt và nền trang; WCAG 1.4.11) | `--input` |
| Xanh đêm | `#24496F`, chữ trắng | `#E6EDF6`, chữ `#0F1A2A` | Nút chính, mục lọc đang chọn, tiêu đề trang, vạch giờ hiện tại | `--primary`, `--primary-foreground` |
| Xanh trời đậm | chữ `#0B5F8A` / nền `#C0EAFF` | `#8DB4E2` / `#22344F` | Giờ hiện tại, nút tonal, giường giữ chỗ | `--accent-foreground`, `--accent` |
| Xanh thương hiệu | `#2597D0` | `#6F9FD6` | **Chỉ** đồ họa: thanh tiến độ | `--chart-2` |
| Xanh lá | nền `#E2F4EA` / chữ `#1F6B45` | `#173A2A` / `#7FD3A3` | Đã xong, ổn định | `--success`, `--success-foreground` |
| Hổ phách | nền `#FFECC0` / chữ `#8A5300` | `#3A2C10` / `#FFCB6B` | Cần chú ý | `--warning`, `--warning-foreground` |
| Đỏ | `#B42318`, nền `#FFECEC` | `#FF7A7E`, nền `#3A1A1C` | **Chỉ** việc gấp; chủ yếu là chữ (WCAG 1.4.3) | `--destructive`, `--destructive-subtle` |
| Sơ đồ giường | Đang sử dụng `#4A6FD6`, giữ chỗ (viền) `#1A8CC4`, Chờ sẵn sàng `#C77A12`, Đang bảo trì `#7A8699` | `#7B9BF0`, `#4FB6E6`, `#F2A646`, `#8A97AD` | **Chỉ** ô giường trong sơ đồ (`bed-cell`), không làm chữ hay nền chữ | `--bed-occupied`, `--bed-held`, `--bed-pending`, `--bed-maintenance` |
| Xanh chàm | nền `#C0D5FF` / chữ `#2A4A8F` | `#16273D` / `#9CC3FF` | Giường đang sử dụng, ảnh đại diện | `--info`, `--info-foreground` |
| Focus | `#24496F`; trong menu trắng | `#8DB4E2`; trong menu trắng | Viền focus bàn phím | `--ring`, `--sidebar-ring` |

Chưa có chỗ dùng cho `#0099FF` của letters.app (chỉ đạt 3,00:1 trên nền trắng); không thêm vào.

### 3.2 Menu trái

| Phần | Sáng | Tối | Biến |
| --- | --- | --- | --- |
| Nền | `#142B45` trơn | `#0B1320` trơn | `--sidebar` |
| Chữ, biểu tượng mục menu | `#C9D6E5`, mục menu `type-label` 14/500 | `#B8C6DA` | `--sidebar-foreground` |
| Logo, tên vai trò | `#FFFFFF` | `#FFFFFF` | `--sidebar-primary-foreground` |
| Nhãn nhóm, chữ phụ trong menu | `#9FB3CA` | `#B8C6DA` | `--sidebar-muted-foreground` |
| Mục đang chọn | nền `#FFFFFF`, chữ `#142B45`, đậm 500, bo 8px | nền `#E6EDF6`, chữ `#0B1320` | `--sidebar-accent`, `--sidebar-accent-foreground` |
| Rê chuột | `#FFFFFF1F` | `#FFFFFF1F` | `--sidebar-hover` |
| Logo | ô `#24496F`, lá trắng | ô `#24496F`, lá trắng | `--sidebar-primary` |
| Đường ngăn | `#FFFFFF1F`, đường trên khối người dùng | `#FFFFFF26` | `--sidebar-border` |

- Menu dính, cao bằng màn hình trên máy tính, màu trơn (CĐA 2026-10-28). Menu đậm tách rõ điều hướng với nội dung; không có dải màu.
- Mục đang chọn là nền trắng chứ không phải xanh đêm `#24496F`: xanh đêm trên nền menu chỉ đạt 1,54:1, không đủ 3:1 để nhận ra mục chọn (WCAG 1.4.11).

### 3.3 Sáng, tối

- Chế độ sáng là mặc định. Chế độ tối chỉ bật khi người dùng bấm nút sáng/tối ở khối người dùng cuối menu; ở web lựa chọn lưu trong `localStorage` (khóa `elder-care-theme`, `src/common/theme.js`), ở mobile lưu trên máy (mục 15.2); không theo cài đặt của máy.
- Token tối khai báo dưới lớp `.dark` trong `index.css`. Mọi màn phải xem được ở cả hai chế độ.

### 3.4 Độ tương phản (WCAG 2.2 mức AA)

Ngưỡng bắt buộc: chữ ≥ 4,5:1 (1.4.3); viền điều khiển, đồ họa cần nhận biết, mục chọn so với nền ≥ 3:1 (1.4.11); viền focus so với màu khi không focus ≥ 3:1 (2.4.13, mục 9.1). Phần người cao tuổi trên app: chữ thân bài ≥ 7:1 (1.4.6, mục 9.1, 15.6). Đã kiểm ở chế độ sáng (chế độ tối ở bảng thứ hai):

| Cặp | Tỷ lệ |
| --- | --- |
| Chữ chính `#0F2235` trên nền trang `#EEF2F6` | 14,35:1 |
| Chữ phụ `#50627A` trên nền trang | 5,54:1 |
| Chữ menu `#C9D6E5` / nhãn nhóm `#9FB3CA` trên nền menu `#142B45` | 9,74:1 / 6,69:1 |
| Chữ trắng trên nút chính `#24496F` (rê chuột 90%: ≥ 7:1) | 9,30:1 |
| Mục chọn trắng so với nền menu; chữ `#142B45` trong mục chọn | 14,37:1 / 14,37:1 |
| Chữ đỏ `#B42318` trên trắng / trên nền trang | 6,57:1 / 5,84:1 |
| Chữ hổ phách `#8A5300` / xanh lá `#1F6B45` / xanh trời đậm `#0B5F8A` trên trắng | 6,33 / 6,47 / 6,96:1 |
| Viền ô nhập `#7E8591` trên trắng / trên nền trang | 3,72:1 / 3,30:1 |
| Ô giường so với bề mặt trắng: Đang sử dụng, giữ chỗ, Chờ sẵn sàng, Đang bảo trì | 4,63 / 3,76 / 3,38 / 3,69:1 |
| Chữ phụ trên bề mặt trắng / trên nền phụ | 6,23:1 / 5,81:1 |
| Chữ nhấn `#0B5F8A` trên `#C0EAFF` | 5,45:1 |
| Chữ đỏ trên nền đỏ nhạt `#FFECEC` | 5,78:1 |
| Chữ hổ phách trên nền hổ phách `#FFECC0` (khối dị ứng) | 5,43:1 |
| Xanh thương hiệu trên rãnh thanh tiến độ (nền phụ) | 3,05:1 |

Chế độ tối:

| Cặp | Tỷ lệ |
| --- | --- |
| Chữ chính `#E6EDF6` trên nền trang `#0F1A2A` / trên bề mặt `#18243A` | 14,82:1 / 13,17:1 |
| Chữ phụ `#9AABC2` trên nền trang / trên bề mặt | 7,47:1 / 6,64:1 |
| Chữ menu `#B8C6DA` trên nền menu `#0B1320` | 10,75:1 |
| Mục chọn `#E6EDF6` so với nền menu; chữ `#0B1320` trong mục chọn | 15,79:1 / 15,79:1 |
| Viền ô nhập `#7E8591` trên nền trang / trên bề mặt | 4,70:1 / 4,18:1 |
| Chữ đỏ `#FF7A7E` / hổ phách `#FFCB6B` / xanh lá `#7FD3A3` trên bề mặt | 6,17 / 10,36 / 8,69:1 |
| Chữ hổ phách trên nền hổ phách tối `#3A2C10` (khối dị ứng) | 9,05:1 |

Không đạt nên cấm: xanh thương hiệu làm chữ (3,27:1 trên trắng); chữ trắng trên nền trang; xanh đêm `#24496F` làm mục chọn trên nền menu (1,54:1); rãnh thanh tiến độ màu đậm hơn nền phụ (xanh thương hiệu trên `#E3E7EC` chỉ 2,64:1).

### 3.5 Trạng thái → tông màu

Tên trạng thái lấy đúng theo `nghiep-vu.md`. `StatusBadge` ánh xạ theo bảng này; trạng thái mới chưa có thì xếp `neutral` và bổ sung bảng trong cùng thay đổi.

Từ 6.0.0 `StatusBadge` hiện **chữ màu 12/500, không nền, không viền** (CĐA 2026-10-28; WCAG 1.4.1 vì luôn có tên trạng thái; NN/g heuristic 8). Nền nhạt của từng tông chỉ còn ở `AllergyNote`, `alert-banner`, `prn-card` và nút `destructive`. Tông `held`, `neutral-outline` giữ viền vì cần tách khỏi tông khác cùng màu chữ.

| Tông | Hiển thị | Trạng thái |
| --- | --- | --- |
| `urgent` | Chữ đỏ | Thông báo mức Khẩn cấp; Công việc Quá hạn; người cao tuổi Quá hạn đánh giá lại (cột Đánh giá lại, dải đầu tab Đánh giá); dấu tài sản Quá hạn bảo trì, Quá hạn đăng kiểm, Quá hạn bảo hiểm; sự cố, cảnh báo mức Khẩn cấp; cảnh báo "đã leo thang tối đa"; liều thuốc Trễ, Bỏ lỡ; viền đỏ của thẻ cảnh báo Khẩn cấp hoặc đã leo thang tối đa; điều kiện kết thúc lưu trú Chưa đạt (yêu cầu 2026-11-24, ngoại lệ của quy tắc đỏ chỉ cho việc gấp) |
| `attention` | Chữ hổ phách | Thông báo mức Trung bình, Gửi thất bại, Không liên lạc được; liên hệ trực tiếp Chờ liên hệ; lượt nhắc gọi Chờ kết quả; Công việc Đến hạn; liều thuốc Đến giờ; cảnh báo, sự cố mức Trung bình; cảnh báo Mới, Leo thang (chưa tối đa); chỉ số Vượt ngưỡng; người cao tuổi Tạm vắng, Điều trị tại bệnh viện, Đang tiếp nhận; giường Chờ sẵn sàng; phòng đang cách ly; bàn giao Có ý kiến; yêu cầu thay đổi quyền người thân Chờ xác nhận; đề nghị mua hộ Chờ đồng ý; phản hồi Đang xử lý, Mở lại; đồ gửi Thất lạc, Hư hỏng; yêu cầu phê duyệt Chờ duyệt, Áp dụng không thành; tài khoản Khóa tạm; bản ghi ngoại tuyến Chờ xem lại; buổi hoạt động Không điểm danh; yêu cầu mua sắm Chờ đối chiếu, Lệch; tài sản Hỏng, dấu Chờ chuyển người; kết quả đồng bộ Đã nhận kèm nhãn mất quyền, Bị từ chối; quyền Đã thu hẹp (lệch ma trận); dị ứng (`AllergyNote`, có viền và biểu tượng cảnh báo); lượt người thân ở lại Chờ xác nhận |
| `settled` | Chữ xanh lá | Thông báo Đã xem, Đã xác nhận; liên hệ trực tiếp Đã liên hệ; lượt nhắc gọi Đã có kết quả; kênh thông báo Đang bật; Công việc Hoàn thành; liều thuốc Đã dùng; cảnh báo Đã đóng; bàn giao Đã xác nhận; người cao tuổi Đang lưu trú; lượt thăm Đã duyệt; phản hồi Đã phản hồi; hợp đồng Hiệu lực; quan hệ người thân Hiệu lực; quyết định của người thân Đã đồng ý, Đã xác nhận; yêu cầu phê duyệt Đã duyệt, Đã áp dụng; tài khoản Hoạt động; kết quả đồng bộ Đã nhận; buổi hoạt động Đã điểm danh; lượt ở lại Đã xác nhận; bản ghi đón Đã dùng; yêu cầu mua sắm Đã duyệt, Đã đối chiếu; lịch xe Đã hoàn thành; điều kiện kết thúc lưu trú Đạt, Đạt (ngoại lệ) |
| `held` | Chữ xanh trời đậm, viền cùng màu, nền trong | Giường Đang giữ chỗ (ghi kèm lý do) |
| `occupied` | Chữ xanh chàm | Giường Đang sử dụng; lượt thăm Đã vào; lượt ở lại Đang ở lại; tài sản Đang sử dụng; lịch xe Đang dùng |
| `neutral` | Chữ phụ | Thông báo mức Nhẹ, Chờ hết giờ yên tĩnh, Đã gửi, Không gửi; liên hệ trực tiếp Không liên hệ được; kênh thông báo Đã tắt; lỗi gửi (trừ Gửi thất bại); Lưu ý chăm sóc (`CareNote`, chữ chính trên nền phụ, biểu tượng thông tin); công việc Chưa đến hạn, Hoàn thành trễ, Không thực hiện, Hủy; công việc Chưa hoàn thành (Lịch chăm sóc hằng ngày của cổng người thân, Q-440); giường Trống, Đang bảo trì, Tạm ngừng sử dụng, Không sử dụng; người cao tuổi ở trạng thái cuối; lượt thăm Đã ra, Không đến, Hủy; quan hệ người thân Đã kết thúc; phản hồi Mới, Đóng; đồ gửi Đang giữ, Đang được người cao tuổi sử dụng; kỳ chi phí Tạm tính, Đã chốt; quyết định Đã từ chối; liều thuốc Chưa đến giờ, Từ chối, Không thực hiện, Tạm dừng, Mang theo, Đã hủy; cảnh báo, sự cố mức Nhẹ; cảnh báo Đã tiếp nhận, Chuyển sự cố; bàn giao Bản nháp, Đã lập; bản ghi Đã đính chính, Đã hủy ghi nhận (`CorrectionBadge`); yêu cầu phê duyệt Nháp, Từ chối, Đã hủy; tài khoản Không hoạt động; quyền Theo ma trận; buổi hoạt động Đã lên lịch, Đã hủy; đăng ký buổi Đã đăng ký, Đã hủy; lượt ở lại Đã kết thúc, Từ chối, Hủy; bản ghi đón Chưa dùng, Không dùng; yêu cầu mua sắm Nháp, Từ chối, Đã hủy; tài sản Sẵn sàng, Đang bảo trì, Đã thanh lý; lịch xe Đã đặt, Đã hủy |
| `neutral-outline` | Chữ phụ, viền màu viền điều khiển (`--input`, 3,38:1 trên trắng), nền trong | Tài khoản Đã khóa (tách khỏi Không hoạt động cùng tông trung tính, chủ dự án duyệt 2026-10-20) |

### 3.6 Ảnh đại diện

Bốn cặp màu: xanh trời nhạt, xanh chàm nhạt, xanh lá nhạt, xám (`--avatar-1` … `--avatar-4`); chọn cố định theo id người cao tuổi (`nctId`, trường có trong mọi hợp đồng). Không dùng hổ phách, đỏ cho ảnh đại diện.

## 4. Chữ

- Một họ font **Be Vietnam Pro** (dấu tiếng Việt rõ ở cỡ nhỏ), nạp 400, 500, 600 từ `@fontsource/be-vietnam-pro`; không thêm độ đậm khác, không dùng font monospace.
- Thang cỡ dùng utility `type-*` trong `index.css`: `caption` 12/500, `body-sm` 14, `label` 14/500, `body` 15, `card-title` 16/600, `title` 18/600, `metric` 24/600 (số, giãn −0,01em), `page` 26/600 (giãn −0,01em), `clock` 32/600. Không khai báo khóa `--text-*` (vì `cn()` hiểu nhầm thành màu).
- Nội dung từ 14px trở lên; 12px (`caption`) chỉ cho nhãn trạng thái, nhãn mục (nhãn phía trên một giá trị), mã hồ sơ (WCAG 1.4.4; NHS dùng chữ thân từ 16px; người dùng đọc ở quầy trực, cách màn hình một khoảng).
- Trong màn nghiệp vụ không dùng `text-sm`, `text-base`, `font-medium`, `font-semibold` rời để đặt cỡ hay độ đậm; chọn một `type-*`. `cn()` không biết `type-*`, nên không đặt `text-*` mặc định trong component nhận `type-*` từ nơi gọi (ví dụ `CardTitle` chỉ giữ `font-heading`, nơi gọi luôn truyền `type-*`). Component shadcn giữ `text-sm`, `text-xs` sẵn có khi trùng thang (14/20, 12/16); không dùng cỡ lẻ như `text-[0.8rem]`.
- Trạng thái (đã xong, quá hạn) chỉ đổi màu chữ, không đổi cỡ hay độ đậm, để thẻ không nhảy kích thước.

| Vai trò chữ | Utility | Ví dụ |
| --- | --- | --- |
| Tiêu đề trang | `type-page`, `text-primary` | "Tổng quan tầng 2" |
| Dòng phụ dưới tiêu đề trang, thân bài | `type-body` | Phạm vi, giờ cập nhật |
| Tiêu đề khu vực (thẻ lớn), giờ của khung | `type-title` | "Công việc trong ca theo giờ", "07:00" |
| Số liệu dashboard | `type-metric` | Số trong dải số đếm |
| Tên công việc, tiêu đề thẻ con | `type-card-title` | "Đo chỉ số sức khỏe" |
| Tên người cao tuổi trong thẻ gọn, giờ trong thẻ việc, số đếm chú thích, mục menu, tên nhóm menu | `type-label` | "Nguyễn Thị Lan", "08:30" |
| Nội dung thẻ, chú thích, phòng/giường, "Phụ trách: …" | `type-body-sm` | Giá trị trong thẻ bàn giao, "201-A" |
| Nhãn mục, nhãn trạng thái, mã hồ sơ | `type-caption` (nhãn trạng thái: `text-xs font-medium` của component, cùng giá trị) | "Quá hạn", "NCT-0001" |
| Giờ hiện tại | `type-clock`, `text-accent-foreground` | Ô phải của đầu màn |

- Nhãn số liệu dài cho phép xuống hai dòng (`text-balance`); số liệu canh đáy ô để các số trong một hàng thẳng nhau.
- 600 cho tiêu đề trang, tiêu đề thẻ, giờ hiện tại; 500 cho nhãn, nút; 400 cho thân bài.
- Tiêu đề trang màu xanh đêm (`text-primary`); giờ hiện tại màu xanh trời đậm (`text-accent-foreground`).
- Giờ, ngày, số đếm, số tiền dùng `tabular-nums`.
- Trang giới thiệu cổng người thân (mục 2.1) có thêm `display` 38/46 (từ 768px 56/64, 600, giãn −0,02em), `section` 24/32 (từ 768px 28/36, 600), `lead` 18/28, `reading` 16/26; không dùng các cỡ này trong màn nghiệp vụ.
- Viết hoa như câu thường; không viết hoa toàn bộ, không tô nổi một từ trong tiêu đề. Dòng dài tối đa khoảng 80 ký tự.

## 5. Bố cục

- **Khung chung** (`AppShell`): lưới hai cột, menu trái rộng 240px màu xanh đêm đậm (mục 3.2), nội dung bên phải (lề 16px, từ 768px là 32px; trên dưới 24px). Không có thanh trên trên máy tính. Căn trái toàn bộ. Nút **"Cần hỗ trợ"** của nhân viên (Q-463, CĐA 2026-11-28) có ở mọi màn: máy tính là nút đỏ cao 44px rộng hết menu, ngay dưới logo; dưới 768px là nút tròn 44px biểu tượng tay, nhãn đọc "Cần hỗ trợ", trên thanh trên trước ảnh đại diện. Cùng hộp gửi của màn Cảnh báo (`AssistDialog`); hiện theo quyền `EMERGENCY_ASSIST_BUTTON:CREATE`. Màn Cảnh báo, Sự cố giữ nút ở đầu màn (có nhắc yêu cầu cùng vụ) nên khung không đặt thêm. Đỏ vì đây là việc gấp (mục 1 điều 4); khác nút SOS của người cao tuổi (mục 5.4).
- **Menu:** logo, các nhóm mục theo vai trò, cuối là khối người dùng: ảnh đại diện vai trò, tên vai trò, tầng và ca, nút sáng/tối. Mục menu bo 8px, cao tối thiểu 40px, biểu tượng 16px. Từ 6.18.1 mục "Thông báo" có số thông báo chưa xem ở cuối dòng (`unreadCount` của `GET /me/notifications`, tải lại mỗi phút, khi quay lại cửa sổ và khi đổi màn): viên tròn nền `--sidebar-primary`, chữ `caption` `tabular-nums` màu `--sidebar-primary-foreground`, quá 99 ghi "99+", 0 thì ẩn; trình đọc màn hình nghe "Thông báo, n chưa xem". Bản mẫu không backend không có số.
- **Nhóm menu** (CĐA 2026-11-09): khối đầu không tên luôn hiện (Tổng quan, Báo cáo, Yêu cầu phê duyệt, Thông báo, Chờ xem lại); các nhóm theo vùng nghiệp vụ đóng mở được: Chăm sóc hằng ngày; Thuốc và sức khỏe; Dinh dưỡng, bữa ăn; Người cao tuổi, lưu trú; Người thân, khách thăm (không gọi "Người thân" vì trùng tên mục con); Nhân sự, ca trực; Chi phí, dịch vụ; Quản trị (`src/common/layout/navigation.js`). Tên nhóm là nút `Collapsible` cao 44px (9.1), chữ `label` màu `--sidebar-muted-foreground`, mũi tên chỉ phải khi đóng, chỉ xuống khi mở, có `aria-expanded`. Mặc định chỉ mở nhóm chứa trang đang xem (kể cả khi chuyển trang, tải lại); nhóm người xem mở, đóng được nhớ trong `localStorage` (khóa `elder-care-nav-groups`). Nhóm không còn mục sau khi lọc theo quyền thì ẩn cả nhóm. Từ 6.14.0 (chủ dự án duyệt 2026-11-17) trên cùng có nhóm ghim **Việc chính** của vai trò chính: 3–6 mục làm hằng ngày theo luồng BF, đúng thứ tự ở `PRIMARY_BY_ROLE` (`navigation.js`); luôn mở, không có nút thu gọn, tên nhóm là chữ `caption` màu `--sidebar-muted-foreground`; mục đã ghim không lặp lại ở nhóm gốc; mục vẫn lọc theo quyền như mọi mục khác, vai trò không còn mục nào thì không có nhóm.
- **Nút Quay lại** (6.15.0, chủ dự án yêu cầu 2026-11-17): App ghi lối các màn đã mở trong phiên (tối đa 20); có màn trước thì trên đầu nội dung, trước `page-header`, có nút `outline` cao 44px "Quay lại <tên màn trước>" (tên mục menu, màn con lấy tên riêng như "Hồ sơ tiếp nhận"), không có mũi tên (mục 8). Bấm về đúng màn và tham số trước đó. Chuyển màn do hệ thống (màn không được phép, đổi vai trò) không thêm vào lối. Màn đầu tiên của phiên không có nút.
- **Đầu mỗi màn** (`page-header`): đặt thẳng trên nền trang, không bọc thẻ. Bên trái tiêu đề nói phạm vi bằng câu bình thường và dòng phụ; bên phải giờ hiện tại (màn trong ca) hoặc ô tìm. Mỗi màn một ô tìm duy nhất (NN/g heuristic 4, 8). Không đặt dãy thẻ số liệu lớn ở đầu trang; số đếm nằm trên tab lọc.
- **Dải cần làm ngay** (`now-strip`, mới ở 6.0.0): một dòng trên bề mặt trắng ngay dưới đầu màn, nhãn đỏ "Cần làm ngay (n)" (Phát thuốc) rồi tên việc và người, nối bằng dấu phẩy; bấm một mục mở khung chi tiết của nó. Checklist ca không dùng dải một dòng mà dùng nhóm "Quá hạn (n)" gồm các khối việc đầy đủ (mục 7.2 `shift-timeline`), vì spec 005 FR-030 bắt mỗi dòng hiện đủ trường và việc Quá hạn lên đầu. Không tô nền đỏ. Chỉ hiện số liệu, cảnh báo đã có, không tự gợi ý (Q-306, Q-307). Không có gì thì không có dải (mục 11: việc gấp nổi lên bằng thứ tự).
- Màn nhân viên rộng tối đa 1600px (cổng người thân theo mục 2.3); khoảng cách giữa các khối 20px, giữa các khối việc 8px. Dùng `gap-*`, không dùng `space-x-*`/`space-y-*`.
- **Khung chi tiết** (`detail-panel`): từ 1280px là khung cố định bên phải rộng 420px, nền trắng, viền trái 1px, cao hết màn, cuộn riêng. Khung chỉ hiện khi đã chọn một mục: lúc mở màn chưa chọn gì thì danh sách rộng hết màn, bấm một mục thì khung mở ra và focus chuyển vào khung; khung có nút Đóng (biểu tượng X, nhãn "Đóng chi tiết") ở góc trên, Esc cũng đóng, đóng xong thì focus trở về mục đã mở (CĐA 2026-10-28; WCAG 2.1.2); danh sách vẫn thấy và bấm được bên trái, dòng đang mở có nền xanh nhạt. Dưới 1280px là `Sheet` mở đè bên phải. Áp cho mọi màn danh sách và màn Checklist ca, kể cả màn Người cao tuổi (bỏ hộp giữa màn của 5.22.0; CĐA 2026-10-28; Material 3 list-detail; NN/g heuristic 6). Nút chính của màn nằm ở chân khung. Khung phụ (lịch sử sở thích, Hoàn tất tiếp nhận, đính chính) vẫn là `Sheet` mở chồng.
- **Hồ sơ người cao tuổi trong khung** (6.7.0, chỉ trường của `Profile` trong api-001, mục 13 điều 6): ảnh nhận diện, họ tên, mã, trạng thái kèm "từ dd/MM/yyyy"; An toàn (dị ứng trong `activeHealthItems`, lưu ý chăm sóc `careNote`; ẩn khi backend bỏ phần sức khỏe); từ 6.31.1 hàng nút các phần (Sức khỏe, Đánh giá…) ngay dưới An toàn, rồi khối Chăm sóc (mức · loại hình lưu trú, nhu cầu chăm sóc ghi thành chữ), rồi Thông tin cá nhân (chỉ hiện ô có nội dung); hồ sơ trước của cùng người; nút "Cập nhật thông tin" ở chân khung, form mở bằng `Sheet`. Phòng, việc và liều thuốc trong ngày, lựa chọn đã trao đổi rủi ro, phụ trách chính, sở thích không có trong api-001 nên chưa hiện; thêm khi hợp đồng của feature sở hữu được nối vào màn này. Phần dài hoặc nhiều cột (Sức khỏe, Đánh giá, Đồng ý, Nguyện vọng) không làm tab trong khung 420px: khung có các nút mở từng phần, mỗi phần mở bằng `Sheet` rộng 768px chồng lên khung, danh sách vẫn ở bên trái; đóng `Sheet` thì về khung, focus trở về nút đã mở.

### 5.1 Lưới thẻ hay bảng

Một thẻ là **một đối tượng nghiệp vụ người dùng thao tác riêng lẻ**. Cần tìm, so sánh cột hay sắp xếp nhiều dòng thì dùng bảng.

| Màn | Dạng | Một thẻ là |
| --- | --- | --- |
| Phòng, giường | Lưới thẻ, chia theo khu và tầng | Một phòng; giường là ô bên trong |
| Checklist chăm sóc | Nhóm "Quá hạn (n)" trên cùng, rồi dòng thời gian ca (mục 7.2 `shift-timeline`): mỗi giờ một hàng, khối việc `task-block` xếp theo thời điểm dự kiến, vạch "Bây giờ"; tab lọc Tất cả, Quá hạn, Đến hạn, Chưa đến hạn, Đã xong (CĐA 2026-10-28; spec 005 FR-030; Gestalt gần nhau) | Một khối là một công việc chăm sóc, đủ trường của FR-030 |
| Phát thuốc | Dải "Cần làm ngay" (liều Trễ, Bỏ lỡ) ở trên; lưới thẻ, nhóm theo giờ dự kiến (giờ có liều Trễ, Đến giờ mở sẵn; giờ sau thu gọn; Đã xong cuối) | Một người cao tuổi trong một giờ dự kiến |
| Cổng người thân | Thẻ | Một người cao tuổi |
| Danh sách người cao tuổi | Bảng theo hợp đồng `GET /residents` của api-001: Người cao tuổi (ảnh đại diện, họ tên, mã), Ngày sinh, Mức chăm sóc, Loại hình, Trạng thái, Đánh giá lại (khi xem được đánh giá và có người cần đánh giá lại). Một ô tìm (`q`), thanh lọc trạng thái theo tham số `status` (không số đếm vì hợp đồng không trả), không có mục lọc việc riêng (6.31.1 bỏ "Cần đánh giá lại n"). Với Bác sĩ, Điều dưỡng, tab Đang tiếp nhận có cột "Đánh giá đầu vào" (6.31.1: "Chưa lập phiếu", "Có phiếu nháp", "Đã xác nhận", kèm trạng thái sức khỏe ban đầu; tính ở web từ api-001; bấm dòng mở khung "Việc tiếp nhận" (mục 5.3); không thông báo). Không có cột phòng, số việc hay cảnh báo trong ngày tới khi hợp đồng có trường đó (6.7.0) | — |
| Chi phí, số dư, nhật ký, lịch ca, tham số, báo cáo, lần xuất | Bảng | — |
| Tổng quan (dashboard 016) | Từ 6.17.0 (phương án B "Cột chú ý", chủ dự án duyệt 2026-11-19), sửa 6.37.0 (2026-11-29, "Việc của tôi", 000 FR-073 → FR-076): hàng trên hai cột, trái `dashboard-my-work` "Việc của tôi", phải "Tình hình" (đầu thẻ là mục `dashboard-attention` "Cần chú ý", rồi số chính "Người cao tuổi tại ngày" kèm biểu đồ, rồi dòng gọn giường theo trạng thái, công việc hôm nay, bàn giao chưa xác nhận, khu đang khoanh vùng); "Cần chú ý" không có dòng nào thì ghi thêm "Đã xét n chỉ tiêu lúc HH:mm:ss."; dưới là một thẻ "Các nhóm chỉ tiêu", mỗi nhóm một dòng `Collapsible` trong lưới `minmax(260px, 1fr)`, mở ra thì chiếm cả hàng và các chỉ tiêu xếp lưới bên trong (theo bản phác phương án B, sửa 2026-11-20) | Một nhóm chỉ tiêu (FR-020) khi mở ra là các dòng gọn "nhãn … số" bấm được; phần chia nhóm vẽ bằng biểu đồ có chức năng khi vẽ được (mục 5.2), không thì giữ dòng chữ; không dãy thẻ số liệu lớn |

Lưới dùng `repeat(auto-fit, minmax(<min>, 1fr))` để thẻ giãn lấp đầy hàng, kèm giới hạn rộng mỗi thẻ (`*:max-w-[480px]`) để thẻ lẻ không kéo dài cả màn: thẻ công việc, thẻ thuốc tối thiểu 280px, tối đa 480px; thẻ phòng tối thiểu 220px; thẻ việc ở Tổng quan tối thiểu 220px, tối đa 360px.

### 5.2 Biểu đồ có chức năng

Chủ dự án duyệt 2026-11-17 (6.14.0) cho Tổng quan và Báo cáo của 016. Biểu đồ chỉ vẽ dữ liệu `breakdown` mà api-016 trả, không tự tính chỉ tiêu (Q-306, Q-307); mỗi biểu đồ trả lời một câu hỏi vận hành. Component dùng chung `src/common/charts/BreakdownChart.jsx`, quy tắc chọn dạng và màu ở `chartRules.js`.

| Dạng | Dùng khi | Ví dụ |
| --- | --- | --- |
| Thanh chồng một hàng | Các phần cộng đúng bằng tổng (chia theo trạng thái, mức) | Người đang lưu trú, công việc hôm nay, chi phí kỳ |
| Thanh ngang so sánh | Các phần không cộng thành tổng (theo tầng, ca, nhân viên, tỷ lệ theo nhóm) | Tỷ lệ liều Bỏ lỡ theo ca, giường theo tầng |
| Không vẽ | Một phần, quá 12 phần hoặc tổng bằng 0 | Giữ dòng chữ "nhãn số, nhãn số" |
| Đường theo ngày | Chưa có: api-016 chưa trả chuỗi theo ngày; thêm phải "Đổi api" (đề xuất C2, chưa duyệt) | — |
| Thanh trong ô bảng (từ 6.17.0) | Dòng chia nhóm của `report-table`: thanh ngắn ở cột riêng, dài theo phần của tổng (thanh chồng) hoặc theo giá trị lớn nhất (thanh so sánh); thay khối "Biểu đồ" trên bảng | Giường Trống, Đang sử dụng trong báo cáo Người cao tuổi |

- Màu theo tông trạng thái 3.5: đỏ chỉ cho việc gấp (Quá hạn, Khẩn cấp, Bỏ lỡ); Chưa đến hạn, Hoàn thành trễ, Không thực hiện là trung tính; trạng thái giường dùng màu sơ đồ giường; phần không có tông dùng xanh thương hiệu (chỉ đồ họa), xanh chàm, xám.
- Màu không là tín hiệu duy nhất: chú thích ghi tên và số của từng phần; thanh so sánh có nhãn và số ở mỗi hàng; có bảng ẩn (`sr-only`) cho trình đọc màn hình.
- **Màn Chi phí** (6.42.0, chủ dự án chọn phương án C 2026-11-29): đầu màn có thẻ "Tổng quan kỳ chi phí": ô chọn kỳ, "Tổng chi phí kỳ này" (`type-metric`) và một thanh chồng chia tổng đó theo trạng thái bảng (Đang mở xanh thương hiệu, Chờ chốt hổ phách, Đã chốt xanh lá; chỉ là đồ họa), dưới thanh là chú thích "<trạng thái> n bảng, số tiền". Số liệu chỉ cộng tổng các bảng của `GET /costs/statements` đang hiện của kỳ, không tự tính chỉ tiêu (Q-306, Q-307); không có api-016. Thanh có `role="img"` và nhãn "Chi phí kỳ chia theo trạng thái", chú thích là danh sách có tên, số bảng, số tiền. Tổng bằng 0 hoặc âm thì không vẽ thanh. Dưới tiêu đề là một hàng: nút chính "Gom chi phí phát sinh" và các nút lệnh phụ dùng biến thể `tonal` (nền xanh trời nhạt, để không chìm vào nền trang), ô tìm cao 40px cùng hàng, căn phải (chủ dự án yêu cầu 2026-11-29); khung chi tiết lấy tên người cao tuổi làm tiêu đề, khối tổng hợp, và thanh lệnh dính chân khung (mục 7.1).
- Không biểu đồ tròn, 3D, gradient, hiệu ứng tự chạy. Biểu đồ không nằm trong `<button>`: số liệu vẫn là nút mở danh sách bản ghi (FR-009), biểu đồ đặt ngay dưới. Ở Báo cáo, từ 6.17.0 biểu đồ là thanh trong ô của dòng chia nhóm; số chính xác và lối mở chi tiết vẫn ở cột Giá trị.

### 5.3 Màn làm việc theo luồng: Hồ sơ tiếp nhận

Chủ dự án duyệt 2026-11-17 (6.14.0). Một lượt tiếp nhận là một màn (`src/features/admissions/AdmissionWorkspacePage.jsx`, khóa `admission-workspace`, mở bằng cách bấm tên người cao tuổi ở bảng Đăng ký tiếp nhận; từ 6.14.1 danh sách không còn khung chi tiết). Màn con không có mục menu riêng: quyền mở và mục được chọn trên menu theo màn cha (`PARENT_PAGE` ở `App.jsx`).

Bố cục 6.31.0 (chủ dự án duyệt 2026-11-26, thay phương án B của 6.20.0: bỏ cột Điều kiện bên phải, khối "Việc tiếp theo", "Đang chờ người khác" và danh sách bước gập, vì cùng một việc hiện ba lần). Một tờ (`rounded-xl border bg-card`), lưới ba cột dùng chung cho mọi hàng: cột dấu 1.5rem, cột nội dung, cột thao tác 12.5rem căn phải; mọi nút trong cột thao tác rộng bằng nhau. Dưới 640px cột thao tác xuống dưới nội dung, chip lọc hai hàng. Từ 6.40.0 (chủ dự án chọn phương án B 2026-11-29, vì `max-w-4xl` để trống nửa phải màn rộng) tờ rộng hết khung nội dung; đầu màn, tiến độ, chip lọc chạy hết bề ngang; từ 1280px (`xl`) các giai đoạn xếp lưới hai cột theo thứ tự (Hồ sơ và đăng ký | Sức khỏe và đánh giá; Giường, hợp đồng, đặt cọc | Sau tiếp nhận), cột phải có viền trái, hai giai đoạn cùng hàng cao bằng nhau; bộ lọc chỉ còn một giai đoạn thì một cột. Dưới 1280px một cột như cũ.

- Đầu màn (trong tờ): ảnh đại diện chữ cái ở cột dấu; "Tiếp nhận <họ tên>"; từ 6.35.0 bỏ hai dòng phụ (giới tính, tuổi, mã, loại lưu trú, ngày đăng ký, ngày muốn vào; mức dự kiến, ý kiến vào ở), chủ dự án yêu cầu 2026-11-27, chỉ còn dòng "Lượt <trạng thái>" khi lượt đã đóng; nút viền "Cập nhật đăng ký" ở cột thao tác (quyền cập nhật, lượt còn mở).
- Tiến độ: số bước xong ở cột dấu, thanh xanh đêm, "trên n bước xong" ở cột thao tác. Bốn chip lọc rộng bằng nhau, tách rời (`ToggleGroup` biến thể `chip`, chip chọn nền xanh đêm chữ trắng ở mọi bề rộng): "Việc của bạn", "Bắt buộc chưa xong", "Chờ người khác", "Tất cả" kèm số. Mặc định "Việc của bạn"; không có việc của bạn hoặc lượt đã đóng thì "Tất cả". Dưới chip: "* Bước bắt buộc trước khi hoàn tất tiếp nhận".
- Giai đoạn là dải nền phụ chạy hết bề rộng (tên bên trái; "x trên y xong", mũi tên gập mở bên phải), bấm cả dải để gập. Không biểu tượng ở chip, tiêu đề, nút.
- Mỗi bước một hàng: dấu trạng thái (tròn đặc xanh lá có dấu tích: xong; viền xanh đêm: việc của bạn; viền nét đứt: chờ người khác; gạch ngang: sau tiếp nhận, không còn kiểm, chưa làm ở lượt đã đóng); tên bước, bước là điều kiện Hoàn tất (ADM_A → ADM_F) có dấu * đỏ, không ghi "Bắt buộc"/"Không bắt buộc"; dòng phụ chỉ khi cần (bước Hợp đồng: "Cần hợp đồng Hiệu lực, ghi đúng mức đã đánh giá"; từ 6.35.0 mức của hợp đồng khác mức hiện hành thì thêm dòng chữ vàng "Hợp đồng ghi <mức>, đánh giá đầu vào là <mức>: <việc cần làm theo trạng thái hợp đồng>"). Cột thao tác: việc của bạn là nút nói rõ việc ("Ghi người thân", "Ghi bản đồng ý", "Chọn giường", "Lập hợp đồng", "Ghi thu tiền cọc"…); việc đầu tiên của bạn (bước bắt buộc trước, không bắt buộc sau) là nút chính duy nhất, hàng có nền xanh nhạt; bước của vai trò khác ghi "Chờ <vai trò>", không nút (lượt đã đóng không còn ai chờ: ghi "Chưa làm", từ 6.40.0); bước xong ghi "Xong" xanh lá, bấm tên để mở bản ghi khi có; Sau tiếp nhận ghi chữ, chỉ có nút khi lượt đã đóng.
- Dòng Hoàn tất chỉ hiện khi đủ bước bắt buộc (chủ dự án yêu cầu 2026-11-26): dính chân màn (cùng kiểu thanh lệnh mục 5.4), chỉ có nút chính "Hoàn tất tiếp nhận" ở cột thao tác (theo `allowedCommands`); từ 6.35.0 mở thẳng popup lệnh `sm:max-w-3xl` (`CompleteAdmissionPopup`, chủ dự án duyệt bản phác 2026-11-27), không qua tab Trạng thái và không có nút Hủy tiếp nhận ở luồng này: đầu khung họ tên · mã hồ sơ · loại lưu trú; "Ý kiến của người cao tuổi về việc vào ở" (chưa ghi hoặc "Không đồng ý" thì dòng `warning`); "Kiểm tra trước khi tiếp nhận": các bước bắt buộc đã xong (chấm xanh) và điều kiện còn thiếu do backend xem trước (`GET /residents/{id}/conditions/COMPLETE_ADMISSION`, chữ đỏ, khóa nút); "Giường đặt trước chưa sẵn sàng" (`RESERVED_BED_NOT_READY`) thì chip giường Trống khác ngay dưới (mặc định chỉ giường cùng loại phòng của hợp đồng, nút "Xem cả loại phòng khác (n)"), chọn thì gửi `details.switchAllocationToBedId` (003 FR-023), không chọn sẵn; lưu ý không chặn (chưa có bản đồng ý, chưa đủ phiếu nguyện vọng); "Ghi chú *" (`choice-tray`), ý kiến "Không đồng ý" thì "Lý do vẫn tiếp nhận *"; chân khung "Hủy", "Hoàn tất tiếp nhận". Xong lệnh thì bước Khai báo cư trú ghi "Hạn: trong 1 ngày sau tiếp nhận" (CFG-M02-12). Chưa đủ thì không có dòng này; bước không bắt buộc còn thiếu đã hiện ở danh sách nên không nhắc lại cảnh báo của lệnh. Lượt đã đóng ghi trạng thái ở dòng phụ đầu màn. Backend vẫn kiểm mọi lệnh.
- Form của bước mở bằng popup giữa màn (`SheetContent side="center"`: cao tối đa 90% màn, bo 16px, đầu và chân cố định, giữa cuộn; form một cột `sm:max-w-3xl`, form nhiều cột `sm:max-w-5xl`) (6.32.0, chủ dự án yêu cầu 2026-11-26): Lập đăng ký, Cập nhật đăng ký, Ý kiến, Người thân, Bản đồng ý, Sức khỏe ban đầu, Nguyện vọng (Nháp, phiếu mới), Phân bổ giường, Hợp đồng, phiếu Đánh giá đầu vào, Ghi thu tiền cọc (6.34.0). Chi tiết hợp đồng ("Mở hợp đồng") cũng là popup giữa màn (6.35.0, chủ dự án yêu cầu và duyệt bản phác 2026-11-27; `ContractDetail` `framed`, ở màn Hợp đồng xếp liền trong khung chi tiết): đầu khung "Hợp đồng <số>" kèm chấm trạng thái và chữ, dòng phụ họ tên · mã hồ sơ; phần lệnh mở ngay dưới đầu khung (Ghi nhận đã ký: dòng kiểm giường, có cả ngày vào; thiếu giường hoặc giường bắt đầu sau ngày bắt đầu hợp đồng thì chữ đỏ "… trả về nháp để sửa ngày bắt đầu, hoặc chọn lại giường" và khóa nút (FR-021, so theo ngày giờ Việt Nam như backend), Ngày ký * `DateField` không sau hôm nay, Người đại diện ký * chip không chọn sẵn, Bản scan *; Gửi ký hỏi lại "Gửi ký hợp đồng này?" (không có đoạn giải thích), cảnh báo backend trả (FR-025) hiện ở thông báo; lý do của Trả về nháp, Hủy, Gửi duyệt điều khoản); thông tin hai cột; "Chi phí" từng dịch vụ kèm đơn giá và "Mỗi tháng" (không còn "trong gói / ngoài gói"); "Đặt cọc" "Cần … · đã thu … · <trạng thái>"; chân khung cố định: "Hủy hợp đồng" chữ đỏ bên trái, "Sửa nội dung", "Gửi duyệt điều khoản…", "Trả về nháp" viền, nút chính "Ghi nhận đã ký" hoặc "Gửi ký" bên phải. Bỏ dòng "Trường tài chính được ẩn…" và "Kế toán xác nhận đặt cọc…". Khung chỉ xem còn lại (hồ sơ, các phần của hồ sơ, Việc tiếp nhận của Bác sĩ) vẫn là `Sheet` bên phải. Đóng khi chưa lưu thì hỏi lại (`DiscardChangesDialog`).
- Phân bổ giường (6.32.0, chủ dự án duyệt bản phác 2026-11-26; `BedAllocationSheet`, `src/features/beds/`): đầu khung "Phân bổ giường", dòng phụ họ tên · mã hồ sơ; Ngày vào dự kiến * (`DateField`) và Giờ * (HH:MM) bắt buộc với người Đang tiếp nhận; một hàng "Loại phòng" chip nhỏ tách rời (Tất cả, rồi tên loại bỏ chữ "Phòng", xếp theo số giường chuẩn; có hợp đồng thì bật sẵn loại của hợp đồng, chỉ là bộ lọc); danh sách gom theo khu – tầng, mỗi phòng một dòng (tên; loại phòng · Phòng nam / Phòng nữ / Không giới hạn giới tính), giường chọn được là chip tách rời, giường chưa sẵn sàng ghi giờ trên chip; không hiện người cùng phòng; Lý do phân bổ * (`choice-tray`); danh sách rỗng thì link "Mở Danh sách chờ" trong khung. Không xếp hạng, không chọn sẵn giường (Q-307).
- Đặt cọc (6.34.0, chủ dự án duyệt bản phác 2026-11-27): dòng phụ "Cần <khoản cọc của hợp đồng> · đã thu <sổ cọc>" cho mọi vai trò ("Không yêu cầu đặt cọc" khi hợp đồng ghi vậy); bước ghi Xong khi trạng thái đặt cọc của hợp đồng Chờ ký hoặc Hiệu lực là Đã đáp ứng hoặc Không yêu cầu (`GET /contracts/{id}/deposit`; điều kiện ADM_C_DEPOSIT của backend chỉ xét hợp đồng Hiệu lực, Hoàn tất tiếp nhận vẫn do backend kiểm); Hành chính không còn nút sang màn Số dư. Kế toán: hợp đồng chưa Chờ ký thì cột thao tác ghi "Chờ gửi ký hợp đồng" (sổ cọc mở khi Chờ ký, Q-225); từ khi Chờ ký nút "Ghi thu tiền cọc" mở popup tại chỗ `sm:max-w-3xl` (`DepositReceiptSheet`, `src/features/balance/`): đầu khung họ tên · mã nộp tiền; dải ba số Khoản cần đặt cọc, Đã thu, Còn thiếu; Cách nộp * chip "Chuyển khoản" / "Tiền mặt" không chọn sẵn (đổi cách nộp thì xóa lỗi cũ); lưới hai cột đều: Số tiền * (điền sẵn số còn thiếu, sửa được; vượt thì dòng `warning` "Vượt khoản cần đặt cọc …", vẫn lưu được) | Người nộp (điền sẵn người đại diện, sửa được; bắt buộc với tiền mặt); chuyển khoản: dòng nền phụ "Nội dung chuyển khoản phải có mã <mã nộp tiền>", Mã giao dịch ngân hàng * | Ngày nhận * (`DateField`, điền sẵn hôm nay), phần gập "Cùng lần chuyển có tiền vào số dư" (ô Số tiền vào số dư; một lệnh hai dòng cọc và số dư cùng mã giao dịch, FR-007); tiền mặt: Ngày thu * | Giờ * (điền sẵn lúc mở); ngày không sau hôm nay, giờ không sau lúc này (kiểm ở web, chủ dự án duyệt 2026-11-27); Ghi chú gập lại; chân khung "Hủy", "Ghi nhận tiền cọc"; hộp "Mã giao dịch ngân hàng đã dùng" như màn Số dư.
- Bước theo bản ghi của module khác (6.41.0, chủ dự án yêu cầu 2026-11-29): "Đối chiếu thuốc" (BF-01 bước 12, Q-411, Q-461) ở giai đoạn Sức khỏe và đánh giá, ngay sau Hồ sơ sức khỏe ban đầu, không có dấu *; theo phiếu "tiếp nhận" mới nhất chưa hủy (`GET /residents/{id}/medication-reconciliations`): Đã xác nhận ghi "Xong", dòng phụ "n thuốc" hoặc "Không dùng thuốc" (phiếu không có dòng); Chờ xác nhận, Mở, Nháp ghi dòng phụ "Chờ xác nhận" / "Đang lập" kèm "· hạn dd/MM/yyyy HH:mm" khi có hạn, quá hạn thì dòng phụ chữ đỏ; chưa có phiếu thì như bước chưa làm; nút "Mở đối chiếu thuốc" mở màn Phát thuốc ở chế độ Đối chiếu thuốc, chọn sẵn người. Lượt Đã tiếp nhận, giai đoạn Sau tiếp nhận: "Khai báo cư trú" (bước 15a, chỉ nội trú, bán trú ẩn bước) theo khai báo hiện hành (Đã xác nhận ghi "Xong", Cần khai báo ghi dòng phụ "Cần khai báo · hạn …", quá hạn chữ đỏ); "Kế hoạch chăm sóc" (bước 16) theo kế hoạch Hiệu lực hoặc Chờ hiệu lực ("Xong"), bản đang soạn ghi "Nháp" / "Chờ duyệt", không có nhu cầu chăm sóc và chưa có kế hoạch thì "Không cần kế hoạch riêng" (Q-457), nút mở màn Kế hoạch chăm sóc chọn sẵn người. Vai trò không đọc được bản ghi (Phụ lục 27, ví dụ Hành chính với đối chiếu thuốc, kế hoạch chăm sóc) thì cột thao tác ghi "Không có quyền xem"; bước đó không tính vào tổng. Bỏ câu cố định "Hạn: trong 1 ngày sau tiếp nhận".
- Chỉ hiện trạng thái đã ghi; không tự làm bước thay người. Nút chính chỉ theo thứ tự bước BF-01 và quyền của người dùng, không xếp hạng hay gợi ý thứ tự khác (Q-306, Q-307).

**Việc tiếp nhận của Bác sĩ, Điều dưỡng** (6.31.1, chủ dự án duyệt 2026-11-26): Bác sĩ không đọc được lượt đăng ký, hợp đồng (api-004 trả 403) nên không mở Hồ sơ tiếp nhận. Ở màn Người cao tuổi, tab Đang tiếp nhận (cột "Đánh giá đầu vào"), bấm một người mở khung riêng `sm:max-w-xl` "Việc tiếp nhận: <họ tên>" (`AdmissionTasksSheet`, `src/features/residents/`), chỉ dùng api-001:

- Đầu khung: mã hồ sơ · giới tính, tuổi · trạng thái kèm "từ"; "x trên 4 việc xong"; xác nhận đánh giá xong thì thêm dòng chữ xanh lá "Đã xác nhận đánh giá đầu vào: <mức>". Chân khung: nút "Mở hồ sơ" (khung hồ sơ đầy đủ).
- Bốn hàng cùng lưới, dấu trạng thái và cách ghi "Xong", "Chờ <vai trò>" như Hồ sơ tiếp nhận: Hồ sơ sức khỏe ban đầu ("Xác nhận sức khỏe ban đầu" khi có Nháp, "Ghi sức khỏe ban đầu" khi chưa có; mở `InitialHealthSheet`); Dị ứng, bệnh nền tự khai ("n mục chưa kiểm chứng", nút "Kiểm chứng" mở phần Sức khỏe); Nguyện vọng cuối đời, khi điều trị ("Hành chính đã ghi bản Nháp" hoặc "Chưa có phiếu", nút "Mở nguyện vọng"; Xong khi đủ hai phiếu); Đánh giá đầu vào và mức chăm sóc * ("Lập đánh giá" hoặc "Mở phiếu", mở `AssessmentSheet`).
- Nút chính là việc đầu tiên của bạn, bước bắt buộc trước; hàng đó nền xanh nhạt. Khung của từng việc mở chồng lên, đóng thì về khung việc và nạp lại. Nút theo `allowedCommands`; không tự tạo việc (Q-307).

### 5.4 Hồ sơ xử lý cả trang: Sự cố (đề xuất 2026-11-23, chủ dự án duyệt 2026-11-28)

Chi tiết dài, có nhiều khối làm việc cùng lúc thì mở cả trang; chi tiết ngắn giữ khung phải (mục 5 "Khung chi tiết").

| Nội dung | Cách mở |
| --- | --- |
| Chi tiết sự cố; cảnh báo nguy kịch (BF-17) | Cả trang (`CasePage`, `src/features/incidents/CasePage.jsx`) |
| Chi tiết cảnh báo khác | Khung phải (`DetailLayout`), danh sách vẫn thấy |
| Ghi nhận sự cố, Tạo cảnh báo | Cả trang, theo bước: cột trái các bước và câu đã trả lời, cột phải câu đang trả lời; loại chọn bằng lưới biểu tượng kèm tên |
| Lệnh ngắn (đóng, đổi mức, giao, chuyển viện, giao việc) | Hộp thoại |

- Đầu trang: đường dẫn "Sự cố / SC-1" (không thêm nút trùng nút "Quay lại" của khung chung), biểu tượng loại, tên, "Mức" và "Trạng thái" có nhãn riêng, thanh tiến trình trạng thái. Đã kết thúc thì thanh chỉ hiện bước đầu và bước cuối vì API không trả lịch sử trạng thái. Chuyển viện, về viện chỉ là dòng trong Diễn biến; đầu trang chỉ thêm một câu việc cần làm khi đang ở bệnh viện hoặc vừa về (sửa 2026-11-24). Chi tiết cảnh báo (khung 420px) không có thanh tiến trình.
- Hai cột (sửa 2026-11-24, góp ý test demo: quá nhiều khối, quá nhiều chữ): trái là phần cần biết để xử lý (thẻ thông tin khẩn cấp, "Cần gọi điện", Ghi nhận; giờ xảy ra, giờ tiếp nhận, xử lý ban đầu, người được báo gập vào "Xem thêm"); phải Diễn biến rồi Việc tiếp theo. Nút "Ghi diễn biến" và form nằm trong khối Diễn biến. "Cần gọi điện": người nhà hiện đủ, nhân viên chưa xác nhận gom thành một dòng, bấm mới mở danh sách.
- Lệnh nằm ở thanh lệnh dính chân trang, với chi tiết cảnh báo là chân khung (`CaseActionBar`, sửa 2026-11-24): một nút chính theo trạng thái (Tiếp nhận; Chuyển theo dõi; Đóng sự cố), lệnh hay dùng là nút viền, lệnh ít dùng (Đổi mức, Chuyển cho người khác, Chỉ tiếp nhận, Kết thúc theo dõi sau ngã; Kích hoạt khẩn cấp khi cảnh báo chưa ở mức Khẩn cấp) gom vào "Thêm thao tác". Câu nói rõ hậu quả hiện khi rê chuột; lệnh bị khóa nói lý do bằng một dòng trên thanh hoặc danh sách điều kiện trong khối Diễn biến. Trường chưa ghi gom thành một dòng "Chưa ghi: …".
- "Cần làm ngay" ở màn Cảnh báo chỉ gồm cảnh báo gấp chưa ai tiếp nhận.
- SOS (người cao tuổi bấm) và Cần hỗ trợ (nhân viên gửi) khác tên, khác biểu tượng, khác nguồn.

## 6. Hình khối, độ nổi

- Bề mặt nền trắng, viền 1px màu Đường kẻ, không đổ bóng. Khung chi tiết cố định chỉ có viền trái. Chỉ lớp nổi (menu nổi, `Sheet` mở đè, hộp thoại) có một tầng bóng.
- Bo góc theo cấp (CĐA 2026-10-28): 6px điểm nhấn, 8px mục menu, 10px ô giường, ô nhập, khối việc, khối dị ứng, 12px bề mặt (bảng, khối, dải cần làm ngay, hộp thoại); nút, chip lọc, nhãn nguồn, ảnh đại diện bo tròn hẳn.
- Không làm mờ nền, không kính mờ, không gradient, không hiệu ứng trang trí (mục 1 điều 2).
- Lớp phủ sau hộp thoại (`Dialog`) và `Sheet` mở đè: đen 40% (`bg-black/40`), không làm mờ, đặt ở `src/components/ui/dialog.jsx`, `sheet.jsx` cho mọi màn; đủ tối để lớp nổi tách khỏi nền xám của trang mà vẫn thấy màn phía sau.

## 7. Component

Dùng component shadcn (kiểu `base-nova`, nền Base UI) trước khi tự viết; thêm bằng `npx shadcn@latest add` vào `src/components/ui/`. Dự án dùng JavaScript: ví dụ `.tsx` viết lại thành `.jsx`. Thành phần dùng chung của dự án để ở `src/common/`, màn hình ở `src/features/<tên>/`.

### 7.1 Nút

| Biến thể | Giao diện | Dùng cho |
| --- | --- | --- |
| `default` | Nền xanh đêm, chữ trắng, rê chuột 90% | Nút chính, một nút mỗi màn; màn có khung chi tiết thì nút chính nằm ở chân khung (Ghi nhận ở Checklist ca) |
| `tonal` | Nền `#C0EAFF`, chữ `#0B5F8A` | Thao tác lặp lại nhiều lần trên một màn còn dùng lưới thẻ (Phát thuốc khi Đến giờ); nút lệnh phụ ở đầu màn Chi phí (6.42.0), nơi nút `outline` viền nhạt chìm vào nền trang |
| `outline`, `secondary`, `ghost` | Theo token | Thao tác phụ |
| `destructive` | Chữ đỏ trên nền đỏ nhạt | Chỉ thao tác xóa, hủy có hậu quả |

Nút bo tròn, cao 40px (nhỏ 32px, lớn 44px); nút trong form ghi nhận cao 44px.

### 7.2 Công thức

| Công thức | Component | Quy định |
| --- | --- | --- |
| `page-header` | `PageHeader` | Mục 5 |
| `file-input` | `FileInput` (`src/common/FileInput.jsx`) | 6.15.0 (chủ dự án yêu cầu 2026-11-17): mọi ô chọn tệp dùng component này, không viết `input type="file"` riêng. Khung viền nét đứt màu `--input`, nền `muted` nhạt, bo 10px, cao tối thiểu 44px; nút chọn tệp bên trong bo tròn, viền `--border`, nền `background`, chữ 14/500. Ô nhìn khác hẳn chữ mô tả (`FieldDescription`) ngay dưới. Vẫn là ô nhập thật: nhãn qua `htmlFor`, focus viền 2px `--ring` (9.1); chữ "chọn tệp", "chưa chọn tệp" theo ngôn ngữ trình duyệt |
| `now-strip` | `NowStrip` (`src/common/NowStrip.jsx`) | Mục 5. Bề mặt trắng bo 12px, cao tối thiểu 48px; nhãn đỏ `label` "Cần làm ngay (n)", rồi các mục `body-sm` là nút bấm mở khung chi tiết; bên phải chữ phụ tóm tắt việc sắp tới ("4 việc đến hạn trước 10:30") |
| `status-pill` | `Badge` + biến thể tông | Chữ màu 12/500, không nền, không viền (trừ `held`, `neutral-outline`), luôn có chữ trạng thái (mục 3.5) |
| `shift-timeline` | `ol` | Checklist ca, từ trên xuống: (1) nhóm "Quá hạn (n)" nhãn đỏ `label`, các `task-block` Quá hạn xếp lưới, cũ nhất trước; không có thì không có nhóm (FR-030: Quá hạn lên đầu). (2) Dòng thời gian: mỗi giờ tròn của ca một hàng, cột trái giờ `label` rộng 52px, bên phải các `task-block` còn lại xếp theo thời điểm dự kiến, xuống dòng khi hết chỗ; việc Quá hạn không lặp lại ở đây. Giữa giờ hiện tại và giờ kế tiếp là vạch "Bây giờ" 2px xanh thương hiệu kèm chữ "Bây giờ" xanh trời đậm. Giờ không có việc thì bỏ hàng. Lưới khối `repeat(auto-fill, minmax(260px, 1fr))`, tối đa 3 khối một hàng giờ. Dưới 768px khối xếp một cột |
| `task-block` | `button` | Một công việc chăm sóc, rộng 260–360px, bề mặt trắng bo 10px, cao theo nội dung (không cố định chiều cao). Chỉ hiện trường của hợp đồng `CongViec` (api-005) theo spec 005 FR-030, thứ tự: **dòng 1** khung thời gian "07:00–08:00" (`dauKhung`, `cuoiKhung`), thêm ", dự kiến 09:45" khi `thoiDiemDuKien` khác đầu khung, trái; chữ trạng thái phải; `caption` màu theo tông; **dòng 2** loại công việc (`loaiCongViec`) `label` 14/500, kèm mức quan trọng khi khác Thường chữ phụ `caption`; dưới là nội dung (`noiDung`) chữ phụ `body-sm` khi có; **dòng 3** `resident-avatar` 24px (ảnh `anh` khi có), họ tên, phòng/giường `body-sm`; việc gắn phòng, giường, khu vực thì hiện `viTri` thay người cao tuổi, biểu tượng tầng thay ảnh (CHK042); **dòng 4** nguồn (`canCu.loai`: "Kế hoạch chăm sóc", "Lịch đo", "Bữa ăn", "Phát sinh", "Làm lại"…) và dấu tồn (`dauTon`: "tồn từ ca trước", "tồn, chờ xác nhận") chữ phụ `body-sm`; "Chờ đo lại" chữ hổ phách khi `choXacNhanDoLai`; **dòng 5** (khi có) "Lựa chọn của người cao tuổi: …" (`thoaThuan` của checklist), "Lưu ý: …" (`luuYChamSoc`), mỗi mục tối đa 2 dòng, cắt thì có "Xem đủ" mở khung chi tiết (1.4.12). Người phụ trách (`nguoiThucHien`; không có thì "Chưa ai nhận") cuối khối. Không hiện dị ứng (spec 005, hợp đồng không có; đối chiếu dị ứng khi phục vụ bữa thuộc 014) và không hiện kết quả (chỉ có ở `CongViecChiTiet`). Quá hạn: giờ và chữ trạng thái đỏ, viền thường. Đã xong, Không thực hiện: nền trong, viền nét đứt, chữ phụ, bỏ dòng 4, 5. Đang mở: viền 2px xanh đêm, `aria-pressed`. Không có nút trong khối; bấm khối mở khung chi tiết. Trên app và web dưới 768px khối thành dòng trắng đủ cùng các trường (mục 15.4) |
| `task-detail` | `detail-panel` | Khung chi tiết của Checklist ca: dòng trạng thái ("Quá hạn, trễ 1 giờ 40 phút", đỏ) và mức quan trọng; tên công việc `title`; khung giờ, nguồn, người phụ trách; nội dung; ảnh đại diện, họ tên, phòng; "Chờ xác nhận đo lại" khi có; `ChoiceNote`, `CareNote` (không có `AllergyNote`); việc đã đóng: "Kết quả: …" từ `CongViecChiTiet`. Form ghi nhận theo hợp đồng `GhiNhan`: ô kết quả theo `loaiKetQua` của loại công việc, thời điểm thực hiện, ghi chú; **lý do bắt buộc** khi thực hiện sau cuối khung với việc Quan trọng, Bắt buộc; nút chính "Lưu kết quả" ở chân khung. Nút chữ "Không thực hiện được…" chỉ khi `lenhDuocPhep` có lệnh đó; loại lý do lấy từ `loaiLyDoKhongThucHien` của checklist. Cả form chỉ hiện khi `lenhDuocPhep` có lệnh ghi nhận |
| `care-notes` | `AllergyNote`, `ChoiceNote`, `CareNote` | Chỉ `AllergyNote` là khối: nền hổ phách nhạt, viền, biểu tượng cảnh báo, bo 10px. `ChoiceNote` và `CareNote` là chữ `body-sm` có nhãn `caption` phía trên ("Lựa chọn của người cao tuổi", "Lưu ý chăm sóc"), không nền; nội dung `ChoiceNote` theo mục 2.2 ("… Đã trao đổi rủi ro, xem lại dd/MM/yyyy.") (CĐA 2026-10-28; NN/g heuristic 8; an toàn trước trang trí, mục 2). Thứ tự giữ: dị ứng, lựa chọn, lưu ý. Trên dòng gọn (danh sách điện thoại) dị ứng là chữ hổ phách "dị ứng hải sản". Dùng chung ở khung chi tiết, khung ghi nhận, hồ sơ. Không có gì thì ghi "Chưa ghi nhận", không ghi "Không có" |
| `resident-photo` | `ResidentPhoto` trong hồ sơ | Ảnh tròn 64px, `alt` là "Ảnh <họ tên>"; chưa có ảnh thì chữ cái kèm "Chưa có ảnh" |
| `about-person` | Khối "Về người này" trong hồ sơ | Nhu cầu chăm sóc (nhãn nền phụ), nhân viên phụ trách chính, sở thích hiện hành theo nhóm; trong nhóm mỗi nguồn một dòng: mức, `source-tag`, "Ghi bởi …, dd/MM/yyyy" (mục 2.2). Sau khối An toàn. Từ 6.7.0 hồ sơ chỉ có phần Nhu cầu chăm sóc; phụ trách chính (008), sở thích (014) thêm khi hợp đồng của hai feature đó được nối; `OpinionHistorySheet`, `CompleteAdmissionSheet` (ý kiến vào ở, 004) giữ trong `features/residents/`, chưa gắn vào màn |
| `source-tag` | `SourceTag` | Viên thuốc cao 24px, chữ `caption`: `resident` xanh trời, `family` xanh chàm, `staff` nền phụ, `done` xanh lá (chỉ trang giới thiệu). Không truyền chữ thì dùng chữ mặc định theo nguồn |
| `handover-card` | `Card` | Ca → ca, trạng thái; người bàn giao, người xác nhận, số công việc tồn, số cảnh báo chưa xử lý; ở Có ý kiến ghi rõ ai phải bổ sung (Q-87) |
| `resident-avatar` | `ResidentAvatar` | Tròn 32px, chữ cái đầu của tên gọi (từ cuối họ tên), màu theo mã người cao tuổi, `aria-hidden` |
| `room-card` | `Card` | Tiêu đề số phòng, bên phải chính sách giới tính; dòng phụ loại phòng, mức chăm sóc được phép; ô giường lưới 2 cột; phòng cách ly ghi "Đang cách ly" (tông `attention`) |
| `bed-cell` | `button` trong thẻ phòng | Mã giường, rồi người đang ở hoặc trạng thái; tông theo mục 3.5. Sơ đồ nhỏ ở Tổng quan chia theo phòng (khối nền phụ, số phòng, 4 ô cao 28px), ô dùng màu đặc `--bed-*`: Đang sử dụng xanh chàm, Chờ sẵn sàng hổ phách, Đang bảo trì xám đậm; Đang giữ chỗ viền 2px `--bed-held` trên nền xanh trời nhạt; Trống viền mảnh trên nền trắng; Tạm ngừng sử dụng, Không sử dụng viền nét đứt. Chú thích luôn có chữ và số đếm |
| `filter-bar` | `Tabs` (web), chip (mobile) | Web: tab gạch chân kèm số đếm ("Quá hạn 2"), mục chọn chữ chính và gạch 2px xanh đêm, tab Quá hạn chữ đỏ khi số > 0, cả hàng có đường kẻ dưới. Mobile và web dưới 768px: chip bo tròn cuộn ngang một hàng, chip chọn nền xanh đêm chữ trắng (Material 3 tabs, chips) |
| `shift-bar` | `div` | Ô phải của đầu màn: giờ hiện tại `clock` xanh trời đậm, dưới là "còn x giờ y phút" `body-sm` chữ phụ. Mobile: thêm thanh 6px bo tròn trên rãnh nền phụ, phần đã qua xanh thương hiệu |
| `detail-panel` | `DetailLayout` (`src/common/DetailLayout.jsx`): khung cố định từ 1280px hoặc `Sheet` có `SheetTitle` | Mục 5. Chỉ hiện khi đã chọn một mục, có nút Đóng. Thông tin đối tượng, rồi các nút lệnh lấy từ danh sách lệnh được phép; nút chính ở chân khung |
| `dose-card` | `Card` | Hàng 1: ảnh đại diện, tên, phòng, nhãn trạng thái của thẻ (theo liều gấp nhất). Dị ứng (mọi thẻ thuốc). Mỗi liều: tên thuốc `card-title`, liều và đường dùng, nhãn nguồn ("Thuốc viện", "Gia đình gửi"), "Kiểm soát đặc biệt, phải trực tuyến", "Liều chung của tầng". Hàng cuối: nút **Phát thuốc** `tonal` khi Đến giờ, `default` khi Trễ; chỉ Điều dưỡng. Thẻ Trễ viền đỏ 1,5px. Liều Tạm dừng, Mang theo chỉ có chữ, không nút |
| `dose-sheet` | `Sheet` | Ảnh nhận diện 64px (chưa có ảnh thì chữ cái và "Chưa có ảnh"), tên, phòng, giờ và cửa sổ, dị ứng; mỗi liều một khối: Đã dùng / Từ chối / Không thực hiện (nút chia ba); Đã dùng: chọn lô khi gia đình gửi (không chọn sẵn, lô hết hạn ghi rõ và bị chặn), thời điểm dùng (điền sẵn giờ hiện tại, sau cửa sổ ghi "dùng trễ"), phản ứng; Từ chối, Không thực hiện: lý do bắt buộc. Một nút lưu cho các liều đã chọn, mỗi liều lưu riêng |
| `handover-draft` | Hai `Card` (5:7) | Màn Bàn giao ca, người bàn giao ở Bản nháp: bên trái bản ghi nguồn đang mở theo nhóm spec 008 FR-039 (a) → (g), mỗi dòng có nút "Thêm" (không lập sẵn mục); bên phải nội dung bàn giao: mỗi mục một khối có nhóm, người cao tuổi, trạng thái nguồn, "Cần ghi chú" khi nghiêm trọng, ghi chú, "Ghi đã xử lý" khi nguồn đã xong, "Bỏ mục" (mục chỉ số vượt ngưỡng, biến động người cao tuổi ghi "không bỏ được"); vấn đề cần theo dõi, nhận định chung; "Hoàn tất bàn giao" liệt kê điều còn thiếu |
| `handover-confirm` | Hai `Card` (7:5) | Đã lập: nội dung đã chốt, mỗi mục "Lúc chốt" và "Nay" khi khác; bên phải bản ghi nguồn mới sau khi lập (chỉ xem), ô ý kiến, "Gửi ý kiến", "Xác nhận bàn giao". Có ý kiến: người bàn giao thấy ý kiến và ô phản hồi bắt buộc. Cuối màn bảng các bàn giao trước |
| `alert-card` | `Card` | Ảnh đại diện, tên, phòng, nhãn mức; nội dung cảnh báo `card-title`; nguồn và số lần gộp; nhãn trạng thái, người phụ trách; hạn tiếp nhận; nút theo trạng thái (Tiếp nhận → Bắt đầu xử lý → Đóng cảnh báo) và "Chi tiết". Xếp Khẩn cấp trước, rồi leo thang tối đa. Khung chi tiết: lịch sử, Đóng (kết quả bắt buộc), Đổi mức (lý do bắt buộc; hạ từ Khẩn cấp chỉ Bác sĩ), Chuyển sự cố, Kích hoạt khẩn cấp |
| `prn-card` | `Card` | Thuốc khi cần: tên thuốc, khoảng cách tối thiểu, số lần tối đa trong 24 giờ, lần gần nhất; bị chặn thì khối hổ phách "sớm nhất được dùng lúc …", không có nút vượt chặn |
| `alert-banner` | `Alert` | `urgent` chỉ cho cảnh báo cần xử lý ngay; `attention` (hổ phách, có viền) cho điều cần chú ý mà không gấp: trái mong muốn của người cao tuổi, chưa ghi ý kiến vào ở (mục 2.2) |
| `opinion-history` | `Sheet` (`OpinionHistorySheet`) | Mở từ nút "Lịch sử" của từng nhóm sở thích: "Đang hiệu lực" (mỗi nguồn một dòng), "Lịch sử" (chữ mức màu phụ, "thay bằng mục mới ngày …"); nút "Ghi ý kiến mới" ở chân, chỉ cho vai trò được ghi |
| `admission-command` | `Sheet` (`CompleteAdmissionSheet`) | Thứ tự: ý kiến vào ở (khối nền phụ có `source-tag`, hoặc `Alert` `attention` khi chưa ghi), ô "Lý do của lệnh" (bắt buộc khi "Không đồng ý"), điều kiện tiếp nhận, nút chính |
| `incident-parts` | Hai `Card` + bảng | "Phần chung", "Phần sức khỏe" (biểu tượng khóa), mỗi phần ghi "Người thân nhận: …"; bảng "Bản ghi gửi" (giờ, người thân, phần đã gửi, căn cứ). Cổng người thân chỉ có Phần chung và dòng khóa |
| `visit-wishes` | `Card`, bảng, `Card` yêu cầu | Khối "Mong muốn của người cao tuổi"; bảng người thân có cột mong muốn kèm `source-tag`; thẻ yêu cầu trái mong muốn: nhãn trạng thái, `Alert` `attention`, khung duyệt (lý do, ô "Đã trao đổi với người cao tuổi") chỉ cho Quản lý viện |
| `family-stays` | Bảng, `DetailLayout`, `Sheet` (`src/features/relatives/stays/`) | Màn "Người thân ở lại" (012 US8, bố cục duyệt 2026-11-05): lọc Chờ xác nhận, Đã xác nhận, Đang ở lại, Đã xong (Đã kết thúc, Từ chối, Hủy) kèm số đếm; bảng Người ở lại (họ tên người thân, "với <người cao tuổi>"), Thời gian dự kiến (vị trí, "có đăng ký ăn"), Số đêm, Trạng thái. Khung chi tiết: thời gian dự kiến, thực tế kèm số đêm, lý do, đăng ký ăn; Chờ xác nhận có khối "Ý kiến người cùng phòng" (người được hỏi, kết quả Đồng ý/Không đồng ý, ghi chú) và "Xác nhận lượt ở lại", "Từ chối…" (lý do) cho Trưởng tầng, Quản lý viện; Hành chính "Hủy lượt…", "Gia hạn…" (lý do bắt buộc); Hành chính, Trưởng tầng "Bắt đầu ở lại", "Kết thúc ở lại". Hợp đồng không trả lệnh được phép nên nút theo trạng thái và vai trò (Phụ lục 27 chú thích 20), backend kiểm lại; ô ý kiến người cùng phòng luôn hiện vì web không biết số giường đang dùng, thiếu thì hiện 409 của backend. "Đăng ký ở lại" ở đầu màn (Hành chính) mở `Sheet` |
| `dashboard-block` | `Card` (`src/features/dashboard/`) | Một nhóm chỉ tiêu của dashboard 016 (FR-020): tiêu đề `card-title`; mỗi chỉ tiêu một `button` gồm số `type-metric` (canh đáy) và nhãn `caption`, bấm mở `metric-detail-sheet`; dòng chia nhóm `body-sm` dạng "Nhóm n" nối dấu phẩy; mẫu số 0 hiện "—" kèm "không có dữ liệu"; nhãn giá trị (chờ xem lại, trong phạm vi của bạn) dạng `caption`. Số Quá hạn tô chữ đỏ khi > 0 (mục 1 điều 4). Khối chưa có nguồn: "Chưa có dữ liệu" và lý do |
| `dashboard-my-work` | `Card` (`src/features/dashboard/MyWork.jsx`) | Từ 6.37.0 (chủ dự án duyệt 2026-11-29, 000 FR-073 → FR-076). Cột trái hàng trên của Tổng quan, tiêu đề "Việc của tôi (n)". Trên: việc đang chờ người dùng do backend tính (`GET /me/work-items`), mỗi luồng một nhóm có tiêu đề "<luồng> (n)" (Tiếp nhận, Yêu cầu chờ duyệt…), mỗi dòng: tên đối tượng (`type-body`), dòng phụ "<các bước> · chờ từ dd/MM/yyyy" (`type-caption`), nút `outline` "Mở →" mở màn xử lý (lượt tiếp nhận: Hồ sơ tiếp nhận; yêu cầu phê duyệt: màn Yêu cầu phê duyệt đúng yêu cầu; người cao tuổi theo bước đầu: đánh giá đầu vào mở khung Việc tiếp nhận, phân bổ giường mở khung phân bổ giường, người thân mở màn Người thân và quyền). Mục "Tổng quan" của menu có số việc (`total`), đọc máy là ", n việc chờ bạn", tải lại như số thông báo. Dưới: "Thông báo chưa xem (n)", mỗi dòng nút "Xử lý →", quá 5 dòng thì "Xem tất cả thông báo". Không có việc, không có thông báo thì ghi "Không có việc chờ bạn." tông `settled`. Giao diện không tự tạo việc (Q-306, Q-307) |
| `dashboard-attention` | `section` đầu thẻ "Tình hình" (`src/features/dashboard/`) | Từ 6.17.0, thay `dashboard-urgent`; từ 6.37.0 là mục đầu thẻ "Tình hình" (trước là thẻ cột trái), tiêu đề "Cần chú ý (n)" `type-label`. Mỗi dòng: số (`type-card-title`, `tabular-nums`) rồi nhãn, bấm mở danh sách bản ghi (`metric-detail-sheet`) hoặc màn Cảnh báo. Thứ tự: dòng "Cảnh báo đã leo thang tối đa, chưa tiếp nhận" (đếm từ `GET /alerts?maxEscalationReached=true&status=NEW&status=ESCALATED` của 007, FR-034; vai trò không xem được cảnh báo thì không có dòng này), rồi chỉ tiêu tông Gấp, rồi tông Cần chú ý, mỗi nhóm theo thứ tự bảng dưới. Chỉ hiện chỉ tiêu backend trả có giá trị lớn hơn 0; giao diện không tự đánh giá hay gợi ý (Q-306, Q-307). Không có dòng nào thì ghi "Không có việc tồn trong phạm vi của bạn." tông `settled`. Số tông Gấp chữ đỏ, tông Cần chú ý chữ hổ phách (mục 3.5) |
| `report-table` | `Table` trong `Card` (`src/features/reports/`) | Báo cáo một nhóm, từ 6.17.0: cột Chỉ tiêu, Thanh (mục 5.2 "Thanh trong ô bảng"), Giá trị; chỉ tiêu xếp theo nhóm chỉ tiêu (`Metric.group`), mỗi nhóm một dòng tiêu đề nền phụ; dòng tổng trước, dòng chia nhóm thụt lề chữ phụ; tử số / mẫu số và ghi chú riêng của chỉ tiêu là dòng `caption` dưới tên; nhãn "ngày chưa kết thúc" gộp một lần vào dòng "Tính đến dd/MM/yyyy HH:mm" trên bảng; giá trị bấm được mở `metric-detail-sheet`. Bảng `table-layout: fixed`, tên chỉ tiêu xuống dòng, không cuộn ngang. Bên trái bảng (từ 1024px) là danh sách nhóm báo cáo dọc, hẹp hơn là tab gạch chân cuộn ngang; bộ lọc khoảng, tầng, mức, chế độ chi phí một hàng là ô chọn gốc (mục 7.2 "Hàng ô lọc"), kèm chữ khoảng ngày đang xem "dd/MM → dd/MM/yyyy" |

Chỉ tiêu của `dashboard-attention` (mã api-016; tông theo mục 3.5, đỏ chỉ cho Quá hạn, leo thang tối đa):

| Tông | Mã chỉ tiêu |
| --- | --- |
| Gấp | `TASK.OVERDUE`, `ASSET.OVERDUE` |
| Cần chú ý | `HEALTH.CRITICAL_FLAGS`, `HEALTH.ALERTS`, `HEALTH.INCIDENTS`, `ACT.MISSING_PARTICIPANTS`, `ACT.OVERDUE_TRIPS`, `HEALTH.CONTAINMENT_ZONES`, `SHIFT.UNCONFIRMED_HANDOVERS`, `MED.OVERDUE_RECONCILIATIONS`, `HEALTH.OVERDUE_REASSESSMENTS`, `REGISTRATION.TO_DO`, `BALANCE.LOW_OR_OWING`, `LICENSE.FACILITY`, `LICENSE.STAFF` |
| `data-table` | `Table` với `variant="grid"` (`src/components/ui/table.jsx`) | 6.43.0 (chủ dự án chọn kiểu 1 trên trang so sánh 2026-11-29): bảng dữ liệu có viền ngoài 1px `--border` bo 10px, tiêu đề cột nền `--sidebar` (xanh đậm của menu), chữ `--sidebar-primary-foreground` 14/600, cao 44px, lề ngang 16px; dòng dữ liệu kẻ ngang 1px `--border`, ô lề 16px × 10px, không kẻ dọc, không dòng so le; rê chuột và dòng đang chọn nền `--muted`. Chữ trắng trên `#142B45` 13,9:1 (sáng), `#0B1320` (tối). Mặc định `plain` giữ kiểu cũ, các màn khác đổi dần từng màn (mục 13 điều 4). Đã áp: bảng của màn Chi phí, bảng Giao dịch của Số dư |
| `balance-list-detail` | `ResidentList` (`src/features/balance/ResidentList.jsx`) | 6.43.0: Số dư, thu chi, phần "Theo người cao tuổi" theo mẫu Danh sách và khung chi tiết (chủ dự án chọn phương án B 2026-11-29): cột trái 300px thẻ có ô tìm (tên, mã hồ sơ, bỏ dấu) và danh sách người cao tuổi (ảnh đại diện, họ tên, mã hồ sơ; chỉ dữ liệu của `GET /residents`, chưa có số dư từng người), dòng đang chọn `aria-pressed` nền `--muted`; cột phải: ảnh đại diện, họ tên, mã hồ sơ, khối số dư ba cột chia bằng đường kẻ dọc, thanh lệnh dưới khối (nút chính "Lập hoàn tiền, điều chỉnh", nút `tonal` "Cấn trừ tiền cọc"), bảng Giao dịch kiểu `data-table`, Quyết toán, Phiếu báo phí. Chưa chọn người thì cột phải ghi "Chọn một người cao tuổi". Mở thẳng từ Kết thúc lưu trú (`focus="resident"`) thì không có cột trái. Dưới 1024px danh sách xếp trên, cao tối đa 20rem |
| `service-catalog` | `ServicesPage` (`src/features/admissions/ServicesPage.jsx`) | 6.44.0 (chủ dự án chọn phương án A 2026-11-29): Dịch vụ, đơn giá theo mẫu Danh sách và khung chi tiết. Thanh lọc một hàng: ô tìm tên dịch vụ (bỏ dấu), ô chọn Loại; dưới đó tab Hiệu lực (mặc định), Ngừng hiệu lực, Tất cả (không số đếm). Bảng `data-table` nhóm theo loại: dòng nhóm nền `--muted` ghi tên loại (`card-title`) và "n dịch vụ"; cột Dịch vụ, Tính theo (đơn vị ghi một lần, chỉ thêm "kỳ …" khi khác đơn vị), Đơn giá hiện hành (căn phải, dưới là "Từ dd/MM/yyyy"; chưa có thì "Chưa có đơn giá"), Trạng thái (mỗi dòng ghi "Hiệu lực" hoặc "Ngừng hiệu lực"). Đơn giá hiện hành là phiên bản đơn giá hiệu lực hôm nay do `GET /services` trả (`currentUnitPrice`, `currentPriceFrom`; spec 004 FR-034), web không tự tính. Khung chi tiết: khối đơn giá hiện hành, bảng phiên bản đơn giá (`data-table`), thanh lệnh dính chân khung (nút chính "Thêm phiên bản đơn giá", nút `tonal` "Sửa dịch vụ", "Ngừng hiệu lực dịch vụ") |
| `urgent-items-sheet` | `UrgentItemsSheet` (`src/features/inventory/UrgentItemsSheet.jsx`) | 6.46.0 (019 BF-18, Q-464, chủ dự án 2026-11-29): bảng Hàng được phép mua gấp mở bằng nút `tonal` "Hàng được phép mua gấp" ở đầu màn Yêu cầu mua sắm, trong `Sheet` rộng 3xl. Bảng `data-table`: tên (kèm ghi chú), loại, bộ phận, hạn mức mỗi lần, trạng thái, thao tác "Sửa", "Ngừng", "Bật lại" (nút `tonal` có `aria-label` ghi tên mục). "Thêm mục" và form (bộ phận, tên, loại, hạn mức, ghi chú) chỉ khi Quản lý viện; Phụ trách bộ phận, Kế toán chỉ xem. Nút thao tác theo `allowedCommands` của backend; sửa gửi If-Match; mục không xóa, chỉ ngừng hiệu lực. Khi lập dòng yêu cầu, ô "Chọn từ bảng mua gấp" liệt kê mục Hiệu lực của đúng bộ phận và loại, kèm hạn mức, không chọn sẵn, không xếp hạng (Q-307); gõ tay lại tên khác thì bỏ liên kết với mục |
| `procurement-money` | `ProcurementDetail` (`src/features/inventory/ProcurementParts.jsx`) | 6.46.0 (Q-464, Q-465): khung chi tiết yêu cầu mua sắm thêm khối thông tin "Mua gấp theo bảng", "Cách chi tiền" (tự ứng), "Đã đưa tiền", "Đã thanh toán cho người mua" và bốn lệnh theo `allowedCommands`: "Mua gấp theo bảng…" (lý do không chờ duyệt được bắt buộc, dùng lại ô số tiền, ngày, nhà cung cấp, chứng từ của ghi đã mua), "Ghi đã đưa tiền…" (Kế toán: số tiền, ngày, hình thức tiền mặt hoặc chuyển khoản), ô chọn "Tôi tự ứng tiền túi" khi ghi đã mua nếu chưa có ghi đã đưa tiền, "Xác nhận đã thanh toán cho người mua…" (Kế toán: số tiền không quá số đã ghi mua, ít hơn thì bắt buộc lý do). Trạng thái mới "Chờ thanh toán cho người mua", tab lọc "Chờ thanh toán" |
| `metric-detail-sheet` | `Sheet` | Danh sách bản ghi tạo nên một con số (016 FR-009): tiêu đề chỉ tiêu và số, bảng bản ghi (thời điểm, tầng/khu, người cao tuổi, người thực hiện, trạng thái, "Chờ xem lại"); dòng rút gọn (Q-196) chỉ có họ tên, không mở được bản ghi; phân trang |
| `export-dialog` | `Dialog` | Nút chính "Xuất file" của màn Báo cáo: tóm tắt khoảng và bộ lọc, "File XLSX cùng số với màn hình, ghi vào nhật ký"; Quản lý viện có ô chọn "Có danh sách định danh người cao tuổi" và ô Mục đích (bắt buộc khi chọn); vai trò khác ghi "File chỉ có số liệu tổng hợp". Xuất xong hiện nút "Tải file" (`GET /files/{id}`) |
| `notification-inbox` | Danh sách dòng trong `Card`, `Sheet` | Hộp thông báo (009 T035): khối "Khẩn cấp chưa xác nhận" trên cùng, mỗi dòng viền đỏ 1,5px; dưới là danh sách dòng (mức, tiêu đề, thời điểm gửi, "Chưa xem" hoặc "Đã xem"), không dùng lưới thẻ. Thanh lọc mức và "Chưa xem", chọn loại sự kiện. Thông báo mới đến qua SSE thì danh sách tải lại, đọc qua vùng `aria-live`. Khung chi tiết: mức, loại sự kiện, thời điểm gửi và xem; mỗi phần nội dung một khối có tiêu đề theo loại thông tin ("Phần chung", "Phần sức khỏe" có khóa, "Chi phí", "Thăm", "Hợp đồng"); phần đã hết quyền xem thay bằng dòng khóa (mục 2.2); bản ghi nguồn chỉ là chữ khi chưa mở được; nút phụ "Ẩn khỏi danh sách" chỉ khi đã xem |
| `correction-sheet` | `CorrectionBadge`, `CorrectionHistorySheet` (`src/common/correction/`) | Đính chính dùng chung (000 FR-028, FR-029): nhãn "Đã đính chính" hoặc "Đã hủy ghi nhận" đặt cạnh bản ghi trên màn của module. Khung chi tiết: giá trị hiện hành; các lần đính chính theo thứ tự tăng dần (lần, loại "Sửa nội dung"/"Hủy ghi nhận", nội dung đúng, lý do, "Ghi bởi …, dd/MM/yyyy HH:mm, cách A/B/C"); nội dung gốc nguyên văn, không gạch, không làm mờ. Form ở chân khung chỉ khi màn truyền `canCorrect` theo lệnh được phép của bản ghi (mặc định ẩn; quyền thật ở backend): loại đính chính, ô nội dung do module khai (`fields`), lý do bắt buộc, nút "Lưu đính chính"; cách C báo "Đã gửi duyệt, mã yêu cầu …". Bản ghi đã Hủy ghi nhận không có form |
| Form ghi nhận | `FieldGroup`, `Field`, `ToggleGroup` | Kiểu nhập theo loại công việc (ml, mức ăn, giá trị đo, số lượng); "Không thực hiện" bắt buộc loại lý do (danh sách nút, "Người cao tuổi từ chối" đứng đầu), ghi chú tùy chọn (Q-350); ô và nút cao 44px |
| Trống | `EmptyState` (`src/common/PageState.jsx`, bọc `Empty`) | Nói rõ vì sao trống và làm gì tiếp; một kiểu cho mọi màn: biểu tượng, tiêu đề `EmptyTitle`, dòng phụ; mặc định là thẻ trắng, `bare` khi đã nằm trong thẻ (2026-11-13) |
| Điều hướng phụ trong màn | `SectionTabs` (`src/common/SectionTabs.jsx`) | Chuyển giữa các phần của một màn (Phòng, giường; Nhân sự; Đổi ca, nghỉ; Danh mục chăm sóc): cùng kiểu `filter-bar`, không dùng dãy `Button` đổi biến thể (2026-11-13) |
| Hàng ô lọc | `FilterBar` (`src/common/FilterBar.jsx`) | Ô tìm, ô chọn kỳ, ô chọn ca đặt trên danh sách: mỗi ô rộng 224–320px, không kéo dài hết màn; ô chọn gốc `select` lấy kiểu chung ở lớp base của `index.css` (2026-11-13) |
| `choice-tray` | `ChoiceTray` (`src/common/ChoiceTray.jsx`), danh sách ở `src/common/quickChoices.js` | 6.19.0 (chủ dự án chọn phương án B, 2026-11-21): ô nhập có danh sách lựa chọn cố định. Ô bo 10px viền `--input`, mục đã chọn là thẻ `accent` bo tròn có nút "Bỏ …"; bấm vào ô thì khay nền phụ mở ngay dưới ô (không lớp nổi), nút `ToggleGroup` `outline` cao 44px, cuối cùng là "Khác" mở ô gõ tự do; "Xong", Esc hoặc rời ô thì gập. Một lựa chọn: chọn xong tự gập. Giá trị lưu thành chữ ghép bằng "; " ở trường hiện có. Danh sách giống nhau cho mọi người cao tuổi, không chọn sẵn, không xếp hạng (Q-307, chủ dự án xác nhận). Dùng ở BF-01: nhu cầu khi đăng ký, lý do phân bổ giường, lý do lệnh hợp đồng, Hoàn tất và Hủy tiếp nhận, căn cứ, lưu ý chăm sóc, lý do hủy nháp đánh giá, nội dung Gia đình khai. Từ 6.31.1 dùng cả cho năm ô nhận xét đánh giá của Bác sĩ (chủ dự án yêu cầu 2026-11-26); không dùng cho ghi chú |
| `contract-form` | `ContractSheet` (`src/features/admissions/ContractParts.jsx`) | 6.33.0 (audit BF-01, chủ dự án duyệt 2026-11-27; thay ba bước của phương án B 6.21.0): popup giữa màn `sm:max-w-5xl`, đầu (tiêu đề, họ tên · mã hồ sơ) và chân ("Hủy", "Lưu hợp đồng nháp") cố định, đóng khi đã nhập thì hỏi lại. Một trang ba phần đánh số: "01 · Lưu trú" (Loại lưu trú *, Ngày bắt đầu * và Ngày kết thúc bằng `DateField`, ngày kết thúc * chỉ với nội trú ngắn ngày; lịch đến với bán trú), "02 · Mức, phòng" (Mức chăm sóc *, Loại phòng * chip tách rời xếp theo số giường chuẩn, chỉ loại phục vụ loại lưu trú; Kỳ tính phí * chỉ kỳ hợp loại lưu trú, đổi loại lưu trú mà kỳ không hợp thì bỏ chọn), "03 · Dịch vụ, đặt cọc". Dịch vụ theo Q-426: chăm sóc theo mức, phí lưu trú theo loại phòng, buổi bán trú theo loại lưu trú hiện thành dòng chữ kèm đơn giá (Q-300, không tick); "Dịch vụ đi kèm" gập sẵn, chỉ phục hồi, hoạt động, đưa đi khám, tiêm, mỗi hàng tên, đơn giá, nút "Chọn"; luôn ngoài gói, tính theo lần (chủ dự án bỏ nút "Thuộc gói" 2026-11-27, lưu thì gửi `inPackage` false); suất ăn, người thân ở lại, thuốc nguồn viện, vật phẩm, vật tư không có trong form (luồng riêng). "Đặt cọc *" hai chip "Có đặt cọc" / "Không yêu cầu đặt cọc", chọn Có thì "Khoản đặt cọc *" tự điền theo chính sách của web (chủ dự án chọn 2026-11-27, không ghi vào nghiệp vụ): 1 tháng phí cố định = phí chăm sóc theo mức + phí lưu trú theo loại phòng, đơn giá tại ngày bắt đầu; tự tính lại khi đổi mức, loại phòng tới khi Hành chính sửa tay; bán trú không có phí tháng nên nhập tay. Lập mới từ Hồ sơ tiếp nhận thì điền sẵn (chủ dự án duyệt 2026-11-27, chép lại thông tin Hành chính đã ghi, không phải gợi ý theo Q-307; sửa được): Loại lưu trú từ loại lưu trú mong muốn của lượt đăng ký; Ngày bắt đầu theo ngày vào của giường đã phân bổ, chưa có giường thì ngày muốn vào của lượt đăng ký (sửa 2026-11-27); nội trú mà ngày bắt đầu sớm hơn ngày vào của giường thì báo ngay dưới ô "Giường bắt đầu …; ngày bắt đầu hợp đồng không được sớm hơn" (004 FR-021); Mức chăm sóc là mức hiện hành, chưa có thì mức dự kiến; Loại phòng là loại phòng của giường đã phân bổ. Kỳ tính phí, dịch vụ đi kèm, đặt cọc không điền sẵn; mở rồi đóng ngay không hỏi lại. Lỗi báo dưới ô, lưu còn lỗi thì cuộn tới ô đầu tiên. Cột phải "Tóm tắt chi phí" rộng 18rem, dính khi cuộn: từng khoản kèm đơn giá hiện hành tại ngày bắt đầu (`/services/{id}/price-versions`); "Mỗi tháng" cộng khoản theo tháng; dòng "Đặt cọc" riêng, không cộng vào tháng. Giường (hướng 1, chủ dự án chọn 2026-11-27): hợp đồng ghi loại phòng, giường nằm ở phân bổ của 003 và không ghi vào hợp đồng; form (phần 02) và chi tiết hợp đồng hiện "Giường đã phân bổ: Phòng …, G… · Khu – Tầng" (không ghi lại loại phòng, chủ dự án bỏ 2026-11-27) đọc từ phân bổ Đang hiệu lực hoặc Tương lai; loại phòng của giường khác loại phòng của hợp đồng thì một dòng nền `warning` "Giường thuộc …, hợp đồng ghi …" (không tự đổi loại phòng, không chặn); Hồ sơ tiếp nhận hiện giường ở dòng phụ bước Giường và câu lệch ở bước Giường, Hợp đồng |
| `bed-picker` | `BedAllocationForm` (`src/features/beds/BedAllocationForm.jsx`) | 6.21.0: bảng một lựa chọn (nút tròn) thay ô chọn: giường, loại phòng, người cùng phòng (họ tên, giới tính, mức; 003 FR-022), sẵn sàng ("Ngay", "Từ …"); không xếp hạng, không chọn sẵn (Q-307). Ngày, giờ hai ô chữ dd/mm/yyyy và 24 giờ (ô ngày gốc của trình duyệt đi theo ngôn ngữ máy). Ở Hồ sơ tiếp nhận, lưu hợp đồng nháp nội trú khi chưa có giường thì mở ngay khung "Chọn giường cho hợp đồng vừa lập", ngày vào lấy từ hợp đồng (chủ dự án xác nhận không vi phạm Q-307), có "Để sau" |
| `family-declared-table` | `FamilyDeclaredEditor` (`src/features/assessments/FamilyDeclared.jsx`) | 6.22.0 (nhóm A BF-01, chủ dự án chọn phương án B 2026-11-21): năm chủ đề là năm khối cố định (`role="group"` tên chủ đề), mỗi khối một hoặc nhiều dòng, mỗi dòng một nguồn: ô `choice-tray` nhiều lựa chọn, nút chọn nguồn "Người cao tuổi", "Người thân" (kèm ô mã người thân), "Bỏ dòng" từ dòng thứ hai; "Thêm nguồn khác" thêm dòng cho cùng chủ đề; một nút "Lưu Gia đình khai" gửi các dòng có nội dung (lệnh thay toàn bộ danh sách); không đổi thì "Chưa có thay đổi để lưu.", lỗi báo tại dòng |
| `admission-start` | `NewAdmissionSheet` (`src/features/admissions/NewAdmissionSheet.jsx`) | 6.22.0: màn Đăng ký tiếp nhận có một nút chính "Lập đăng ký" (thay "Lập đăng ký", "Tiếp nhận mới"). Khung đi ba chặng: tìm hồ sơ theo họ tên, mã hồ sơ, số giấy tờ (kết quả là nút: họ tên, mã hồ sơ, trạng thái; người không Đang tiếp nhận bị khóa kèm "<trạng thái>, không lập đăng ký được"); "Tạo hồ sơ mới" hiện sau khi tìm, chỉ với vai trò tạo được hồ sơ; rồi form lập đăng ký của người đã chọn hoặc vừa tạo |
| Đang tải | `Skeleton` | Không tự viết hiệu ứng nhấp nháy |

### 7.3 Trạng thái màn

| Trạng thái | Cách hiện |
| --- | --- |
| Chưa có bản mẫu | `NotDesignedState`: bề mặt trắng, biểu tượng, "<tên màn>: chưa có bản mẫu", nói rõ chức năng chưa hoạt động |
| Không có quyền | `PermissionDeniedState`: nói rõ không có quyền và cần liên hệ ai; không hiện dữ liệu, không hiện nút lệnh |
| Đang tải | `Skeleton` theo đúng hình khối sẽ hiện (thẻ, dòng bảng); chưa có màn mẫu |
| Lỗi tải | `Alert` trong thẻ, nói chuyện gì xảy ra và nút Thử lại; chưa có màn mẫu |
| Trống | `Empty` trong thẻ, nói vì sao trống và làm gì tiếp |

Mọi trạng thái đặt trên bề mặt trắng, không đặt trực tiếp trên nền trang.

### 7.4 Lệnh và lỗi (research R-03 của 000)

- Nút lệnh chỉ hiện theo danh sách lệnh được phép do backend trả; giao diện không tự suy ra quyền.
- 409: hiện danh sách điều kiện chưa thỏa (`unmetConditions[]`) bằng `Alert` trong khung đang thao tác.
- 412: báo dữ liệu đã đổi, hiện giá trị mới (`currentValue`).
- 422: báo tại ô nhập bằng `data-invalid` trên `Field`, `aria-invalid` trên ô.

## 8. Câu chữ

- Tiếng Việt, thuật ngữ theo mục 2.4 `nghiep-vu.md`; ngày dd/MM/yyyy, giờ 24h (HH:mm), tiền VND (NFR-11).
- Nút nói đúng việc sẽ xảy ra: "Lưu kết quả", "Cho tạm vắng"; không "Gửi", "OK".
- Thông tin ghép viết thành câu ngắn có dấu phẩy. Không nối bằng dấu chấm giữa (·), không dùng kiểu "TỪ — mảnh câu", không thêm mũi tên vào link hay nút; mũi tên chỉ khi có nghĩa chiều ("Ca đêm → Ca ngày").
- Lỗi nói chuyện gì xảy ra và cần làm gì; không xin lỗi, không mơ hồ.
- Lời văn về người cao tuổi theo mục 2.2.
- Đường dẫn URL (`/login`, `/family`), neo trong trang (`#living-space`) và `id` trong mã dùng tiếng Anh, chữ thường nối bằng gạch ngang; chữ hiển thị cho người dùng vẫn bằng tiếng Việt (constitution X, research R-03).
- Không bịa quy tắc nghiệp vụ, quyền hay dữ liệu người cao tuổi. Dữ liệu minh họa để trong một file riêng (`src/common/demoData.js`), đầu file ghi rõ là minh họa. Từ 6.0.0 dùng họ tên hư cấu tiếng Việt ("Nguyễn Thị Lan" cho người cao tuổi, "Trần Thu Hà" cho nhân viên) thay cho dạng `[Họ tên NCT 1]`, để màn mẫu đọc như thật (CĐA 2026-10-28); gọi người cao tuổi bằng họ tên, không thêm "Ông", "Bà" (mục 2.2, 15.6); không dùng tên người thật, không ghi số giấy tờ, số điện thoại giống thật.

## 9. Trợ năng

**Mục tiêu:** WCAG 2.2 mức AA cho web và app (app áp theo WCAG2ICT, cách cài ở mục 15.5): 50 tiêu chí áp dụng (5 tiêu chí không áp dụng ở 9.5), cộng 4 tiêu chí AAA ở 9.1. Màn chưa đạt 12 điểm ở 9.2 thì chưa xong (mục 13). Số trong ngoặc là mã tiêu chí WCAG.

### 9.1 AAA dự án áp thêm

| Tiêu chí | Quy định |
| --- | --- |
| 2.5.5 Vùng bấm | 44px trên web (dùng trên máy tính bảng), 48 logical px trên app, 56 ở phần người cao tuổi (mục 15.6); kể cả tiêu đề nhóm thu gọn được. Nút nhỏ trong bảng 32px, vẫn ≥ 24px (2.5.8) và cách nhau ≥ 8px |
| 2.4.13 Hình dạng focus | Viền 2px liền màu `--ring` (trong menu `--sidebar-ring`, trắng), cách 2px, bao quanh cả phần tử, tương phản ≥ 3:1 với màu khi không focus; không chỉ đổi màu nền |
| 1.4.6 Tương phản 7:1 | Chữ thân bài ở phần người cao tuổi (mục 15.6) |
| 2.2.5 Đăng nhập lại không mất dữ liệu | Hết phiên (CFG-M15-10) khi đang nhập dở: đăng nhập lại xong thì form mở lại với giá trị đã gõ, giữ trên máy, không gửi lên server; không giữ mật khẩu, mã xác nhận. Vì máy dùng chung giữa các ca và bản ghi phải mang tài khoản của phiên gửi nó (002 FR-014a): bản nháp gắn với tài khoản, chỉ khôi phục khi đúng tài khoản đó đăng nhập lại; xóa ngay khi người dùng bấm Đăng xuất hoặc khi tài khoản khác đăng nhập trên máy |

### 9.2 Kiểm mỗi PR có màn mới hoặc màn sửa

1. Dùng hết màn bằng bàn phím; focus thấy rõ, không bị menu dính, đầu bảng dính, khung chi tiết cố định, thanh điều hướng dưới hay nút cố định ở chân màn che (web: `scroll-padding-top`, `scroll-padding-bottom` bằng chiều cao phần dính) (2.1.1, 2.4.7, 2.4.11).
2. Thứ tự focus và thứ tự trong mã khớp thứ tự nhìn, nhất là dải "Cần làm ngay", dòng thời gian, khung chi tiết; Esc đóng khung, focus trở về nút đã mở (1.3.2, 2.4.3, 2.1.2).
3. Ô nhập có nhãn; nói rõ ô nào bắt buộc; lỗi báo tại ô bằng chữ kèm cách sửa; tiêu đề khu vực, nhãn nói đúng nội dung (3.3.1, 3.3.2, 3.3.3, 2.4.6).
4. Trong cùng một quy trình (form nhiều bước, khung mở lại sau lỗi 409, 412, 422, quay lại bước trước), giá trị người dùng đã gõ được giữ lại; trừ mật khẩu, mã xác nhận. Đây là giữ điều người dùng đã nhập, không phải hệ thống tự điền hay gợi ý (Q-306, Q-307 vẫn giữ) (3.3.7).
5. Lệnh có hậu quả pháp lý, tài chính hoặc xóa, hủy dữ liệu (bản đồng ý, hợp đồng, chi phí, khóa tài khoản, hủy ghi nhận, xác nhận liều thuốc) có bước xem lại, hộp xác nhận hoặc cách hoàn tác (đính chính được tính) (3.3.4).
6. Trạng thái luôn có chữ; màu chữ, viền lấy từ token đã kiểm ở mục 3.4 (1.4.1, 1.4.3, 1.4.11).
7. Lưu xong, lọc xong, đồng bộ xong, thông báo mới được đọc qua vùng thông báo dùng chung (9.3), không làm mất focus (4.1.3).
8. Phóng chữ 200% và co về 320px bề rộng không mất nội dung, không cuộn hai chiều trừ bảng dữ liệu; tăng khoảng cách dòng, chữ không bị cắt: không đặt chiều cao cố định cho khối có chữ, chỗ cắt dòng thì xem được bản đủ (1.4.4, 1.4.10, 1.4.12).
9. Vùng bấm theo 9.1; không nơi nào dưới 24px (2.5.5, 2.5.8).
10. Tên link, nút nói đúng việc và đối tượng ("Chi tiết cảnh báo của Nguyễn Thị Lan", không chỉ "Chi tiết"); tên cho trình đọc màn hình chứa đúng chữ đang hiện (2.4.4, 2.5.3).
11. Bảng có ô tiêu đề; nhóm nút chọn, nhóm ô có tên nhóm; tiêu đề theo cấp (1.3.1).
12. Không chức năng nào chỉ làm được bằng kéo, vuốt, giữ lâu hay nhiều ngón; luôn có cách bấm một lần (nút lên xuống, ô nhập số, nút Đóng) (2.5.1, 2.5.7).

### 9.3 Làm một lần ở khung và component dùng chung

| Việc | Tiêu chí | Nơi làm |
| --- | --- | --- |
| Link "Bỏ qua menu" ẩn, hiện khi focus, đứng đầu mỗi trang, nhảy tới nội dung chính | 2.4.1 | `AppShell`, khung cổng người thân |
| Báo trước 2 phút khi sắp hết phiên, nút "Tiếp tục làm việc" (bấm là một thao tác nên CFG-M15-10 đếm lại từ đầu, đúng nghiep-vu.md "mỗi thao tác đếm lại"; không đổi thời gian tự đăng xuất); hết phiên thì giữ form theo 2.2.5, kể cả ràng buộc cùng tài khoản ở 9.1 | 2.2.1, 2.2.5 | Web: khung chung; app: phần nhân viên |
| Nội dung tự làm mới (Tổng quan 30 giây, danh sách nhận thông báo qua SSE) có nút "Tạm dừng tự làm mới" | 2.2.2 | `DashboardPage`, hộp thông báo |
| Đăng nhập, đổi mật khẩu cho dán và cho trình quản lý mật khẩu điền (web `autocomplete` `username`, `current-password`, `new-password`, `one-time-code`; app `AutofillGroup`, `autofillHints`); không CAPTCHA; nên có nút "Hiện mật khẩu". Ô họ tên, số điện thoại, email của người dùng có `autocomplete` | 3.3.8, 1.3.5 | Màn đăng nhập, form người thân |
| Tiêu đề trang theo màn ("Checklist ca, Elder Care"); hộp thoại, khung có tiêu đề; `lang="vi"` | 2.4.2, 3.1.1 | `AppShell`, `index.html` |
| Menu cùng thứ tự trên mọi màn; mỗi màn tới được bằng menu và bằng tìm hoặc link từ màn khác; trợ giúp (khối người dùng cuối menu, "Cần trao đổi với viện" ở cổng người thân, câu "báo cho quản trị hệ thống" trong lỗi) cùng vị trí, cùng chữ | 3.2.3, 2.4.5, 3.2.6 | `AppShell`, khung cổng người thân |
| Vùng thông báo dùng chung: `role="status"` cho đã lưu, kết quả lọc; `role="alert"` cho lỗi; app dùng `SemanticsService.announce` | 4.1.3 | `src/common/`, `lib/common/` |
| `Sheet`, `Dialog` giữ focus bên trong, Esc đóng, trả focus; tooltip, popover đóng bằng Esc, rê chuột lên được, không tự ẩn | 2.1.2, 1.4.13 | `src/components/ui/` |

### 9.4 Luôn giữ

- Phần bấm được là `button` hay `a` thật, không gắn `onClick` vào `div`; thành phần tự viết có vai trò, tên, trạng thái: mục menu đang chọn `aria-current="page"`, nút sáng/tối và khối việc đang mở `aria-pressed`, tab `aria-selected` (2.1.1, 4.1.2).
- Biểu tượng chỉ có hình có `aria-label`; ảnh, mã QR có chữ thay thế ("Mã QR đăng nhập cho Nguyễn Thị Lan, còn 4 phút"); biểu tượng trang trí và ảnh đại diện chữ cái `aria-hidden`; không dùng ảnh chứa chữ (1.1.1, 1.4.5).
- Hướng dẫn không dựa vào hình dạng, vị trí, màu hay âm thanh ("bấm nút bên phải") (1.3.3).
- Focus hay đổi giá trị một ô không tự chuyển màn, không tự gửi; cùng chức năng thì cùng tên, cùng biểu tượng trên mọi màn và hai nền tảng (3.2.1, 3.2.2, 3.2.4).
- Không khóa hướng màn hình dọc hay ngang (1.3.4); không thao tác bằng lắc, nghiêng máy (2.5.4); lệnh chạy khi nhấc tay, không khi vừa chạm (2.5.2); không phím tắt một ký tự (2.1.4).
- Không nhấp nháy quá 3 lần mỗi giây; đếm ngược của nút SOS chỉ đổi số (2.3.1). Âm thanh tự phát dài hơn 3 giây phải tắt được (1.4.2).
- Đoạn tiếng Anh có `lang="en"`, trừ tên riêng, mã (3.1.2).
- Chuyển động chỉ khi người dùng thao tác, 150–200ms; tắt khi máy bật giảm chuyển động. Không có hiệu ứng tự chạy khi tải trang.

### 9.5 Không áp dụng

1.2.1 → 1.2.5 (phụ đề, mô tả cho âm thanh, video): dự án không có âm thanh, video. Thêm video (ví dụ ở trang giới thiệu viện) thì phải có phụ đề và bản chữ.

## 10. Co giãn theo màn hình

| Bề rộng | Bố cục |
| --- | --- |
| ≥ 1280px | Menu trái, nội dung tối đa 1600px; khung chi tiết cố định bên phải 420px |
| 768–1279px | Menu trái; lưới thẻ 2–3 cột; khung chi tiết mở đè (`Sheet`) |
| < 768px | Thanh trên gọn: nút mở menu, tiêu đề màn, ảnh đại diện vai trò; menu mở thành ngăn kéo. Bảng thành danh sách dòng: dòng 1 họ tên và chữ trạng thái, dòng 2 phòng, mức chăm sóc (NHS summary list; NN/g: nội dung trước khung). Lưới thẻ 1 cột; tab lọc thành chip cuộn ngang; không cuộn ngang trang |

Cổng người thân thiết kế cho điện thoại trước.

## 11. Nên và không nên

**Nên**
- Để việc gấp nổi lên bằng thứ tự (dải "Cần làm ngay" trên cùng, nhóm Quá hạn đứng đầu) trước khi dùng màu.
- Một tín hiệu cho một điều: việc quá hạn là chữ đỏ, không cộng thêm viền đỏ, nền đỏ.
- Thu gọn những gì đã xong.
- Giữ cảnh báo nổi rõ nhưng không làm cả màn hình căng thẳng.

**Không nên**
- Dùng đỏ cho thứ không gấp (kể cả phòng cách ly, dị ứng, mức Bắt buộc).
- Gradient ở bất kỳ đâu; kính mờ; bóng đổ ở bề mặt, khối, nút; dãy thẻ số liệu to; biểu đồ trang trí (biểu đồ có chức năng theo mục 5.2 thì được).
- Nhiều hộp tô màu trong một khối; nhãn trạng thái có nền màu phấn; bọc mọi thứ trong thẻ.
- Dùng lưới thẻ cho danh sách cần so sánh hay sắp xếp.
- Gắn nhãn năng lực lên người cao tuổi; gộp ý kiến của người cao tuổi và gia đình thành một dòng; đặt nút Sửa, Xóa trên ý kiến đã ghi (mục 2.2).
- Viết hoa toàn bộ nhãn; font monospace cho số liệu.
- Ghi đè màu component bằng `className`; tự đặt `z-index` cho lớp nổi.

## 12. Công cụ và skill

Skill ở `.claude/skills/` của kho web (từ 6.18.0; mở Claude Code ở kho web để dùng), tải nguyên bản, không sửa:

- `frontend-design` (anthropics/skills, commit `dbd4588`): định hướng thẩm mỹ, tránh mặc định "kiểu AI". File này là đề bài đã chốt và thắng khi khác skill. Skill viết để mỗi đề bài có bản sắc riêng; ở dự án này chỉ dùng phần đó cho cách xếp bên trong một mẫu màn (mục 0), không đặt phong cách riêng cho từng màn.

Skill của dự án (do nhóm viết, sửa được):

- `ui-redesign` (từ 6.18.0): gọi `/ui-redesign <tên màn>` khi dùng AI sửa bố cục một màn web. Ba bước: đánh giá màn trên trình duyệt, đề xuất phương án trong một mẫu màn (mục 0) bằng `frontend-design`, làm sau khi chủ dự án duyệt. Skill chỉ chứa quy trình và trỏ tới mục của file này, không chép luật.
- `shadcn` (shadcn-ui/ui, commit `c2477f3`): dùng component shadcn đúng cách. Khi nạp, skill tự chạy `npx shadcn@latest info --json` (tải CLI mới nhất qua mạng) và cho phép chạy `npx shadcn@latest …` không cần hỏi.

Công nghệ: React 19, Vite 8, JavaScript, Tailwind CSS v4, shadcn/ui (Base UI), lucide-react; `cn` lấy từ gói npm `cn`; alias `@/` trỏ `src/`; `src/api/` sinh từ contracts, không sửa tay.

## 13. Quy trình

1. Đọc file này, spec của feature và mục nghiệp vụ liên quan.
2. Chọn mẫu màn ở mục 0; đề xuất bố cục (phác thảo hoặc mockup; dùng AI thì qua skill `ui-redesign`) → chủ dự án duyệt → mới sửa mã. Đổi bố cục thì đưa 2–3 phương án trên một trang so sánh (CĐA 2026-11-20, 6.18.0); mỗi phương án ghi mẫu dùng (hoặc "mẫu mới" kèm lý do), được, chưa được, mục của file này phải sửa; người đề xuất chọn một kèm lý do, chủ dự án chọn phương án cuối. Sửa lỗi hay sửa chỗ lệch file này mà không đổi bố cục thì không cần phương án.
3. Làm từng bước; sau mỗi bước chạy `npm run lint` và `npm run build` (web) hoặc `flutter analyze` và `flutter test` (mobile).
4. Kiểm tra: 12 điểm trợ năng ở mục 9.2; web trên trình duyệt (`npm run dev`) ở ba bề rộng, chế độ tối, menu từng vai trò (đổi ở khối người dùng); mobile trên máy ảo hoặc máy thật ở điện thoại và máy tính bảng, chế độ tối, cỡ chữ máy 200%, khi mất mạng, từng loại tài khoản. Chỉnh xong một màn rồi mới áp sang màn khác.
5. Đổi quy định hay thêm màu: sửa file này, `index.css` và theme của mobile (khi đã có) trong cùng thay đổi, kiểm độ tương phản (mục 3.4), tăng `version` (đổi lớn: số đầu; thêm quy định: số giữa; sửa câu chữ: số cuối) và ghi vào mục 16.
6. Màn chỉ hiện trường có trong spec của feature và hợp đồng `contracts/api-NNN.yaml`; không thêm trường vì thiết kế cần. Thiếu trường thì báo chủ module, không tự lấy từ module khác. Dữ liệu minh họa viết đúng hình dạng hợp đồng và đi qua một lớp chuyển đổi (ví dụ `features/care-tasks/checklistView.js`), để khi có client sinh từ hợp đồng chỉ sửa lớp đó.
7. Một màn có trên cả hai nền tảng (cổng người thân, màn nhân viên có cả web và app) thì giữ cùng công thức, cùng thứ tự nội dung và cùng chữ.

## 14. Hiện trạng (web)

- Đã có: khung chung (`AppShell`, menu theo vai trò, khối người dùng, nút sáng/tối), trạng thái màn chưa có và không có quyền, và ba màn mẫu: Tổng quan (dải số đếm, cảnh báo, lưới việc theo khung giờ có người phụ trách, sơ đồ giường theo phòng, thẻ bàn giao ca), Checklist ca (lưới thẻ có người phụ trách, dị ứng tách riêng, lựa chọn của người cao tuổi, loại lý do "Người cao tuổi từ chối"), Danh sách người cao tuổi (từ 6.7.0 gọi API thật, một ô tìm, hồ sơ trong `DetailLayout`, các phần mở bằng `Sheet` 768px; không còn dữ liệu mẫu). Theo mục 2.2 còn có: chi tiết sự cố hai phần (`incidents`, vai trò Người thân thấy bản cổng) và Người thân (`relatives`, mục menu mới theo dòng "Mong muốn về khách thăm, người đón" của Phụ lục 27).
- Dị ứng hiện trên mọi thẻ thuốc (chủ dự án duyệt 2026-10-18 cho màn Phát thuốc; còn phải đối chiếu spec 006 và hợp đồng theo mục 13 điều 6). Từ 6.5.0 không hiện trên khối việc của Checklist ca: spec 005 và hợp đồng api-005 không có.
- Đợt 3 (thẩm mỹ) chốt thành 6.0.0 (2026-10-28, hướng "Dòng thời gian ca"; mẫu trên canvas "Checklist ca: 3 hướng", hàng H3). **Đã áp trên web (nhánh `impl/000-design-v6`)**: token `index.css` (sáng, tối); `AppShell` (menu, link "Bỏ qua menu"); `PageHeader`; `StatusBadge` chữ màu; thanh lọc `ToggleGroup variant="filter"` (tab, chip dưới 768px); `CareNotes`; `DetailLayout`, `NowStrip`; màn mẫu Checklist ca (dòng thời gian, khung chi tiết, đồng bộ spec 005 và api-005). **Chưa áp**: bố cục riêng các màn web khác (mô tả màn bên dưới là theo 5.x), cổng người thân, bố cục các màn mobile (mục 15.7; theme mobile đã áp). Các công thức chưa sửa ở 6.0.0 (`dose-card`, `alert-card`, `notification-inbox` còn viền đỏ 1,5px) đổi theo mục 11 khi áp vào màn đó.
- Trợ năng (mục 9, 6.2.0), web chưa đạt: chưa đặt tiêu đề trang theo màn (2.4.2); chưa có vùng thông báo dùng chung trong `src/common`, `lib/common` (4.1.3); khung cổng người thân có link "Bỏ qua menu" (2.4.1) và bọc `SessionGuard` khi có phiên người thân thật (từ 6.8.2; các màn bên trong còn là bản mẫu). App phần nhân viên chưa báo trước khi hết phiên (002 T047c). Đã đạt: link "Bỏ qua menu" trong `AppShell`, `lang="vi"`, `autoComplete` ở `LoginPage`, `ChangePasswordPage`; báo trước khi hết phiên và giữ phần đang nhập ở khung nhân viên (2.2.1, 2.2.5, từ 6.7.4); nút tạm dừng tự làm mới ở Tổng quan, hộp thông báo (2.2.2, từ 6.7.4). Các màn cũ chưa kiểm 12 điểm của mục 9.2.
- (2026-10-29, 6.7.2) Đã áp mục 10 cho khung chung: dưới 768px thanh trên dính cao 56px nền menu (nút "Mở menu", tên màn đang mở, ảnh đại diện vai trò), menu mở thành ngăn kéo bên trái rộng 280px (`Sheet`: giữ focus, Esc đóng, trả focus về nút mở; chọn mục thì đóng), từ 768px menu trái như cũ; `html` có `scroll-padding-top` 56px dưới 768px (9.2 điểm 1); viền focus trắng cho thanh trên và ngăn kéo (thuộc tính `data-sidebar-surface`). Khối người dùng chia hai hàng: ảnh đại diện và tên (xuống dòng, không cắt), dưới là nút sáng tối, Đăng xuất.
- (2026-10-29, 6.7.3) Màn danh sách của A dùng `DetailLayout` (mục 5): Tài khoản, Tham số (màn "Tài khoản, tham số"), Yêu cầu phê duyệt, Hộp thông báo, Lịch sử gửi (màn Thông báo), Chờ xem lại. Màn có tab đặt `DetailLayout` ở cấp màn để khung cao hết màn, đổi tab thì đóng khung; dòng đang mở có nền xanh nhạt và `aria-pressed`. Form tạo tài khoản nhân viên, người cao tuổi vẫn là `Sheet` (khung phụ). Không chuyển: Nhật ký (bảng không có khung chi tiết), Báo cáo (giá trị mở `metric-detail-sheet`, `Sheet` rộng cho bảng bản ghi, dùng chung với Tổng quan, mục 7.2). Trong `Sheet` dưới 1280px tiêu đề chừa lề phải cho nút đóng. Khi khung mở, bảng nhiều cột cuộn ngang trong thẻ; ẩn cột theo bề rộng (`@container` như màn Người cao tuổi) làm khi chỉnh từng màn.
- (2026-10-29) Chia việc áp 6.x theo chủ module (team-plan mục 3, mục 8). **A** (phần dùng chung và màn của 000, 002, 009, 016): bỏ viền đỏ 1,5px của `notification-inbox`; báo trước khi hết phiên và giữ form cho app phần nhân viên (002 T047c; web xong ở 6.7.4); tiêu đề trang theo màn; vùng thông báo dùng chung; khung mobile theo 15.4 (đầu màn xanh đêm đậm ở `StaffRoot`, `FamilyRoot`). **B, C, D, E** chỉnh màn của feature mình trong task web khi nối API, theo dòng "Áp dụng" và dòng riêng ở team-plan mục 8: D (Phát thuốc, Cảnh báo, Sự cố), E (Người thân, cổng người thân), C (Checklist ca). Bỏ việc đổi dữ liệu mẫu sang tên hư cấu: màn nối API thì dữ liệu mẫu tự hết.
- Đã có trang chủ giới thiệu viện trong cổng người thân (mục 2.1), màn đăng nhập chung `/login` (002 T045: đăng nhập thật cho nhân viên và người thân, bố cục hai cột có minh họa từ 6.30.0; `/change-password` khi buộc đổi mật khẩu; khung nhân viên dùng vai trò thật và nút Đăng xuất khi có phiên, không có phiên thì giữ ô đổi vai trò của bản mẫu) và cổng người thân `/family` với 11 màn P1 → P11 (mục 2.3). Chờ: ảnh thực tế được phép sử dụng, kênh liên hệ chính thức của viện.
- Đã có màn mẫu Phát thuốc (M14): liều theo lịch nhóm theo giờ, khung xác nhận liều, thuốc khi cần.
- Đã có màn mẫu Bàn giao ca (M17) và Cảnh báo (M15). Bản mẫu: Điều dưỡng là người bàn giao, Trưởng tầng là người xác nhận; trạng thái bàn giao giữ khi đổi vai trò để thử cả luồng.
- Chưa thiết kế: Phòng, giường dạng thẻ phòng; danh sách sự cố và lệnh xử lý sự cố; cổng người thân trên app mobile (mục 15); khi người thân có quan hệ với nhiều người cao tuổi thì chọn người ở đâu.
- Mục 2.2 (4.4.0) đã duyệt 2026-10-18; bố cục màn mẫu A–D duyệt cùng ngày. Còn chưa có màn mẫu: phiếu nguyện vọng cuối đời, form ghi ý kiến và ghi mong muốn, danh sách người thân và quyền (012).
- Chưa có `toast`: màn Checklist ca báo đã lưu bằng vùng `aria-live` và thẻ chuyển sang nhóm Đã xong.
- Chưa có trang trình bày design system (bảng màu, mẫu chữ, ma trận trạng thái).
- Đã có component đính chính dùng chung `correction-sheet` (000 T106), chưa gắn vào màn nào: chờ màn của module sở hữu bản ghi và profile `demo` có người dùng (002).
- Đã có màn Tham số vận hành (000 T081, tab Tham số của mục menu "Tài khoản, tham số") và tab Tài khoản (002 T035: bảng lọc theo loại, trạng thái, tên đăng nhập; khung chi tiết có nút lệnh theo `allowedCommands`, form lệnh có lý do bắt buộc; tạo tài khoản nhân viên gõ mã hồ sơ tới khi 008 có danh sách hồ sơ; mật khẩu tạm hiện một lần trong khung) và Yêu cầu phê duyệt (000 T097, mục menu ngay dưới Tổng quan cho mọi vai trò nhân viên). Hai màn gọi API thật, chưa có dữ liệu khi chạy `npm run dev` không có backend.
- Đã có mục menu "Thông báo" (009 T035, T028; bố cục duyệt 2026-10-23), nhóm đầu ngay dưới "Yêu cầu phê duyệt", cho mọi vai trò nhân viên; tab theo bảng quyền FR-039 của spec 009: Hộp thông báo (mọi vai trò), Lịch sử gửi (Quản lý viện, Trưởng tầng), Lỗi gửi (Quản lý viện), Liên hệ trực tiếp (Hành chính ghi kết quả, Quản lý viện xem), Kênh (Quản lý viện). Bốn tab sau dùng bảng, bấm dòng mở khung chi tiết. Nút "Xác nhận đã nhận" thông báo Khẩn cấp ở khối Khẩn cấp (009 US1); ô lọc "Người cao tuổi" cạnh "Loại sự kiện" lấy hồ sơ trong phạm vi (001), không xem được hồ sơ thì không có ô. Gọi API thật.
- Tổng quan là dashboard của 016 (T010, bố cục duyệt 2026-10-24): page-header "Tổng quan <phạm vi> hôm nay" kèm "Cập nhật lúc HH:mm:ss, tự làm mới mỗi 30 giây" (ETag) và nút Làm mới; từ 6.17.0 hàng trên `dashboard-attention` "Cần chú ý" và "Tình hình", dưới là các nhóm chỉ tiêu người xem được thấy, mỗi nhóm mở tại chỗ (nhóm đã mở nhớ trong `localStorage`, khóa `elder-care-dashboard-groups`); không có phạm vi thì "Hiện không có phạm vi phân công". Bản mẫu cũ (lưới việc theo khung giờ, sơ đồ giường) bỏ vì trùng Checklist ca, Phòng giường. Mục menu "Báo cáo" ngay dưới Tổng quan (dòng "Dashboard, báo cáo"): tab theo nhóm báo cáo người xem thấy và tab "Lần xuất" (bảng, nút "Tải file"); thanh lọc khoảng (hôm nay, tuần, tháng, tùy chọn tới CFG-M14-01) và tầng trong phạm vi; `report-table`, `metric-detail-sheet`, `export-dialog`. Gọi API thật; tới khi các module có `*ThongKeApi`, khối, bảng chưa có nguồn ghi "Chưa có dữ liệu".
- Đã có tài khoản người cao tuổi trong tab Tài khoản (002 T095, bố cục duyệt 2026-10-24): bộ lọc Loại thêm "Người cao tuổi", lọc theo loại này thì bảng thêm cột Thiết bị; nút "Tạo tài khoản người cao tuổi" (Hành chính, Quản lý viện) mở khung tạo: chọn hồ sơ Đang lưu trú, tên đăng nhập, "Người cao tuổi đã" Tự yêu cầu / Đồng ý, mã hồ sơ nhân viên đã nghe; tạo xong hiện mật khẩu tạm một lần. Khung chi tiết tài khoản người cao tuổi có khối "Đăng nhập trên app": thiết bị đang gắn, nút chính "Tạo mã QR" hiện mã QR (`qrcode.react`) kèm "Còn m:ss" (tông `warning-foreground`), hết hạn thì "Mã đã hết hạn. Tạo mã mới."; các nút Gỡ thiết bị, Khóa (căn cứ + lý do), Mở khóa (xác nhận của người cao tuổi), "Lập đề nghị khóa theo lời người thân" (mã hồ sơ người thân + lý do, gửi Quản lý viện duyệt) mở form ngay dưới. Không thêm màu. Gọi API thật.
- Đã có tạo tài khoản người thân trong tab Tài khoản (002 T106, 2026-11-17): nút "Tạo tài khoản người thân" (Hành chính, Quản lý viện) cạnh hai nút tạo tài khoản, mở `Sheet` theo mẫu tạo tài khoản người cao tuổi: ô "Tìm người thân" kèm nút Tìm (họ tên, số điện thoại, số giấy tờ), hồ sơ khớp chọn bằng radio (họ tên · số điện thoại), tên đăng nhập, nhóm "Xác minh danh tính" hai lựa chọn (Có mặt, đối chiếu giấy tờ tùy thân / Gọi lại số đã đăng ký) mở ô số tương ứng; lỗi báo tại ô, lỗi xác minh hiện `ProblemAlert`; tạo xong hiện mật khẩu tạm một lần. Không thêm màu. Gọi API thật.
- Đã có tab Phân quyền (002 T077, bố cục duyệt 2026-10-21): bên trái 9 vai trò, bên phải bảng quyền của vai trò theo dòng ma trận (chức năng, thao tác, tối đa, hiện hành, trạng thái Theo ma trận / Đã thu hẹp, nút Thu hẹp mở form ngay dưới dòng), dưới là danh sách thu hẹp đang hiệu lực có Khôi phục; không có lệnh thêm quyền. Khung chi tiết tài khoản thêm mục Quyền (vai trò, thu hẹp theo vai trò chỉ xem, thu hẹp theo tài khoản, quyền gán thêm, nút theo `allowedCommands`, quyền hiện hành thu gọn, "Xem tại thời điểm" chỉ xem). Gọi API thật.
- Đã có tab Sức khỏe trong khung chi tiết hồ sơ người cao tuổi (001 T033, bố cục duyệt 2026-10-22; `src/features/residents/`): từ 6.7.0 là nút "Sức khỏe" mở `Sheet` 768px chồng lên khung hồ sơ, ẩn khi backend bỏ phần sức khỏe theo quyền (`hiddenFields`). Tab gồm hai khối. Hồ sơ sức khỏe ban đầu: nhãn Bản nháp hoặc Đã xác nhận (kèm Đã đính chính), tám ô theo FR-017, nút Lập hồ sơ, Sửa bản nháp, Xác nhận hồ sơ (chỉ Bác sĩ), Đính chính mở khung đính chính dùng chung. Từ 6.31.1: ô trống không hiện; Lập hồ sơ, Sửa bản nháp mở khung Sức khỏe ban đầu (`InitialHealthSheet`, như Hành chính); Xác nhận hồ sơ hỏi lại ("Sau khi xác nhận không sửa được nữa, chỉ đính chính"). Dị ứng, bệnh nền, tiền sử bệnh: bộ lọc Hiệu lực | Đã loại trừ | Tất cả, khối dị ứng `AllergyNote` đứng trước, mục chia theo loại kèm nguồn, người ghi, ngày; "Không kiểm tra tự động" tông `attention`, "Chờ kiểm tra thuốc và chế độ ăn" tông `neutral`; nút Ghi nhận mục mở form ngay dưới (Dị ứng từ danh mục, Dị ứng khác nhập tay, Bệnh nền, Tiền sử bệnh; không chọn sẵn loại, từ 6.31.1; trùng thì hỏi "Vẫn ghi nhận mục này"); nút Loại trừ mở ô lý do bắt buộc ngay dưới mục. Mục không có nút Sửa, Xóa (DBR-04). Nút hiện theo `allowedCommands`. Gọi API thật.

- Đã có tab Đánh giá trong khung chi tiết hồ sơ người cao tuổi (001 T042, bố cục duyệt 2026-10-23; `src/features/assessments/`): từ 6.7.0 là nút "Đánh giá" mở `Sheet` 768px chồng lên khung hồ sơ (trước đó khung rộng `sm:max-w-5xl`). Từ trên xuống: thẻ "Mức chăm sóc hiện hành" (mức, từ ngày, căn cứ, lưu ý chăm sóc, Lịch sử mức), dòng phiếu đang soạn (loại, nhãn Bản nháp, người lập, nút "Mở phiếu"; lập đánh giá xong mở luôn phiếu), lịch sử đánh giá (mở xem nội dung, nút Đính chính dùng `correction-sheet`). Từ 6.31.1 (chủ dự án duyệt 2026-11-26) phiếu mở trong khung riêng `sm:max-w-4xl` (từ 6.32.0 là popup giữa màn `sm:max-w-5xl`), đầu và chân cố định (`AssessmentSheet`): trái là phiếu (nhận xét * viết theo năm ô chủ đề của FR-025: Tình trạng chung, Vận động, Tự chăm sóc, Nhận thức, Nguy cơ cần lưu ý, mỗi ô là `choice-tray` chọn nhiều có "Khác", gợi ý trong ô, dưới mỗi ô là dòng tham khảo chữ xám đúng chủ đề "Sức khỏe ban đầu: …", "Gia đình khai (<người>): …"; lưu thì ghép "Chủ đề: nội dung" từng dòng vào một trường comment, mở lại thì tách theo tiêu đề dòng; lưu ý chăm sóc hiện trên thẻ bằng `choice-tray`; mức * bằng ba nút "Cơ bản / Thường xuyên / Đặc biệt" không chọn sẵn, tên đầy đủ cho đọc màn hình; nhu cầu chăm sóc là nút chọn nhiều tách rời; đánh giá đầu vào gập "Thêm loại hình đề xuất" không có ô căn cứ, đánh giá lại gập "Thêm căn cứ"), phải là khối tham khảo nền nhạt chỉ gồm phần không thuộc năm chủ đề: Sức khỏe ban đầu (nhóm máu, nhu cầu ban đầu, dinh dưỡng, thuốc đang dùng, phục hồi), Dị ứng, bệnh nền, tiền sử, Chỉ số đo gần nhất (chỉ khi có số đo). Đầu khung ghi giới tính, tuổi, trạng thái và người lập. Chân khung: "Hủy nháp" bên trái mở hộp chọn lý do; "Lưu nháp", "Xác nhận đánh giá" bên phải; đóng khi chưa lưu thì hỏi lại (`DiscardChangesDialog`). Không có dòng giải thích dưới ô, không bộ đếm ký tự; hộp Xác nhận nêu tác động theo loại; thiếu nhận xét hoặc mức báo tại ô. Không có ô điểm, không có mức đề xuất, không nhãn năng lực (mục 2.2).
- Đã có báo đánh giá lại (001 T066, bố cục duyệt 2026-10-23; `src/features/assessments/ReassessmentNotice.jsx`, `src/features/residents/ResidentListPage.jsx`): đầu tab Đánh giá có `Alert` khi người cao tuổi cần hoặc quá hạn đánh giá lại (`attention` kèm hạn, hoặc `urgent` "Quá hạn đánh giá lại từ …"; danh sách căn cứ đã báo kèm thời điểm báo; đang Điều trị tại bệnh viện ghi hạn tính từ lúc Ghi nhận trở về). Không có nút: hệ thống chỉ báo, Bác sĩ hoặc Điều dưỡng tự lập đánh giá lại (Q-307). Bảng hồ sơ có cột Đánh giá lại, ẩn khi vai trò không xem được đánh giá (403) hoặc không ai cần đánh giá lại; mục lọc "Cần đánh giá lại n" (6.7.0) bỏ từ 6.31.1 theo yêu cầu chủ dự án. Gọi API thật.
- Tab Nguyện vọng cho Bác sĩ, Điều dưỡng (6.31.1, chủ dự án duyệt 2026-11-26; bố cục gốc 5.19.1): hai phiếu là hai chip tách rời "Cuối đời", "Khi điều trị" như khung Nháp của Hành chính, chip có chấm tình trạng ("chờ kiểm chứng" chấm hổ phách, "Hiệu lực" chấm xanh lá, chưa có thì không chấm, chữ chỉ cho trình đọc màn hình), mở màn hiện chip có phiếu chờ kiểm chứng trước; Kế toán không có chip "Khi điều trị". Mỗi chip một thẻ: phiếu Hiệu lực kèm "Ghi phiếu mới", hoặc thẻ kiểm chứng Nháp, hoặc một dòng "Chưa có phiếu" kèm "Ghi phiếu nguyện vọng"; bỏ khối tiêu đề riêng và khối `Alert`; thẻ bản Nháp tự khai cùng một cách trình bày, nhãn tự khai chữ hổ phách, người lập ghi một lần, người trả lời và người nêu ý kiến ghi theo tên; ẩn lịch sử khi chưa có phiên bản cũ. Kiểm chứng làm ngay trong thẻ Nháp, không mở màn khác (chủ dự án duyệt 2026-11-26): thẻ ghi "Bản Nháp tự khai · chờ kiểm chứng", người lập, nội dung gia đình khai chỉ đọc (link "Sửa nội dung" chuyển thành ô sửa tại chỗ); dưới là "Phần cần ghi khi kiểm chứng" chỉ gồm ô còn thiếu (phiếu cuối đời: Bác sĩ nhận định chọn bằng ô tìm theo tên; "Đã giúp người cao tuổi hiểu lựa chọn bằng cách nào" là `choice-tray` chọn nhiều có "Khác", đặt trước câu hỏi "Sau khi được giải thích, người cao tuổi có tự quyết được lựa chọn này không"; ngày xem lại, người ký thay khi "Không", bản ký, ngày ký; phiếu khi điều trị: bệnh viện ưu tiên, người đi kèm, người trả lời nếu Nháp chưa có, đủ thì không có phần này); "Thêm ý kiến khác" (phiếu khi điều trị: "Thêm bản ký, ý kiến khác") gập, không chọn sẵn nguồn; hai nút "Xác nhận kiểm chứng" và "Không duyệt" (Hủy nháp, ô lý do hiện ngay dưới thẻ). Ghi phiếu mới khi chưa có Nháp mở khung riêng `sm:max-w-xl` (`WishSheet`, `src/features/wishes/`), đầu, chân cố định, ba nhóm như trên (phiếu khi điều trị gập "Thêm bảo hiểm y tế"); đóng khi chưa lưu thì hỏi lại. Ngày dùng `DateField`, tệp dùng `FilePick`, ngày ký và người trả lời không điền sẵn (Q-307); bỏ các dòng giải thích. Hành chính ghi Nháp trong tab như cũ.
- Đã có màn Chờ xem lại (002 T059, FR-041c; bố cục duyệt 2026-10-27; `src/features/pending-review/`): mục menu "Chờ xem lại" nhóm đầu, dưới "Thông báo"; bảng loại bản ghi, người ghi, tầng, giờ trên thiết bị, đồng bộ lúc, lý do chờ; bấm loại bản ghi mở `Sheet`: nhãn "Chờ xem lại" (`attention`), ba mốc giờ, lý do chờ, "Nội dung gốc từ thiết bị", nút chính "Chấp nhận bản ghi", nút phụ "Từ chối" mở ô lý do bắt buộc ngay dưới. Quyết định xong thì dòng rời bảng và báo qua vùng `aria-live`. Gọi API thật.
- Đã có màn Buổi hoạt động (014 T009, bố cục duyệt 2026-11-05; `src/features/activities/`): mục menu "Buổi hoạt động" nhóm "Trong ca" theo dòng "Hoạt động, ngoài viện" của Phụ lục 27; đầu màn "Buổi hoạt động" kèm tuần đang xem, nút Tuần trước, Tuần sau; nút chính "Tạo buổi từ mẫu", nút phụ "Tạo buổi lẻ" (form mở bằng `Sheet`); thanh lọc trạng thái có số đếm; bảng Bắt đầu, Hoạt động, Đăng ký, Trạng thái; khung chi tiết (`DetailLayout`) có đăng ký còn hiệu lực (mã người cao tuổi, nguồn, trạng thái; api-014 chưa có họ tên), "Dời buổi" (giờ mới, lý do bắt buộc), "Hủy buổi" (`destructive`, lý do bắt buộc, bước xác nhận). Nút hiện theo quyền `ACTIVITY_OUTING`. Gọi API thật; chưa xem trên trình duyệt với dữ liệu thật. Không thêm màu
- Đã có màn Phản hồi (012 T030, bố cục duyệt 2026-11-05): mục menu "Phản hồi" (`src/features/relatives/feedback/`) là bảng (Nội dung, Người cao tuổi, Người gửi kèm thời điểm gửi, Loại, Hạn xử lý, Người phụ trách, Trạng thái) trong `DetailLayout`, thanh lọc trạng thái và "Quá hạn" không số đếm; phản hồi quá hạn lên đầu rồi theo hạn xử lý gần nhất, nhãn giữ trạng thái kèm "quá hạn" tông `urgent` ("Đang xử lý, quá hạn"). Khung chi tiết: trạng thái, loại và nhóm, câu "<người cao tuổi>. <người gửi> gửi <thời điểm>, qua cổng"; mức, hạn, người phụ trách; các mục; nút theo `allowedCommands` (Nhận xử lý, form trả lời có cảnh báo quyền sức khỏe, Đổi mức, Giao lại chọn người từ `assignable-staff`, Ghi chú; form mở ngay dưới, lý do bắt buộc). Cổng (P8) và app người thân cùng thứ tự: khung "Gửi phản hồi về <họ tên>", rồi "Phản hồi của bạn" (Xem trả lời, dòng khóa phần sức khỏe, Đồng ý đóng, Mở lại theo `allowedCommands`). Hoãn: danh sách trên app đổi sang dòng liền (mục 15.4) làm cùng đợt áp 6.0.0 cho app người thân; ẩn cột Loại khi khung mở làm khi chỉnh từng màn (6.7.3). Gọi API thật.
- Phản hồi của người cao tuổi trên màn Phản hồi (012 T072, bố cục duyệt 2026-11-05): tiêu đề "Phản hồi", dòng phụ "Của người thân và người cao tuổi…"; nút "Ghi lời người cao tuổi" ở đầu màn (theo quyền Tạo) mở `Sheet` "Ghi phản hồi theo lời người cao tuổi" (người cao tuổi, Loại có thêm Mong muốn, chủ đề hoặc nhóm nội dung, nội dung); cột Người gửi ghi "Chính người cao tuổi"; khung ghi "<họ tên> tự gửi qua ứng dụng" hoặc "Nhân viên ghi thay theo lời người cao tuổi" (hợp đồng không có họ tên người ghi thay); nhóm sức khỏe, thuốc nhắc trả lời trực tiếp; Mong muốn về người đến thăm, người đón có "Gắn mong muốn đã ghi" (chỉ mong muốn nguồn người cao tuổi) và "Ghi mong muốn mới" (form ghi mong muốn của màn Người thân, nguồn đặt sẵn), Mong muốn việc khác nhắc ghi sở thích ở hồ sơ hoạt động; "Đổi loại" có lý do; "Ghi đồng ý đóng", "Ghi mở lại" theo lời người cao tuổi chưa có tài khoản. Số mục ý kiến đã gắn chưa hiện vì hợp đồng không trả.
- Đã có trang "Tài khoản của tôi" (6.10.0, sửa bố cục cùng ngày; `src/features/permissions/MyAccountPage.jsx`, `#my-account`): mở bằng nút "Tài khoản của tôi" (biểu tượng người) ở khối người dùng, nút có `aria-current` khi đang mở; không là mục menu. Phiên thật, từ trên xuống: đầu trang (ảnh chữ cái 56px, họ tên `page`, dòng phụ các vai trò); Thông tin tài khoản (họ tên, vai trò); Bảo mật (link "Đổi mật khẩu" tới `/change-password`); Ca sắp tới (`GET /me/shifts` 7 ngày tới: ngày, giờ, trạng thái ca, nút "Xem lịch ca của tôi"; chỉ khi có quyền `SHIFT_SCHEDULE`; chưa có tên người cùng ca vì hợp đồng chỉ trả mã); Quyền của tôi (bảng Chức năng, Thao tác, Phạm vi, Nguồn; chỉ xem). Mỗi khối là `section` có tiêu đề cấp 2. Thông tin tài khoản có thêm Số điện thoại, Email ("Chưa có" khi trống) và nút "Sửa liên hệ" mở form ngay dưới (số điện thoại, email, "Mật khẩu hiện tại (bắt buộc)", ghi chú "Số điện thoại này dùng nhận mã đặt lại mật khẩu; đổi số sẽ gửi tin báo về số cũ.", nút chính "Lưu liên hệ", "Hủy"); lỗi báo tại ô, lưu xong đọc "Đã lưu liên hệ." qua `role="status"` (`PUT /me/contact`, A chốt 2026-11-09). Bản mẫu: vai trò đang chọn và danh sách mục menu của vai trò. Gọi API thật.
- Đã có màn Người thân ở lại (012 T035, bố cục duyệt 2026-11-05; mục 7.2 `family-stays`): mục menu "Người thân ở lại" (`src/features/relatives/stays/`), chức năng `FAMILY_STAY`. Tên người thân lấy từ quan hệ của người cao tuổi, tên người cao tuổi từ hồ sơ (hợp đồng `FamilyStay` chỉ có mã); vị trí khác do cơ sở khai báo chưa có danh mục nên đăng ký chỉ có "Phòng của người cao tuổi".
- Đã có màn Yêu cầu mua sắm (019 T008, bố cục duyệt 2026-11-09 mục (8); `src/features/inventory/`): mục menu "Yêu cầu mua sắm" nhóm "Chi phí, dịch vụ" theo dòng "Yêu cầu mua sắm" của Phụ lục 27; đầu màn nút "Lập yêu cầu" (không cho Kế toán, Q-293) mở `Sheet` (bộ phận, loại, mức ưu tiên, ngày cần hoặc thời điểm cần thuốc, lý do, yêu cầu gốc, các dòng; loại thuốc thêm người cao tuổi, đơn nguồn viện chưa kết thúc, hoạt chất, hàm lượng, dạng, đơn vị); thanh lọc trạng thái có số đếm; bảng Yêu cầu (số, loại, tên các dòng), Bộ phận, Số tiền (được duyệt hoặc dự kiến), Cần lúc (kèm Gấp), Trạng thái (kèm "Đã nhận" của loại thuốc). Khung chi tiết (`DetailLayout`): thông tin, các dòng, nút theo trạng thái và quyền (api-019 chưa có lệnh được phép): Gửi duyệt, Rút lại về Nháp, Hủy (Nháp có bước xác nhận, Đã duyệt bắt buộc lý do), Duyệt (để trống là duyệt đủ, giảm thì bắt buộc lý do), Từ chối, Ghi đã mua (số thực tế, ngày, nhà cung cấp, chứng từ bắt buộc), Xác nhận khớp, Trả lại, Ghi lệch, Xử lý lệch; form mở ngay dưới. Tên bộ phận từ `GET /departments` (008), họ tên người cao tuổi từ hồ sơ (001). Chưa sửa được Nháp vì hợp đồng không trả phiên bản (ETag) của từng yêu cầu. Gọi API thật; đã xem trên trình duyệt với dữ liệu giả lập theo hợp đồng (không backend).
- Đã có màn Tài sản (019 T018, bố cục duyệt 2026-11-09 mục (8); `src/features/inventory/AssetsPage.jsx`): mục menu "Tài sản" nhóm "Chi phí, dịch vụ" theo dòng "Tài sản, lịch xe" của Phụ lục 27; đầu màn nút "Ghi tăng tài sản" (theo quyền Tạo) mở `Sheet` (mã, tên, loại không gồm Giường, bộ phận quản lý, nguồn; mua mới thêm số yêu cầu mua sắm Đã duyệt và nguyên giá, được tặng hoặc chuyển tới thêm mô tả nguồn; ngày đưa vào sử dụng, chu kỳ và hạn bảo trì; loại Xe thêm biển số, số chỗ, hạn đăng kiểm, hạn bảo hiểm); thanh lọc trạng thái có số đếm; bảng Tài sản (mã, tên), Loại, Bộ phận, Vị trí, Trạng thái kèm dấu (quá hạn chữ đỏ, chờ chuyển người chữ hổ phách). Khung chi tiết (`DetailLayout`) chỉ có trường của `GET /assets` (api-019 chưa có schema chi tiết, lịch sử) và nút theo trạng thái, quyền: Đưa vào sử dụng, Chuyển vị trí (chọn phòng, tầng, khu vực của 003, bãi xe, kho tài sản; lý do), Báo hỏng (mô tả; giường thêm mức ảnh hưởng), Đưa vào bảo trì (loại lần; đăng kiểm, bảo hiểm chỉ với Xe), Ghi kết quả bảo trì (Đạt hoặc Không đạt, ngày, nội dung, đơn vị, hạn kế tiếp, chi phí thuê ngoài kèm yêu cầu mua sắm), Gỡ dấu chờ chuyển người (Trưởng tầng, Quản lý viện), Đề nghị thanh lý (`destructive`, lý do), Chuyển bộ phận (Quản lý viện); tài sản giường không có Đưa vào sử dụng, Chuyển vị trí. Tên loại từ `GET /asset-types` (bổ sung 2026-11-10), tên bộ phận từ `GET /departments` (008). Gọi API thật; đã xem trên trình duyệt với dữ liệu giả lập theo hợp đồng.
- Đã có màn Lịch xe (019 T022, bố cục duyệt 2026-11-09 mục (8); `src/features/inventory/VehicleSchedulesPage.jsx`): mục menu "Lịch xe" nhóm "Chi phí, dịch vụ" theo dòng "Tài sản, lịch xe" của Phụ lục 27; đầu màn "Tuần dd/MM/yyyy → dd/MM/yyyy", nút Tuần trước, Tuần sau và "Đặt lịch xe" (Trưởng tầng, Hành chính, Quản lý viện; FR-017) mở `Sheet` (xe loại Xe chưa thanh lý, giờ đi, giờ về, mục đích; chuyến đi thì mã chuyến, mục đích khác chọn người cao tuổi không bắt buộc; người lái từ hồ sơ nhân viên; ghi chú); thanh lọc trạng thái có số đếm; bảng Thời gian dự kiến, Xe, Mục đích (kèm chuyến đi hoặc người cao tuổi), Người lái, Trạng thái. Khung chi tiết: dự kiến, thực tế, người lái, người cao tuổi, lý do hủy; nút theo trạng thái cho Trưởng tầng, Hành chính, Quản lý viện (backend chỉ cho người đặt, Quản lý viện): Đã đặt có Ghi xuất phát, Dời giờ (giờ đi, giờ về mới, giữ giá trị khi bị chặn 409), Hủy lịch (`destructive`, lý do); Đang dùng có Ghi trả xe. Tên xe từ `GET /assets` lọc loại Xe, người lái từ `GET /staff` (008), người cao tuổi từ hồ sơ (001). Gọi API thật; đã xem trên trình duyệt với dữ liệu giả lập theo hợp đồng.

## 15. Ứng dụng di động (Flutter)

Mục này nói cách áp các mục chung vào `mobile/`. Màu, chữ, trạng thái, nhân văn, câu chữ không có bản riêng cho mobile: lấy đúng các mục chung. Mục 15 đã duyệt 2026-10-18, gồm bố cục 15.4 và bộ biểu tượng.

### 15.1 Phạm vi và công nghệ

- Một app Flutter chung cho nhân viên, người thân và người cao tuổi, chức năng theo loại tài khoản (Q-346, Q-365); "app nhân viên", "app người thân", "app người cao tuổi" trong spec là app này. Mã ở `lib/common`, `lib/staff`, `lib/family`, `lib/resident` (research R-02 của 000; tasks ghi `nguoi-cao-tuoi`). Phần người cao tuổi theo 15.6.
- Material 3 (`uses-material-design: true`). Phần nhân viên ghi được khi mất mạng (Q-01, 8.6).
- Cổng người thân trên app có cùng chức năng, tài khoản và quyền với web (Q-305): màn người thân trên app và trên web theo cùng công thức.
- Skill `frontend-design` áp cho phần thẩm mỹ; skill `shadcn` không áp cho mobile.

### 15.2 Token và theme

- Mọi giá trị trong frontmatter `colors`, `typography`, `rounded` khai báo một lần trong theme của app ở `lib/common/` (tên file chốt ở plan khi triển khai). Widget chỉ dùng theme, không viết `Color(0x…)`, cỡ chữ hay bo góc thô.
- `ColorScheme` sáng và tối lấy từ token chung: `primary`/`onPrimary` là xanh đêm/trắng, `surface`/`onSurface` là thẻ/chữ chính, `onSurfaceVariant` là chữ phụ, `outline` là viền điều khiển, `outlineVariant` là đường kẻ, `error` là đỏ (chỉ việc gấp, mục 1 điều 4).
- Tông trạng thái (mục 3.5), nhãn người nói (`source-tag`), ảnh đại diện (mục 3.6), màu menu và đầu màn xanh đêm đậm (mục 3.2) và các màu khác không có chỗ trong `ColorScheme` khai báo bằng một `ThemeExtension` riêng của dự án. `surface` của `Scaffold` là nền trang `#EEF2F6`.
- Font Be Vietnam Pro 400, 500, 600 đóng gói trong app (assets), không tải lúc chạy, vì app phải dùng được khi mất mạng.
- Theme ở `lib/common/theme/app_theme.dart` (6.6.0): `AppTheme.light()`, `dark()`, `resident()`; màu ngoài `ColorScheme` ở `Tones` (`canvas`, `header*` cho đầu màn, `brandGraphic`, chữ tông trạng thái, `attentionWash` cho khối dị ứng, `avatars`, `bed*`); bo góc `AppRadius` (`sm`, `menu`, `md`, `lg`; bo tròn hẳn dùng `StadiumBorder`). Thang chữ mục 4 trong `TextTheme`: `labelSmall`, `labelMedium` caption; `bodySmall` body-sm; `labelLarge`, `titleSmall` label; `bodyMedium`, `bodyLarge` body; `titleMedium` card-title; `titleLarge` title; `headlineSmall` metric; `headlineMedium` page; `displaySmall` clock. Thân màn trên nền trang dùng `PageBody` (lề 16), nhãn trạng thái dùng `StatusPill` với `StatusTone` theo mục 3.5.
- Thang chữ mục 4 dùng làm logical px trong `TextTheme`. Chữ co giãn theo cỡ chữ của máy; không khóa `textScaler`. Màn phải dùng được khi cỡ chữ máy ở 200%.
- Sáng, tối: mặc định sáng, đổi bằng nút trong app như mục 3.3, lựa chọn lưu trên máy; cách lưu ghi ở plan.

### 15.3 Component

- Dùng widget Material 3 trước khi tự viết; đổi giao diện bằng theme, không đặt màu tại chỗ. Nút: `FilledButton` là nút chính (`default`), `FilledButton.tonal` là `tonal`, `OutlinedButton`, `TextButton` là thao tác phụ (mục 7.1).
- Các công thức ở mục 7.2 (`task-block`, `task-detail`, `care-notes`, `choice-note`, `source-tag`, `status-pill`, `resident-avatar`, `resident-photo`, form ghi nhận, `incident-parts`…) làm thành widget dùng chung trong `lib/common/`, giữ cùng thứ tự nội dung và cùng chữ như web.
- Khung ghi nhận và khung chi tiết ngắn (một bản ghi) mở bằng bottom sheet (`showModalBottomSheet`) thay cho `Sheet` bên phải; hồ sơ người cao tuổi và khung chi tiết dài là màn riêng có nút quay lại ở thanh tiêu đề, nút chính cố định ở chân màn (Material 3: nội dung dài dùng màn đầy đủ); hộp xác nhận dùng dialog.
- Trạng thái màn (mục 7.3) và cách báo lỗi 409, 412, 422 (mục 7.4) giống web; 422 báo tại ô bằng `errorText` của ô nhập.
- Bộ biểu tượng: lucide, cùng bộ với web (`lucide-react`), cùng tên biểu tượng cho cùng một việc, để hai nền tảng nhìn giống nhau. Gói Flutter cụ thể chốt ở plan khi triển khai; không trộn với Material Icons.

### 15.4 Bố cục

- Điều hướng: thanh dưới (`NavigationBar`), tối đa 5 mục; mục thứ 6 trở đi gom vào mục "Thêm" (từ 6.23.0, chủ dự án duyệt 2026-11-20; chi tiết theo vai trò ở `mobile/docs/superpowers/specs/2026-11-20-role-based-navigation-design.md`):
  - Nhân viên: khung theo Figma "03 · App nhân viên": **Ca của tôi · [việc chính của vai trò] · Tra cứu · Thông báo · Thêm**. Việc chính: Checklist (Điều dưỡng, Nhân viên chăm sóc), Tầng hôm nay (Trưởng tầng), Người cao tuổi (Bác sĩ, thay luôn Tra cứu), Phiếu bữa ăn (Nhân viên bếp). Vai trò (`GET /me` `roles`) chọn mục; quyền backend (`/me/permissions`) lọc, vai trò chỉ thu hẹp, không mở rộng. Nút Khẩn cấp trên đầu mọi màn có thanh dưới; Đăng xuất ở cuối "Thêm". Quản lý viện, Hành chính, Kế toán chỉ dùng web: app báo "Vai trò của bạn dùng trên web quản trị".
  - Người thân: 5 tab cố định **Hôm nay · Lịch thăm · Chi phí · Thông báo · Thêm** cho mọi người thân; tab thiếu quyền vẫn hiện, mở ra là câu nói rõ quyền còn thiếu và cách được cấp. Người thân của nhiều người cao tuổi chọn người ở đầu màn.
  - Người cao tuổi: không có thanh dưới (15.6).
- Mỗi màn có thanh tiêu đề nói phạm vi bằng câu bình thường (như page-header, mục 5), một việc chính và một nút chính.
- Nền màn trơn `#EEF2F6` (mục 3.1). Đầu màn là khối xanh đêm đậm `#142B45` liền với thanh trạng thái, chứa tiêu đề và một trong: giờ hiện tại kèm "còn x giờ" và thanh tiến độ ca (màn trong ca), ô tìm nền trắng (màn danh sách), ảnh, họ tên, mã, phòng (hồ sơ). Chữ trên khối này theo mục 3.2 (CĐA 2026-10-28).
- Dưới đầu màn: chip lọc cuộn ngang một hàng, rồi nhóm "Quá hạn" (Checklist ca) hoặc "Cần làm ngay" (Phát thuốc) có nhãn đỏ, rồi các nhóm còn lại ("Bây giờ", "Sau đó"; nhãn chữ phụ). Danh sách người cao tuổi là một danh sách theo bộ lọc trạng thái, không có nhóm nhãn đỏ. Dòng việc ở Checklist ca hiện đủ trường của `task-block` (spec 005 FR-030), cao theo nội dung.
- Danh sách là các dòng trắng liền nhau cao tối thiểu 64 logical px, ngăn bằng đường kẻ, không bọc thẻ: ảnh đại diện, dòng 1 tên việc hoặc họ tên, dòng 2 phòng và ghi chú, bên phải chữ trạng thái. Bấm dòng mở màn chi tiết hoặc bottom sheet. Lưới thẻ (mục 5.1) chỉ còn ở màn chưa áp 6.0.0: một cột trên điện thoại, hai cột trên máy tính bảng.
- Lề 16 logical px; khoảng cách giữa các khối và giữa các thẻ như mục 5.
- Trang chủ app nhân viên (từ 6.39.0, chủ dự án duyệt 2026-11-29, 000 T122): ngay dưới thẻ ca là khối "Việc của tôi (n)" (`lib/staff/my_work/my_work_section.dart`, dữ liệu `GET /me/work-items`), thẻ viền như thẻ ca, tối đa 5 dòng rồi nút chữ "Xem tất cả (n)" mở màn đủ danh sách. Mỗi dòng: tên đối tượng, dòng phụ "<các bước> · chờ từ dd/MM/yyyy"; yêu cầu chờ duyệt có mũi tên, chạm mở màn duyệt của app; việc chỉ làm trên web ghi thêm "Làm trên web", không chạm được. Không có việc hoặc lỗi tải thì không hiện khối.

### 15.5 Ngoại tuyến và trợ năng

- Khi mất mạng, đầu màn có một dải báo "Đang ngoại tuyến. Bản ghi sẽ đồng bộ khi có mạng." (tông `neutral`, có chữ, không đỏ).
- Bản ghi chưa đồng bộ mang nhãn "Chưa đồng bộ"; chi tiết bản ghi hiện hai mốc: thời điểm ghi trên thiết bị và thời điểm đồng bộ (8.6).
- Hai thao tác bắt buộc trực tuyến (kích hoạt sự cố khẩn cấp, xác nhận liều thuốc có kiểm soát đặc biệt; 8.6): khi mất mạng, nút vẫn hiện; bấm thì báo rõ thao tác này cần kết nối mạng.
- Vùng bấm tối thiểu 48 logical px. Biểu tượng chỉ có hình có nhãn `Semantics`; biểu tượng trang trí và ảnh đại diện chữ cái loại khỏi cây trợ năng. Trạng thái luôn có chữ (mục 1 điều 6).
- Mục 9 áp cho app như sau: ô đang focus không bị `NavigationBar`, nút cố định ở chân màn hay bàn phím che, cuộn tới ô có chừa chiều cao các phần đó (2.4.11); form đăng nhập, đổi mật khẩu bọc trong `AutofillGroup`, ô có `autofillHints` (`username`, `password`, `newPassword`) (3.3.8); thông báo trạng thái qua `SemanticsService.announce` (4.1.3).
- Chuyển động chỉ khi người dùng thao tác, tắt khi máy bật giảm chuyển động (mục 9).

### 15.6 Phần người cao tuổi

Cho tài khoản người cao tuổi (AC-16; nghiep-vu.md 14.6a, spec 012 mục G2, spec 007 US12, spec 002 US8). Người dùng có thể nhìn kém, tay run, ít quen điện thoại, có lúc nhầm lẫn. Các quy tắc chung của mục 15 vẫn áp; dưới đây là phần khác.

**Nguyên tắc**

- Chỉ thông tin của chính người cao tuổi; không có màn hay thẻ nào về sức khỏe, thuốc, chi phí, số dư, hợp đồng (Q-367, BR-M10-11).
- Mỗi màn một việc và tối đa một nút chính. Không có thao tác vuốt, kéo hay giữ lâu.
- Chữ: thang mục 4 nhân 1,25 qua một `TextTheme` riêng của phần này (thân bài 15 → 19 logical px, tiêu đề màn tối thiểu 26); vẫn co giãn theo cỡ chữ của máy, dùng được ở 200%.
- Vùng bấm tối thiểu 56 logical px; nút chính rộng hết màn, cao 56; khoảng cách giữa hai vùng bấm tối thiểu 12.
- Tương phản chữ thân bài tối thiểu 7:1 (cao hơn mức 4,5:1 ở mục 3.4). Nhãn trạng thái luôn có chữ (mục 1 điều 6).
- Điều hướng: không dùng `NavigationBar`. Màn đầu "Hôm nay" là nơi về; mọi màn khác có nút "Quay lại" có chữ ở góc trái thanh tiêu đề.
- Câu ngắn, không thuật ngữ, không viết tắt. Câu không cần đại từ ("Chạm nút để gọi người giúp"); khi cần gọi thì dùng họ tên như mục 2.2, không đoán giới tính để chọn "ông", "bà".
- Mất mạng: màn xem hiện dữ liệu đã tải gần nhất kèm dải báo của 15.5; gửi góp ý cần mạng và nói rõ khi chưa gửi được.

**Màn đầu "Hôm nay"**

- Thanh tiêu đề: "Hôm nay, thứ Hai, 19/10/2026".
- Các thẻ lớn một cột, mỗi thẻ là một nút mở màn tương ứng: "Lịch hôm nay", "Bữa ăn", "Hoạt động", "Người đến thăm", "Đồ của tôi", "Góp ý với viện". Thẻ hiện ngay việc gần nhất ("10:00 Tập dưỡng sinh ở sân", "15:00 [Họ tên người thân] đến thăm").
- Nút SOS cố định ở đáy màn đầu, rộng hết màn, cao 72, nền `error` chữ trắng, biểu tượng lucide `siren` kèm chữ "Gọi người giúp". Đây là chỗ duy nhất màu đỏ là màu nền (mục 1 điều 4: việc gấp).

**Nút SOS** (BR-M05-27, 012 FR-085)

- Chạm một lần (Q-372): màn đổi thành "Đang gọi người giúp sau 3… 2… 1" với số đếm lớn, và nút "Hủy" cao 72 rộng hết màn (tông `neutral`, viền rõ). Hết 3 giây thì rung nhẹ (nếu máy có) và gửi. Chạm nút gọi lần nữa trong lúc đếm thì gửi ngay. Bấm "Hủy" thì không gửi gì, chữ "Đã hủy, chưa gửi." trong 3 giây rồi về màn Hôm nay.
- Nút hiện cả khi chưa đăng nhập hay khi màn xem đang khóa bằng sinh trắc học, trên máy đã gắn (002 FR-071, FR-074).
- Nhãn trợ năng: "Gọi người giúp. Chạm để gửi, có ba giây để hủy." Trình đọc màn hình đọc số đếm; số đếm vẫn chạy khi máy bật giảm chuyển động, chỉ bỏ hiệu ứng chuyển cảnh.
- Lần mở app đầu tiên: một màn giới thiệu "Nút Gọi người giúp báo nhân viên đang trực. Nút không thay chuông gọi ở đầu giường." và nút "Đã hiểu".

**Sau khi gửi** (007 FR-047f)

- Màn trạng thái toàn màn: "Đã gửi. Nhân viên đang được báo." (tông `neutral`); khi có người tiếp nhận: "[Họ tên nhân viên] đang đến." (tông `settled`). Màn tự cập nhật, người dùng không phải bấm gì.
- Dưới đó, không bắt buộc: "Đang ở đâu?" với sáu nút lớn hai cột "Ở phòng", "Nhà vệ sinh", "Hành lang", "Phòng sinh hoạt chung", "Ngoài sân", "Chỗ khác" (theo nơi của 007, Q-373; chủ dự án duyệt 2026-11-05); chọn một lần rồi ẩn.
- Không có nút hủy. Nút "Về màn Hôm nay" ở cuối.

**Không gửi được** (007 FR-047d, 012 FR-085)

- Màn toàn màn tông `urgent`: "Chưa gửi được." kèm lý do bằng câu thường ("Đang ghi là tạm vắng", "Máy chưa kết nối mạng", "Máy này chưa được gắn với tài khoản").
- Hai nút gọi điện cao 56, rộng hết màn: "Gọi viện: [số liên hệ của viện]" (số nhận được gần nhất, lưu trên máy) và "Gọi cấp cứu 115". Bấm là mở trình gọi của máy.

**Đăng nhập** (002 FR-069, FR-074)

- Màn quét mã QR toàn màn: "Đặt mã QR nhân viên đưa vào trong khung." Quét được thì vào thẳng "Hôm nay". Nút phụ "Dùng mật khẩu" ở cuối.
- Sau lần đầu, gợi ý một lần "Mở bằng vân tay hoặc khuôn mặt?" với "Có" và "Để sau". Không có mã PIN.

**Các màn xem và gửi** (012 FR-083, FR-058a, FR-058b)

- "Bữa ăn": theo ngày, mỗi bữa một thẻ, tên món; món thay thế ghi "Món thay thế". Không ghi tên chế độ ăn.
- "Hoạt động": mỗi buổi một thẻ, giờ, nơi; nhãn "Đã có tên" (`settled`) hoặc "Chưa có tên" (`neutral`). Không có nút đăng ký (012 FR-084).
- "Người đến thăm": ngày, giờ, họ tên người thăm.
- "Đồ của tôi": ảnh lớn, tên đồ, trạng thái.
- "Góp ý với viện": bước 1 chọn một trong bốn nút, tên theo loại của 14.7, dưới mỗi tên một dòng giải thích ("Góp ý": muốn viện làm tốt hơn; "Hỏi đáp": muốn hỏi một việc; "Khiếu nại": có việc không đúng; "Mong muốn": điều mình muốn); "Mong muốn" hỏi thêm "Về người đến thăm, người đón tôi" hay "Việc khác" (chủ đề, 012 FR-058b); ba loại còn lại hỏi thêm "Về việc gì?" với năm nút theo nhóm nội dung "Chăm sóc, sinh hoạt", "Sức khỏe, thuốc", "Ăn uống", "Chi phí, hợp đồng", "Việc khác" (012 FR-058 bắt buộc nhóm, FR-059 dựa vào nhóm để chọn người phụ trách); bước 2 ô viết hoặc nói (nhập giọng nói của máy); nút "Gửi tới viện". Danh sách góp ý đã gửi hiện trạng thái và trả lời; trả lời về sức khỏe chỉ phần chung (012 FR-058a).

**Thông báo**: chỉ nhắc mức Nhẹ (lượt thăm, hoạt động trong ngày, góp ý đã được trả lời; 009 FR-022a); chữ thông báo nói rõ việc ("15:00 hôm nay [Họ tên người thân] đến thăm"), bấm vào mở đúng màn.

### 15.7 Hiện trạng

- (2026-10-24) Đã có theme `lib/common/theme/app_theme.dart` theo token và phần người cao tuổi: đăng nhập QR, mật khẩu dự phòng, đổi mật khẩu lần đầu, hỏi mở bằng sinh trắc học, màn khóa, "Hôm nay" mới có tiêu đề (thẻ và nút SOS thêm khi 012, 007 có phần app). Font mới có 400, 700. Chưa nghiệm thu trên máy thật.
- (2026-10-27) App chung chuyển phần theo loại tài khoản (000 T006, T007): phần nhân viên, người thân mới có trạng thái "Phần nhân viên: chưa có màn", "Phần người thân: chưa có màn" trên thẻ trắng (mục 7.3); thanh điều hướng dưới (15.4) thêm khi có màn đầu tiên. Không thêm màu, không đổi quy định.
- (2026-10-27, bố cục duyệt cùng ngày) Đăng nhập: màn chọn "Tôi là" (Nhân viên, Người thân, Người cao tuổi: quét mã QR), máy đã gắn người cao tuổi vào thẳng màn quét; form tên đăng nhập, mật khẩu cho nhân viên (kèm câu máy dùng chung), người thân. Phần nhân viên có thanh điều hướng dưới Đồng bộ, Chờ xem lại, Mở khóa sớm và nút "Đăng xuất" ở thanh tiêu đề; bottom sheet cho quyết định xem lại, mở khóa sớm (ô "Tôi đã gặp trực tiếp người này", lý do). Gói biểu tượng: `lucide_icons_flutter` (cùng tên với web: `CloudOff` cho Chờ xem lại).
- (2026-10-28, chủ dự án duyệt) Đăng nhập app bỏ màn chọn "Tôi là": màn đầu là thẻ "Elder Care" có câu cho nhân viên, người thân kèm câu máy dùng chung, ô tên đăng nhập, mật khẩu, nút chính "Đăng nhập", nút viền "Người cao tuổi: quét mã QR" mở màn quét mã (theme chữ lớn). Backend gán kênh phiên theo loại tài khoản (kênh `MOBILE_APP`, api-002). Thay dòng trên ở phần màn chọn; phần nhân viên giữ nguyên.
- (2026-10-28, 6.6.0) Đã áp theme 6.x (nhánh `impl/000-design-v6`): token sáng, tối theo 3.1, 3.2 (nền trang trơn, đỏ `#B42318`, viền điều khiển `#7E8591`, đường kẻ `#DDE3EA`); thẻ viền 1px bo 12, ô nhập bo 10; bỏ `SkyBackground` (nền dải trời), thay bằng `PageBody`; `StatusPill` chữ màu không nền, đủ bảy tông; font đóng gói 400, 500, 600 (bỏ 700); `AutofillGroup`, `autofillHints` ở đăng nhập, đổi mật khẩu, mật khẩu dự phòng của người cao tuổi (3.3.8). Chưa áp: đầu màn xanh đêm đậm, danh sách dòng (15.4), các widget công thức (15.3); chưa kiểm trên máy thật.
- (2026-10-28) 6.0.0 đổi nền, đầu màn, danh sách dòng (15.4) và khung chi tiết dài thành màn riêng (15.3); các màn đã có chưa áp bố cục này (theme đã áp ở dòng 6.6.0). Mẫu trên canvas dùng nút menu ba gạch; khi cài giữ `NavigationBar` dưới theo 15.4.
- (2026-11-01, chủ dự án duyệt) Phần nhân viên có tab Thông báo đứng đầu: khối "Cần gọi điện", huy hiệu số Khẩn cấp chưa xác nhận, dải đỏ "Có thông báo khẩn cấp mới" khi đang ở tab khác; hộp và chi tiết thông báo dùng chung với người thân.
- Đã duyệt 2026-10-18: bố cục 15.4, bộ biểu tượng lucide. Cách lưu chế độ sáng tối và gói lucide cho Flutter chốt ở plan khi triển khai.

## 16. Lịch sử

| Phiên bản | Ngày | Nội dung |
| --- | --- | --- |
| 6.47.0 | 2026-11-30 | E (góp ý demo BF-10, Q-473, Q-474; chờ chủ dự án duyệt): chi tiết bảng chi phí, Yêu cầu phê duyệt, Thông báo và form Thêm nhân viên mở bằng hộp thoại giữa màn (mục 0; `DetailLayout` thêm tuỳ chọn `popup`); form Trả đồ gửi mở bằng popup giữa màn (6.32.0); ô chọn gốc của trình duyệt theo token lớp nổi ở theme tối. Gộp các bản 6.36.0 → 6.38.1 của nhánh (trùng số với develop) |
| 6.46.0 | 2026-11-29 | Màn Yêu cầu mua sắm (019 BF-18, Q-464, Q-465): mục 7.2 thêm `urgent-items-sheet` (bảng Hàng được phép mua gấp do Quản lý viện quản lý, danh sách chọn khi lập dòng) và `procurement-money` (mua gấp theo bảng, ghi đã đưa tiền, tự ứng, thanh toán cho người mua, trạng thái Chờ thanh toán cho người mua). Không thêm màu |
| 6.45.0 | 2026-11-29 | Chủ dự án yêu cầu màn Điều chỉnh hợp đồng (004) mở mọi form ở giữa màn: mục 0 thêm bố cục riêng của màn (chi tiết yêu cầu trong `Dialog` rộng tối đa 768px, form lập, sửa yêu cầu 672px, form lệnh ngắn 512px, cao tối đa 90% màn hình, cuộn bên trong) thay cho khung phải `DetailLayout` và `Sheet`. Không thêm màu, không thêm mẫu |
| 6.44.0 | 2026-11-29 | Màn Dịch vụ, đơn giá (004): chủ dự án chọn phương án A trên trang so sánh. Mục 7.2 thêm `service-catalog`: bảng `data-table` nhóm theo loại, ô tìm, lọc loại, tab trạng thái, cột Đơn giá hiện hành (api-004 `GET /services` thêm `currentUnitPrice`, `currentPriceFrom`), khung chi tiết có khối đơn giá hiện hành và thanh lệnh dính chân khung. Không thêm màu |
| 6.43.0 | 2026-11-29 | Chủ dự án chọn kiểu 1 và phương án B trên trang so sánh: mục 7.2 thêm `data-table` (bảng tiêu đề xanh đậm, kẻ ngang; biến thể `grid` của `Table`) và `balance-list-detail` (màn Số dư theo người cao tuổi dạng danh sách và khung chi tiết); mục 0 thêm màn tham chiếu. Áp bảng của Chi phí và Giao dịch của Số dư; các màn khác đổi dần. Không thêm màu |
| 6.42.0 | 2026-11-29 | Màn Chi phí (010): chủ dự án chọn phương án C trên trang so sánh ba phương án. Mục 5.2 mở cho màn Chi phí: thanh chồng "Chi phí kỳ chia theo trạng thái" ở đầu màn, cộng từ các bảng đang hiện. Dòng bảng lấy tên người cao tuổi làm dòng chính kèm ảnh đại diện, bỏ cột Loại bảng và số bảng, tab lọc chỉ ghi tên trạng thái (số bảng, tổng tiền đã có ở thẻ tổng quan), ô tìm ở đầu trang, bộ lọc khoản gập lại, thanh lệnh dính chân khung chi tiết. Nhãn "Khoản khác" → "Chi phí khác". Không đổi mẫu màn, không thêm màu |
| 6.41.0 | 2026-11-29 | Hồ sơ tiếp nhận (mục 5.3): thêm bước "Đối chiếu thuốc" (BF-01 bước 12) theo phiếu "tiếp nhận"; lượt Đã tiếp nhận ghi Khai báo cư trú (bán trú ẩn) và Kế hoạch chăm sóc theo bản ghi thật, hạn thật thay câu "trong 1 ngày sau tiếp nhận"; vai trò không đọc được bản ghi ghi "Không có quyền xem" (chủ dự án yêu cầu 2026-11-29). |
| 6.40.0 | 2026-11-29 | Hồ sơ tiếp nhận (mục 0, 5.3): bỏ giới hạn `max-w-4xl`, tờ rộng hết khung; từ 1280px các giai đoạn xếp lưới hai cột (chủ dự án chọn phương án B 2026-11-29, góp ý test: màn rộng để trống nửa phải). Lượt Đã tiếp nhận: bản đồng ý, sức khỏe ban đầu, nguyện vọng đọc từ hồ sơ (`hasActiveConsent`, `hasEndOfLifeWish`, `hasTreatmentWish`, hồ sơ sức khỏe ban đầu `confirmed`), ghi Xong hoặc "Chưa làm" (lượt đã đóng không còn "Chờ <vai trò>"); thanh tiến độ không đếm bước "Không còn kiểm". |
| 6.39.0 | 2026-11-29 | Việc của tôi trên Trang chủ app nhân viên (mục 15.4; 000 T122). Tổng quan web thêm nhãn, màn mở cho các luồng của 000 FR-075b (đổi ca, bàn giao ca, mua sắm, kết thúc lưu trú, quyền người thân, người thân ở lại, phản hồi, kiểm kê đồ gửi); thông báo tới lượt BF-01 (Q-466) mở Hồ sơ tiếp nhận |
| 6.38.0 | 2026-11-29 | "Việc của tôi" (000 FR-075a, T119, T120): thêm nhóm "Yêu cầu chờ duyệt" (mở màn Yêu cầu phê duyệt đúng yêu cầu); Mở theo bước khi đối tượng là người cao tuổi (giường, người thân); số việc cạnh mục Tổng quan của menu. Khung chi tiết hợp đồng thêm "Ứng trước tháng đầu", "Chi phí ban đầu" như form lập |
| 6.37.0 | 2026-11-29 | Chủ dự án duyệt "Việc của tôi" (000 FR-073 → FR-076, T118): thẻ cột trái Tổng quan đổi từ "Cần chú ý" thành `dashboard-my-work` "Việc của tôi" (việc chờ bạn theo luồng từ `GET /me/work-items`, rồi thông báo chưa xem, trước gọi là "Việc gửi tới bạn"); "Cần chú ý" thành mục đầu thẻ "Tình hình". Bỏ khối "Hồ sơ tiếp nhận chờ bạn" tính ở web (nhánh `fix/contract-cost-summary`, chưa vào `develop`) |
| 6.36.0 | 2026-11-28 | Chủ dự án duyệt BF-06 (Q-463): bố cục riêng của Sự cố, Cảnh báo ở mục 5.4 thành đã duyệt (mục 0); nút "Cần hỗ trợ" ở mọi màn nhân viên, máy tính dưới logo menu trái, dưới 768px trên thanh trên (mục 5 "Khung chung", `src/common/layout/AppShell.jsx`). Không thêm màu |
| 6.35.0 | 2026-11-27 | Chủ dự án duyệt audit Hoàn tất tiếp nhận (BF-01, mục 5.3): nút ở chân màn mở thẳng popup lệnh (một lần bấm thay bốn), bỏ khung Trạng thái và nút Hủy tiếp nhận khỏi luồng; ý kiến vào ở, kiểm tra trước khi tiếp nhận, chọn giường Trống khác khi giường đặt trước chưa sẵn sàng, lưu ý không chặn hiện trước khi bấm; bước Khai báo cư trú ghi hạn 1 ngày. Audit chi tiết hợp đồng: popup đầu chân cố định, phần lệnh lên đầu, Gửi ký hỏi lại và báo cảnh báo, form ký `DateField` và chip người đại diện, chi phí có đơn giá và mỗi tháng, đặt cọc ghi đã thu. Không thêm màu |
| 6.34.0 | 2026-11-27 | Chủ dự án duyệt audit bước Đặt cọc (BF-01, mục 5.3): dòng phụ "Cần … · đã thu …"; Kế toán ghi thu tiền cọc trong popup tại chỗ (ba số cần, đã thu, còn thiếu; số tiền điền sẵn số còn thiếu; chỉ sổ cọc; cách nộp không chọn sẵn; `DateField`), hợp đồng chưa Chờ ký thì "Chờ gửi ký hợp đồng"; Hành chính bỏ nút sang màn Số dư. Audit hai cách nộp: nhắc vượt khoản cần, ngày không sau hôm nay, người nộp điền sẵn người đại diện, hiện mã nộp tiền khi chuyển khoản, ghi gộp tiền vào số dư cùng lần chuyển, lưới hai cột. Không thêm màu |
| 6.33.0 | 2026-11-27 | Chủ dự án duyệt audit khung Lập hợp đồng (BF-01, mục 7.2 `contract-form`): một trang ba phần thay ba bước, đầu chân cố định, hỏi lại khi đóng, dấu *, `DateField`, loại phòng chip; dịch vụ theo Q-426 (chỉ bốn loại dịch vụ đi kèm, gập lại, có giá, luôn ngoài gói (bỏ nút "Thuộc gói"); bỏ suất ăn, người thân ở lại, thuốc, vật phẩm, vật tư khỏi form); đặt cọc bắt buộc chọn Có hoặc Không yêu cầu, có số tiền thì hiện ở tóm tắt. Khoản đặt cọc tự điền 1 tháng phí chăm sóc và lưu trú, sửa được. Giường đã phân bổ hiện ở form, chi tiết hợp đồng và bước Giường; lệch loại phòng với hợp đồng thì báo (hướng 1). Lập mới từ Hồ sơ tiếp nhận điền sẵn loại lưu trú, ngày bắt đầu, mức, loại phòng theo đăng ký, mức hiện hành và giường. Không thêm màu |
| 6.32.0 | 2026-11-26 | Chủ dự án yêu cầu (BF-01, mục 0, 5.3): form của các bước tiếp nhận mở bằng popup giữa màn thay cho `Sheet` nửa màn bên phải (`SheetContent side="center"` ở `src/components/ui/sheet.jsx`; một cột `sm:max-w-3xl`, nhiều cột `sm:max-w-5xl`); khung chỉ xem giữ `Sheet`. Phân bổ giường làm lại theo bản phác chủ dự án duyệt: khung riêng, ngày giờ vào bắt buộc, một hàng chip loại phòng, phòng gom theo khu – tầng kèm chính sách giới tính, chip giường, bỏ người cùng phòng và nút Tải lại; link Danh sách chờ chuyển vào khung. Không thêm màu |
| 6.31.1 | 2026-11-26 | Chủ dự án duyệt hướng 1 cho Đánh giá đầu vào (BF-01, mục 14): phiếu đang soạn mở trong khung riêng rộng `sm:max-w-4xl`, đầu, chân cố định, hai cột phiếu và tham khảo (sức khỏe ban đầu lên đầu); bỏ dòng giải thích, bộ đếm; dấu * cho nhận xét, mức; căn cứ, loại hình đề xuất gập lại; Hủy nháp bằng hộp thoại; hỏi lại khi đóng chưa lưu. Hành chính giữ phần Gia đình khai như cũ, không thêm bước trên Hồ sơ tiếp nhận. Rà soát màn Người cao tuổi cho Bác sĩ (mục 5, 5.1, 5.3, 14): tab Đang tiếp nhận có cột "Đánh giá đầu vào" cho Bác sĩ, Điều dưỡng, bấm dòng mở khung "Việc tiếp nhận" bốn bước (mục 5.3; tính ở web, không thông báo); bỏ mục lọc "Cần đánh giá lại n", cột Đánh giá lại chỉ hiện khi có người cần; khung hồ sơ đưa nút các phần lên dưới An toàn, thêm khối Chăm sóc, ẩn ô trống; tab Sức khỏe: Sửa bản nháp mở khung Sức khỏe ban đầu, Xác nhận hồ sơ hỏi lại, ẩn ô trống, không chọn sẵn loại mục. Phiếu đánh giá (mục 14): nhận xét theo năm chủ đề, tham khảo đặt dưới từng chủ đề, đầu khung có giới tính, tuổi, bỏ ô căn cứ của đánh giá đầu vào, chỉ số đo chỉ hiện khi có. Tab Nguyện vọng cho Bác sĩ (mục 14): hai chip "Cuối đời", "Khi điều trị" có tình trạng, mỗi chip một thẻ, bỏ khối "Chưa có phiếu Hiệu lực", thẻ Nháp thống nhất, kiểm chứng ngay trong thẻ Nháp (chỉ ô còn thiếu, "Xác nhận kiểm chứng", "Không duyệt"), ghi phiếu mới mở khung riêng ba nhóm. Không thêm màu |
| 6.31.0 | 2026-11-26 | Chủ dự án duyệt bố cục mới cho Hồ sơ tiếp nhận (mục 0 dòng "Màn theo luồng", mục 5.3): một tờ một cột, lưới ba cột cố định, bốn chip lọc tách rời (thêm biến thể `chip` của `toggle`), bước bắt buộc có dấu *, nút Hoàn tất dính chân màn chỉ hiện khi đủ bước bắt buộc; bỏ cột Điều kiện, khối "Việc tiếp theo", "Đang chờ người khác". Không thêm màu |
| 6.30.0 | 2026-11-26 | Màn đăng nhập web theo Figma của chủ dự án: hai cột, cột trái nền xanh có hình minh họa, form bên phải; thêm nút hiện mật khẩu (mục 9); mục 0 ghi bố cục riêng của màn. Không thêm màu |
| 6.29.0 | 2026-11-26 | Q-457: màn Kế hoạch chăm sóc thêm bảng hàng chờ "Cần lập hoặc sửa kế hoạch" khi chưa chọn người và dải "Cần xem xét kế hoạch" có nút phụ "Không cần thay đổi" (mục 0, bố cục riêng của màn). Không thêm màu, không thêm mẫu |
| 6.28.0 | 2026-11-26 | Chủ dự án duyệt thiết kế Figma màn Kế hoạch chăm sóc (Q-456): mục 0 thêm bố cục riêng của màn (bản sửa mở trong `Dialog` giữa màn rộng tối đa 960px thay khung phải 420px; chủ dự án đổi từ panel trượt phải của Figma). Tông nhãn: "Chờ Bác sĩ duyệt", "Quan trọng", "Bắt buộc" dùng attention; "Bắt buộc" không dùng đỏ như Figma vì đỏ chỉ cho việc gấp (mục 1 điều 4). Không thêm màu |
| 6.27.0 | 2026-11-24 | Test BF-12: chủ dự án chọn phương án A (trang so sánh ba phương án: màn riêng, gộp vào trang Tài khoản, nút trong Thông báo) cho việc người thân lập yêu cầu đổi quyền trên cổng; mục 2.3 thêm màn "Gia đình và quyền" ở "Thêm" (bố cục riêng của cổng, không thêm mẫu màn ở mục 0) và trang Tài khoản liệt kê đủ sáu quyền. Không thêm màu |
| 6.26.1 | 2026-11-24 | Danh sách điều kiện kết thúc lưu trú (004 BF-10): mỗi điều kiện có nhãn trạng thái màu, Đạt và Đạt (ngoại lệ) tông `settled`, Chưa đạt tông `urgent`, Tự động `neutral`; dòng Đạt, Tự động không hiện căn cứ (backend trả mã spec), Chưa đạt hiện lý do. Mục 3.5 thêm ba trạng thái. Chưa đạt dùng đỏ theo yêu cầu khi test tay, khác quy tắc đỏ chỉ cho việc gấp: cần chủ dự án duyệt. Không thêm màu. |
| 6.26.0 | 2026-11-23 | Đề xuất của Đức Anh (BF-06), chờ chủ dự án duyệt: mục 5.4 hồ sơ xử lý cả trang của Sự cố, form ghi theo bước có lưới biểu tượng; chi tiết cảnh báo vẫn ở khung phải; "Cần làm ngay" của Cảnh báo chỉ gồm việc chưa ai tiếp nhận. Sửa 2026-11-24 (góp ý test demo): thay các ô lệnh bằng thanh lệnh chân trang một nút chính, lệnh ít dùng vào "Thêm thao tác"; trái phần cần biết, phải Diễn biến; phần ít xem gập "Xem thêm". Không thêm màu, không thêm component dùng chung |
| 6.25.0 | 2026-11-23 | Mục 6 thêm lớp phủ sau `Dialog`, `Sheet`: đen 40% thay 10% mặc định của shadcn, vì modal có thân nền xám bị lẫn với nền trang (màn Lập công việc ca). Áp cho mọi màn web |
| 6.24.0 | 2026-11-22 | Chủ dự án chốt Q-440 (luồng chăm sóc hằng ngày): mục 2.3 thêm "Lịch chăm sóc hằng ngày" ở "Thêm" của cổng người thân cho mọi người thân có quan hệ Hiệu lực (công việc chăm sóc và trạng thái không còn phụ thuộc quyền xem sức khỏe; giá trị đo vẫn phụ thuộc); mục 3.5 thêm công việc "Chưa hoàn thành" vào tông neutral. Không thêm màu |
| 6.23.0 | 2026-11-20 | Chủ dự án duyệt điều hướng app theo vai trò: mục 15.4 thay câu "lấy theo loại tài khoản và quyền" bằng khung nhân viên theo Figma (Ca của tôi · việc chính · Tra cứu · Thông báo · Thêm; vai trò chọn, quyền lọc; nút Khẩn cấp; ba vai trò chỉ dùng web), người thân 5 tab cố định có câu thiếu quyền. Không thêm màu. |
| 6.22.2 | 2026-11-21 | Đổi tên hiển thị chức năng "Thay đổi lưu trú" thành "Điều chỉnh hợp đồng" (Q-425 của nghiep-vu.md): mục menu, tiêu đề màn, nhãn loại yêu cầu ở Yêu cầu phê duyệt, nhãn quyền; tên trong mã, đường dẫn màn (`residency-changes`) giữ nguyên. Không đổi bố cục, không thêm màu. |
| 6.22.1 | 2026-11-21 | Chủ dự án yêu cầu khi test tay luồng thay đổi lưu trú: số thông báo chưa xem cạnh mục menu "Thông báo" (mục 5 "Menu"). Không thêm màu (dùng cặp `--sidebar-primary`, `--sidebar-primary-foreground` đã có), không đổi màn nào. |
| 6.22.0 | 2026-11-21 | Nhóm A BF-01 (chủ dự án chọn các phương án gợi ý): thêm `family-declared-table` (Gia đình khai dạng bảng theo chủ đề, lưu một lần) và `admission-start` (một nút "Lập đăng ký", tìm hồ sơ trước, không thấy thì tạo mới) ở mục 7.2 |
| 6.21.0 | 2026-11-21 | Nhóm A BF-01 (chủ dự án chọn các phương án gợi ý): thêm công thức `contract-form` (Lập hợp đồng ba bước kèm tóm tắt chi phí, kỳ tính phí theo loại lưu trú, dịch vụ chia nhóm) và `bed-picker` (bảng giường có người cùng phòng, ngày giờ dd/mm/yyyy, mở liền sau hợp đồng) ở mục 7.2 |
| 6.20.0 | 2026-11-21 | Chủ dự án chọn phương án B "Việc tiếp theo" cho Hồ sơ tiếp nhận (nhóm A BF-01): mục 0 dòng "Màn theo luồng" và mục 5.3 thêm thanh tiến độ bốn giai đoạn, khối "Việc tiếp theo của bạn", "Đang chờ người khác" (ghi vai trò), danh sách bước gập; một bộ nhãn "Xong", "Chưa xong", "Chưa làm"; bỏ nút "Danh sách đăng ký" |
| 6.19.0 | 2026-11-21 | Chủ dự án yêu cầu một số ô nhập ở BF-01 có danh sách chọn sẵn kèm "Khác", ẩn tới khi bấm vào ô; chọn phương án B "Mở tại chỗ" trên trang so sánh ba phương án (A thả nổi, B mở tại chỗ, C chèn vào câu): thêm công thức `choice-tray` (mục 7.2) |
| 6.18.0 | 2026-11-20 | Chủ dự án yêu cầu giữ bố cục đồng nhất khi nhiều người dùng AI sửa màn: thêm mục 0 "Mẫu màn" (năm mẫu, màn tham chiếu, luật thêm mẫu mới); mục 12 thêm skill dự án `ui-redesign` và cách dùng `frontend-design` trong một mẫu; mục 13 điều 2 chọn mẫu trước khi đề xuất, đổi bố cục thì đưa 2–3 phương án để chủ dự án chọn một. Chủ dự án quyết chuyển file này và các skill giao diện (`frontend-design`, `shadcn`, `ui-redesign`) từ kho Elder_Care sang gốc kho Elder_Care_Frontend; kho Elder_Care giữ file trỏ sang đây (đầu file, "Vị trí"). Không thêm màu, không đổi màn nào. |
| 6.17.0 | 2026-11-19 | Chủ dự án chọn phương án B "Cột chú ý" cho Tổng quan, Báo cáo (016) sau khi xem bản demo: Tổng quan hai cột "Cần chú ý", "Tình hình" rồi các nhóm chỉ tiêu mở tại chỗ (mục 5.1); `dashboard-attention` thay `dashboard-urgent`, kèm bảng mã chỉ tiêu theo tông (mục 7.2); `report-table` ba cột, dòng tiêu đề nhóm, thanh trong ô, danh sách nhóm báo cáo dọc (mục 5.2, 7.2). Không thêm màu, không đổi api-016. Kho web nhánh `impl/ui-016-dashboard-attention`. |
| 6.16.0 | 2026-11-19 | Phiếu đối chiếu thuốc (006 T077, T078, chủ dự án duyệt 2026-11-19): chế độ "Đối chiếu thuốc" của Phát thuốc có dải `now-strip` "Cần đối chiếu (n)" (người trong phạm vi có phiếu Mở, Chờ xác nhận hoặc đơn chờ đối chiếu, quá hạn trước; mỗi mục "<họ tên>, <quá hạn / mở / chờ xác nhận / chưa lập phiếu>", bấm là mở phiếu người đó); phiếu có khối "Đề nghị đính chính" (nội dung đúng, lý do, người lập, trạng thái, lý do trả lại; nút "Xác nhận đính chính", "Trả lại" theo `allowedCommands`). Màn Cảnh báo: thẻ "Thuốc chưa đối chiếu" đang mở có nút "Mở đối chiếu thuốc của <họ tên>" chuyển sang Phát thuốc đúng người; chỉ mã người cao tuổi đi vào URL, không có họ tên. Không thêm màu. Kho web nhánh `impl/006-reconciliation-corrections-worklist`. |
| 6.15.1 | 2026-11-18 | Màn Phát thuốc thêm chế độ "Đối chiếu thuốc" (006 T071 → T073, chủ dự án duyệt 2026-11-18): lập, xử lý phiếu đối chiếu của người cao tuổi được chọn; thuốc đang dùng khi tiếp nhận chỉ hiện để đọc, không có nút chép thành dòng (Q-307). Tab Đơn thuốc: đơn tạm dừng chờ đối chiếu ghi "Chờ đối chiếu thuốc" (tông `attention`), kèm nút "Mở đối chiếu thuốc của <họ tên>" (006 T074). Không đặt lối vào ở Hồ sơ tiếp nhận (chủ dự án bỏ nhóm "Hoàn tất tiếp nhận" khỏi màn đó). Không thêm màu. Kho web nhánh `impl/006-reconciliation-web`. |
| 6.15.0 | 2026-11-18 | Chủ dự án yêu cầu 2026-11-17: nút "Quay lại <tên màn trước>" toàn web (mục 5); công thức `file-input` cho mọi ô chọn tệp (mục 7.2, 16 chỗ đổi sang `FileInput`); form lập hợp đồng mở từ Hồ sơ tiếp nhận hoặc khi sửa chỉ hiện họ tên người cao tuổi (mục 5.3). Không thêm màu. |
| 6.14.1 | 2026-11-17 | Hồ sơ tiếp nhận (mục 5.3; 004 T114, chủ dự án yêu cầu): bấm tên ở Đăng ký tiếp nhận mở thẳng màn, danh sách bỏ khung chi tiết; bước thuộc hồ sơ mở đúng phần; đầu màn thêm "Cập nhật đăng ký". Không thêm màu, component. |
| 6.14.0 | 2026-11-17 | Chủ dự án duyệt ba đề xuất (đề xuất A, B, C): nhóm ghim "Việc chính" theo vai trò ở đầu menu (mục 5 "Nhóm menu"); biểu đồ có chức năng cho Tổng quan, Báo cáo (mục 5.1, 5.2, 11); màn làm việc theo luồng "Hồ sơ tiếp nhận" (mục 5.3). Kho web nhánh `impl/ui-admission-dashboard-nav`. |
| 6.13.0 | 2026-11-10 | Màn Lịch xe (019 T022; mục 14). Mục 3.5 thêm trạng thái lịch xe: Đang dùng `occupied`, Đã hoàn thành `settled`, Đã đặt, Đã hủy `neutral`. Không thêm màu |
| 6.12.0 | 2026-11-10 | Màn Tài sản (019 T018; mục 14). Mục 3.5 thêm trạng thái tài sản: Hỏng và dấu Chờ chuyển người `attention`; Đang sử dụng `occupied`; Sẵn sàng, Đang bảo trì, Đã thanh lý `neutral`; dấu quá hạn bảo trì, đăng kiểm, bảo hiểm `urgent`. Không thêm màu |
| 6.11.0 | 2026-11-10 | Màn Yêu cầu mua sắm (019 T008; mục 14). Mục 3.5 thêm trạng thái yêu cầu mua sắm: Chờ đối chiếu, Lệch `attention`; Đã duyệt, Đã đối chiếu `settled`; Nháp, Từ chối, Đã hủy `neutral`. Không thêm màu |
| 6.10.0 | 2026-11-09 | Chủ dự án duyệt trang "Tài khoản của tôi" cho nhân viên (mục 14; cùng ngày thêm số điện thoại, email tự sửa có mật khẩu hiện tại): nút biểu tượng người ở khối người dùng cuối menu, cùng chỗ ở bản mẫu và phiên thật; trang có Thông tin tài khoản (`GET /me`), Quyền của tôi (bảng chỉ xem từ `GET /me/permissions`), "Xem ca của tôi" khi có quyền Lịch ca, "Đổi mật khẩu". Người thân dùng trang Tài khoản của cổng (2.3); không hiện hồ sơ nhân viên, chứng chỉ (Phụ lục 27). Không thêm màu |
| 6.9.0 | 2026-11-09 | Chủ dự án duyệt nhóm menu đóng mở (mục 5 "Nhóm menu"): khối đầu cố định và 8 nhóm theo vùng nghiệp vụ, mặc định chỉ mở nhóm chứa trang đang xem, nhớ lựa chọn theo trình duyệt; tên nhóm đổi từ `caption` sang `label` (mục 4), nút cao 44px. Không thêm màu (`--sidebar-muted-foreground` đã kiểm 6,69:1) |
| 6.8.7 | 2026-11-06 | Chủ dự án duyệt bố cục màn "Người thân ở lại" (012 T035, ngày duyệt 2026-11-05; mục 7.2 `family-stays`). Mục 3.5 thêm trạng thái lượt ở lại: Chờ xác nhận `attention`, Đã xác nhận `settled`, Đang ở lại `occupied`, Đã kết thúc, Từ chối, Hủy `neutral`. Không thêm màu |
| 6.8.6 | 2026-11-05 | Chủ dự án duyệt bỏ Bản tin khỏi cổng người thân theo Q-396 (mục 2.1, 2.2, 2.3): đầu trang còn 5 mục, thanh dưới điện thoại 4 mục (Trang chủ, Hôm nay, Thăm, Thêm), Thông báo vẫn là chuông ở đầu trang; bỏ màn Bản tin, khối "Bản tin mới nhất" ở Hôm nay và lối vào Bản tin ở trang chủ. Không thêm màu |
| 6.8.5 | 2026-11-05 | Chủ dự án duyệt bước "Về việc gì?" (năm nhóm nội dung) ở màn "Góp ý với viện" của app người cao tuổi cho loại Góp ý, Hỏi đáp, Khiếu nại (mục 15.6; 012 T070, FR-058, FR-059). Không thêm màu |
| 6.8.4 | 2026-11-05 | Chủ dự án duyệt bố cục phản hồi của người cao tuổi trên màn Phản hồi (012 T072; mục 14) và sáu nút "Đang ở đâu?" sau khi gửi SOS theo nơi của 007 (mục 15.6, Q-373). Không thêm màu |
| 6.8.3 | 2026-11-05 | Chủ dự án duyệt bố cục màn Phản hồi (012 T030; mục 14): bảng và khung chi tiết của nhân viên, cổng và app người thân cùng thứ tự, cùng tiêu đề "Gửi phản hồi về <họ tên>"; quá hạn lên đầu, nhãn giữ trạng thái kèm "quá hạn". Hai điểm hoãn ghi ở mục 14. Không thêm màu, không thêm quy định |
| 6.8.2 | 2026-11-05 | Mục 3.5 thêm trạng thái bản ghi đón (012 T021): Đã dùng tông `settled`, Chưa dùng và Không dùng tông `neutral`; khung cổng người thân có link "Bỏ qua menu" và bọc `SessionGuard` khi có phiên thật (mục 9.3, 14). Không thêm màu |
| 6.8.2 (nhánh 014) | 2026-11-05 | Màn Buổi hoạt động (014 T009, bố cục duyệt 2026-11-05; mục 14). Mục 3.5 thêm trạng thái buổi hoạt động: Đã điểm danh `settled`, Không điểm danh `attention`, Đã lên lịch, Đã hủy `neutral`; đăng ký buổi Đã đăng ký, Đã hủy `neutral` (Đã điểm danh `settled`). Không thêm màu |
| 6.8.1 | 2026-11-04 | Mục 3.5 thêm trạng thái quan hệ người thân (012 T013): Hiệu lực tông `settled`, Đã kết thúc tông `neutral`; không thêm màu |
| 6.8.0 | 2026-11-01 | Chủ dự án duyệt lượt nhắc gọi trên web (009 T035a): khối "Cần gọi điện" trên bộ lọc của hộp thông báo, dòng có số và nút ghi kết quả; tông `attention` Chờ kết quả, `settled` Đã có kết quả |
| 6.7.4 | 2026-10-29 | Áp mục 9.3 cho web (002 T047a, T047b): `SessionGuard` trong `src/common` báo trước 2 phút khi sắp hết phiên (khung "Phiên đăng nhập sắp hết", nút "Tiếp tục làm việc" được focus đầu, "Đăng xuất"); hết phiên thì khung "Phiên đăng nhập đã hết" có nền che kín màn, không đóng bằng Esc hay bấm ra ngoài, đăng nhập lại ngay trên màn nên phần đang nhập còn nguyên (9.1 tiêu chí 2.2.5: không ghi xuống máy; tài khoản khác hoặc Đăng xuất thì tải lại trang). Tổng quan, hộp thông báo có nút "Tạm dừng tự làm mới" / "Tiếp tục tự làm mới" cao 44px, dòng phụ ghi "đã tạm dừng tự làm mới"; lần tự làm mới không đếm lại giờ phiên. Sửa câu trạng thái trợ năng ở mục 14. Không thêm màu |
| 6.7.3 | 2026-10-29 | Màn danh sách của A (Tài khoản, Tham số, Yêu cầu phê duyệt, Thông báo, Chờ xem lại) dùng `DetailLayout`; Nhật ký, Báo cáo giữ nguyên và ghi lý do; tiêu đề trong `Sheet` của `DetailLayout` chừa lề cho nút đóng (mục 14). Không thêm quy định, màu |
| 6.7.2 | 2026-10-29 | Áp mục 10 cho khung chung: thanh trên gọn và menu ngăn kéo dưới 768px; khối người dùng hai hàng, tên không bị cắt (mục 14). Không thêm quy định, màu |
| 6.7.1 | 2026-10-29 | Mục 14: sửa câu lỗi thời về link "Bỏ qua menu" (đã có trong `AppShell`); ghi các tiêu chí 9.3 còn thiếu (tiêu đề trang, vùng thông báo dùng chung, tạm dừng tự làm mới ở hộp thông báo, link bỏ qua menu ở cổng người thân) và cách chia việc áp 6.x giữa A và chủ feature. Không thêm quy định, màu |
| 6.7.0 | 2026-10-28 | Theo yêu cầu chủ dự án: màn Người cao tuổi chỉ dùng trường của api-001 (mục 13 điều 6). Mục 5.1 bỏ cột Phòng (003), thêm Ngày sinh, Đánh giá lại; một ô tìm; thanh lọc trạng thái không số đếm. Mục 5 "Hồ sơ người cao tuổi trong khung" bỏ Hôm nay, phòng, lựa chọn, phụ trách chính, sở thích tới khi hợp đồng của feature sở hữu được nối; các phần Sức khỏe, Đánh giá, Trạng thái, Đồng ý, Nguyện vọng mở bằng `Sheet` 768px; form cập nhật thông tin mở bằng `Sheet`. Mục 7.2 `about-person`, mục 14 cập nhật. Không thêm màu |
| 6.6.0 | 2026-10-28 | Theme mobile theo 6.x (mục 15.2 thêm tên lớp theme, `Tones`, `AppRadius`, cách ánh xạ thang chữ vào `TextTheme`; 15.7 hiện trạng). Sửa frontmatter `dark.control-line` từ `#6E80A0` thành `#7E8591` cho khớp bảng 3.1, độ tương phản 3.4 và `index.css`. Không thêm màu |
| 6.5.1 | 2026-10-28 | Ghi tên component dùng chung đã có (`DetailLayout`, `NowStrip`; mục 7.2) và hiện trạng áp 6.x trên web (mục 14). Không thêm quy định, màu |
| 6.5.0 | 2026-10-28 | Theo yêu cầu chủ dự án: frontend chỉ hiện trường có trong spec và hợp đồng (mục 13 điều 6 mới). Checklist ca đồng bộ với spec 005 FR-030 và api-005: bỏ dị ứng và kết quả khỏi khối việc; thêm nội dung, thời điểm dự kiến khi khác đầu khung, vị trí, "tồn, chờ xác nhận", "Chờ đo lại"; khung chi tiết có lý do bắt buộc khi hoàn thành trễ việc Quan trọng, Bắt buộc, nút lệnh theo `lenhDuocPhep` (mục 7.2 `task-block`, `task-detail`). Ảnh đại diện chọn màu theo `nctId` (mục 3.6). Không thêm màu |
| 6.4.0 | 2026-10-28 | Theo yêu cầu chủ dự án: khung chi tiết cố định (từ 1280px) chỉ hiện khi đã chọn một mục; mở màn thì danh sách rộng hết màn; khung có nút Đóng, Esc đóng, focus vào khung khi mở và trở về mục đã mở khi đóng (mục 5, 7.2 `detail-panel`). Áp ở Checklist ca. Không thêm màu |
| 6.3.1 | 2026-10-28 | Chủ dự án chọn giữ màn trong phạm vi hợp đồng hiện có: bỏ cột "Hôm nay" (số việc, quá hạn, cảnh báo) và dải "Cần chú ý" khỏi danh sách người cao tuổi, vì `GET /residents` của api-001 không có các trường này (mục 5, 5.1, 15.4); dải "Cần làm ngay" chỉ còn ở Phát thuốc. Giữ form khi hết phiên (2.2.5) thêm ràng buộc theo 002 FR-014a: chỉ khôi phục cho đúng tài khoản, xóa khi Đăng xuất hoặc khi tài khoản khác đăng nhập trên máy (mục 9.1, 9.3). Không thêm màu |
| 6.3.0 | 2026-10-28 | Sửa lệch spec 005 FR-030 do 6.0.0 tạo ra (khối việc thiếu ảnh, lưu ý, lựa chọn, mức quan trọng, nguồn; việc Quá hạn không lên đầu). Chủ dự án chọn giữ dòng thời gian với khối đủ nội dung: `task-block` rộng 260–360px hiện đủ trường FR-030 (khung thời gian, trạng thái, loại và nội dung, mức quan trọng, người cao tuổi hoặc vị trí, nguồn, dị ứng, lựa chọn, lưu ý, người phụ trách); Checklist ca có nhóm "Quá hạn (n)" khối đầy đủ trên dòng thời gian thay cho dải một dòng; mobile dòng việc đủ trường (mục 5, 5.1, 7.2, 15.4). Không thêm màu |
| 6.2.1 | 2026-10-28 | Rà soát sau 6.0.0 → 6.2.0, chủ dự án duyệt đề xuất: `choice-note` ở mục 2.2 bỏ nền xanh trời cho khớp `care-notes`, nhãn "Lựa chọn của người cao tuổi"; khung chi tiết 420px mở phần Sức khỏe, Đánh giá, Đồng ý, Nguyện vọng bằng `Sheet` 768px chồng lên (mục 5); `task-block` dùng đúng thang chữ (`label` 14/500, `body-sm` 14); lề trên dưới 24px theo bước khoảng cách; bỏ `task-card` và lưới việc theo khung giờ (Tổng quan đã là dashboard 016); ví dụ dùng họ tên, không thêm "Ông", "Bà" (mục 2.2, 15.6); bảng tương phản chế độ tối (mục 3.4); thêm `shift-timeline`, `task-detail` vào phần đầu; Phát thuốc có dải "Cần làm ngay"; mục 15.7 ghi font app lệch. Không thêm màu, quy định |
| 6.2.0 | 2026-10-28 | Theo yêu cầu chủ dự án: viết lại mục 9 theo phạm vi WCAG 2.2 của dự án. Mục tiêu AA với 50 tiêu chí áp dụng; 9.1 bốn tiêu chí AAA (2.5.5, 2.4.13, 1.4.6, thêm 2.2.5 giữ form khi hết phiên); 9.2 mười hai điểm kiểm mỗi PR; 9.3 việc làm một lần ở khung, component (bỏ qua menu, báo trước khi hết phiên, tạm dừng tự làm mới, tự điền đăng nhập, tiêu đề trang, vùng thông báo dùng chung); 9.4 quy tắc luôn giữ; 9.5 năm tiêu chí âm thanh, video không áp dụng. Bỏ bảng "tiêu chí mới của 2.2" và dòng 4.1.1 (đã gộp vào 9.1 → 9.4); mục 15.5 chỉ còn phần riêng của Flutter; mục 13 trỏ tới 9.2; mục 14 ghi chỗ web chưa đạt. Không thêm màu |
| 6.1.0 | 2026-10-28 | Theo yêu cầu chủ dự án: chuẩn trợ năng là WCAG 2.2 mức AA cho web và app (mục 9), dự án áp thêm 2.5.5, 2.4.13, 1.4.6 (phần người cao tuổi). Bảng các tiêu chí mới của 2.2 và cách áp: focus không bị che, hình dạng focus, thao tác kéo, vùng bấm 24px, trợ giúp nhất quán, không bắt nhập lại, đăng nhập không đố trí nhớ; bỏ kiểm 4.1.1. Mục 3.4 đổi tên theo 2.2; mục 15.5 thêm cách áp trên Flutter; mục 13 thêm kiểm focus, phóng to 200%. Mục 15.7 ghi form đăng nhập app chưa có `autofillHints`. Không thêm màu |
| 6.0.0 | 2026-10-28 | Chủ dự án chọn hướng "Dòng thời gian ca" (canvas "Checklist ca: 3 hướng", hàng H3) và chốt bốn điểm đảo quyết định cũ. Bỏ mọi gradient: nền trang trơn `#EEF2F6`, menu trơn `#142B45`, mục chọn viên trắng chữ `#142B45` (xanh đêm trên nền menu chỉ 1,54:1). Đường kẻ `#DDE3EA`, viền ô nhập `#7E8591`, đỏ `#B42318`. Trạng thái là chữ màu không nền (mục 3.5). Chữ nội dung từ 14px; `clock` 32/36. Đầu màn không bọc thẻ, một ô tìm; thêm `now-strip`, `shift-timeline`, `task-block`, `task-detail`; khung chi tiết cố định 420px từ 1280px, áp cả màn Người cao tuổi (bỏ hộp giữa màn của 5.22.0); bảng Người cao tuổi thêm cột Hôm nay. `care-notes`: chỉ dị ứng là khối. Thanh lọc thành tab gạch chân (web), chip (mobile). Bo góc 8/10/12px, bỏ 16/20px. Web dưới 768px có thanh trên gọn, bảng thành danh sách dòng. Mobile: nền trơn, đầu màn xanh đêm đậm, danh sách dòng, hồ sơ là màn riêng. Dữ liệu mẫu dùng tên hư cấu. Thêm quy tắc ghi căn cứ cho mỗi quy định. Mã chưa áp (mục 14, 15.7) |
| 5.25.0 | 2026-10-28 | Đăng nhập app một màn cho nhân viên, người thân (bỏ màn chọn "Tôi là"), nút phụ sang màn quét mã người cao tuổi (mục 15.7). Không thêm màu, component. |
| 5.24.0 | 2026-10-27 | Chủ dự án duyệt bố cục đăng nhập app (màn chọn "Tôi là"), kết quả đồng bộ, chờ xem lại, mở khóa sớm của phần nhân viên (mục 15.7). Mục 3.5 thêm kết quả đồng bộ: Đã nhận (`settled`), Đã nhận kèm nhãn mất quyền, Bị từ chối (`attention`, không đỏ theo mục 1 điều 4). Chốt gói biểu tượng lucide cho Flutter. Không thêm màu. |
| 5.23.0 | 2026-10-27 | Chủ dự án duyệt bố cục màn Chờ xem lại (002 T059; mục 14). Thêm trạng thái "Chờ xem lại" của bản ghi ngoại tuyến vào tông `attention` (mục 3.5). Không thêm màu. |
| 5.22.0 | 2026-10-26 | Chủ dự án chọn hộp chi tiết ở giữa màn cho màn Người cao tuổi (mục 5, ngoại lệ của khung chi tiết `Sheet`): danh sách toàn chiều rộng, bấm dòng mở `Dialog` 768px hai cột. Các màn khác giữ `Sheet` bên phải. Không thêm màu |
| 5.21.0 | 2026-10-24 | Chủ dự án duyệt bố cục dashboard và báo cáo (016 T010, US9): Tổng quan thành dashboard 016 thay bản mẫu cũ, mục menu "Báo cáo" ngay dưới Tổng quan; công thức `dashboard-block`, `dashboard-urgent`, `report-table`, `metric-detail-sheet`, `export-dialog` (mục 7.2); dòng Tổng quan và báo cáo ở mục 5.1. Không thêm màu |
| 5.20.0 | 2026-10-24 | Chủ dự án duyệt bố cục tài khoản người cao tuổi (002 T095; mục 14): đặt trong tab Tài khoản, khung tạo, khối "Đăng nhập trên app" có mã QR và thời gian còn lại; thư viện `qrcode.react` (web). Mục 15.7 ghi phần người cao tuổi của app. Không thêm màu |
| 5.19.1 | 2026-10-23 | Chủ dự án cho triển khai bố cục tab Nguyện vọng trong khung chi tiết hồ sơ người cao tuổi (001 T070, T080; mục 14) theo đề xuất: hai khối xếp dọc "Nguyện vọng cuối đời" và "Nguyện vọng khi điều trị", mỗi khối có thẻ phiếu hiện hành, nút theo lệnh được phép, form mở dưới thẻ, lịch sử phiên bản; nhận định "tự quyết được" chỉ nằm trong thẻ phiếu cuối đời kèm dòng "Người quyết định"; Hành chính chỉ thấy "Đã có phiếu", Kế toán không thấy khối khi điều trị. Không thêm màu, không thêm quy định; "Hiệu lực" dùng tông `settled`, "Được thay thế", "Hết hiệu lực" tông `neutral` mặc định. Chưa nghiệm thu trên trình duyệt. |
| 5.19.0 | 2026-10-23 | Chủ dự án duyệt bố cục thông báo (009 T035, T028): mục menu "Thông báo" với năm tab theo vai trò (mục 14), công thức `notification-inbox` (mục 7.2). Tông trạng thái vào mục 3.5: mức thông báo như mức cảnh báo; thông báo Chờ hết giờ yên tĩnh, Đã gửi, Không gửi `neutral`, Đã xem, Đã xác nhận `settled`, Gửi thất bại, Không liên lạc được `attention`; liên hệ trực tiếp Chờ liên hệ `attention`, Đã liên hệ `settled`, Không liên hệ được `neutral`; kênh Đang bật `settled`, Đã tắt `neutral`. Không thêm màu |
| 5.18.4 | 2026-10-23 | Chủ dự án duyệt bố cục báo đánh giá lại (001 T066; mục 14): dải `Alert` đầu tab Đánh giá, cột Đánh giá lại và bộ lọc "Cần đánh giá lại (n)" ở bảng hồ sơ. Không thêm màu; mục 3.5 thêm "Cần đánh giá lại" vào tông `attention` và "Quá hạn đánh giá lại" vào tông `urgent`. |
| 5.18.3 | 2026-10-23 | Chủ dự án duyệt bố cục tab Đồng ý trong khung chi tiết hồ sơ người cao tuổi (001 T059; mục 14): thẻ bản đồng ý hiện hành kèm nút theo lệnh được phép, form ghi nhận hoặc rút lại mở dưới thẻ, lịch sử bản đã rút lại. Không thêm màu, không thêm quy định; "Hiệu lực" dùng tông `settled`, "Đã rút lại" tông `neutral` mặc định. Tải bản ký đi qua backend, không có đường dẫn công khai. |
| 5.18.2 | 2026-10-23 | Chủ dự án duyệt bố cục tab Đánh giá trong khung chi tiết hồ sơ người cao tuổi (001 T042; mục 14): hai cột phiếu và thông tin tham khảo, khung rộng khi mở tab. Không thêm màu, không thêm quy định; nhãn Bản nháp, Đã hủy dùng tông `neutral`, Đã xác nhận `settled` như hồ sơ sức khỏe ban đầu. |
| 5.18.1 | 2026-10-22 | Chủ dự án duyệt bố cục tab Sức khỏe trong khung chi tiết hồ sơ người cao tuổi (001 T033; mục 14). Không thêm màu, không thêm quy định; "Bản nháp", "Đã loại trừ" dùng tông `neutral` mặc định của `StatusBadge` |
| 5.18.0 | 2026-10-21 | Chủ dự án duyệt bố cục phân quyền (002 T077): tab Phân quyền trong "Tài khoản, tham số", mục Quyền trong khung chi tiết tài khoản (mục 14). Trạng thái quyền vào mục 3.5: Đã thu hẹp `attention`, Theo ma trận `neutral`. Không thêm màu |
| 5.17.1 | 2026-10-20 | Chủ dự án chọn một màn đăng nhập chung (002 T045): `/login` cho nhân viên và người thân, thêm `/change-password`; khối người dùng cuối menu có họ tên, vai trò và nút Đăng xuất khi có phiên thật. Không thêm màu, không đổi công thức |
| 5.17.0 | 2026-10-20 | Chủ dự án duyệt bố cục tab Tài khoản (002 T035) và màu trạng thái tài khoản ở mục 3.5: Hoạt động `settled`, Khóa tạm `attention`, Không hoạt động `neutral`, Đã khóa tông mới `neutral-outline` (viền `--input`, nền trong) để phân biệt với Không hoạt động. Không thêm màu |
| 5.16.0 | 2026-10-19 | Chủ dự án duyệt bố cục màn Tham số (000 T081: bảng, khung chi tiết hai tab Đổi giá trị, Lịch sử; tham số dạng bảng sửa ngay trong bảng) và Yêu cầu phê duyệt (000 T097: ba hộp Chờ tôi duyệt, Của tôi, Trong phạm vi; nội dung hiện dạng "trường: giá trị"); mục menu "Yêu cầu phê duyệt" ngay dưới Tổng quan; trạng thái yêu cầu phê duyệt vào mục 3.5. Không thêm màu |
| 5.15.0 | 2026-10-19 | Chủ dự án duyệt bố cục đính chính dùng chung (000 T106): thêm công thức `correction-sheet` ở mục 7.2; trạng thái bản ghi Đã đính chính, Đã hủy ghi nhận vào tông `neutral` ở mục 3.5. Không thêm màu |
| 5.14.0 | 2026-10-19 | Chủ dự án duyệt mục 15.6 Phần người cao tuổi (gồm nút SOS theo Q-372) |
| 5.13.0 | 2026-10-19 | Thêm mục 15.6 Phần người cao tuổi theo Q-365 → Q-371 (chờ duyệt): nguyên tắc chữ, vùng bấm, tương phản, điều hướng; màn Hôm nay, nút SOS chạm một lần, đếm ngược 3 giây có nút Hủy (Q-372), màn sau khi gửi, màn không gửi được, đăng nhập bằng mã QR, các màn xem và góp ý. Hiện trạng thành 15.7. Không thêm màu |
| 5.12.0 | 2026-10-18 | Màn mẫu Bàn giao ca (spec 008) và Cảnh báo (spec 007): thêm `handover-draft`, `handover-confirm`, `alert-card`; tông mức cảnh báo, trạng thái cảnh báo, bàn giao vào mục 3.5. Nút "Mở cảnh báo" ở Tổng quan mở màn Cảnh báo. Không thêm màu |
| 5.11.0 | 2026-10-18 | Theo góp ý chủ dự án (màn Phát thuốc thừa khoảng trống): màn nhân viên rộng tối đa 1600px thay cho 1280px; lưới thẻ dùng `auto-fit` để thẻ giãn lấp đầy hàng, mỗi thẻ rộng tối đa 480px (thẻ việc ở Tổng quan 360px) để thẻ lẻ không kéo dài cả màn |
| 5.10.0 | 2026-10-18 | Màn mẫu Phát thuốc (spec 006): thêm `dose-card`, `dose-sheet`, `prn-card`; trạng thái liều vào mục 3.5 (Trễ, Bỏ lỡ đỏ; Đến giờ hổ phách; Đã dùng xanh lá); dị ứng hiện trên mọi thẻ thuốc; thời điểm dùng điền sẵn giờ hiện tại. Không thêm màu |
| 5.9.0 | 2026-10-18 | Theo yêu cầu chủ dự án: đường dẫn và neo bằng tiếng Anh (`/dang-nhap` → `/login`, `/cong-nguoi-than` → `/family`, các neo của Trang chủ); thêm quy tắc ở mục 8 |
| 5.8.0 | 2026-10-18 | Theo yêu cầu chủ dự án: trang giới thiệu chuyển vào cổng người thân làm Trang chủ sau đăng nhập, bỏ trang công khai `/nguoi-than`; sắp lại nội dung: viện trước (01 Không gian sống, 02 Đội ngũ và "Gia đình liên hệ với ai", 03 Đời sống, 04 Quy trình chăm sóc và an toàn, 05 Viện và gia đình), rồi Elder_Care; bỏ "Một tuần mẫu". Cổng: bỏ nút "Xem như" R, M, N; đầu trang chung kiểu trang chủ; bố cục máy tính rộng 960px, Hôm nay hai cột |
| 5.7.0 | 2026-10-18 | Thêm mục 2.3 Cổng người thân: khung riêng cho điện thoại, thanh điều hướng 5 mục, hiện theo quyền, nút "Xem như" của bản mẫu; màn đăng nhập thay trang giữ chỗ. Ảnh người cao tuổi với người thân theo spec 012 FR-046. Bổ sung trạng thái lượt thăm, phản hồi, đồ gửi, kỳ chi phí, quyết định của người thân vào mục 3.5 |
| 5.6.0 | 2026-10-18 | Theo góp ý chủ dự án (chữ menu bị chìm): chữ menu `#0F2235` (màu chữ chính), mục menu 14/500 (`type-label`), nhãn nhóm `#14304F`; mục đang chọn vẫn là viên thuốc xanh đêm. Đã kiểm độ tương phản |
| 5.5.0 | 2026-10-18 | Rà soát, chuẩn hóa chữ màn Tổng quan và menu: thêm `type-label` 14/500 và `type-metric` 24/600; bảng vai trò chữ ở mục 4. Sửa lỗi `CardTitle` đặt sẵn `text-base` đè `type-title` (tiêu đề khu vực hiện 16px thay vì 18px); số liệu từ 26px (bằng tiêu đề trang) xuống 24px; tên công việc trong thẻ việc từ 14/500 lên 16/600; tên người cao tuổi 14/500; nút nhỏ từ 12,8px về 12px; trạng thái đã xong chỉ đổi màu; nhãn số liệu ngắt dòng cân đối, số canh đáy. Không đổi font, màu, bố cục |
| 5.4.0 | 2026-10-18 | Theo góp ý chủ dự án: chữ menu đổi từ gần đen `#08131F` sang xanh đêm đậm `#14304F` cùng sắc nền trời; thêm `--sidebar-muted-foreground` `#1B3A5C` (tối `#B8C6DA`) cho nhãn nhóm và chữ phụ; viền focus trong menu `#14304F`. Đã kiểm độ tương phản |
| 5.3.0 | 2026-10-18 | Theo góp ý chủ dự án (nội dung đậm hơn menu): nền trang sáng lên, dải trời gốc pha 45% trắng (`#B4C8DD` → `#C7DCEB` → `#E2EDF5`); menu pha 15% trắng (`#8BAACA` → `#A9C9E0` → `#D3E4EF`), đậm hơn nội dung một bậc. Trang giới thiệu (`--landing-*`) và chế độ tối không đổi. Đã kiểm độ tương phản |
| 5.2.0 | 2026-10-18 | Theo góp ý chủ dự án: Tổng quan đổi danh sách việc thành lưới việc theo khung giờ; sơ đồ giường chia theo phòng, màu đặc mới `--bed-*` (chỉ dùng cho ô giường); menu trái sáng hơn (dải nền trang pha 25% trắng), mục đang chọn thành viên thuốc xanh đêm chữ trắng, rê chuột `#FFFFFF73`. Đã kiểm độ tương phản (mục 3.4) |
| 5.1.0 | 2026-10-18 | Chủ dự án duyệt mục 15: bố cục mobile 15.4 thành quy định; bộ biểu tượng mobile là lucide, cùng bộ và cùng tên với web |
| 5.0.0 | 2026-10-18 | Thành file chung cho web và mobile theo yêu cầu chủ dự án: chuyển từ `frontend/DESIGN.md` lên gốc kho; thêm bảng phạm vi từng mục, mục 15 Ứng dụng di động (Flutter: phạm vi, token và theme, component, bố cục đề xuất chờ duyệt, ngoại tuyến và trợ năng, hiện trạng); lịch sử chuyển sang mục 16; quy trình có lệnh kiểm của mobile. Không đổi giá trị màu, chữ nào |
| 4.5.0 | 2026-10-18 | Màn mẫu theo mục 2.2: lịch sử ý kiến, Hoàn tất tiếp nhận có ý kiến vào ở, chi tiết sự cố hai phần, Người thân và mong muốn về khách thăm, người đón; thêm `opinion-history`, `admission-command`, `incident-parts`, `visit-wishes`, biến thể `attention` của `Alert`, `Checkbox`; "Chờ xác nhận" sang tông `attention`. Sửa câu về thông báo sự cố ở mục 2.2: hệ thống tự gửi, nhân viên không soạn. Không thêm màu |
| 4.4.0 | 2026-10-18 | Thêm mục 2.2 Nhân văn trong màn nghiệp vụ theo Q-347 → Q-364: nhãn người nói `source-tag` dùng chung cho hồ sơ và trang giới thiệu, không nhãn năng lực, `choice-note` cho thỏa thuận lựa chọn có rủi ro, loại lý do "Người cao tuổi từ chối", phần chung và phần sức khỏe, mong muốn về khách thăm và người đón, lời văn. Sửa `task-card`, `care-notes`, `about-person`, form ghi nhận. Không thêm màu |
| 4.3.0 | 2026-10-18 | Viết lại mục 2.1 theo bản yêu cầu landing page của chủ dự án: 9 section, nền trời, trắng ngà, be ấm, xanh đêm (token `--landing-*`), ô ảnh giữ chỗ, menu thu gọn, trang `/dang-nhap` giữ chỗ |
| 4.2.0 | 2026-10-18 | Thêm mục 2.1 Trang giới thiệu cổng người thân (bản tin minh họa có lời giải thích, nhãn người nói, không ảnh) và thang chữ `display`, `section`, `lead`, `reading` chỉ dùng cho trang này |
| 4.1.0 | 2026-10-18 | Theo vòng review của chủ dự án (đợt 1, 2): thêm định hướng Clinical & Calm, Human-centered Care, quy tắc hình ảnh và không giả lập (mục 2); tách dị ứng khỏi lưu ý chăm sóc (`care-notes`, lưu ý chăm sóc sang `neutral`); thẻ việc và danh sách việc có người phụ trách; thêm `resident-photo`, `about-person`, `handover-card`; thêm mục 7.3 Trạng thái màn; tiêu đề nhóm thu gọn 44px; bỏ làm mờ nền hộp thoại |
| 4.0.0 | 2026-10-16 | Viết lại thành bộ quy tắc duy nhất cho frontend theo yêu cầu chủ dự án; chuyển các luật giao diện từ `CLAUDE.md` sang đây (hướng thiết kế, ưu tiên nội dung, skill). Gom quy tắc cốt lõi, tách mục Menu trái, bảng độ tương phản, bảng biến thể nút. Không đổi giá trị nào so với 3.6.0 |
| 3.6.0 | 2026-10-16 | Nút và chữ sang tông xanh đêm: chữ `#0F2235`, chữ phụ `#50627A`, nút chính `#24496F`; menu chữ `#08131F`, mục chọn viên thuốc trắng chữ xanh đêm, logo xanh đêm |
| 3.5.0 | 2026-10-16 | Menu dùng bản đậm của dải nền trang (`#5E85AE` → `#759DBF` → `#94B2CA`) để tách khỏi nội dung mà vẫn hài hòa |
| 3.4.0 | 2026-10-16 | Toàn bộ giao diện dùng dải trời xanh `#779BC1` → `#9ABFDA` → `#CBDFEC` |
| 3.0.0 – 3.3.0 | 2026-10-16 | Đổi sang bảng màu đo từ letters.app; thử menu trong suốt, màu trơn `#9ABFDA` rồi `#779BC1` |
| 1.0.0 – 2.5.0 | 2026-10-16 | Các hướng trước (Lá trà, Ngọc bích sáng, bạc hà, Trời xanh bản đầu); đổi font sang Be Vietnam Pro, bỏ thanh trên, thêm page-header, nút tonal, chế độ tối theo nút bấm |
