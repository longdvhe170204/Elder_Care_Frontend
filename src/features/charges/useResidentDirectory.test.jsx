import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { residentLabel, useResidentDirectory } from './useResidentDirectory'

// Góp ý demo BF-10 (2026-12-01): màn Gom chi phí có bốn ô dùng danh sách người cao tuổi, mỗi ô gọi GET /residents riêng
// nên chờ tới ~17 giây. Các ô mở cùng lúc dùng chung một lần gọi.

let api

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/residents', json(200, { items: [{ id: 7, personalInfo: { fullName: 'Đặng Văn Hùng' } }] }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function Names({ label }) {
  const residents = useResidentDirectory()
  return <p>{residents === null ? `${label} đang tải` : `${label}: ${residents.length}`}</p>
}

it('cacOMoCungLuc_dungChungMotLanGoi', async () => {
  render(
    <>
      <Names label="A" />
      <Names label="B" />
      <Names label="C" />
    </>,
  )
  expect(await screen.findByText('C: 1')).toBeInTheDocument()
  expect(screen.getByText('A: 1')).toBeInTheDocument()
  expect(api.calls('GET', '/residents')).toHaveLength(1)
})

it('moLaiSauKhiTaiXong_goiLaiDeCoDuLieuMoi', async () => {
  const first = render(<Names label="A" />)
  await screen.findByText('A: 1')
  first.unmount()
  render(<Names label="B" />)
  await screen.findByText('B: 1')
  await waitFor(() => expect(api.calls('GET', '/residents')).toHaveLength(2))
})

// Góp ý demo BF-10 (2026-12-06): GET /residents trả 20 người một trang (nextCursor); màn Chi phí đọc hết các trang,
// người ở trang sau (9005) hiện họ tên thay vì "Người cao tuổi mã …"
function Label({ id }) {
  const residents = useResidentDirectory()
  return <p>{residents === null ? 'đang tải' : residentLabel(residents, id)}</p>
}

it('docHetCacTrang_nguoiTrangSauCoTen', async () => {
  api.on('GET', '/residents', (u) =>
    u.searchParams.get('cursor') === '9007'
      ? json(200, { items: [{ id: 9005, personalInfo: { fullName: 'Hoàng Thị Em' } }], nextCursor: null })
      : json(200, { items: [{ id: 9007, personalInfo: { fullName: 'Đặng Văn Hùng' } }], nextCursor: '9007' }),
  )
  render(<Label id={9005} />)
  expect(await screen.findByText('Hoàng Thị Em')).toBeInTheDocument()
  expect(api.calls('GET', '/residents')).toHaveLength(2)
})
