import { describe, expect, it } from 'vitest'
import { arrivalScheduleDiff, arrivalScheduleLabel, serviceListLabel } from './arrivalSchedule'

// Lịch đến, dịch vụ ghi bằng chữ thay cho "N dòng lịch", "N dịch vụ" (góp ý test BF-08 2026-11-30)
const row = (dayOfWeek, arrivalTime = '07:30', departureTime = '17:00') => ({ dayOfWeek, arrivalTime, departureTime })

describe('arrivalScheduleLabel', () => {
  it('lịch rỗng ghi Chưa có lịch', () => {
    expect(arrivalScheduleLabel([])).toBe('Chưa có lịch')
    expect(arrivalScheduleLabel(undefined)).toBe('Chưa có lịch')
  })

  it('một ngày ghi thứ và giờ', () => {
    expect(arrivalScheduleLabel([row(1)])).toBe('Thứ Hai 07:30 – 17:00')
  })

  it('gộp các thứ liền nhau cùng giờ, tách ngày cách quãng và khác giờ', () => {
    expect(arrivalScheduleLabel([row(3), row(1), row(2), row(5), row(6, '08:00', '11:30')])).toBe(
      'Thứ Hai – Thứ Tư 07:30 – 17:00; Thứ Sáu 07:30 – 17:00; Thứ Bảy 08:00 – 11:30',
    )
  })

  it('giờ có giây chỉ ghi giờ phút; ngày cụ thể ghi dd/MM/yyyy sau các thứ', () => {
    expect(
      arrivalScheduleLabel([{ date: '2026-12-05', arrivalTime: '08:00:00', departureTime: '12:00:00' }, row(7, '08:00', '12:00')]),
    ).toBe('Chủ nhật 08:00 – 12:00; Ngày 05/12/2026 08:00 – 12:00')
  })
})

describe('arrivalScheduleDiff', () => {
  it('đánh dấu giữ nguyên, thêm, bỏ, đổi giờ theo thứ', () => {
    const diff = arrivalScheduleDiff([row(1), row(4), row(5)], [row(1), row(5, '08:00'), row(6, '08:00', '11:30')])
    expect(diff.map((d) => [d.label, d.status, d.oldTime ?? null, d.time])).toEqual([
      ['Thứ Hai', 'same', null, '07:30 – 17:00'],
      ['Thứ Năm', 'removed', null, '07:30 – 17:00'],
      ['Thứ Sáu', 'changed', '07:30 – 17:00', '08:00 – 17:00'],
      ['Thứ Bảy', 'added', null, '08:00 – 11:30'],
    ])
  })

  it('chưa có lịch thì mọi ngày là thêm', () => {
    expect(arrivalScheduleDiff([], [row(1)]).map((d) => d.status)).toEqual(['added'])
  })
})

describe('serviceListLabel', () => {
  it('ghi tên dịch vụ thêm, bớt; chưa có tên thì ghi mã', () => {
    expect(serviceListLabel([{ serviceId: 3, action: 'ADD' }, { serviceId: 9, action: 'REMOVE' }], { 3: 'Vật lý trị liệu' })).toBe(
      'Thêm Vật lý trị liệu; bớt Dịch vụ mã 9',
    )
    expect(serviceListLabel([{ serviceId: 9, action: 'REMOVE' }], {})).toBe('Bớt Dịch vụ mã 9')
  })

  it('dịch vụ của hợp đồng liệt kê tên; rỗng ghi Chưa có dịch vụ thêm', () => {
    expect(serviceListLabel([{ serviceId: 3 }, { serviceId: 4 }], { 3: 'Đưa đón', 4: 'Giặt riêng' })).toBe('Đưa đón, Giặt riêng')
    expect(serviceListLabel([], {})).toBe('Chưa có dịch vụ thêm')
  })
})
