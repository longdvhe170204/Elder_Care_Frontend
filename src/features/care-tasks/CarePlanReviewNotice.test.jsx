import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { CarePlanReviewNotice } from './CarePlanReviewNotice'

// Q-476 (chủ dự án chốt 2026-11-30): Bác sĩ xem xét và quyết định kế hoạch; Điều dưỡng chỉ nhận thông báo để biết

let api

beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/residents/9/care-plan-reviews',
    json(200, [{ source: 'M01.ASSESSMENT', sourceId: 5, reference: '5', raisedAt: '2026-11-30T01:00:00Z' }]),
  )
})

afterEach(() => vi.unstubAllGlobals())

describe('CarePlanReviewNotice', () => {
  it('Q476_dieuDuong_chiThayThongBao_khongCoNutKhongCanThayDoi', async () => {
    render(<CarePlanReviewNotice residentId={9} reload={0} canDismiss={false} />)
    expect(await screen.findByText(/Bác sĩ sẽ xem xét và quyết định kế hoạch/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Không cần thay đổi' })).toBeNull()
  })

  it('Q476_bacSi_coNutKhongCanThayDoi', async () => {
    render(<CarePlanReviewNotice residentId={9} reload={0} canDismiss />)
    expect(await screen.findByRole('button', { name: 'Không cần thay đổi' })).toBeInTheDocument()
    expect(screen.queryByText(/Bác sĩ sẽ xem xét và quyết định kế hoạch/)).toBeNull()
  })
})
