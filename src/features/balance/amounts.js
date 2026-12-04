// Tiền VND (NFR-11) cho màn Chi phí (ManualCostForm). Màn Số dư dùng formatMoney của balanceLabels.js (ghi "đ").

const MONEY = new Intl.NumberFormat('vi-VN')

export function formatMoney(amount) {
  return `${MONEY.format(amount ?? 0)} đồng`
}
