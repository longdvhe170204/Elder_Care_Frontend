import { useEffect, useState } from 'react'
import { SearchIcon } from 'lucide-react'
import { getBalancesByPaymentCode } from '@/api'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { allResidents } from '@/common/allResidents'

// Ô tìm người cao tuổi ở đầu phần "Theo người cao tuổi" của màn Số dư. Từ 2026-12-04 (chủ dự án chọn phương án A: bỏ cột
// trái để phần số dư rộng hết khung) danh sách là ô thả xuống dưới ô tìm, mở khi bấm hoặc gõ, chọn xong thì đóng; trước
// đó là cột trái 300px (mẫu Danh sách và khung chi tiết, phương án B 2026-11-29). Dữ liệu là GET /residents của api-001 trong phạm vi quyền; chỉ có tên và mã hồ sơ, không có
// số dư từng người (số dư lấy khi chọn một người). Chọn một người thì gọi onPick({ residentId, fullName, profileCode, status }).
// BF-16 demo 2026-12-04: ô tìm nhận cả mã nộp tiền chép từ nội dung chuyển khoản (BR-M11-12); không khớp tên, mã hồ sơ thì
// tra GET /balances/by-payment-code (backend bỏ hoa thường, khoảng trắng, gạch nối).
// Gọn màn 2026-12-04 (chủ dự án yêu cầu): bỏ ảnh chữ cái (dữ liệu chưa có ảnh), bỏ kẻ giữa các dòng; dòng chỉ còn họ tên
// label và mã hồ sơ, rê chuột và dòng đang chọn nền nhạt bo góc.

// So khớp không phân biệt hoa thường, bỏ dấu tiếng Việt
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

export function ResidentSearch({ selectedId, onPick }) {
  const [items, setItems] = useState(null)
  const [failure, setFailure] = useState(null)
  const [query, setQuery] = useState('')
  const [codeHit, setCodeHit] = useState(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let live = true
    allResidents()
      .then((list) => live && setItems(list))
      .catch((error) => {
        if (!live) return
        setItems([])
        setFailure(problemOf(error))
      })
    return () => {
      live = false
    }
  }, [])

  const q = fold(query.trim())
  const matched = (items ?? []).filter(
    (r) => !q || fold(r.personalInfo?.fullName).includes(q) || fold(r.profileCode).includes(q),
  )
  // Mã nộp tiền dài 10 ký tự (DBR-29); chỉ tra khi đã gõ đủ dài và không có ai khớp tên, mã hồ sơ
  const code = query.trim()
  const lookupCode = items !== null && matched.length === 0 && code.replace(/[s-]/g, '').length >= 6 ? code : ''

  useEffect(() => {
    if (!lookupCode) return
    let live = true
    const timer = setTimeout(() => {
      getBalancesByPaymentCode({ query: { code: lookupCode } })
        .then(
          ({ data }) =>
            live && setCodeHit({ code: lookupCode, residentId: data.residentId, paymentCode: data.paymentCode }),
        )
        .catch(() => live && setCodeHit({ code: lookupCode, residentId: null }))
    }, 300)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [lookupCode])

  const hit = lookupCode && codeHit?.code === lookupCode ? codeHit : null
  const hitResident = hit?.residentId != null ? (items ?? []).find((r) => r.id === hit.residentId) : null
  const shown = hitResident ? [hitResident] : matched
  const searching = !!lookupCode && !hit

  function pick(r, fullName) {
    onPick({ residentId: r.id, fullName, profileCode: r.profileCode, status: r.status })
    setQuery('')
    setOpen(false)
  }

  return (
    <div className="relative w-full max-w-xl">
      <InputGroup className="h-11 bg-popover">
        <InputGroupAddon>
          <SearchIcon aria-hidden="true" />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          aria-label="Tìm người cao tuổi"
          aria-expanded={open}
          aria-controls="balance-resident-results"
          autoComplete="off"
          placeholder={items === null ? 'Đang tải…' : 'Gõ tên, mã hồ sơ hoặc mã nộp tiền'}
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
        />
      </InputGroup>
      <ProblemAlert problem={failure} />
      {open && (
        <div
          id="balance-resident-results"
          className="absolute z-50 mt-1 w-full overflow-hidden rounded-md border border-input bg-popover shadow-md"
        >
          {items === null || searching ? (
            <Skeleton className="m-2 h-24" />
          ) : shown.length === 0 ? (
            <p className="p-3 type-body-sm text-muted-foreground">Không tìm thấy người cao tuổi.</p>
          ) : (
            <ul aria-label="Người cao tuổi" className="max-h-80 overflow-y-auto p-1">
              {shown.map((r) => {
                const fullName = r.personalInfo?.fullName ?? `Mã ${r.id}`
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      aria-pressed={selectedId === r.id}
                      // Giữ focus ở ô tìm đến khi chọn xong (onBlur đóng danh sách trước khi nhận click)
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pick(r, fullName)}
                      className="flex w-full flex-col rounded-sm px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-muted"
                    >
                      <span className="type-label block">{fullName}</span>
                      {r.profileCode && (
                        <span className="type-caption block text-muted-foreground">{r.profileCode}</span>
                      )}
                      {hitResident === r && (
                        <span className="type-caption block text-muted-foreground tabular-nums">
                          Mã nộp tiền {hit.paymentCode}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
