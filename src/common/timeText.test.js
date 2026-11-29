import { describe, expect, it } from 'vitest'
import { maskTime } from './timeText'

// Ô giờ HH:MM dạng 24 giờ (chủ dự án yêu cầu 2026-11-29, màn Phân bổ giường): tự chèn ":" và thêm số 0 như ô ngày
describe('maskTime', () => {
  it('tuChenHaiCham_sauHaiSoGio', () => {
    expect(maskTime('1', '')).toBe('1')
    expect(maskTime('12', '1')).toBe('12:')
    expect(maskTime('1230', '123')).toBe('12:30')
  })

  it('soDauKhongTheLaGio_themSo0', () => {
    expect(maskTime('9', '')).toBe('09:')
    expect(maskTime('930', '93')).toBe('09:30')
    expect(maskTime('25', '2')).toBe('02:5')
    expect(maskTime('1:5', '1:')).toBe('01:5')
  })

  it('xoaLui_khongChenLaiHaiCham', () => {
    expect(maskTime('12', '12:')).toBe('12')
  })

  it('boKyTuKhongPhaiSo_toiDaBonSo', () => {
    expect(maskTime('0a8:4x5', '')).toBe('08:45')
    expect(maskTime('08:459', '08:45')).toBe('08:45')
  })
})
