import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { ShiftTaskPlanningPage } from './ShiftTaskPlanningPage'

// Ca 01/11/2026 07:00–15:00 giờ Việt Nam (00:00–08:00 UTC), tầng 3
const SHIFT = { id: 5, startsAt: '2026-11-01T00:00:00Z', endsAt: '2026-11-01T08:00:00Z', floorAreaId: 3 }
let api
beforeEach(() => {
  // Ca chưa hết giờ (chủ dự án 2026-12-08: ca đã kết thúc thì không đổi phân công, không lập việc)
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-01T07:30:00Z') })
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'SHIFT_TASK_PLANNING', operation: 'CREATE' },
      { function: 'SHIFT_TASK_PLANNING', operation: 'VIEW' },
    ]),
  )
  api.on(
    'GET',
    '/residents',
    json(200, { items: [{ id: 77, personalInfo: { fullName: '[Họ tên kiểm thử]' } }], nextCursor: null }),
  )
  api.on('GET', '/task-types', json(200, [{ id: 9, name: 'Loại công việc kiểm thử', status: 'ACTIVE' }]))
  api.on('GET', '/floors/3', json(200, { id: 3, name: 'Tầng kiểm thử' }))
  // Dòng lập từ mục kế hoạch luôn gọi lập cả tuần; mặc định các ca khác trong tuần đã có đủ việc
  api.on('POST', '/shifts/5/care-tasks/plan-week', json(200, { created: 0, skipped: 0, shifts: 0 }))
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
          assignments: [{ staffId: 22, fullName: '[Nhân viên kiểm thử]', role: 'CAREGIVER' }],
          planItems: [
            {
              id: 90,
              taskTypeId: 9,
              content: 'Mục kế hoạch kiểm thử',
              times: ['08:00:00'],
              importance: 'NORMAL',
              performerRole: 'CAREGIVER',
              windowBeforeMinutes: 7,
              windowAfterMinutes: 11,
            },
          ],
          planOccurrences: [{ itemId: 90, plannedAt: '2026-11-01T01:00:00Z' }],
          otherSources: [{ type: 'MEAL', id: 61, at: '2026-11-01T04:30:00Z', description: 'Bữa ăn' }],
        },
      ],
    }),
  )
  api.on('GET', '/shifts/5/care-tasks', json(200, []))
  api.on('GET', '/shifts/5/assignments', json(200, []))
  api.on('GET', '/care-tasks', json(200, { items: [], total: 0 }))
  api.on('GET', '/staff/22', json(200, { id: 22, fullName: '[Nhân viên kiểm thử]' }))
  api.on(
    'GET',
    '/shifts/5',
    json(200, { id: 5, staff: [{ staffId: 22 }, { staffId: 33 }, { staffId: 44, absent: true }] }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const view = (props = { shiftId: 5 }) =>
  render(
    <PermissionsProvider>
      <ShiftTaskPlanningPage {...props} />
    </PermissionsProvider>,
  )

async function openBatch() {
  const button = await screen.findByRole('button', { name: 'Việc phát sinh' })
  await waitFor(() => expect(button).toBeEnabled())
  fireEvent.click(button)
  return screen.findByRole('dialog', { name: 'Lập công việc cho ca' })
}

async function enterRow(dialog, source = 'CARE_PLAN_ITEM:90', time = '08:00') {
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm dòng' }))
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  fireEvent.change(within(row).getByLabelText('Người cao tuổi'), { target: { value: '77' } })
  fireEvent.change(within(row).getByLabelText('Loại công việc'), { target: { value: '9' } })
  fireEvent.change(within(row).getByLabelText('Giờ dự kiến'), { target: { value: time } })
  if (source) {
    fireEvent.change(within(row).getByLabelText('Cách lập công việc'), { target: { value: 'source' } })
    fireEvent.change(within(row).getByLabelText('Chọn kế hoạch hoặc sự kiện cần theo dõi'), { target: { value: source } })
  }
  fireEvent.change(within(row).getByLabelText('Phân công'), { target: { value: '22' } })
  return row
}

it('FR_017_moModalKhongTuDienDongCongViec', async () => {
  view()
  const dialog = await openBatch()
  expect(within(dialog).getByText('Chưa có dòng đang nhập')).toBeInTheDocument()
  expect(within(dialog).queryByRole('button', { name: /chép|gợi ý/i })).not.toBeInTheDocument()
  expect(within(dialog).getByRole('button', { name: 'Lưu' })).toBeDisabled()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm dòng' }))
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  expect(within(row).getByLabelText('Nội dung (không bắt buộc)')).toHaveValue('')
  expect(within(row).getByRole('option', { name: '[Họ tên kiểm thử] · còn 2 việc chưa lập' })).toHaveValue('77')
  expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(0)
})

it('FR_017_chiBoDongDaNhapSauKhiXacNhanDong', async () => {
  view()
  const dialog = await openBatch()
  await enterRow(dialog)
  const close = () => fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }))

  close()
  let confirm = await screen.findByRole('alertdialog', { name: 'Bỏ công việc chưa lưu?' })
  fireEvent.click(within(confirm).getByRole('button', { name: 'Tiếp tục nhập' }))
  await waitFor(() => expect(confirm).not.toBeInTheDocument())
  expect(within(dialog).getByLabelText('Giờ dự kiến')).toHaveValue('08:00')

  close()
  confirm = await screen.findByRole('alertdialog', { name: 'Bỏ công việc chưa lưu?' })
  fireEvent.click(within(confirm).getByRole('button', { name: 'Bỏ công việc' }))
  await waitFor(() => expect(dialog).not.toBeInTheDocument())
  expect(within(await openBatch()).getByText('Chưa có dòng đang nhập')).toBeInTheDocument()
  expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(0)
})

it('BR_M04_01_guiMangTuNhapKemIdempotencyKeyVaMuiGioVietNam', async () => {
  api.on('POST', '/shifts/5/care-tasks/plan', json(201, []))
  view()
  const dialog = await openBatch()
  await enterRow(dialog)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(1))
  const [, options] = api.calls('POST', '/shifts/5/care-tasks/plan')[0]
  expect(JSON.parse(options.body)).toMatchObject([
    {
      residentId: 77,
      taskTypeId: 9,
      basis: { type: 'CARE_PLAN_ITEM', id: 90 },
      plannedAt: '2026-11-01T08:00:00+07:00',
      importance: 'NORMAL',
      performerId: 22,
      shared: false,
    },
  ])
  expect(options.headers['Idempotency-Key']).toBeTruthy()
  expect(JSON.parse(options.body)[0]).not.toHaveProperty('windowBeforeMinutes')
  expect(JSON.parse(options.body)[0]).not.toHaveProperty('windowAfterMinutes')
  expect(
    await screen.findByText('Đã lập 1 công việc của ca.'),
  ).toBeInTheDocument()
})

it('FR_017_caQuaDemChonDungNgayVaLoaiTruGioKetThuc', async () => {
  api.on('GET', '/shifts/5/source-data', json(200, {
    shift: { ...SHIFT, startsAt: '2026-11-01T11:00:00Z', endsAt: '2026-11-02T00:00:00Z' },
    residents: [{ residentId: 77, assignments: [{ staffId: 22, role: 'CAREGIVER' }], planItems: [], otherSources: [] }],
  }))
  api.on('POST', '/shifts/5/care-tasks/plan', json(201, []))
  view()
  const dialog = await openBatch()
  const row = await enterRow(dialog, null, '07:00')
  const hour = within(row).getByLabelText('Giờ dự kiến')
  fireEvent.change(within(row).getByLabelText('Mức quan trọng'), { target: { value: 'NORMAL' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  expect(hour).toHaveAttribute('aria-invalid', 'true')
  expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(0)
  fireEvent.change(hour, { target: { value: '01:07' } })
  expect(within(row).getByText(/02\/11\/2026/)).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(1))
  const [request] = api.calls('POST', '/shifts/5/care-tasks/plan')
  expect(JSON.parse(request[1].body)[0].plannedAt).toBe('2026-11-02T01:07:00+07:00')
})

it('FR_017_tuyChonNangCaoXemKhungVaGuiGiaTriDaChinh', async () => {
  api.on('GET', '/task-types', json(200, [{
    id: 9, name: 'Loại công việc kiểm thử', status: 'ACTIVE', resultType: 'PERFORMED',
    windowBeforeMinutes: 10, windowAfterMinutes: 20,
  }]))
  api.on('POST', '/shifts/5/care-tasks/plan', json(201, []))
  view()
  const dialog = await openBatch()
  const row = await enterRow(dialog, null)
  const fields = within(row)
  fireEvent.change(fields.getByLabelText('Mức quan trọng'), { target: { value: 'NORMAL' } })
  expect(fields.queryByLabelText('Phút trước giờ dự kiến')).not.toBeInTheDocument()
  fireEvent.click(fields.getByText('Tùy chọn thời gian nâng cao'))
  expect(fields.getByText('Khung thực hiện: 01/11/2026 07:50 – 01/11/2026 08:20')).toBeInTheDocument()
  fireEvent.change(fields.getByLabelText('Phút trước giờ dự kiến'), { target: { value: '5' } })
  expect(fields.getByText('Khung thực hiện: 01/11/2026 07:55 – 01/11/2026 08:20')).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(1))
  const [request] = api.calls('POST', '/shifts/5/care-tasks/plan')
  const [draft] = JSON.parse(request[1].body)
  expect(draft.windowBeforeMinutes).toBe(5)
  expect(draft).not.toHaveProperty('windowAfterMinutes')
})

it('FR_017_doiChieuNguon_chiDeXem', async () => {
  view()
  const batch = await openBatch()
  await enterRow(batch)
  fireEvent.click(within(batch).getByRole('button', { name: 'Đối chiếu nguồn' }))
  const dialog = await screen.findByRole('dialog', { name: 'Chi tiết công việc của ca' })
  expect(within(dialog).getByText('Chỉ xem')).toBeInTheDocument()
  expect(within(dialog).getByText('Mục kế hoạch kiểm thử · 08:00')).toBeInTheDocument()
  expect(within(dialog).getByText('Người này chưa có công việc đã lập trong ca.')).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }))
  const resumed = await screen.findByRole('dialog', { name: 'Lập công việc cho ca' })
  expect(within(resumed).getByLabelText('Giờ dự kiến')).toHaveValue('08:00')
})

it('lapCaTuan_luuCaRoiLapMucKeHoachChoCacCaKhacTrongTuan', async () => {
  const created = {
    id: 200,
    residentId: 77,
    status: 'NOT_YET_DUE',
    basis: { type: 'CARE_PLAN_ITEM', id: 90 },
    plannedAt: '2026-11-01T01:00:00Z',
  }
  api.on('GET', '/shifts/5/care-tasks', json(200, []))
  api.on('POST', '/shifts/5/care-tasks/plan', json(201, [created]))
  api.on('POST', '/shifts/5/care-tasks/plan-week', json(200, { created: 4, skipped: 1, shifts: 6 }))
  view()
  const dialog = await openBatch()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm dòng' }))
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  fireEvent.change(within(row).getByLabelText('Người cao tuổi'), { target: { value: '77' } })
  fireEvent.click(within(row).getByRole('button', { name: 'Chọn mốc 08:00 cho Mục kế hoạch kiểm thử' }))
  fireEvent.change(within(row).getByLabelText('Phân công'), { target: { value: '22' } })
  expect(within(row).queryByRole('checkbox', { name: /Lập cả tuần/ })).not.toBeInTheDocument()
  expect(within(row).getByText(/Lưu sẽ lập mốc giờ này cho cả tuần/)).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))

  expect(await screen.findByText(/Lập thêm 4 công việc ở các ca khác trong tuần./)).toBeInTheDocument()
  const calls = api.calls('POST', '/shifts/5/care-tasks/plan-week')
  expect(calls).toHaveLength(1)
  expect(JSON.parse(calls[0][1].body)).toEqual({
    residentId: 77,
    planItemId: 90,
    plannedAt: '2026-11-01T01:00:00Z',
    performerId: 22,
  })
  // Lô của ca gửi trước, lập cả tuần sau
  expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(1)
})

it('FR_017_viecCanLapTrongCa_daLapDangNhapChuaLap', async () => {
  api.on(
    'GET',
    '/shifts/5/care-tasks',
    json(200, [
      {
        id: 1,
        residentId: 77,
        status: 'NOT_YET_DUE',
        basis: { type: 'MEAL', id: 61 },
        plannedAt: '2026-11-01T04:30:00Z',
      },
    ]),
  )
  view()
  const dialog = await openBatch()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm dòng' }))
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  await waitFor(() =>
    expect(within(row).getByRole('option', { name: '[Họ tên kiểm thử] · còn 1 việc chưa lập' })).toBeInTheDocument(),
  )
  fireEvent.change(within(row).getByLabelText('Người cao tuổi'), { target: { value: '77' } })
  const needs = within(row).getByRole('region', { name: 'Việc cần lập cho [Họ tên kiểm thử] trong ca 07:00–15:00' })
  const lines = within(needs).getAllByRole('row').slice(1)
  expect(lines.map((l) => l.textContent)).toEqual([
    expect.stringContaining('Loại công việc kiểm thửMục kế hoạch kiểm thử08:00ThườngNhân viên chăm sócChưa lập'),
    'Bữa ănBữa ăn11:30——Đã lập',
  ])
  fireEvent.change(within(row).getByLabelText('Loại công việc'), { target: { value: '9' } })
  fireEvent.change(within(row).getByLabelText('Giờ dự kiến'), { target: { value: '08:00' } })
  fireEvent.change(within(row).getByLabelText('Cách lập công việc'), { target: { value: 'source' } })
  fireEvent.change(within(row).getByLabelText('Chọn kế hoạch hoặc sự kiện cần theo dõi'), { target: { value: 'CARE_PLAN_ITEM:90' } })
  expect(within(needs).getByText('Đang nhập')).toBeInTheDocument()
  expect(within(needs).getByText('Đã lập đủ theo nguồn')).toBeInTheDocument()
})

it('BF_01_chuaCoKeHoachHieuLuc_baoTrongDong', async () => {
  api.on(
    'GET',
    '/shifts/5/source-data',
    json(200, {
      shift: SHIFT,
      members: [
        { staffId: 22, role: 'CAREGIVER' },
        { staffId: 33, role: 'CAREGIVER' },
      ],
      residents: [{ residentId: 77, assignments: [], planItems: [], otherSources: [] }],
    }),
  )
  view()
  const dialog = await openBatch()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm dòng' }))
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  expect(within(row).getByRole('option', { name: '[Họ tên kiểm thử] · chưa có kế hoạch' })).toBeInTheDocument()
  fireEvent.change(within(row).getByLabelText('Người cao tuổi'), { target: { value: '77' } })
  expect(within(row).getByRole('note')).toHaveTextContent('Chưa có kế hoạch chăm sóc hiệu lực.')
})

it('FR_023_chonNguonThucTeVaXoaLuaChonKhiDoiGio', async () => {
  view()
  const dialog = await openBatch()
  const row = await enterRow(dialog)
  const fields = within(row)
  // Ô giờ dùng chung TimeField (2026-11-29): không còn min, max của ô trình duyệt; vẫn gợi ý các giờ trong ca, giờ ngoài ca
  // do form báo lỗi ("Nhập giờ từ … đến trước …")
  expect(fields.getByLabelText('Giờ dự kiến')).toHaveAttribute('list')
  fireEvent.click(fields.getByText('Tùy chọn thời gian nâng cao'))
  expect(fields.getByText('Khung thực hiện: 01/11/2026 07:53 – 01/11/2026 08:11')).toBeInTheDocument()
  expect(fields.queryByLabelText('Phút trước giờ dự kiến')).not.toBeInTheDocument()
  expect(within(row).queryByRole('combobox', { name: 'Căn cứ' })).not.toBeInTheDocument()
  const source = within(row).getByLabelText('Chọn kế hoạch hoặc sự kiện cần theo dõi')
  expect(source).toHaveValue('CARE_PLAN_ITEM:90')
  fireEvent.change(within(row).getByLabelText('Giờ dự kiến'), { target: { value: '11:30' } })
  expect(source).toHaveValue('')
  expect(within(source).queryByRole('option', { name: /Mục kế hoạch kiểm thử/ })).not.toBeInTheDocument()
  expect(within(source).getByRole('option', { name: /Bữa ăn/ })).toHaveValue('MEAL:61')
  expect(await within(row).findByRole('option', { name: '[Nhân viên kiểm thử] · Nhân viên chăm sóc' })).toHaveValue('22')
})

it('Q452_chonDungMucCungGio_locNguoiTheoVaiTroVaChiLuuKhiBamNut', async () => {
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
          assignments: [
            { staffId: 22, fullName: '[Nhân viên kiểm thử]', role: 'CAREGIVER' },
            { staffId: 33, fullName: '[Điều dưỡng kiểm thử]', role: 'NURSING_STAFF' },
            { staffId: 45, fullName: '[Bác sĩ kiểm thử]', role: 'DOCTOR' },
          ],
          planItems: [
            { id: 90, taskTypeId: 9, content: 'Mục chăm sóc', importance: 'NORMAL', performerRole: 'CAREGIVER' },
            {
              id: 91,
              taskTypeId: 9,
              content: 'Mục điều dưỡng',
              importance: 'IMPORTANT',
              performerRole: 'NURSING_STAFF',
            },
            {
              id: 92,
              taskTypeId: 9,
              content: 'Mục ngoài ngày hiệu lực',
              times: ['09:00:00'],
              performerRole: 'CAREGIVER',
            },
          ],
          planOccurrences: [
            { itemId: 90, plannedAt: '2026-11-01T01:00:00Z' },
            { itemId: 91, plannedAt: '2026-11-01T01:00:00Z' },
          ],
          otherSources: [],
        },
      ],
    }),
  )
  api.on('POST', '/shifts/5/care-tasks/plan', json(201, []))
  view()
  const dialog = await openBatch()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm dòng' }))
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  fireEvent.change(within(row).getByLabelText('Người cao tuổi'), { target: { value: '77' } })

  expect(within(row).getByLabelText('Loại công việc')).toHaveValue('')
  expect(within(row).getByLabelText('Giờ dự kiến')).toHaveValue('')
  expect(within(row).queryByText('Mục ngoài ngày hiệu lực')).not.toBeInTheDocument()
  fireEvent.click(within(row).getByRole('button', { name: 'Chọn mốc 08:00 cho Mục chăm sóc' }))
  const performers = within(row).getByLabelText('Phân công')
  const choices = () => Array.from(performers.options, (option) => option.value)
  expect(choices()).toContain('22')
  expect(choices()).toContain('33')
  expect(choices()).not.toContain('45')
  fireEvent.change(performers, { target: { value: '22' } })

  // Dòng đã có mốc: chọn thêm mốc thì thêm Dòng 02 cùng người, Dòng 01 giữ nguyên
  fireEvent.click(within(row).getByRole('button', { name: 'Chọn mốc 08:00 cho Mục điều dưỡng' }))
  const second = within(dialog).getByRole('group', { name: 'Dòng 02' })
  expect(within(dialog).getByRole('button', { name: /Dòng 01/ })).toHaveTextContent('08:00')
  expect(within(second).getByLabelText('Người cao tuổi')).toHaveValue('77')
  expect(within(second).getByLabelText('Loại công việc')).toHaveValue('9')
  expect(within(second).getByLabelText('Giờ dự kiến')).toHaveValue('08:00')
  expect(within(second).getByLabelText('Nội dung theo kế hoạch')).toHaveValue('Mục điều dưỡng')
  expect(within(second).getByLabelText('Nội dung theo kế hoạch')).toHaveAttribute('readonly')
  const nurses = within(second).getByLabelText('Phân công')
  const nurseChoices = Array.from(nurses.options, (option) => option.value)
  expect(nurses).toHaveValue('')
  expect(nurseChoices).toContain('33')
  expect(nurseChoices).not.toContain('22')
  expect(nurseChoices).not.toContain('45')
  expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(0)
  fireEvent.change(nurses, { target: { value: '33' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))

  await waitFor(() => expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(1))
  const body = JSON.parse(api.calls('POST', '/shifts/5/care-tasks/plan')[0][1].body)
  expect(body).toEqual([
    {
      residentId: 77,
      taskTypeId: 9,
      basis: { type: 'CARE_PLAN_ITEM', id: 90 },
      plannedAt: '2026-11-01T01:00:00Z',
      importance: 'NORMAL',
      performerId: 22,
      shared: false,
    },
    {
      residentId: 77,
      taskTypeId: 9,
      basis: { type: 'CARE_PLAN_ITEM', id: 91 },
      plannedAt: '2026-11-01T01:00:00Z',
      importance: 'IMPORTANT',
      performerId: 33,
      shared: false,
    },
  ])
})

it('FR_017_thieuTruong_baoTruocKhiGui_mucTheoMucKeHoachKhongCoOChon', async () => {
  view()
  const dialog = await openBatch()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm dòng' }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Chưa lưu lô công việc')
  expect(within(row).getByText('Chọn loại công việc.')).toBeInTheDocument()
  expect(within(row).getByText('Nhập giờ dự kiến.')).toBeInTheDocument()
  fireEvent.change(within(row).getByLabelText('Người cao tuổi'), { target: { value: '77' } })
  fireEvent.change(within(row).getByLabelText('Loại công việc'), { target: { value: '9' } })
  fireEvent.change(within(row).getByLabelText('Giờ dự kiến'), { target: { value: '08:00' } })
  fireEvent.change(within(row).getByLabelText('Cách lập công việc'), { target: { value: 'source' } })
  fireEvent.change(within(row).getByLabelText('Chọn kế hoạch hoặc sự kiện cần theo dõi'), { target: { value: 'CARE_PLAN_ITEM:90' } })
  expect(within(row).queryByRole('combobox', { name: 'Mức quan trọng' })).not.toBeInTheDocument()
  expect(within(row).getByText('theo mục kế hoạch')).toBeInTheDocument()
  expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(0)
})

it('FR_023_phatSinhKhongGuiIdCanCu_viecChungKhongGanNguoi', async () => {
  api.on('POST', '/shifts/5/care-tasks/plan', json(201, []))
  view()
  const dialog = await openBatch()
  const row = await enterRow(dialog, null)
  expect(within(row).getByLabelText('Cách lập công việc')).toHaveValue('adHoc')
  expect(within(row).queryByLabelText('Chọn kế hoạch hoặc sự kiện cần theo dõi')).not.toBeInTheDocument()
  fireEvent.change(within(row).getByLabelText('Phân công'), { target: { value: 'SHARED' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  expect(await within(row).findByText('Chọn mức quan trọng của việc này.')).toBeInTheDocument()
  expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(0)
  fireEvent.change(within(row).getByLabelText('Mức quan trọng'), { target: { value: 'MANDATORY' } })
  fireEvent.change(within(row).getByLabelText('Nội dung (không bắt buộc)'), { target: { value: 'Nội dung tự nhập' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(1))
  const body = JSON.parse(api.calls('POST', '/shifts/5/care-tasks/plan')[0][1].body)[0]
  expect(body.basis).toEqual({ type: 'AD_HOC' })
  expect(body.importance).toBe('MANDATORY')
  expect(body.content).toBe('Nội dung tự nhập')
  expect(body.performerId).toBeUndefined()
  expect(body.shared).toBe(true)
})

it('FR_023_chonSuCoTuTruocCaVaHienLoiKhiNguonHetHieuLuc', async () => {
  api.on('GET', '/shifts/5/source-data', json(200, {
    shift: SHIFT,
    residents: [
      {
        residentId: 77,
        assignments: [{ staffId: 22, role: 'CAREGIVER' }],
        planItems: [],
        otherSources: [
          { type: 'POST_FALL_MONITORING', id: 61, at: '2026-10-31T04:30:00Z', description: 'Sự cố kiểm thử' },
          { type: 'CONTACT_MONITORING', id: 63, at: '2026-10-31T04:30:00Z', description: 'Tiếp xúc kiểm thử' },
          { type: 'INCIDENT_FOLLOW_UP', id: 64, at: '2026-10-31T04:30:00Z', description: 'Việc tiếp theo kiểm thử' },
        ],
      },
      {
        residentId: 78,
        assignments: [],
        planItems: [],
        otherSources: [{ type: 'POST_FALL_MONITORING', id: 62, at: '2026-10-31T04:30:00Z', description: 'Sự cố của người khác' }],
      },
    ],
  }))
  api.on('GET', '/residents/78', json(200, { id: 78, personalInfo: { fullName: '[Người kiểm thử thứ hai]' } }))
  api.on('POST', '/shifts/5/care-tasks/plan', problem(409, 'UNMET_CONDITIONS', {
    rowErrors: [{ row: 1, codes: ['INVALID_BASIS'] }],
  }))
  view()
  const dialog = await openBatch()
  const row = await enterRow(dialog, 'POST_FALL_MONITORING:61')
  const source = within(row).getByLabelText('Chọn kế hoạch hoặc sự kiện cần theo dõi')
  expect(within(source).getByRole('option', { name: /Tiếp xúc kiểm thử/ })).toHaveValue('CONTACT_MONITORING:63')
  expect(within(source).getByRole('option', { name: /Việc tiếp theo kiểm thử/ })).toHaveValue('INCIDENT_FOLLOW_UP:64')
  expect(within(source).queryByRole('option', { name: /Sự cố của người khác/ })).not.toBeInTheDocument()
  fireEvent.change(within(row).getByLabelText('Mức quan trọng'), { target: { value: 'NORMAL' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  expect(await within(row).findByText(/Kế hoạch hoặc sự kiện có thể đã hết hiệu lực/)).toBeInTheDocument()
  expect(source).toHaveValue('POST_FALL_MONITORING:61')
  const [request] = api.calls('POST', '/shifts/5/care-tasks/plan')
  expect(JSON.parse(request[1].body)[0].basis).toEqual({ type: 'POST_FALL_MONITORING', id: 61 })
})

it('BR_M04_01_loiTheoDong_giuNoiDung_baoTaiTruong', async () => {
  api.on(
    'POST',
    '/shifts/5/care-tasks/plan',
    problem(409, 'UNMET_CONDITIONS', { rowErrors: [{ row: 1, codes: ['OUTSIDE_SHIFT'] }] }),
  )
  view()
  const dialog = await openBatch()
  await enterRow(dialog)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  const alert = await within(dialog).findByRole('alert')
  expect(alert).toHaveTextContent('Chưa lưu lô công việc')
  expect(within(alert).getByRole('link', { name: /Đến dòng 01/ })).toBeInTheDocument()
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  expect(within(row).getByText('Có 1 lỗi')).toBeInTheDocument()
  expect(within(row).getByText('Giờ dự kiến phải từ 07:00 đến 15:00.')).toBeInTheDocument()
  expect(within(row).getByLabelText('Giờ dự kiến')).toHaveAttribute('aria-invalid', 'true')
  expect(within(row).getByLabelText('Nội dung theo kế hoạch')).toHaveValue('Mục kế hoạch kiểm thử')
  expect(screen.queryByText(/Đã lập .* công việc của ca/)).not.toBeInTheDocument()
})

it('BR_M04_24_viecCapCa_chonDuocThanhVienCaKhongVang', async () => {
  api.on('GET', '/task-types', json(200, [
    { id: 9, name: 'Việc cá nhân', status: 'ACTIVE' },
    { id: 10, name: 'Kiểm tra đầu ca', status: 'ACTIVE', group: 'SHIFT_START_CHECK', defaultRole: 'NURSING_STAFF', defaultImportance: 'NORMAL' },
  ]))
  view()
  const dialog = await openBatch()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm dòng' }))
  const row = within(dialog).getByRole('group', { name: 'Dòng 01' })
  expect(within(row).queryByRole('option', { name: /Cả tầng/ })).not.toBeInTheDocument()
  fireEvent.change(within(row).getByLabelText('Người cao tuổi'), { target: { value: '77' } })
  fireEvent.change(within(row).getByLabelText('Loại công việc'), { target: { value: '10' } })
  expect(within(row).queryByLabelText('Người cao tuổi')).not.toBeInTheDocument()
  const values = [...within(row).getByLabelText('Phân công').options].map((o) => o.value)
  expect(values).toContain('33')
  expect(values).not.toContain('44')
  expect(values).not.toContain('SHARED')
  fireEvent.change(within(row).getByLabelText('Loại công việc'), { target: { value: '9' } })
  expect(within(row).getByLabelText('Người cao tuổi')).toHaveValue('')
})

it('Q475_khongChonNguoi_tuGiaoTheoPhanCong', async () => {
  api.on('POST', '/shifts/5/care-tasks/plan', json(201, []))
  view()
  const dialog = await openBatch()
  const row = await enterRow(dialog, null)
  expect(within(within(row).getByLabelText('Phân công')).getByRole('option', { name: 'Tự giao theo phân công' })).toBeInTheDocument()
  fireEvent.change(within(row).getByLabelText('Phân công'), { target: { value: 'AUTO' } })
  fireEvent.change(within(row).getByLabelText('Mức quan trọng'), { target: { value: 'NORMAL' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(api.calls('POST', '/shifts/5/care-tasks/plan')).toHaveLength(1))
  const body = JSON.parse(api.calls('POST', '/shifts/5/care-tasks/plan')[0][1].body)[0]
  expect(body.performerId).toBeUndefined()
  expect(body.shared).toBe(false)
})
