import { useRef } from 'react'

// Khóa yêu cầu của một lệnh (máy chủ bắt buộc): gửi lại đúng nội dung thì giữ khóa cũ, đổi nội dung thì khóa mới
export function useCommandKey() {
  const last = useRef({})
  return (body) => {
    const signature = JSON.stringify(body)
    if (last.current.signature !== signature) last.current = { signature, key: crypto.randomUUID() }
    return { 'Idempotency-Key': last.current.key }
  }
}
