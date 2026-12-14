import { describe, expect, it } from 'vitest'
import {
  TASK_CHOICE,
  canRecordHere,
  canSkipHere,
  choiceError,
  needsRecordElsewhere,
  notPerformBody,
  recordBody,
} from './overdueTaskClose'

describe('đóng cảnh báo việc quá hạn kèm xử lý việc', () => {
  const simple = { allowedCommands: ['record', 'notPerform'], resultType: 'PERFORMED' }
  const measured = { allowedCommands: ['record', 'notPerform'], resultType: 'MEASURED_VALUE' }
  const nobody = { allowedCommands: [], resultType: 'PERFORMED' }

  it('chỉ ghi nhanh được việc "đã làm" và người có quyền ghi', () => {
    expect(canRecordHere(simple)).toBe(true)
    expect(canRecordHere(measured)).toBe(false)
    expect(canRecordHere(nobody)).toBe(false)
  })

  it('việc cần nhập kết quả riêng thì dẫn sang Checklist ca', () => {
    expect(needsRecordElsewhere(measured)).toBe(true)
    expect(needsRecordElsewhere(simple)).toBe(false)
    expect(needsRecordElsewhere(nobody)).toBe(false)
  })

  it('"không làm được" cần quyền và có loại lý do để chọn', () => {
    expect(canSkipHere(simple, [{ id: 1 }])).toBe(true)
    expect(canSkipHere(simple, [])).toBe(false)
    expect(canSkipHere(nobody, [{ id: 1 }])).toBe(false)
  })

  it('bắt buộc chọn loại lý do khi chọn không làm được', () => {
    expect(choiceError(TASK_CHOICE.skip, '')).toBeTruthy()
    expect(choiceError(TASK_CHOICE.skip, '3')).toBeNull()
    expect(choiceError(TASK_CHOICE.done, '')).toBeNull()
    expect(choiceError(TASK_CHOICE.keep, '')).toBeNull()
  })

  it('nội dung gửi lên: hoàn thành muộn mang lý do, không thực hiện mang loại lý do', () => {
    expect(recordBody('  Đã tập xong  ')).toEqual({ note: 'Đã tập xong', reason: 'Đã tập xong' })
    expect(notPerformBody('3', ' Cụ từ chối ')).toEqual({ reasonTypeId: 3, note: 'Cụ từ chối' })
    expect(notPerformBody('3', '')).toEqual({ reasonTypeId: 3 })
  })
})
