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
      {
        id: 12,
        name: 'Hỗ trợ ăn',
        status: 'ACTIVE',
        group: 'EATING_ASSISTANCE',
        defaultRole: 'CAREGIVER',
        estimatedMinutes: 20,
      },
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

it('Q478_lichTuan_layTenNgoaiCaDangChon_vaMoDungCaKhiHaiTangCungGio', async () => {
  api.on('GET', '/me/permissions', json(200, MANAGER))
  const next = { ...SHIFT, id: 6, startsAt: '2030-01-11T00:00:00Z', endsAt: '2030-01-11T08:00:00Z' }
  const other = { ...next, id: 7, floorAreaId: 2 }
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      { status: 'PUBLISHED', scopeType: 'FLOOR', scopeId: 3, shifts: [SHIFT, next] },
      { status: 'PUBLISHED', scopeType: 'FLOOR', scopeId: 2, shifts: [other] },
    ]),
  )
  api.on(
    'GET',
    '/shifts/6/source-data',
    json(200, {
      shift: next,
      members: [{ staffId: 44, role: 'CAREGIVER' }],
      residents: [{ residentId: 88, planItems: [], otherSources: [], assignments: [] }],
    }),
  )
  api.on('GET', '/shifts/6/care-tasks', json(200, []))
  api.on(
    'GET',
    '/shifts/6/assignments',
    json(200, [{ ...CAREGIVER_22, id: 502, staffId: 44, targetId: 88, startsAt: next.startsAt, endsAt: next.endsAt }]),
  )
  api.on('GET', '/residents/88', json(200, { id: 88, personalInfo: { fullName: 'Nguyễn Thị An' } }))
  api.on('GET', '/staff/44', json(200, { id: 44, fullName: 'Trần Thu Hà' }))
  view()
  await screen.findByLabelText('Người chăm sóc cho [Họ tên kiểm thử]', {}, { timeout: 10000 })
  fireEvent.click(screen.getByRole('button', { name: 'Lịch tuần' }))
  const table = await screen.findByRole('table', { name: 'Người phụ trách theo ngày trong tuần' }, { timeout: 10000 })
  const row = await within(table).findByRole('row', { name: /Nguyễn Thị An/ }, { timeout: 10000 })
  const assigned = await within(row).findByRole('button', { name: /Trần Thu Hà/ }, { timeout: 10000 })
  fireEvent.click(assigned)
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Ca' })).toHaveValue('6'), { timeout: 10000 })
  expect(await screen.findByLabelText('Người chăm sóc cho Nguyễn Thị An', {}, { timeout: 10000 })).toHaveValue('44')
}, 30000)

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

it('Q478_thieuNguoiPhuTrach_vanGuiDuocVaCanhBao', async () => {
  api.on('GET', '/shifts/5/assignments', json(200, []))
  view()
  const send = await screen.findByRole('button', { name: 'Rà soát và gửi' })
  expect(send).toBeEnabled()
  expect(screen.getByText(/Còn 1 vị trí chưa có người: vẫn gửi được/)).toBeInTheDocument()
  expect(screen.getByText('0/1 có người chăm sóc')).toBeInTheDocument()
  expect(await screen.findByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByText('Chưa phân đủ')).toBeInTheDocument()
  fireEvent.click(send)
  const dialog = await screen.findByRole('dialog', { name: 'Gửi phân công cho nhân viên?' })
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Còn 1 vị trí chưa có người phụ trách')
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
  expect(sheet).toHaveAttribute('data-side', 'center')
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

// Kiểm thử 2026-12-07: ca đã chọn người rồi bấm Chép phân công ca trước thì không chép được gì. Nay chỗ đã có người khác
// ca trước thì hỏi trước rồi thay theo ca trước; ca đã giống ca trước thì báo rõ, không im lặng "Đã chép 0".
const PREVIOUS = { id: 4, startsAt: '2030-01-09T00:00:00Z', endsAt: '2030-01-09T08:00:00Z', status: 'PUBLISHED' }
function copySetup(previousStaff) {
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        status: 'PUBLISHED',
        scopeType: 'FLOOR',
        scopeId: 3,
        shifts: [PREVIOUS, { ...SHIFT, status: 'PUBLISHED' }],
      },
    ]),
  )
  api.on(
    'GET',
    '/shifts/4/assignments',
    json(200, [
      { ...CAREGIVER_22, id: 401, staffId: previousStaff, startsAt: PREVIOUS.startsAt, endsAt: PREVIOUS.endsAt },
    ]),
  )
  api.on('POST', '/assignments/501/cancel', json(200, {}))
  api.on('POST', '/shifts/5/assignments', json(201, { id: 502, warnings: [] }))
}

it('chepCaTruoc_daCoNguoiKhac_hoiRoiThayTheoCaTruoc', async () => {
  copySetup(33)
  view()
  await waitFor(() => expect(screen.getByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveValue('22'))
  fireEvent.click(screen.getByRole('button', { name: 'Chép phân công ca trước' }))
  const dialog = await screen.findByRole('dialog', { name: 'Thay người đã chọn theo ca trước?' })
  expect(
    within(dialog).getByText('[Họ tên kiểm thử]: người chăm sóc [Nhân viên kiểm thử] → [Nhân viên thứ hai]'),
  ).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thay theo ca trước' }))
  await waitFor(() => expect(api.calls('POST', '/shifts/5/assignments')).toHaveLength(1))
  expect(api.calls('POST', '/assignments/501/cancel')).toHaveLength(1)
  expect(JSON.parse(api.calls('POST', '/shifts/5/assignments')[0][1].body)).toMatchObject({
    staffId: 33,
    targetId: 77,
    role: 'CAREGIVER',
  })
  expect(
    await screen.findByText('Đã chép 1 người phụ trách từ ca hôm trước, thay 1 người đã chọn.'),
  ).toBeInTheDocument()
})

it('chepCaTruoc_chiChepChoConTrong_khongDoiNguoiDaChon', async () => {
  copySetup(33)
  view()
  await waitFor(() => expect(screen.getByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveValue('22'))
  fireEvent.click(screen.getByRole('button', { name: 'Chép phân công ca trước' }))
  const dialog = await screen.findByRole('dialog', { name: 'Thay người đã chọn theo ca trước?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Giữ người đã chọn' }))
  expect(await screen.findByText('Không chép thêm: các vị trí còn trống đã khớp ca hôm trước.')).toBeInTheDocument()
  expect(api.calls('POST', '/shifts/5/assignments')).toHaveLength(0)
  expect(api.calls('POST', '/assignments/501/cancel')).toHaveLength(0)
})

it('chepCaTruoc_giongCaTruoc_baoRo', async () => {
  copySetup(22)
  view()
  await waitFor(() => expect(screen.getByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveValue('22'))
  fireEvent.click(screen.getByRole('button', { name: 'Chép phân công ca trước' }))
  expect(await screen.findByText('Phân công ca này đã giống ca hôm trước, không có gì để chép.')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
})

// Kiểm thử 2026-12-07: phân xong ca sáng, Trưởng tầng sang ngày sau mà không biết ca tối cùng ngày còn thiếu người. Ô chọn
// ca và dòng nhắc cho thấy ca khác trong ngày còn thiếu; bấm Ngày sau khi ngày còn ca thiếu thì hỏi trước.
const EVENING = { id: 6, startsAt: '2030-01-10T08:00:00Z', endsAt: '2030-01-10T16:00:00Z', floorAreaId: 3 }
function daySetup() {
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        status: 'PUBLISHED',
        scopeType: 'FLOOR',
        scopeId: 3,
        shifts: [
          { ...SHIFT, status: 'PUBLISHED' },
          { ...EVENING, status: 'PUBLISHED' },
        ],
      },
    ]),
  )
  api.on(
    'GET',
    '/shifts/6/source-data',
    json(200, {
      shift: EVENING,
      members: [{ staffId: 22, role: 'CAREGIVER' }],
      residents: [
        {
          residentId: 77,
          attendance: 'IN_RESIDENCE',
          assignments: [],
          planItems: [],
          planOccurrences: [],
          otherSources: [],
        },
      ],
    }),
  )
  api.on('GET', '/shifts/6/care-tasks', json(200, []))
  api.on('GET', '/shifts/6/assignments', json(200, []))
}

it('caKhacTrongNgayConThieu_oChonCaVaDongNhac_moCaDo', async () => {
  daySetup()
  view()
  await waitFor(() => expect(screen.getByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveValue('22'))
  expect(await screen.findByRole('option', { name: 'Ca 15:00–23:00 · thiếu 1 vị trí' })).toBeInTheDocument()
  const reminder = await screen.findByRole('region', { name: 'Ca khác trong ngày còn thiếu người' })
  expect(within(reminder).getByText('Ca 15:00–23:00 còn 1 vị trí chưa có người.')).toBeInTheDocument()
  fireEvent.click(within(reminder).getByRole('button', { name: 'Mở Ca 15:00–23:00' }))
  await waitFor(() => expect(screen.getByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveValue(''))
})

it('ngaySau_ngayConCaThieu_hoiTruoc', async () => {
  daySetup()
  view()
  await screen.findByRole('option', { name: 'Ca 15:00–23:00 · thiếu 1 vị trí' })
  fireEvent.click(screen.getByRole('button', { name: 'Ngày sau' }))
  const dialog = await screen.findByRole('dialog', { name: 'Ngày này còn ca chưa phân đủ' })
  expect(within(dialog).getByText('Ca 15:00–23:00: còn 1 vị trí chưa có người')).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Mở ca còn thiếu' }))
  await waitFor(() => expect(screen.getByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveValue(''))
  expect(screen.getByText('Thứ Năm, 10/01/2030')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Ngày sau' }))
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Vẫn sang ngày sau' }))
  expect(await screen.findByText('Thứ Sáu, 11/01/2030')).toBeInTheDocument()
})

// Chủ dự án 2026-12-08: ca đã hết giờ (kể cả ca của ngày đã qua) thì chỉ xem, không đổi phân công, không gửi, không lập việc
it('caDaKetThuc_khoaDoiPhanCong', async () => {
  const ended = { ...SHIFT, startsAt: '2020-01-10T00:00:00Z', endsAt: '2020-01-10T08:00:00Z' }
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on('GET', '/shift-schedules', json(200, []))
  api.on(
    'GET',
    '/shifts/5/source-data',
    json(200, { shift: ended, members: [{ staffId: 22, role: 'CAREGIVER' }], residents: [] }),
  )
  view()
  expect(await screen.findByText(/Phân công chỉ để xem, không đổi được/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Chép phân công ca trước' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Việc phát sinh' })).toBeDisabled()
  // Chủ dự án 2026-12-09: ca đã kết thúc vẫn làm mẫu để gửi các ngày sau trong tuần
  expect(screen.getByRole('button', { name: 'Gửi ca 07:00 các ngày sau trong tuần' })).toBeEnabled()
})

// Chủ dự án 2026-12-09: gửi một lần cho cả tuần: ca cùng giờ, cùng tầng các ngày sau được chép người phụ trách vào chỗ
// trống rồi gửi việc
it('guiCaTuan_chepNguoiPhuTrachVaGuiViecCaNgaySau', async () => {
  const NEXT = { id: 7, startsAt: '2030-01-11T00:00:00Z', endsAt: '2030-01-11T08:00:00Z', floorAreaId: 3 }
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        status: 'PUBLISHED',
        scopeType: 'FLOOR',
        scopeId: 3,
        shifts: [
          { ...SHIFT, status: 'PUBLISHED' },
          { ...NEXT, status: 'PUBLISHED' },
        ],
      },
    ]),
  )
  api.on(
    'GET',
    '/shifts/7/source-data',
    json(200, {
      shift: NEXT,
      members: [{ staffId: 22, role: 'CAREGIVER' }],
      residents: [
        {
          residentId: 77,
          attendance: 'IN_RESIDENCE',
          assignments: [],
          planItems: [],
          planOccurrences: [],
          otherSources: [],
        },
      ],
    }),
  )
  api.on('GET', '/shifts/7/assignments', json(200, []))
  api.on('POST', '/shifts/7/assignments', json(201, { id: 701, warnings: [] }))
  api.on('POST', '/shifts/5/care-tasks/plan-from-care-plans', json(200, { created: 2, skipped: 0 }))
  api.on('POST', '/shifts/7/care-tasks/plan-from-care-plans', json(200, { created: 3, skipped: 0 }))
  view()
  await waitFor(() => expect(screen.getByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveValue('22'))
  fireEvent.click(screen.getByRole('button', { name: 'Rà soát và gửi' }))
  const dialog = await screen.findByRole('dialog', { name: 'Gửi phân công cho nhân viên?' })
  // Ca thứ Năm 10/01/2030: áp dụng từ thứ Sáu tới Chủ nhật của tuần đó
  expect(
    within(dialog).getByRole('checkbox', { name: /Áp dụng cho ca 07:00 \(11\/01\/2030 – Chủ nhật 13\/01\/2030\)/ }),
  ).toBeChecked()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cả tuần' }))
  expect(
    await screen.findByText(
      'Đã gửi 2 việc cho nhân viên trong ca. Các ngày sau: 1 ca, phân thêm 1 vị trí, gửi 3 việc.',
    ),
  ).toBeInTheDocument()
  expect(JSON.parse(api.calls('POST', '/shifts/7/assignments')[0][1].body)).toEqual({
    staffId: 22,
    targetType: 'RESIDENT',
    targetId: 77,
    role: 'CAREGIVER',
    assignmentKind: 'PRIMARY',
    assignedNurse: false,
  })
})

// Kiểm thử 2026-12-11: phân công không chép được sang ngày sau (người đó không có trong ca, hoặc bị từ chối) phải được báo,
// không bỏ qua im lặng
it('guiCaTuan_baoViTriKhongChepDuoc', async () => {
  const NEXT = { id: 7, startsAt: '2030-01-11T00:00:00Z', endsAt: '2030-01-11T08:00:00Z', floorAreaId: 3 }
  const LAST = { id: 8, startsAt: '2030-01-12T00:00:00Z', endsAt: '2030-01-12T08:00:00Z', floorAreaId: 3 }
  const resident = {
    residentId: 77,
    attendance: 'IN_RESIDENCE',
    assignments: [],
    planItems: [],
    planOccurrences: [],
    otherSources: [],
  }
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        status: 'PUBLISHED',
        scopeType: 'FLOOR',
        scopeId: 3,
        shifts: [SHIFT, NEXT, LAST].map((s) => ({ ...s, status: 'PUBLISHED' })),
      },
    ]),
  )
  // Ngày 11: người phụ trách không có trong ca; ngày 12: backend từ chối phân công
  api.on(
    'GET',
    '/shifts/7/source-data',
    json(200, { shift: NEXT, members: [{ staffId: 23, role: 'CAREGIVER' }], residents: [resident] }),
  )
  api.on(
    'GET',
    '/shifts/8/source-data',
    json(200, { shift: LAST, members: [{ staffId: 22, role: 'CAREGIVER' }], residents: [resident] }),
  )
  api.on('GET', '/shifts/7/assignments', json(200, []))
  api.on('GET', '/shifts/8/assignments', json(200, []))
  api.on('POST', '/shifts/8/assignments', json(409, { detail: 'Không xác định được vị trí người cao tuổi' }))
  api.on('POST', '/shifts/5/care-tasks/plan-from-care-plans', json(200, { created: 2, skipped: 0 }))
  api.on('POST', '/shifts/7/care-tasks/plan-from-care-plans', json(200, { created: 0, skipped: 0 }))
  api.on('POST', '/shifts/8/care-tasks/plan-from-care-plans', json(200, { created: 0, skipped: 0 }))
  view()
  await waitFor(() => expect(screen.getByLabelText('Người chăm sóc cho [Họ tên kiểm thử]')).toHaveValue('22'))
  fireEvent.click(screen.getByRole('button', { name: 'Rà soát và gửi' }))
  const dialog = await screen.findByRole('dialog', { name: 'Gửi phân công cho nhân viên?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cả tuần' }))
  expect(
    await screen.findByText(
      'Đã gửi 2 việc cho nhân viên trong ca. Các ngày sau: 2 ca, phân thêm 0 vị trí, gửi 0 việc. 2 vị trí không chép được (người phụ trách không có trong ca hoặc không còn hợp lệ) ngày 11/01/2030, 12/01/2030: mở ca đó để phân tay.',
    ),
  ).toBeInTheDocument()
})

// Tuần kết thúc Chủ nhật: ca Chủ nhật không còn ngày sau trong tuần, không có ô áp dụng cả tuần
it('caChuNhat_khongCoApDungCaTuan', async () => {
  const sunday = { ...SHIFT, startsAt: '2030-01-13T00:00:00Z', endsAt: '2030-01-13T08:00:00Z' }
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on('GET', '/shift-schedules', json(200, []))
  api.on(
    'GET',
    '/shifts/5/source-data',
    json(200, {
      shift: sunday,
      members: [{ staffId: 22, role: 'CAREGIVER' }],
      residents: [
        {
          residentId: 77,
          attendance: 'IN_RESIDENCE',
          assignments: [],
          planItems: [{ id: 90, taskTypeId: 9, content: 'Mục kế hoạch kiểm thử', performerRole: 'CAREGIVER' }],
          planOccurrences: [{ itemId: 90, plannedAt: '2030-01-13T01:00:00Z' }],
          otherSources: [],
        },
      ],
    }),
  )
  view()
  fireEvent.click(await screen.findByRole('button', { name: 'Rà soát và gửi' }))
  const dialog = await screen.findByRole('dialog', { name: 'Gửi phân công cho nhân viên?' })
  expect(within(dialog).queryByRole('checkbox')).toBeNull()
  expect(within(dialog).getByRole('button', { name: 'Gửi cho 1 nhân viên' })).toBeEnabled()
})

// Chủ dự án 2026-12-08: chọn ngày trên lịch để nhảy thẳng tới ngày đó
it('chonNgayTrenLich_nhayToiNgayDo', async () => {
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on('GET', '/shift-schedules', json(200, []))
  const { container } = view()
  expect(await screen.findByRole('button', { name: /Chọn ngày, đang xem Thứ Năm, 10\/01\/2030/ })).toBeEnabled()
  fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: '2030-02-15' } })
  expect(await screen.findByRole('button', { name: /Chọn ngày, đang xem Thứ Sáu, 15\/02\/2030/ })).toBeInTheDocument()
  await waitFor(() =>
    expect(api.calls('GET', '/shift-schedules').some(([url]) => String(url).includes('2030-02'))).toBe(true),
  )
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

// Chép ca trước, gửi cả tuần từng lưu Điều dưỡng chính mà thiếu cờ phụ trách: người đó không ghi được liều thuốc trên app
const NURSE_44 = { ...CAREGIVER_22, id: 601, staffId: 44, role: 'NURSING_STAFF', assignedNurse: true }
const nurseSource = (shift) => ({
  shift,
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
      planOccurrences: [{ itemId: 91, plannedAt: shift.startsAt }],
      otherSources: [],
    },
  ],
})
const flagsByRole = (path) =>
  Object.fromEntries(
    api
      .calls('POST', path)
      .map(([, options]) => JSON.parse(options.body))
      .map((body) => [body.role, body.assignedNurse]),
  )

function nurseWeek(other) {
  api.on('GET', '/me/permissions', json(200, MANAGER))
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      {
        status: 'PUBLISHED',
        scopeType: 'FLOOR',
        scopeId: 3,
        shifts: [SHIFT, other].map((s) => ({ ...s, status: 'PUBLISHED' })),
      },
    ]),
  )
  api.on('GET', '/shifts/5/source-data', json(200, nurseSource(SHIFT)))
  api.on('GET', `/shifts/${other.id}/source-data`, json(200, nurseSource(other)))
  api.on('GET', `/shifts/${other.id}/care-tasks`, json(200, []))
}

it('chepCaTruoc_dieuDuong_ganCoDieuDuongPhuTrach', async () => {
  const previous = { ...SHIFT, id: 4, startsAt: '2030-01-09T00:00:00Z', endsAt: '2030-01-09T08:00:00Z' }
  nurseWeek(previous)
  api.on('GET', '/shifts/5/assignments', json(200, []))
  api.on('GET', '/shifts/4/assignments', json(200, [CAREGIVER_22, NURSE_44]))
  api.on('POST', '/shifts/5/assignments', json(201, { id: 602, warnings: [] }))
  view()
  const copy = await screen.findByRole('button', { name: 'Chép phân công ca trước' })
  await waitFor(() => expect(copy).toBeEnabled())
  fireEvent.click(copy)
  await waitFor(() => expect(api.calls('POST', '/shifts/5/assignments')).toHaveLength(2))
  expect(flagsByRole('/shifts/5/assignments')).toEqual({ CAREGIVER: false, NURSING_STAFF: true })
})

it('guiCaTuan_dieuDuong_ganCoDieuDuongPhuTrach', async () => {
  const next = { ...SHIFT, id: 7, startsAt: '2030-01-11T00:00:00Z', endsAt: '2030-01-11T08:00:00Z' }
  nurseWeek(next)
  api.on('GET', '/shifts/5/assignments', json(200, [CAREGIVER_22, NURSE_44]))
  api.on('GET', '/shifts/7/assignments', json(200, []))
  api.on('POST', '/shifts/7/assignments', json(201, { id: 701, warnings: [] }))
  api.on('POST', '/shifts/5/care-tasks/plan-from-care-plans', json(200, { created: 0, skipped: 0 }))
  api.on('POST', '/shifts/7/care-tasks/plan-from-care-plans', json(200, { created: 0, skipped: 0 }))
  view()
  await waitFor(() => expect(screen.getByLabelText('Điều dưỡng cho [Họ tên kiểm thử]')).toHaveValue('44'))
  fireEvent.click(screen.getByRole('button', { name: 'Rà soát và gửi' }))
  const dialog = await screen.findByRole('dialog', { name: 'Gửi phân công cho nhân viên?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cả tuần' }))
  await waitFor(() => expect(api.calls('POST', '/shifts/7/assignments')).toHaveLength(2))
  expect(flagsByRole('/shifts/7/assignments')).toEqual({ CAREGIVER: false, NURSING_STAFF: true })
})
