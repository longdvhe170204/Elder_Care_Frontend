// BF-09 (2026-12-03): một nguồn duy nhất cho "việc tiếp theo" của bảng chi phí, dùng ở danh sách, chi tiết bảng và bộ lọc
// "Việc của tôi". Chỉ đọc trạng thái, không chọn khoản thay người dùng (Q-306, Q-307).
// Luồng (Q-555, 2026-12-18): Hành chính gửi Quản lý viện chốt (gửi là kiểm tra mọi khoản nháp) → Quản lý viện duyệt và
// chốt cả bảng một lệnh hoặc trả lại bảng → Kế toán xuất file, phát hành phiếu.

export const ROLE = {
  OFFICE_STAFF: 'OFFICE_STAFF',
  NURSING_HOME_MANAGER: 'NURSING_HOME_MANAGER',
  ACCOUNTANT: 'ACCOUNTANT',
}
export const ACTOR_LABEL = {
  OFFICE_STAFF: 'Hành chính',
  NURSING_HOME_MANAGER: 'Quản lý viện',
  ACCOUNTANT: 'Kế toán',
}

// Đếm khoản từ chi tiết bảng theo cùng dạng progress của danh sách
export function progressOf(items = []) {
  const live = items.filter((item) => item.status !== 'CANCELLED')
  return {
    draftItems: live.filter((item) => item.status === 'DRAFT').length,
    checkedItems: live.filter((item) => item.status === 'CHECKED').length,
    approvedItems: live.filter((item) => item.status === 'APPROVED').length,
    unpricedItems: live.filter((item) => item.flags?.includes('MISSING_UNIT_PRICE')).length,
    totalItems: live.length,
  }
}

/**
 * Việc tiếp theo của một bảng.
 * @param row bảng (status, progress)
 * @param after { noticePending: boolean | undefined } phiếu báo phí còn chờ phát hành (undefined: không biết)
 * @returns { actor, text, done }
 */
export function nextStep(row, { noticePending } = {}) {
  const p = row.progress ?? {}
  const unpriced = p.unpricedItems ?? 0
  if (row.status === 'OPEN')
    return {
      actor: ROLE.OFFICE_STAFF,
      text: unpriced ? `Bổ sung đơn giá cho ${unpriced} khoản rồi gửi Quản lý viện chốt` : 'Gửi Quản lý viện chốt',
    }
  if (row.status === 'AWAITING_FINALIZATION') return { actor: ROLE.NURSING_HOME_MANAGER, text: 'Duyệt và chốt bảng' }
  const exported = p.exported === true
  const todo = []
  if (!exported) todo.push('xuất file kế toán')
  if (noticePending === true) todo.push('phát hành phiếu báo phí')
  if (todo.length === 0) return { actor: null, text: 'Đã xong', done: true }
  const text = todo.join(', ')
  return { actor: ROLE.ACCOUNTANT, text: text.charAt(0).toUpperCase() + text.slice(1) }
}

// Ba bước của bảng để hiện thanh tiến độ ở chi tiết (Q-555: không còn bước kiểm tra khoản)
export function stepsOf(statement, progress, { exported, noticePending } = {}) {
  const status = statement.status
  const sent = status !== 'OPEN'
  const finalized = status === 'FINALIZED'
  const afterDone = finalized && exported === true && noticePending !== true
  return [
    {
      key: 'submit',
      actor: ROLE.OFFICE_STAFF,
      label: 'Gửi chốt',
      detail: sent ? 'Đã gửi Quản lý viện' : `${progress.totalItems} khoản, gửi Quản lý viện chốt`,
      state: sent ? 'done' : 'current',
    },
    {
      key: 'finalize',
      actor: ROLE.NURSING_HOME_MANAGER,
      label: 'Duyệt và chốt',
      detail: finalized ? 'Đã chốt, đã trừ số dư' : 'Duyệt cả bảng một lệnh',
      state: finalized ? 'done' : sent ? 'current' : 'todo',
    },
    {
      key: 'after',
      actor: ROLE.ACCOUNTANT,
      label: 'Xuất file, phiếu báo phí',
      detail: !finalized
        ? 'Sau khi chốt'
        : afterDone
          ? 'Đã xuất, đã phát hành'
          : [exported === true ? null : 'Chưa xuất file', noticePending === true ? 'chưa phát hành phiếu' : null]
              .filter(Boolean)
              .join(', ') || 'Đã xuất file',
      state: afterDone ? 'done' : finalized ? 'current' : 'todo',
    },
  ]
}

// Lý do lệnh của bảng chưa làm được, để nói trước thay vì để máy chủ trả lỗi
export function blockers(statement, progress) {
  const result = {}
  if (statement.status === 'OPEN' && progress.unpricedItems > 0)
    result.submit = `Còn ${progress.unpricedItems} khoản chưa có đơn giá. Lập điều chỉnh hoặc hủy các khoản này trước khi gửi chốt.`
  // Khoản về Nháp khi bảng Chờ chốt chỉ do nguồn đổi (BR-M11-05): trả lại bảng để Hành chính gửi lại
  if (statement.status === 'AWAITING_FINALIZATION' && progress.draftItems > 0)
    result.finalize = `Còn ${progress.draftItems} khoản nháp do nguồn đổi. Trả lại bảng để Hành chính gửi lại.`
  return result
}
