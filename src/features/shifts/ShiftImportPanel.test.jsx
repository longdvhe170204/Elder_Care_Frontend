import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { ShiftImportPanel } from './ShiftImportPanel'
let api
const SCHEDULE = { id: 4, month: '2031-03', status: 'DRAFT' }
const FILE = new File(['xlsx'], 'lich.xlsx', {
  type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
})
const PREVIEW = {
  fileName: 'lich.xlsx',
  rowCount: 2,
  assignmentCount: 3,
  newShiftCount: 2,
  updatedShiftCount: 0,
  errors: [],
  warnings: [],
  canConfirm: true,
}
beforeEach(() => {
  api = mockRoutes()
})
afterEach(() => vi.unstubAllGlobals())
async function preview() {
  fireEvent.change(screen.getByLabelText('File Excel'), { target: { files: [FILE] } })
  fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }))
  await screen.findByText(/3 lượt xếp ca/)
}
it('loiTungO_khongChoXacNhan', async () => {
  api.on(
    'POST',
    '/shift-schedules/4/import/preview',
    json(200, {
      ...PREVIEW,
      canConfirm: false,
      errors: [{ rowNumber: 2, column: '05 T4', reason: 'Không có mẫu ca đang dùng tên "Ca X" cho phạm vi lịch' }],
    }),
  )
  render(<ShiftImportPanel schedule={SCHEDULE} />)
  await preview()
  expect(screen.getByText(/Dòng 2 · cột 05 T4: Không có mẫu ca/)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Xác nhận nhập' })).toBeDisabled()
  expect(api.calls('POST', '/shift-schedules/4/import/preview')[0][1].body.get('file')).toBe(FILE)
})
it('canhBao_canXacNhanVaLyDo_roiGuiCungFile', async () => {
  api.on(
    'POST',
    '/shift-schedules/4/import/preview',
    json(200, {
      ...PREVIEW,
      warnings: [
        {
          code: 'CONTINUOUS_WORK_HOURS',
          description: 'Chuỗi ca liên tục vượt ngưỡng cấu hình',
          date: '2031-03-11',
          staffId: 9,
        },
      ],
    }),
  )
  api.on(
    'POST',
    '/shift-schedules/4/import/confirm',
    json(201, { assignmentCount: 3, newShiftCount: 2, updatedShiftCount: 0, shiftIds: [1, 2] }),
  )
  const done = vi.fn()
  render(<ShiftImportPanel schedule={SCHEDULE} staff={[{ id: 9, fullName: '[Điều dưỡng A]' }]} onDone={done} />)
  await preview()
  expect(screen.getByText(/\[Điều dưỡng A\]: Chuỗi ca liên tục/)).toBeVisible()
  const confirm = screen.getByRole('button', { name: 'Xác nhận nhập' })
  expect(confirm).toBeDisabled()
  fireEvent.click(screen.getByLabelText('Tôi đã xem các cảnh báo'))
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Thiếu người ca chiều' } })
  fireEvent.click(confirm)
  await waitFor(() => expect(done).toHaveBeenCalled())
  const call = api.calls('POST', '/shift-schedules/4/import/confirm')[0][1]
  expect(call.body.get('file')).toBe(FILE)
  expect(call.body.get('confirmWarnings')).toBe('true')
  expect(call.body.get('reason')).toBe('Thiếu người ca chiều')
  expect(call.headers['Idempotency-Key']).toBeTruthy()
  expect(await screen.findByText(/Đã lưu 3 lượt xếp ca: 2 ca mới/)).toBeVisible()
})
it('xacNhan409_hienLaiLoi_khongBaoDaLuu', async () => {
  api.on('POST', '/shift-schedules/4/import/preview', json(200, PREVIEW))
  api.on(
    'POST',
    '/shift-schedules/4/import/confirm',
    json(409, {
      ...PREVIEW,
      canConfirm: false,
      errors: [{ rowNumber: 3, column: '01 T7', reason: 'Nhân viên đã có ca chồng giờ' }],
    }),
  )
  const done = vi.fn()
  render(<ShiftImportPanel schedule={SCHEDULE} onDone={done} />)
  await preview()
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận nhập' }))
  expect(await screen.findByText(/Dòng 3 · cột 01 T7: Nhân viên đã có ca chồng giờ/)).toBeVisible()
  expect(done).not.toHaveBeenCalled()
  expect(screen.queryByText(/Đã lưu/)).toBeNull()
})
