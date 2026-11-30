// Ô giờ HH:MM dạng 24 giờ dùng chung (chủ dự án yêu cầu 2026-11-29, màn Phân bổ giường), cùng cách gõ với ô ngày
// (dateText.js): gõ số thì tự chèn ":" sau phần giờ và tự thêm số 0 khi chữ số đầu không thể là đầu của giờ (3–9, hoặc
// 2 rồi 4–9): 9 → 09:, 930 → 09:30, 25 → 02:5. Gõ ":" sau một chữ số cũng thêm 0 (1:5 → 01:5). Khi xóa lùi thì không chèn
// lại ":" để xóa được. Ô ngoài ra không tự sửa giờ (kiểm ở form).

export function maskTime(value, previous) {
  const growing = value.length > previous.length
  const parts = value.split(':')
  const first = parts[0].replace(/\D/g, '')
  const rest = parts.slice(1).join('').replace(/\D/g, '')
  const digits = (parts.length > 1 && first.length === 1 ? `0${first}` : first) + rest

  let hour = ''
  let i = 0
  if (digits.length > 0) {
    const a = digits[0]
    const b = digits[1]
    if (a > '2' || (a === '2' && b !== undefined && b > '3')) {
      hour = `0${a}`
      i = 1
    } else {
      hour = digits.slice(0, 2)
      i = hour.length
    }
  }
  const minute = digits.slice(i, i + 2)
  let text = hour
  if (hour.length === 2 && (minute || growing)) text += ':'
  return text + minute
}
