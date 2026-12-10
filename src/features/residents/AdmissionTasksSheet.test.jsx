import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { AdmissionTasksSheet } from './AdmissionTasksSheet'

// Việc tiếp nhận của Bác sĩ (mục 10 việc để sau BF-01, Q-476): popup giữa màn, chỉ còn Đánh giá đầu vào * và Đối chiếu
// thuốc; bỏ bước xác nhận sức khỏe ban đầu, kiểm chứng mục tự khai, kiểm chứng phiếu nguyện vọng.

let api

const RESIDENT = {
  id: 5,
  profileCode: 'NCT-2026-009003',
  status: 'ADMISSION_IN_PROGRESS',
  personalInfo: { fullName: 'Lê Thị Cúc', gender: 'FEMALE', dateOfBirth: '1940-01-01' },
  allowedCommands: ['CREATE_ASSESSMENT', 'CONFIRM_ASSESSMENT'],
}

beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    json(200, [
      { function: 'MEDICATION_RECONCILIATION', operation: 'VIEW' },
      { function: 'MEDICATION_RECONCILIATION', operation: 'CONFIRM' },
    ]),
  )
  api.on('GET', '/residents/5', json(200, RESIDENT))
  api.on('GET', '/residents/5/assessments', json(200, []))
  api.on('GET', '/residents/5/medication-reconciliations', json(200, []))
  api.on('GET', '/residents/5/prescriptions', json(200, []))
})

function renderSheet(onNavigate = vi.fn()) {
  render(
    <PermissionsProvider>
      <AdmissionTasksSheet residentId={5} onClose={vi.fn()} onOpenProfile={vi.fn()} onNavigate={onNavigate} />
    </PermissionsProvider>,
  )
  return onNavigate
}

describe('AdmissionTasksSheet', () => {
  it('Q_476_chiConDanhGiaDauVaoVaDoiChieuThuoc', async () => {
    renderSheet()

    const list = await screen.findByRole('list', { name: 'Các việc tiếp nhận' })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((i) => i.getAttribute('aria-label'))).toEqual([
      'Đánh giá đầu vào và mức chăm sóc',
      'Nhập thuốc đang dùng',
    ])
    expect(screen.queryByText(/Hồ sơ sức khỏe ban đầu/)).toBeNull()
    expect(screen.queryByText(/kiểm chứng/i)).toBeNull()
    expect(screen.queryByText(/Nguyện vọng/)).toBeNull()
    expect(within(items[0]).getByRole('button', { name: 'Lập đánh giá' })).toBeInTheDocument()
    expect(api.calls('GET', '/residents/5/initial-health-record')).toHaveLength(0)
  })

  it('muc10_popupGiuaMan', async () => {
    renderSheet()

    const dialog = await screen.findByRole('dialog')
    expect(dialog.getAttribute('data-side')).toBe('center')
  })

  it('Q520_nhapThuocDangDung_chuaCoYLenh_moNhanDonMoi', async () => {
    const onNavigate = renderSheet()

    const row = await screen.findByRole('listitem', { name: 'Nhập thuốc đang dùng' })
    expect(within(row).getByText('Chưa nhập thuốc đang dùng')).toBeInTheDocument()
    fireEvent.click(within(row).getByRole('button', { name: 'Nhận đơn thuốc mới' }))
    expect(onNavigate).toHaveBeenCalledWith('medication', { residentId: 5, mode: 'newrx' })
  })

  it('Q520_nhapThuocDangDung_daCoYLenh_xong', async () => {
    api.on('GET', '/residents/5/prescriptions', json(200, [{ id: 2, status: 'ACTIVE' }]))
    renderSheet()

    const row = await screen.findByRole('listitem', { name: 'Nhập thuốc đang dùng' })
    expect(within(row).getByText('Xong')).toBeInTheDocument()
  })

  it('nhapThuocDangDung_khongCoQuyenXem', async () => {
    api.on('GET', '/residents/5/medication-reconciliations', problem(403, 'PERMISSION_DENIED'))
    api.on('GET', '/residents/5/prescriptions', problem(403, 'PERMISSION_DENIED'))
    renderSheet()

    const row = await screen.findByRole('listitem', { name: 'Nhập thuốc đang dùng' })
    expect(within(row).getByText('Không có quyền xem')).toBeInTheDocument()
  })
})
