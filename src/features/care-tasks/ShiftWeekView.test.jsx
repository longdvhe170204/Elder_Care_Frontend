import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { ShiftWeekView } from './ShiftWeekView'
import { eachLimited, publishedShifts, weekOf } from './shiftWeek'

// Tuần 07/12 – 13/12/2026, tầng 3: ca sáng thứ Hai (07:00 VN) đã phân, ca đêm thứ Ba (18:00 VN) chưa phân
const MORNING = { id: 10, startsAt: '2026-12-07T00:00:00Z', endsAt: '2026-12-07T11:00:00Z', status: 'PUBLISHED' }
const NIGHT = { id: 11, startsAt: '2026-12-08T11:00:00Z', endsAt: '2026-12-09T00:00:00Z', status: 'PUBLISHED' }
const source = (shift) => ({
  shift: { ...shift, floorAreaId: 3 },
  members: [{ staffId: 22, role: 'CAREGIVER' }],
  residents: [
    { residentId: 77, planItems: [] },
    { residentId: 78, attendance: 'HOSPITALIZED', planItems: [] },
  ],
})
let api
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T02:00:00Z') })
  api = mockRoutes()
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [
      { id: 1, status: 'PUBLISHED', scopeType: 'FLOOR', scopeId: 3, shifts: [MORNING, NIGHT] },
      // Tầng khác: không hiện
      { id: 2, status: 'PUBLISHED', scopeType: 'FLOOR', scopeId: 4, shifts: [{ ...MORNING, id: 12 }] },
    ]),
  )
  api.on('GET', '/shifts/10/source-data', json(200, source(MORNING)))
  api.on('GET', '/shifts/11/source-data', json(200, source(NIGHT)))
  api.on('GET', '/shifts/10/care-tasks', json(200, []))
  api.on('GET', '/shifts/11/care-tasks', json(200, []))
  api.on(
    'GET',
    '/shifts/10/assignments',
    json(200, [
      {
        id: 1,
        staffId: 22,
        targetType: 'RESIDENT',
        targetId: 77,
        role: 'CAREGIVER',
        assignmentKind: 'PRIMARY',
        status: 'SCHEDULED',
      },
    ]),
  )
  api.on('GET', '/shifts/11/assignments', json(200, []))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const names = { 77: '[Người cao tuổi A]', 78: '[Người cao tuổi B]' }
const view = (props = {}) =>
  render(
    <ShiftWeekView
      date="2026-12-09"
      floorId={3}
      manager
      types={[]}
      revision={0}
      residentName={(id) => names[id]}
      staffName={(id) => (id === 22 ? '[Nhân viên A]' : `mã ${id}`)}
      onOpenShift={() => {}}
      onChangeDate={() => {}}
      {...props}
    />,
  )

it('weekOf_tuThuHaiToiChuNhat', () => {
  expect(weekOf('2026-12-09')).toEqual([
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
  ])
  expect(weekOf('2026-12-13')[0]).toBe('2026-12-07')
})

it('lichTuan_hangLaNguoiCaoTuoi_oLaNguoiDuocPhanTheoCa', async () => {
  const onOpenShift = vi.fn()
  view({ onOpenShift })
  const table = await screen.findByRole('table', { name: 'Người phụ trách theo ngày trong tuần' })
  const row = within(table).getByRole('row', { name: /\[Người cao tuổi A\]/ })
  expect(within(row).getByText('1/2 ca có người chăm sóc')).toBeInTheDocument()
  const assigned = within(row).getByRole('button', {
    name: /T2 07\/12\/2026, ca 07:00–18:00, \[Người cao tuổi A\]: \[Nhân viên A\]/,
  })
  // Ca còn thiếu người: chỉ viền đỏ, không ghi chữ thiếu; nhãn của nút vẫn đọc rõ vị trí thiếu
  const empty = within(table).getByRole('button', {
    name: /T3 08\/12\/2026, ca 18:00–07:00 \(\+1 ngày\), \[Người cao tuổi A\]: Chưa có người chăm sóc/,
  })
  expect(empty).toHaveTextContent(/^$/)
  // Giờ ca ghi chung ở chú thích, thẻ chỉ ghi tên (chủ dự án 2026-12-09)
  const legend = screen.getByRole('list', { name: 'Chú thích ca' })
  expect(within(legend).getByText('07:00–18:00')).toBeInTheDocument()
  expect(within(legend).getByText('18:00–07:00 (+1 ngày)')).toBeInTheDocument()
  expect(within(table).queryByText('07:00–18:00')).not.toBeInTheDocument()
  expect(within(table).queryByText(/Chưa có người chăm sóc|Thiếu điều dưỡng/)).not.toBeInTheDocument()
  // Người vắng: không cần người phụ trách
  const absent = within(table).getByRole('row', { name: /\[Người cao tuổi B\]/ })
  // Hai ca của người vắng nằm ở hàng con của ca sáng và hàng con kế tiếp của ca đêm
  expect(within(absent).getAllByText('Vắng')).toHaveLength(1)
  expect(within(absent.nextElementSibling).getAllByText('Vắng')).toHaveLength(1)
  expect(within(absent).getByText('Vắng cả tuần')).toBeInTheDocument()
  // Hàng còn thiếu theo ca; ca tầng khác không tải
  expect(within(table).getByRole('button', { name: 'Ca 18:00 thiếu 1' })).toBeInTheDocument()
  expect(api.calls('GET', '/shifts/12/source-data')).toHaveLength(0)

  fireEvent.click(assigned)
  expect(onOpenShift).toHaveBeenCalledWith('2026-12-07', expect.objectContaining({ id: 10 }))
})

it('lichTuan_tuanTruocTuanSauDoiNgay7Ngay', async () => {
  const onChangeDate = vi.fn()
  view({ onChangeDate })
  await screen.findByRole('table')
  fireEvent.click(screen.getByRole('button', { name: 'Tuần sau' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tuần trước' }))
  expect(onChangeDate.mock.calls).toEqual([['2026-12-14'], ['2026-11-30']])
})

it('Q478_lichTuan_hienHaiCaCungNgay_vaDuGioQuaDem', async () => {
  const second = { ...NIGHT, startsAt: '2026-12-07T11:00:00Z', endsAt: '2026-12-08T00:00:00Z' }
  api.on(
    'GET',
    '/shift-schedules',
    json(200, [{ status: 'PUBLISHED', scopeType: 'FLOOR', scopeId: 3, shifts: [second, MORNING] }]),
  )
  api.on('GET', '/shifts/11/source-data', json(200, source(second)))
  view()
  const table = await screen.findByRole('table')
  const morning = within(table).getByRole('button', { name: /T2 07\/12\/2026, ca 07:00–18:00, \[Người cao tuổi A\]/ })
  const night = within(table).getByRole('button', {
    name: /T2 07\/12\/2026, ca 18:00–07:00 \(\+1 ngày\), \[Người cao tuổi A\]/,
  })
  // Chủ dự án 2026-12-09: mỗi giờ ca một hàng con để cùng ca của các ngày thẳng hàng
  expect(night.closest('tr')).toBe(morning.closest('tr').nextElementSibling)
})

it('Q478_lichTuan_loiDocPhanCong_khongBaoNhamChuaPhan_vaThuLaiDuoc', async () => {
  api.on('GET', '/shifts/11/assignments', json(403, { detail: 'Không được xem phân công của ca này.' }))
  view()
  const table = await screen.findByRole('table')
  expect(screen.getByText(/1 ca không tải được/)).toBeInTheDocument()
  expect(within(table).queryByRole('button', { name: /18:00.*Chưa có người chăm sóc/ })).not.toBeInTheDocument()
  expect(within(table).getAllByText('Không tải được phân công').length).toBeGreaterThan(0)
  api.on('GET', '/shifts/11/assignments', json(200, []))
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại lịch tuần' }))
  await waitFor(() => expect(screen.queryByText(/1 ca không tải được/)).not.toBeInTheDocument())
  expect(
    screen.getByRole('button', { name: /18:00.*\[Người cao tuổi A\]: Chưa có người chăm sóc/ }),
  ).toBeInTheDocument()
})

it('Q478_lichTuan_locTangTheoNguonCa_vaTraDanhSachCanLayTen', async () => {
  const onPeople = vi.fn()
  api.on('GET', '/me/shifts', json(200, [MORNING, NIGHT]))
  api.on(
    'GET',
    '/shifts/11/source-data',
    json(200, {
      ...source(NIGHT),
      shift: { ...NIGHT, floorAreaId: 4 },
      residents: [{ residentId: 99, planItems: [] }],
    }),
  )
  view({ manager: false, onPeople })
  const table = await screen.findByRole('table')
  expect(within(table).queryByRole('button', { name: /ca 18:00/ })).not.toBeInTheDocument()
  expect(onPeople).toHaveBeenCalledWith({ residents: [77, 78], staff: [22] })
})

it('FR_054_lichTuan_loiToanBoCoThuLai_khongHienBangRong', async () => {
  api.on('GET', '/shifts/10/source-data', json(403, { detail: 'Không có quyền.' }))
  api.on('GET', '/shifts/11/source-data', json(403, { detail: 'Không có quyền.' }))
  view()
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được phân công của các ca trong tuần.')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tải lại lịch tuần' })).toBeInTheDocument()
})

it('FR_033_lichTuan_quaThangTaiDuLich_vaBoCaTrung', async () => {
  api.on('GET', '/shift-schedules', (url) =>
    json(200, [
      {
        status: 'PUBLISHED',
        scopeType: 'FLOOR',
        scopeId: 3,
        shifts:
          url.searchParams.get('month') === '2026-11'
            ? [{ ...MORNING, startsAt: '2026-11-30T00:00:00Z' }]
            : [MORNING, { ...NIGHT, startsAt: '2026-12-01T11:00:00Z' }],
      },
    ]),
  )
  const shifts = await publishedShifts('2026-11-30', '2026-12-07', true)
  expect(shifts.map((s) => s.id)).toEqual([10, 11])
  expect(
    api.calls('GET', '/shift-schedules').map(([url]) => new URL(url, 'http://localhost').searchParams.get('month')),
  ).toEqual(['2026-11', '2026-12'])
})

it('eachLimited_khongQuaGioiHan_vaDungKhiRoiMan', async () => {
  let running = 0
  let most = 0
  const seen = []
  const work = async (x) => {
    most = Math.max(most, ++running)
    await Promise.resolve()
    running--
    seen.push(x)
  }
  await eachLimited([1, 2, 3, 4, 5], 2, work)
  expect(seen).toEqual([1, 2, 3, 4, 5])
  expect(most).toBe(2)

  const started = []
  await eachLimited(
    [1, 2, 3],
    1,
    async (x) => started.push(x),
    () => started.length < 1,
  )
  expect(started).toEqual([1])
})
