import { describe, expect, it } from 'vitest'
import { NAV_GROUPS, groupOfPage, navForRole } from './navigation'

const keys = (groups) => groups.flatMap((g) => g.items.map((i) => i.key))

// 002 FR-042: có phiên thật thì menu theo quyền ở GET /me/permissions; bản mẫu thì theo vai trò (Phụ lục 27).
describe('navForRole', () => {
  it('có quyền thật: chỉ hiện mục có chức năng được cấp, cùng Thông báo, Yêu cầu phê duyệt', () => {
    const granted = new Set(['TASK_CHECKLIST', 'MEDICATION_ADMINISTRATION'])

    // Mục ở đúng nhóm nghiệp vụ, theo thứ tự nhóm; Yêu cầu phê duyệt ở nhóm Quản trị (chủ dự án 2026-11-29)
    expect(keys(navForRole('CAREGIVER', (fn) => granted.has(fn)))).toEqual([
      'notifications',
      'care-tasks',
      'medication',
      // Người nhận tại tầng: quyền nhận phiếu theo ca, không có ở /me/permissions
      'meals',
      'approval-requests',
    ])
  })

  it('có quyền thật: tài khoản nhiều vai trò thấy mục mà vai trò chính không có', () => {
    // Vai trò chính Nhân viên chăm sóc nhưng tài khoản có thêm quyền Ngưỡng cảnh báo
    expect(keys(navForRole('CAREGIVER', (fn) => fn === 'ALERT_THRESHOLD'))).toContain('measurement-schedules')
  })

  it('Q-523: Nhân viên chăm sóc có quyền xem Chế độ ăn thì thấy mục Chế độ ăn từng người', () => {
    expect(keys(navForRole('CAREGIVER', (fn) => fn === 'DIET'))).toContain('resident-diets')
  })

  // Quyền nạp từ Phụ lục 27 (V002_04) của từng vai trò ở các chức năng mà bốn mục dưới đây dùng
  const GRANTED = {
    NURSING_HOME_MANAGER: ['CARE_PLAN', 'VITAL_SIGN', 'ALERT_THRESHOLD', 'EXAM_TREATMENT', 'ACCOUNT_PERMISSION_PARAMETER'],
    FLOOR_MANAGER: ['CARE_PLAN', 'VITAL_SIGN', 'ALERT_THRESHOLD', 'EXAM_TREATMENT'],
    DOCTOR: ['CARE_PLAN', 'VITAL_SIGN', 'ALERT_THRESHOLD', 'EXAM_TREATMENT'],
    NURSING_STAFF: ['CARE_PLAN', 'VITAL_SIGN', 'ALERT_THRESHOLD', 'EXAM_TREATMENT'],
    CAREGIVER: ['CARE_PLAN', 'VITAL_SIGN'],
    KITCHEN_STAFF: [],
    OFFICE_STAFF: ['ACCOUNT_PERMISSION_PARAMETER'],
    ACCOUNTANT: [],
  }
  const rolesSeeing = (key) =>
    Object.keys(GRANTED).filter((role) => keys(navForRole(role, (fn) => GRANTED[role].includes(fn))).includes(key))

  it('có quyền thật: Danh mục sức khỏe chỉ hiện cho Quản lý viện, Bác sĩ', () => {
    expect(rolesSeeing('health-catalog')).toEqual(['NURSING_HOME_MANAGER', 'DOCTOR'])
  })

  it('có quyền thật: Giấy phép và khám không hiện cho Hành chính', () => {
    expect(rolesSeeing('facility-license')).toEqual(['NURSING_HOME_MANAGER', 'FLOOR_MANAGER', 'DOCTOR', 'NURSING_STAFF'])
  })

  it('có quyền thật: Thời khóa biểu chỉ hiện cho Trưởng tầng, Điều dưỡng (005 FR-048)', () => {
    expect(rolesSeeing('care-timetable')).toEqual(['FLOOR_MANAGER', 'NURSING_STAFF'])
  })

  it('có quyền thật: Lịch đo và ngưỡng không hiện cho Nhân viên chăm sóc', () => {
    expect(rolesSeeing('measurement-schedules')).toEqual(['NURSING_HOME_MANAGER', 'FLOOR_MANAGER', 'DOCTOR', 'NURSING_STAFF'])
  })

  // Chủ dự án 2026-12-08: Quản lý viện có quyền nhưng không thấy 5 mục này ở Chăm sóc hằng ngày
  it('Quản lý viện không thấy Checklist ca, Công việc quá hạn, Phân công ca, Kế hoạch chăm sóc, Điểm danh bán trú', () => {
    const hidden = ['care-tasks', 'overdue-care-tasks', 'care-task-planning', 'care-plans', 'day-care-attendance']
    const manager = keys(navForRole('NURSING_HOME_MANAGER', () => true))
    expect(manager.filter((k) => hidden.includes(k))).toEqual([])
    expect(manager).toEqual(expect.arrayContaining(['care-catalogs', 'activity-sessions']))
    expect(keys(navForRole('NURSING_HOME_MANAGER')).filter((k) => hidden.includes(k))).toEqual([])
    expect(keys(navForRole('FLOOR_MANAGER', () => true))).toEqual(
      expect.arrayContaining(hidden.filter((k) => k !== 'day-care-attendance')),
    )
  })

  // Chủ dự án 2026-12-14: Trưởng tầng có quyền nhưng không thấy 4 mục này
  it('Trưởng tầng không thấy Danh mục chăm sóc, Điểm danh bán trú, Kiểm soát lây nhiễm, Nhân sự', () => {
    const hidden = ['care-catalogs', 'day-care-attendance', 'infection-control', 'staff']
    expect(keys(navForRole('FLOOR_MANAGER', (_, op) => !op || op === 'VIEW')).filter((k) => hidden.includes(k))).toEqual([])
    expect(keys(navForRole('FLOOR_MANAGER', () => true)).filter((k) => hidden.includes(k))).toEqual(['care-catalogs'])
    expect(keys(navForRole('FLOOR_MANAGER')).filter((k) => hidden.includes(k))).toEqual([])
    expect(keys(navForRole('NURSING_HOME_MANAGER', () => true))).toEqual(
      expect.arrayContaining(['care-catalogs', 'infection-control', 'staff']),
    )
  })

  it('bản mẫu: Trưởng tầng thấy đúng 34 mục trên menu', () => {
    const floor = keys(navForRole('FLOOR_MANAGER'))
    expect(floor).toEqual([
      'dashboard', 'reports', 'notifications',
      'care-tasks', 'overdue-care-tasks', 'care-timetable', 'care-task-planning', 'care-plans',
      'activities', 'activity-sessions', 'interest-groups', 'quality-checks',
      'medication', 'alerts', 'incidents', 'measurement-schedules', 'facility-license',
      'meals',
      'residents', 'beds', 'absences',
      'relatives', 'visits', 'pickups', 'family-stays', 'feedback', 'belongings',
      'shifts', 'shift-swaps', 'handovers',
      'assets', 'vehicles', 'procurement',
      'approval-requests',
    ])
  })

  it('bản mẫu không có backend: lọc theo vai trò', () => {
    const expected = NAV_GROUPS.flatMap((g) => g.items)
      .filter((i) => i.roles.includes('KITCHEN_STAFF'))
      .map((i) => i.key)

    // đúng thứ tự khai báo, không mục nào bị kéo lên đầu
    expect(keys(navForRole('KITCHEN_STAFF'))).toEqual(expected)
  })

  it('mục chưa có màn thì ẩn, có màn thì hiện', () => {
    const built = new Set(['care-tasks'])
    const all = () => true

    expect(keys(navForRole('NURSING_STAFF', all, built))).toEqual(['care-tasks'])
    expect(keys(navForRole('NURSING_STAFF', null, built))).toEqual(['care-tasks'])
  })

  it('mục có chức năng đều ghi mã chức năng', () => {
    const withoutFunctions = NAV_GROUPS.flatMap((g) => g.items)
      .filter((i) => !i.functions)
      .map((i) => i.key)

    expect(withoutFunctions).toEqual(['notifications', 'approval-requests'])
  })

  it('nhóm nghiệp vụ có id tiếng Anh riêng và tên tiếng Việt; khối đầu không có tên', () => {
    const [first, ...rest] = NAV_GROUPS

    expect(first.label).toBeNull()
    expect(rest.every((g) => /^[a-z]+(-[a-z]+)*$/.test(g.id) && g.label)).toBe(true)
    expect(new Set(NAV_GROUPS.map((g) => g.id)).size).toBe(NAV_GROUPS.length)
  })

  it('bản mẫu: nhóm không còn mục nào sau khi lọc theo vai trò thì ẩn cả nhóm', () => {
    const groups = navForRole('KITCHEN_STAFF')

    expect(groups.map((g) => g.label)).toContain('Dinh dưỡng, bữa ăn')
    expect(groups.map((g) => g.label)).not.toContain('Chăm sóc hằng ngày')
    expect(groups.every((g) => g.items.length > 0)).toBe(true)
  })

  it('có quyền thật: nhóm không có chức năng nào được cấp thì ẩn', () => {
    const labels = navForRole('NURSING_STAFF', (fn) => fn === 'MEDICATION_ADMINISTRATION').map((g) => g.label)

    expect(labels).toEqual([null, 'Thuốc và sức khỏe', 'Dinh dưỡng, bữa ăn', 'Quản trị'])
  })

  // UC-46: Bác sĩ công bố, trả lại thực đơn tuần nên phải vào được trang Dinh dưỡng
  it('Bác sĩ có quyền thực đơn thì thấy mục Dinh dưỡng', () => {
    const keys = navForRole('DOCTOR', (fn) => fn === 'DISH_MENU').flatMap((g) => g.items.map((i) => i.key))

    expect(keys).toContain('nutrition')
  })

  // Chủ dự án 2026-11-29: khối đầu cố định chỉ Tổng quan, Báo cáo, Thông báo; bỏ nhóm ghim "Việc chính", mục về đúng
  // nhóm; bỏ "Chờ xem lại" trên web
  it('khối đầu chỉ Tổng quan, Báo cáo, Thông báo; không còn nhóm ghim', () => {
    expect(NAV_GROUPS[0].items.map((i) => i.key)).toEqual(['dashboard', 'reports', 'notifications'])
    for (const role of ['NURSING_HOME_MANAGER', 'OFFICE_STAFF', 'CAREGIVER']) {
      const groups = navForRole(role)
      expect(groups[0].id).toBe('general')
      expect(groups.some((g) => g.pinned || g.id === 'primary')).toBe(false)
    }
    expect(keys(NAV_GROUPS)).not.toContain('pending-review-records')
  })

  it('Yêu cầu phê duyệt ở nhóm Quản trị, mọi vai trò nhân viên vẫn thấy', () => {
    expect(groupOfPage('approval-requests')).toBe('admin')
    expect(groupOfPage('admission-applications')).toBe('residency')
    expect(keys(navForRole('KITCHEN_STAFF'))).toContain('approval-requests')
  })

  it('groupOfPage: trả id nhóm chứa trang', () => {
    expect(groupOfPage('medication')).toBe('medication-health')
    expect(groupOfPage('dashboard')).toBe('general')
    expect(groupOfPage('khong-co')).toBeUndefined()
  })

  // Chủ dự án 2026-12-14: mục mà màn của nó báo không có quyền thì không hiện trên menu
  it('không hiện mục mà vai trò bấm vào bị chặn, kể cả khi có quyền của chức năng', () => {
    const all = () => true

    for (const hasFunction of [all, null]) {
      expect(keys(navForRole('DOCTOR', hasFunction))).not.toContain('care-tasks')
      expect(keys(navForRole('KITCHEN_STAFF', hasFunction))).not.toContain('resident-diets')
      for (const role of ['FLOOR_MANAGER', 'NURSING_STAFF', 'CAREGIVER', 'KITCHEN_STAFF', 'OFFICE_STAFF', 'ACCOUNTANT']) {
        expect(keys(navForRole(role, hasFunction))).not.toContain('audit-log')
      }
      expect(keys(navForRole('NURSING_HOME_MANAGER', hasFunction))).toContain('audit-log')
    }
  })

  it('Tài sản, Lịch xe, Yêu cầu mua sắm ở nhóm riêng, không lẫn với Chi phí, dịch vụ', () => {
    const byId = Object.fromEntries(NAV_GROUPS.map((g) => [g.id, g]))

    expect(byId['assets-procurement'].label).toBe('Tài sản, mua sắm')
    expect(byId['assets-procurement'].items.map((i) => i.key)).toEqual(['assets', 'vehicles', 'procurement'])
    expect(byId.finance.items.map((i) => i.key)).toEqual(['admissions', 'charges', 'balance', 'services'])
    expect(navForRole('KITCHEN_STAFF').map((g) => g.id)).not.toContain('finance')
  })

  it('mỗi mục menu có khóa riêng', () => {
    const all = keys(NAV_GROUPS)

    expect(all.filter((key, i) => all.indexOf(key) !== i)).toEqual([])
  })
})
