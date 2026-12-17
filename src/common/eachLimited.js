// Chạy work cho từng phần tử, tối đa limit phần tử cùng lúc; dừng lấy phần tử mới khi active() trả false (đã rời màn,
// đổi tuần). work tự xử lý lỗi của mình.
export function eachLimited(items, limit, work, active = () => true) {
  let next = 0
  const run = async () => {
    while (next < items.length && active()) await work(items[next++])
  }
  return Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
}
