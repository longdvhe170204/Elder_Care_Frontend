import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { LoginPage } from './LoginPage'
import { isPhoneNumber } from './phoneNumber'

// 002 T105 (US3 #12, #13; FR-052a, Q-06; hợp đồng /auth/password-reset/*): "Quên mật khẩu" chỉ hiện khi kênh tin nhắn
// đã cấu hình; màn không nói mã đã được gửi hay chưa; mã sai báo lỗi chung của máy chủ.

let api

beforeEach(() => {
  api = mockRoutes()
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const empty = (status) => () => new Response(null, { status })

describe('ForgotPassword', () => {
  it('Q_06_kenhTinNhanChuaCauHinh_anQuenMatKhau', async () => {
    api.on('GET', '/auth/password-reset/availability', json(200, { available: false }))
    render(<LoginPage onNavigate={vi.fn()} />)

    await waitFor(() => expect(api.calls('GET', '/auth/password-reset/availability')).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Quên mật khẩu?' })).not.toBeInTheDocument()
    expect(screen.getByText(/Nhân viên liên hệ Quản lý viện/)).toBeInTheDocument()
  })

  it('FR_052a_baBuoc_soDienThoai_kiemMa_matKhauMoi_quayVeDangNhap', async () => {
    api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
    api.on('POST', '/auth/password-reset/request', empty(202))
    api.on('POST', '/auth/password-reset/verify', empty(204))
    api.on('POST', '/auth/password-reset/confirm', empty(204))
    render(<LoginPage onNavigate={vi.fn()} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Quên mật khẩu?' }))
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: ' 0912 000 111 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã' }))

    expect(
      await screen.findByText('Nhập mã OTP đã được gửi về số điện thoại để hoàn tất đặt lại mật khẩu'),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Mật khẩu mới')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Mã trong tin nhắn'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận mã' }))

    fireEvent.change(await screen.findByLabelText('Mật khẩu mới'), { target: { value: 'moi12345' } })
    fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu mới'), { target: { value: 'moi12345' } })
    fireEvent.click(screen.getByRole('button', { name: 'Đặt mật khẩu mới' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Đã đặt mật khẩu mới')
    const [[, request]] = api.calls('POST', '/auth/password-reset/request')
    const [[, verify]] = api.calls('POST', '/auth/password-reset/verify')
    const [[, confirm]] = api.calls('POST', '/auth/password-reset/confirm')
    expect(JSON.parse(request.body)).toEqual({ phoneNumber: '0912 000 111' })
    expect(JSON.parse(verify.body)).toEqual({ phoneNumber: '0912 000 111', code: '123456' })
    expect(JSON.parse(confirm.body)).toEqual({ phoneNumber: '0912 000 111', code: '123456', newPassword: 'moi12345' })
  })

  it('FR_052a_maSai_baoLoiMayChu_giuManNhapMa', async () => {
    api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
    api.on('POST', '/auth/password-reset/request', empty(202))
    api.on(
      'POST',
      '/auth/password-reset/verify',
      problem(422, 'RESET_CODE_INVALID', { detail: 'Mã không đúng, đã hết hạn hoặc không còn hiệu lực' }),
    )
    render(<LoginPage onNavigate={vi.fn()} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Quên mật khẩu?' }))
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0912000111' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã' }))
    fireEvent.change(await screen.findByLabelText('Mã trong tin nhắn'), { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận mã' }))

    expect(await screen.findByText('Mã không đúng, đã hết hạn hoặc không còn hiệu lực')).toBeInTheDocument()
    expect(screen.getByLabelText('Mã trong tin nhắn')).toBeInTheDocument()
    expect(screen.queryByLabelText('Mật khẩu mới')).not.toBeInTheDocument()
    expect(api.calls('POST', '/auth/password-reset/confirm')).toHaveLength(0)
  })

  it('FR_052a_soSaiDinhDang_baoLoi_khongGoiMayChu', async () => {
    api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
    api.on('POST', '/auth/password-reset/request', empty(202))
    render(<LoginPage onNavigate={vi.fn()} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Quên mật khẩu?' }))
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '11' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã' }))

    expect(await screen.findByText('Số điện thoại chưa đúng, ví dụ 0912 345 678')).toBeInTheDocument()
    expect(api.calls('POST', '/auth/password-reset/request')).toHaveLength(0)
  })

  it('FR_052a_isPhoneNumber_diDong10So_coDinh11So_dau84', () => {
    for (const ok of ['0912345678', '0912 345 678', '+84 912-345-678', '84912345678', '(028) 3822.1234'])
      expect(isPhoneNumber(ok), ok).toBe(true)
    for (const bad of ['11', '091234567', '912345678', '0912abc678', '091234567890'])
      expect(isPhoneNumber(bad), bad).toBe(false)
  })

  it('FR_052a_matKhauMoi_nutConMat_hienAnTungO', async () => {
    api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
    api.on('POST', '/auth/password-reset/request', empty(202))
    api.on('POST', '/auth/password-reset/verify', empty(204))
    render(<LoginPage onNavigate={vi.fn()} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Quên mật khẩu?' }))
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0912000111' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã' }))
    fireEvent.change(await screen.findByLabelText('Mã trong tin nhắn'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận mã' }))

    const next = await screen.findByLabelText('Mật khẩu mới')
    const again = screen.getByLabelText('Nhập lại mật khẩu mới')
    expect(next).toHaveAttribute('type', 'password')
    const [showNext] = screen.getAllByRole('button', { name: 'Hiện mật khẩu' })
    fireEvent.click(showNext)
    expect(next).toHaveAttribute('type', 'text')
    expect(again).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Ẩn mật khẩu' })).toHaveAttribute('aria-pressed', 'true')
  })
})
