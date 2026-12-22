import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { CarePlanLevelTasks } from './CarePlanLevelTasks'

let api
beforeEach(() => {
  api = mockRoutes()
})
afterEach(() => vi.unstubAllGlobals())

const PATH = '/residents/77/care-plan-linked-schedule'
const task = (over) => ({
  time: '06:30',
  name: 'Hỗ trợ vệ sinh buổi sáng',
  taskTypeId: 5,
  performerRole: 'CAREGIVER',
  importance: 'NORMAL',
  effectiveFrom: '2020-01-01',
  ...over,
})

it('Q571_hienViecTheoMuc_chiXem_ghiNgayApDungKhiChuaToi', async () => {
  api.on(
    'GET',
    PATH,
    json(200, {
      medications: [],
      meals: [],
      careLevelTasks: [task(), task({ time: '20:00', name: 'Thay đồ buổi tối', effectiveFrom: '2099-01-02' })],
    }),
  )
  render(<CarePlanLevelTasks residentId={77} typeName={() => 'Vệ sinh cá nhân'} />)
  const section = await screen.findByRole('region', { name: 'Việc theo mức chăm sóc' })
  const [now, later] = within(section).getAllByRole('listitem')
  expect(now).toHaveTextContent('06:30')
  expect(now).toHaveTextContent('Hỗ trợ vệ sinh buổi sáng')
  expect(now).toHaveTextContent('Vệ sinh cá nhân')
  expect(now).not.toHaveTextContent('Áp dụng từ')
  expect(later).toHaveTextContent('Áp dụng từ 02/01/2099')
  expect(within(section).queryByRole('button')).not.toBeInTheDocument()
})

it('Q571_khongCoViecRieng_khongHien', async () => {
  api.on('GET', PATH, json(200, { medications: [], meals: [], careLevelTasks: [] }))
  const { container } = render(<CarePlanLevelTasks residentId={77} />)
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(container).toBeEmptyDOMElement()
})
