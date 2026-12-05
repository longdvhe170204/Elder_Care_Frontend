import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { ShiftTaskPlanningPage } from './ShiftTaskPlanningPage'

// Q-478: màn Phân công chăm sóc trong ca. Ca 10/01/2030 07:00–15:00 (chưa tới giờ) để mốc kế hoạch còn gửi được.
const SHIFT = { id: 5, startsAt: '2030-01-10T00:00:00Z', endsAt: '2030-01-10T08:00:00Z', floorAreaId: 3 }
const CAREGIVER_22 = {
  id: 501,
  staffId: 22,
  targetType: 'RESIDENT',
  targetId: 77,
  role: 'CAREGIVER',
  assignmentKind: 'PRIMARY',
  status: 'SCHEDULED',
  startsAt: SHIFT.startsAt,
  endsAt: SHIFT.endsAt,
}
const MANAGER = [
  { function: 'SHIFT_TASK_PLANNING', operation: 'VIEW' },
  { function: 'SHIFT_TASK_PLANNING', operation: 'CREATE' },
  { function: 'SHIFT_SCHEDULE', operation: 'CREATE' },
]

let api
beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'SHIFT_TASK_PLANNING', operation: 'VIEW' },
      { function: 'SHIFT_TASK_PLANNING', operation: 'CREATE' },
    ]),
  )
  api.on(
    'GET',
    '/residents',
    json(200, { items: [{ id: 77, personalInfo: { fullName: '[Họ tên kiểm thử]' } }], nextCursor: null }),
  )
  api.on(
    'GET',
    '/task-types',
    json(200, [
      { id: 9, name: 'Loại công việc kiểm thử', status: 'ACTIVE', defaultRole: 'CAREGIVER', estimatedMinutes: 10 },
      { id: 12, name: 'Hỗ trợ ăn', status: 'ACTIVE', group: 'EATING_ASSISTANCE', defaultRole: 'CAREGIVER', estimatedMinutes: 20 },
    ]),
  )
  api.on(
    'GET',
    '/staff',
    json(200, [
      { id: 22, fullName: '[Nhân viên kiểm thử]' },
      { id: 33, fullName: '[Nhân viên thứ hai]' },
    ]),
  )
  api.on('GET', '/floors/3', json(200, { id: 3, name: 'Tầng kiểm thử' }))
  api.on('GET', '/rooms', json(200, []))
  api.on(
    'GET',
    '/shifts/5/source-data',
    json(200, {
      shift: SHIFT,
      members: [
        { staffId: 22, role: 'CAREGIVER' },
        { staffId: 33, role: 'CAREGIVER' },
      ],
      residents: [
        {
          residentId: 77,
          attendance: 'IN_RESIDENCE',
          assignments: [],
          planItems: [{ id: 90, taskTypeId: 9, content: 'Mục kế hoạch kiểm thử', performerRole: 'CAREGIVER' }],
          planOccurrences: [{ itemId: 90, plannedAt: '2030-01-10T01:00:00Z' }],
          otherSources: [{ type: 'MEAL', id: 61, at: '2030-01-10T04:30:00Z', description: 'Bữa trưa' }],
        },
      ],
    }),
  )
  api.on('GET', '/shifts/5/care-tasks', json(200, []))
  api.on('GET', '/shifts/5/assignments', json(200, [CAREGIVER_22]))
})
afterEach(() => vi.unstubAllGlobals())

const view = (props = { shiftId: 5 }) =>
  render(
    <PermissionsProvider>
      <ShiftTaskPlanningPage {...props} />
    </PermissionsProvider>,
  )

// Danh sách người cao tuổi (lấy tên) không phụ thuộc ca: tải ngay khi mở màn, song song với nguồn của ca (đo 2026-12-02:
// chuỗi lịch ca → nguồn ca → danh sách người cao tuổi khoảng 0,8 s)
it('taiDanhSachNguoiCaoTuoiSongSongVoiNguonCa', async () => {
  api.on('GET', '/shifts/5/source-data', () => new Promise(() => {}))
  view()
  await waitFor(() => expect(api.calls('GET', '/residents')).toHaveLength(1))
})

// Chủ dự án 2026-12-01: bảng và khung nhân viên không còn hiện số phút
it('Q478_bangPhanCong_hienNguoiPhuTrachSoViec_khongHienPhut', async () => {
  view()
  const select = await screen.findByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')
  await waitFor(() => expect(select).toHaveValue('22'))
  expect(screen.getByText('2 việc')).toBeInTheDocument()
  expect(screen.queryByText(/30 phút/)).toBeNull()
  expect(screen.getByText('1/1 có người chăm sóc')).toBeInTheDocument()
  expect(screen.getByText('0/0 có điều dưỡng')).toBeInTheDocument()
  expect(screen.getByText('Không có việc y tế')).toBeInTheDocument()
  expect(screen.getByText('Bản nháp · Chưa gửi')).toBeInTheDocument()
  const staff = screen.getByRole('region', { name: 'Nhân viên trong ca' })
  expect(within(staff).getByText('Chăm sóc · 1 cụ')).toBeInTheDocument()
})

it('Q478_doiNguoiChamSoc_huyPhanCongCuRoiLapPhanCongMoi', async () => {
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on('GET', '/shift-schedules', json(200, []))
  api.on('POST', '/assignments/501/cancel', json(200, {}))
  api.on('POST', '/shifts/5/assignments', json(201, { id: 502, warnings: [] }))
  view()
  const select = await screen.findByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')
  await waitFor(() => expect(select).toBeEnabled())
  fireEvent.change(select, { target: { value: '33' } })
  await waitFor(() => expect(api.calls('POST', '/shifts/5/assignments')).toHaveLength(1))
  expect(api.calls('POST', '/assignments/501/cancel')).toHaveLength(1)
  const [, options] = api.calls('POST', '/shifts/5/assignments')[0]
  expect(JSON.parse(options.body)).toEqual({
    staffId: 33,
    targetType: 'RESIDENT',
    targetId: 77,
    role: 'CAREGIVER',
    assignmentKind: 'PRIMARY',
    assignedNurse: false,
  })
  expect(options.headers['Idempotency-Key']).toBeTruthy()
  expect(await screen.findByText('Đã phân [Nhân viên thứ hai] chăm sóc cho [Họ tên kiểm thử].')).toBeInTheDocument()
})

it('Q478_thieuNguoiPhuTrach_khoaGuiVaBaoViTri', async () => {
  api.on('GET', '/shifts/5/assignments', json(200, []))
  view()
  expect(await screen.findByRole('button', { name: 'Còn 1 vị trí chưa phân' })).toBeDisabled()
  expect(screen.getByText('0/1 có người chăm sóc')).toBeInTheDocument()
  expect(await screen.findByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByText('Chưa phân đủ')).toBeInTheDocument()
})

it('Q478_raSoatVaGui_lapViecCuaCaTuKeHoach', async () => {
  api.on('POST', '/shifts/5/care-tasks/plan-from-care-plans', json(200, { created: 2, skipped: 0, shifts: 1 }))
  view()
  fireEvent.click(await screen.findByRole('button', { name: 'Rà soát và gửi' }))
  const dialog = await screen.findByRole('dialog', { name: 'Gửi phân công cho nhân viên?' })
  expect(within(dialog).getByText('Việc sẽ gửi').nextSibling).toHaveTextContent('2')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cho 1 nhân viên' }))
  await waitFor(() => expect(api.calls('POST', '/shifts/5/care-tasks/plan-from-care-plans')).toHaveLength(1))
  expect(api.calls('POST', '/shifts/5/care-tasks/plan-from-care-plans')[0][1].headers['Idempotency-Key']).toBeTruthy()
  expect(await screen.findByText('Đã gửi 2 việc cho nhân viên trong ca.')).toBeInTheDocument()
})

it('Q478_chiTietCu_viecDaGuiDoiDuocNguoiLam', async () => {
  api.on('POST', '/care-tasks/300/reassign', json(200, {}))
  api.on(
    'GET',
    '/shifts/5/care-tasks',
    json(200, [
      {
        id: 300,
        residentId: 77,
        taskTypeId: 9,
        content: 'Mục kế hoạch kiểm thử',
        basis: { type: 'CARE_PLAN_ITEM', id: 90 },
        plannedAt: '2030-01-10T01:00:00Z',
        performer: '[Nhân viên kiểm thử]',
        status: 'NOT_YET_DUE',
      },
    ]),
  )
  view()
  expect(await screen.findByText('Có thay đổi chưa gửi')).toBeInTheDocument()
  fireEvent.click(await screen.findByRole('button', { name: /\[Họ tên kiểm thử\]/ }))
  const sheet = await screen.findByRole('dialog', { name: '[Họ tên kiểm thử]' })
  const list = within(sheet).getByRole('list', { name: 'Công việc của [Họ tên kiểm thử]' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  expect(within(list).getByText(/Sẽ giao: \[Nhân viên kiểm thử\]/)).toBeInTheDocument()
  fireEvent.click(within(list).getByRole('button', { name: 'Đổi người làm việc Mục kế hoạch kiểm thử lúc 08:00' }))
  fireEvent.change(within(list).getByLabelText('Người làm mới cho việc Mục kế hoạch kiểm thử'), {
    target: { value: '33' },
  })
  fireEvent.click(within(list).getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(api.calls('POST', '/care-tasks/300/reassign')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/care-tasks/300/reassign')[0][1].body).recipientId).toBe(33)
})

it('Q478_khongCoQuyenLap_khongHienGuiVaViecPhatSinh', async () => {
  api.on('GET', '/me/permissions', json(200, [{ function: 'SHIFT_TASK_PLANNING', operation: 'VIEW' }]))
  view()
  expect(await screen.findByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Việc phát sinh' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Rà soát và gửi' })).not.toBeInTheDocument()
})

it('FR_020_moTuThongBao_moSanChiTietNguoiCaoTuoi', async () => {
  view({ shiftId: 5, residentId: 77 })
  expect(await screen.findByRole('dialog', { name: '[Họ tên kiểm thử]' })).toBeInTheDocument()
})

it('Q490_doiDieuDuong_ganCoDieuDuongPhuTrach', async () => {
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on('GET', '/shift-schedules', json(200, []))
  api.on(
    'GET',
    '/staff',
    json(200, [
      { id: 22, fullName: '[Nhân viên kiểm thử]' },
      { id: 44, fullName: '[Điều dưỡng kiểm thử]' },
    ]),
  )
  api.on(
    'GET',
    '/shifts/5/source-data',
    json(200, {
      shift: SHIFT,
      members: [
        { staffId: 22, role: 'CAREGIVER' },
        { staffId: 44, role: 'NURSING_STAFF' },
      ],
      residents: [
        {
          residentId: 77,
          attendance: 'IN_RESIDENCE',
          assignments: [],
          planItems: [{ id: 91, taskTypeId: 9, content: 'Theo dõi sinh hiệu', performerRole: 'NURSING_STAFF' }],
          planOccurrences: [{ itemId: 91, plannedAt: '2030-01-10T01:00:00Z' }],
          otherSources: [],
        },
      ],
    }),
  )
  api.on('POST', '/shifts/5/assignments', json(201, { id: 503, warnings: [] }))
  view()
  const select = await screen.findByLabelText('Điều dưỡng cho [Họ tên kiểm thử]')
  await waitFor(() => expect(select).toBeEnabled())
  fireEvent.change(select, { target: { value: '44' } })
  await waitFor(() => expect(api.calls('POST', '/shifts/5/assignments')).toHaveLength(1))
  const [, options] = api.calls('POST', '/shifts/5/assignments')[0]
  expect(JSON.parse(options.body)).toEqual({
    staffId: 44,
    targetType: 'RESIDENT',
    targetId: 77,
    role: 'NURSING_STAFF',
    assignmentKind: 'PRIMARY',
    assignedNurse: true,
  })
})
