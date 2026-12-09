import { describe, expect, it } from 'vitest'
import { measurementWithCondition } from './measurements'

describe('measurementWithCondition', () => {
  it('Q512_theDon_hienNguongDoTruocKhiDung', () => {
    expect(measurementWithCondition('BODY_TEMPERATURE', [{ metric: 'BODY_TEMPERATURE', minValue: 38.5, maxValue: null }])).toBe(
      'Nhiệt độ từ 38,5 °C',
    )
    expect(measurementWithCondition('BLOOD_PRESSURE', [{ metric: 'BLOOD_PRESSURE', minValue: null, maxValue: 160 }])).toBe(
      'Huyết áp tâm thu đến 160 mmHg',
    )
    expect(measurementWithCondition('SPO2', [{ metric: 'SPO2', minValue: 90, maxValue: 100 }])).toBe('SpO2 90 % – 100 %')
  })

  it('Q512_khongCoDieuKien_chiHienTenChiSo', () => {
    expect(measurementWithCondition('HEART_RATE', [])).toBe('Mạch')
    expect(measurementWithCondition('HEART_RATE')).toBe('Mạch')
  })
})
