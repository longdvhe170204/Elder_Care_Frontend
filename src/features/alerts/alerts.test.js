import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { loadAlertBoard } from './alerts'

afterEach(() => vi.unstubAllGlobals())

describe('loadAlertBoard', () => {
  it('FR_044a_khongDocDuocHoSo_layTenCuQuaCanhBao', async () => {
    const api = mockRoutes()
    api.on('GET', '/alerts', json(200, [{ id: 7, residentId: 9 }]))
    api.on('GET', '/incident-types', json(200, []))
    api.on('GET', '/residents/9', problem(404, 'Không tìm thấy'))
    api.on('GET', '/alerts/7/resident', json(200, { id: 9, fullName: 'Trần Thị Mai' }))

    expect((await loadAlertBoard()).names).toEqual({ 9: 'Trần Thị Mai' })
  })
})
