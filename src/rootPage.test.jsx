import { describe, expect, it } from 'vitest'
import { LoginPage } from '@/features/auth/LoginPage'
import App from './App.jsx'
import { rootPage } from './rootPage'

// Chủ dự án 2026-12-19 (sửa Q-305): web chỉ dành cho nhân viên, không còn cổng người thân
describe('rootPage', () => {
  it('Q305_web_khongMoCongNguoiThan', () => {
    expect(rootPage('/family').type).toBe(App)
    expect(rootPage('/choose-portal').type).toBe(App)
    expect(rootPage('/login').type).toBe(LoginPage)
  })
})
