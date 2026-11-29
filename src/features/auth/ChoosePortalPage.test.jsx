import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { homeOf } from '@/common/session'
import { ChoosePortalPage } from './ChoosePortalPage'

// Q-462 (chủ dự án chốt 2026-11-29; api-002 PUT /me/portal): tài khoản vừa là nhân viên vừa là người thân chọn cổng sau
// mỗi lần đăng nhập, đổi được trong phiên; quyền theo cổng đang chọn.

let api

beforeEach(() => {
  api = mockRoutes()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const BOTH = ['STAFF', 'FAMILY_MEMBER']

describe('homeOf', () => {
  it('Q462_haiCongChuaChon_sangManChonCong', () => {
    expect(homeOf({ type: 'STAFF', roles: [], portals: BOTH, portal: null, mustChangePassword: false })).toBe(
      '/choose-portal',
    )
  })

  it('Q462_daChonCong_vaoKhungCuaCong', () => {
    expect(homeOf({ type: 'FAMILY_MEMBER', portals: BOTH, portal: 'FAMILY_MEMBER' })).toBe('/family')
    expect(homeOf({ type: 'STAFF', portals: BOTH, portal: 'STAFF' })).toBe('/')
  })

  it('Q462_buocDoiMatKhauTruocKhiChonCong', () => {
    expect(homeOf({ type: 'STAFF', portals: BOTH, portal: null, mustChangePassword: true })).toBe('/change-password')
  })
})

describe('ChoosePortalPage', () => {
  it('Q462_chonNguoiThan_goiPutMePortal_vaoCongNguoiThan', async () => {
    api.on('GET', '/me', json(200, { accountId: 7, type: 'STAFF', roles: [], portals: BOTH, portal: null }))
    api.on(
      'PUT',
      '/me/portal',
      json(200, { accountId: 7, type: 'FAMILY_MEMBER', roles: ['AC-10'], portals: BOTH, portal: 'FAMILY_MEMBER' }),
    )
    const navigate = vi.fn()
    render(<ChoosePortalPage onNavigate={navigate} />)

    fireEvent.click(await screen.findByRole('button', { name: /Người thân/ }))

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/family'))
    expect(JSON.parse(api.calls('PUT', '/me/portal')[0][1].body)).toEqual({ portal: 'FAMILY_MEMBER' })
  })

  it('Q462_chonNhanVien_vaoKhungNhanVien', async () => {
    api.on('GET', '/me', json(200, { accountId: 7, type: 'FAMILY_MEMBER', roles: ['AC-10'], portals: BOTH, portal: 'FAMILY_MEMBER' }))
    api.on(
      'PUT',
      '/me/portal',
      json(200, { accountId: 7, type: 'STAFF', roles: ['AC-04'], portals: BOTH, portal: 'STAFF' }),
    )
    const navigate = vi.fn()
    render(<ChoosePortalPage onNavigate={navigate} />)

    // Cổng đang dùng được đánh dấu
    expect(await screen.findByText('Đang dùng')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Nhân viên của viện/ }))

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'))
  })

  it('Q462_taiKhoanMotCong_khongCanChon', async () => {
    api.on('GET', '/me', json(200, { accountId: 8, type: 'STAFF', roles: ['AC-04'], portals: ['STAFF'], portal: 'STAFF' }))
    const navigate = vi.fn()
    render(<ChoosePortalPage onNavigate={navigate} />)

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'))
  })

  it('Q462_congKhongConDungDuoc_hienLoi', async () => {
    api.on('GET', '/me', json(200, { accountId: 7, type: 'STAFF', roles: [], portals: BOTH, portal: null }))
    api.on('PUT', '/me/portal', problem(409, 'PORTAL_NOT_AVAILABLE', { detail: 'Tài khoản không dùng được cổng này' }))
    render(<ChoosePortalPage onNavigate={vi.fn()} />)

    fireEvent.click(await screen.findByRole('button', { name: /Người thân/ }))

    expect(await screen.findByText('Tài khoản không dùng được cổng này')).toBeInTheDocument()
  })
})
