import { beforeEach, describe, expect, it } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { useInitialAssessmentQueue } from './useInitialAssessmentQueue'

// Q-476: hồ sơ sức khỏe ban đầu có hiệu lực ngay khi lưu, không còn bản nháp chờ Bác sĩ xác nhận; cột Đánh giá đầu vào chỉ
// ghi đã có hay chưa có hồ sơ sức khỏe ban đầu.

let api

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/residents', json(200, { items: [{ id: 5 }, { id: 6 }], nextCursor: null }))
  api.on('GET', '/residents/5/assessments', json(200, []))
  api.on('GET', '/residents/6/assessments', json(200, []))
  api.on('GET', '/residents/5/initial-health-record', json(200, { residentId: 5 }))
  api.on('GET', '/residents/6/initial-health-record', problem(404, 'NOT_FOUND'))
})

describe('useInitialAssessmentQueue', () => {
  it('Q_476_sucKhoeBanDau_daCoHoacChuaCo', async () => {
    const { result } = renderHook(() => useInitialAssessmentQueue(true, 0))

    await waitFor(() => expect(result.current).not.toBeNull())
    expect(result.current.map((e) => e.health)).toEqual(['RECORDED', 'NONE'])
  })
})
