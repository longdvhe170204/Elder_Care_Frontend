import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { draftTodoOf } from './changeRequestRules'

describe('draftTodoOf', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-19T03:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  const base = { changeTypes: ['BED'], newValue: { preferredRoomTypeId: 3 }, requestedEffectiveDate: '2026-12-25' }

  it('thieuGiuong_conViecChonGiuong', () => {
    expect(draftTodoOf(base)).toEqual({ needsBed: true, staleDate: false, any: true })
  })

  it('daCoGiuong_khongConViec', () => {
    expect(draftTodoOf({ ...base, newValue: { newBedId: 12 } }).any).toBe(false)
  })

  it('sangBanTru_khongCanGiuong', () => {
    expect(draftTodoOf({ ...base, newValue: { residenceType: 'DAY_CARE' } }).needsBed).toBe(false)
  })

  it('khongCoLoaiBed_khongCanGiuong', () => {
    expect(draftTodoOf({ ...base, changeTypes: ['SERVICE'] }).any).toBe(false)
  })

  it('ngayMongMuonDaQua_phaiChonLaiNgay', () => {
    expect(draftTodoOf({ ...base, newValue: { newBedId: 12 }, requestedEffectiveDate: '2026-12-18' })).toEqual({
      needsBed: false,
      staleDate: true,
      any: true,
    })
  })
})
