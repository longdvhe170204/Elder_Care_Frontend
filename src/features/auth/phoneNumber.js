// Số di động 10 chữ số hoặc cố định 11 chữ số bắt đầu bằng 0; cho phép +84/84, khoảng trắng, dấu chấm, gạch, ngoặc như
// máy chủ so (PhoneNumbers.key). Màn "Quên mật khẩu" báo sai định dạng trước khi gọi máy chủ; không lộ số nào có tài khoản.
export function isPhoneNumber(value) {
  if (!/^[\d\s.()+-]+$/.test(value)) return false
  const digits = value.replace(/\D/g, '').replace(/^84(?=\d{9}$)/, '0')
  return /^0\d{9,10}$/.test(digits)
}
