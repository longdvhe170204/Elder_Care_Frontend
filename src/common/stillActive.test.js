import { expect, it } from 'vitest'
import { stillActive } from './stillActive'

it('boMucDaNgung_giuMucHoatDongVaMucKhongGhiTrangThai', () => {
  const list = [{ id: 1, status: 'ACTIVE' }, { id: 2, status: 'INACTIVE' }, { id: 3 }]
  expect(stillActive(list).map((x) => x.id)).toEqual([1, 3])
  expect(stillActive(undefined)).toEqual([])
})
