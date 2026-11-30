import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { CarePlanLinkedSchedule } from './CarePlanLinkedSchedule'

let api
beforeEach(() => {
  api = mockRoutes()
})
afterEach(() => vi.unstubAllGlobals())

it('Q475_thuocVaBuaChiXem_theoGio', async () => {
  api.on(
    'GET',
    '/residents/77/care-plan-linked-schedule',
    json(200, {
      medications: [{ at: '2026-12-01T01:00:00Z', name: 'Amlodipin 5 mg' }],
      meals: [
        { at: '2026-12-01T00:00:00Z', name: 'Bữa sáng' },
        { at: '2026-12-01T05:00:00Z', name: 'Bữa trưa' },
      ],
    }),
  )
  render(<CarePlanLinkedSchedule residentId={77} />)
  const section = await screen.findByRole('region', { name: 'Thuốc và bữa ăn (chỉ xem)' })
  expect(within(section).getByText('Amlodipin 5 mg')).toBeInTheDocument()
  expect(within(section).getByText('08:00')).toBeInTheDocument()
  expect(within(section).getByText('Bữa trưa')).toBeInTheDocument()
  expect(within(section).queryByRole('button')).not.toBeInTheDocument()
})

it('Q475_khongCoGi_khongHien', async () => {
  api.on('GET', '/residents/77/care-plan-linked-schedule', json(200, { medications: [], meals: [] }))
  const { container } = render(<CarePlanLinkedSchedule residentId={77} />)
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(container).toBeEmptyDOMElement()
})
