import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { WeekPlanningPanel } from './WeekPlanningPanel'
import { mondayOf } from './shiftPlanning'

let api
beforeEach(() => {
  api = mockRoutes()
})
afterEach(() => vi.unstubAllGlobals())

it('Q475_mondayOf', () => {
  expect(mondayOf('2026-12-03')).toBe('2026-11-30')
  expect(mondayOf('2026-12-06')).toBe('2026-11-30')
  expect(mondayOf('2026-11-30')).toBe('2026-11-30')
})

it('Q475_chepTuKeHoachRoiCongBoTuan', async () => {
  api.on('GET', '/care-tasks/week-drafts', json(200, []))
  api.on('POST', '/care-tasks/week-drafts', json(200, { created: 12, skipped: 1, shifts: 21 }))
  api.on('POST', '/care-tasks/week-drafts/publish', json(200, { published: 12 }))
  render(<WeekPlanningPanel floorAreaId={3} floorName="Tầng 2" />)
  expect(await screen.findByText(/0 việc Nháp chưa công bố/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Công bố công việc tuần' })).toBeDisabled()

  fireEvent.change(screen.getByLabelText('Tuần bắt đầu thứ Hai'), { target: { value: '2026-12-10' } })
  api.on('GET', '/care-tasks/week-drafts', json(200, Array.from({ length: 12 }, (_, id) => ({ id }))))
  fireEvent.click(screen.getByRole('button', { name: 'Chép từ kế hoạch' }))
  await waitFor(() => expect(api.calls('POST', '/care-tasks/week-drafts')).toHaveLength(1))
  expect(JSON.parse(api.calls('POST', '/care-tasks/week-drafts')[0][1].body)).toEqual({
    floorAreaId: 3,
    weekStart: '2026-12-07',
  })
  expect(await screen.findByText('Đã chép 12 việc Nháp, bỏ qua 1 mốc đã có hoặc không hợp lệ.')).toBeInTheDocument()
  expect(await screen.findByText(/12 việc Nháp chưa công bố/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Công bố công việc tuần' }))
  expect(await screen.findByText('Đã công bố 12 công việc.')).toBeInTheDocument()
})
