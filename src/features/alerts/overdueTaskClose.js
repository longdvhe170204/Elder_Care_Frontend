// Đóng cảnh báo "việc quá hạn" kèm xử lý luôn việc đó (BF-06): người xử lý chọn một lần thay vì đóng cảnh báo rồi sang
// lịch việc tìm lại. Quyền ghi nhận do backend quyết (người được giao, điều dưỡng phụ trách làm thay, Trưởng tầng);
// web chỉ hiện lựa chọn khi việc trả về lệnh tương ứng trong allowedCommands.

export const TASK_CHOICE = { keep: 'keep', done: 'done', skip: 'skip' }

// Việc chỉ cần ghi "đã làm" mới ghi nhanh được; việc đo, ăn uống... cần form kết quả riêng ở Checklist ca
export function canRecordHere(task) {
  return Boolean(task?.allowedCommands?.includes('record')) && task?.resultType === 'PERFORMED'
}

export function canSkipHere(task, reasons) {
  return Boolean(task?.allowedCommands?.includes('notPerform')) && (reasons?.length ?? 0) > 0
}

// Việc đã đóng (làm xong, hủy...) thì không có lệnh nào: không cần hỏi gì thêm
export function needsRecordElsewhere(task) {
  return Boolean(task?.allowedCommands?.includes('record')) && !canRecordHere(task)
}

export function recordBody(text) {
  const note = text.trim()
  return { note, reason: note }
}

export function notPerformBody(reasonId, text) {
  const note = text.trim()
  return { reasonTypeId: Number(reasonId), ...(note && { note }) }
}

// Lỗi thiếu lựa chọn khi bấm lưu: chọn "không làm được" mà chưa chọn loại lý do
export function choiceError(choice, reasonId) {
  return choice === TASK_CHOICE.skip && !reasonId ? 'Chọn loại lý do không thực hiện' : null
}
