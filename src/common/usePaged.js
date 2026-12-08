import { useState } from 'react'

// Danh sách dài trong popup chia trang để không phải cuộn (DESIGN.md 7.2 popup-two-pane)
export function usePaged(items, size) {
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(page, pages - 1)
  return { items: items.slice(current * size, (current + 1) * size), page: current, pages, setPage }
}
