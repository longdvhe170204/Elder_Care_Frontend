// BF-09 (2026-12-03): một nguồn duy nhất cho "việc tiếp theo" của bảng chi phí, dùng ở danh sách, chi tiết bảng và bộ lọc
// "Việc của tôi". Chỉ đọc trạng thái, không chọn khoản thay người dùng (Q-306, Q-307).
// Luồng: Hành chính kiểm tra khoản → Hành chính gửi Quản lý viện chốt → Quản lý viện duyệt riêng khoản nhập tay, mua hộ,
// điều chỉnh rồi duyệt và chốt bảng (khoản theo sự kiện được duyệt cùng lệnh chốt) → Kế toán xuất file, phát hành phiếu.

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

// Khoản phải duyệt riêng: nhập tay, mua hộ, điều chỉnh (trừ bổ sung muộn theo nguồn), cùng điều kiện với máy chủ
export const needsOwnApproval = (item) =>
  item.origin !== 'EVENT_BASED' && !(item.origin === 'ADJUSTMENT' && item.billingSource && item.originalItemId == null)

// Đếm khoản từ chi tiết bảng theo cùng dạng progress của danh sách
export function progressOf(items = []) {
  const live = items.filter((item) => item.status !== 'CANCELLED')
  const checked = live.filter((item) => item.status === 'CHECKED')
  return {
    draftItems: live.filter((item) => item.status === 'DRAFT').length,
    checkedItems: checked.length,
    checkedItemsNeedingOwnApproval: checked.filter(needsOwnApproval).length,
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
  const draft = p.draftItems ?? 0
  const own = p.checkedItemsNeedingOwnApproval ?? 0
  const unpriced = p.unpricedItems ?? 0
  if (row.status === 'OPEN') {
    if (draft > 0)
      return {
        actor: ROLE.OFFICE_STAFF,
        text: `Kiểm tra ${draft} khoản nháp${unpriced ? `, ${unpriced} khoản thiếu đơn giá` : ''}`,
      }
    return { actor: ROLE.OFFICE_STAFF, text: 'Gửi Quản lý viện chốt' }
  }
  if (row.status === 'AWAITING_FINALIZATION') {
    if (own > 0)
      return {
        actor: ROLE.NURSING_HOME_MANAGER,
        text: `Duyệt riêng ${own} khoản nhập tay, mua hộ, điều chỉnh rồi chốt`,
      }
    return { actor: ROLE.NURSING_HOME_MANAGER, text: 'Duyệt và chốt bảng' }
  }
  const exported = p.exported === true
  const todo = []
  if (!exported) todo.push('xuất file kế toán')
  if (noticePending === true) todo.push('phát hành phiếu báo phí')
  if (todo.length === 0) return { actor: null, text: 'Đã xong', done: true }
  const text = todo.join(', ')
  return { actor: ROLE.ACCOUNTANT, text: text.charAt(0).toUpperCase() + text.slice(1) }
}

// Bốn bước của bảng để hiện thanh tiến độ ở chi tiết
export function stepsOf(statement, progress, { exported, noticePending } = {}) {
  const status = statement.status
  const sent = status !== 'OPEN'
  const finalized = status === 'FINALIZED'
  const checkedAll = progress.draftItems === 0
  const afterDone = finalized && exported === true && noticePending !== true
  return [
    {
      key: 'check',
      actor: ROLE.OFFICE_STAFF,
      label: 'Kiểm tra khoản',
      detail: checkedAll
        ? `${progress.totalItems} khoản đã kiểm tra`
        : `Còn ${progress.draftItems}/${progress.totalItems} khoản nháp`,
      state: checkedAll || sent ? 'done' : 'current',
    },
    {
      key: 'submit',
      actor: ROLE.OFFICE_STAFF,
      label: 'Gửi chốt',
      detail: sent ? 'Đã gửi Quản lý viện' : 'Gửi Quản lý viện chốt',
      state: sent ? 'done' : checkedAll ? 'current' : 'todo',
    },
    {
      key: 'finalize',
      actor: ROLE.NURSING_HOME_MANAGER,
      label: 'Duyệt và chốt',
      detail: finalized
        ? 'Đã chốt, đã trừ số dư'
        : progress.checkedItemsNeedingOwnApproval
          ? `${progress.checkedItemsNeedingOwnApproval} khoản cần duyệt riêng`
          : 'Khoản theo sự kiện được duyệt cùng lệnh chốt',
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
  if (statement.status === 'OPEN' && progress.draftItems > 0)
    result.submit = `Còn ${progress.draftItems} khoản nháp. Kiểm tra hoặc hủy các khoản này trước khi gửi chốt.`
  if (statement.status === 'AWAITING_FINALIZATION') {
    const reasons = []
    if (progress.draftItems > 0) reasons.push(`${progress.draftItems} khoản nháp`)
    if (progress.checkedItemsNeedingOwnApproval > 0)
      reasons.push(`${progress.checkedItemsNeedingOwnApproval} khoản nhập tay, mua hộ, điều chỉnh chưa duyệt riêng`)
    if (reasons.length) result.finalize = `Còn ${reasons.join(', ')}. Mở từng khoản và bấm Duyệt khoản, hoặc trả lại bảng.`
  }
  return result
}
