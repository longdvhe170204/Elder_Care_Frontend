import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { TaskRemeasure } from './TaskRemeasure'

afterEach(() => {
  vi.unstubAllGlobals()
})

// 005 FR-034, BR-M06-04: công việc đo đang chờ xác nhận thì đo lại ngay ở checklist
it('BR_M06_04_doLaiTuChecklist_guiTheoBanGhiCuaCongViec', async () => {
  const api = mockRoutes()
  api.on('GET', '/me/permissions', json(200, [{ function: 'VITAL_SIGN', operation: 'CREATE' }]))
  api.on(
    'GET',
    '/vital-sign-catalog',
    json(200, [{ id: 2, name: 'Nhiệt độ', unit: '°C', components: [{ code: 'VALUE', name: 'Giá trị' }] }]),
  )
  api.on(
    'GET',
    '/residents/7/vital-signs',
    json(200, [
      { id: 4, indicatorId: 2, taskId: 9, values: { VALUE: 40 }, confirmationStatus: 'REMEASURED' },
      { id: 5, indicatorId: 2, taskId: 8, values: { VALUE: 40 }, confirmationStatus: 'AWAITING_REMEASUREMENT' },
      { id: 6, indicatorId: 2, taskId: 9, values: { VALUE: 39.9 }, confirmationStatus: 'AWAITING_REMEASUREMENT' },
    ]),
  )
  api.on(
    'POST',
    '/vital-sign-records/6/remeasure',
    json(201, { id: 7, level: 'NORMAL', confirmationStatus: 'CONFIRMED' }),
  )
  const saved = vi.fn()
  render(
    <PermissionsProvider>
      <TaskRemeasure residentId={7} taskId={9} onSaved={saved} />
    </PermissionsProvider>,
  )
  expect(await screen.findByText(/Cần đo lại Nhiệt độ: lần đo 39,9 °C/)).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Giá trị (°C)'), { target: { value: '37' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu kết quả đo lại' }))
  await waitFor(() => expect(saved).toHaveBeenCalledWith('Đã lưu lần đo lại.'))
})
