import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { mockRoutes } from '@/test/fetchRoutes'
import { WishTab } from './WishTab'

// Q-476: Hành chính ghi thẳng phiếu nguyện vọng khi điều trị (RECORD_TREATMENT_WISH), không còn lệnh lập bản Nháp; vai trò
// có lệnh ghi thấy chip "Khi điều trị" dù hồ sơ không trả cờ phiếu.

beforeEach(() => {
  mockRoutes()
})

describe('WishTab', () => {
  it('Q_476_coLenhGhiPhieuKhiDieuTri_thayChip', () => {
    render(
      <WishTab
        residentId={5}
        status="ADMISSION_IN_PROGRESS"
        allowedCommands={['RECORD_TREATMENT_WISH']}
        profile={{}}
      />,
    )

    expect(screen.getByRole('tab', { name: /Khi điều trị/ })).toBeInTheDocument()
  })

  it('khongCoLenhVaKhongCoCo_khongCoChip', () => {
    render(<WishTab residentId={5} status="IN_RESIDENCE" allowedCommands={['DRAFT_TREATMENT_WISH']} profile={{}} />)

    expect(screen.queryByRole('tab', { name: /Khi điều trị/ })).toBeNull()
  })
})
