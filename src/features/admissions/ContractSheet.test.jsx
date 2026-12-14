import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { ContractDetail, ContractSheet } from './ContractParts'

// Lập hợp đồng từ Hồ sơ tiếp nhận (chủ dự án yêu cầu 2026-11-17): người cao tuổi đã biết nên chỉ hiện họ tên, không có ô
// chọn người cao tuổi khác; lệnh vẫn gửi đúng mã người cao tuổi. Audit BF-01 2026-11-27: một trang ba phần, nút lưu ở chân.

let api

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/services', json(200, []))
  // Người cao tuổi đã có đánh giá đầu vào mức thường xuyên (Q-478)
  assessed('REGULAR')
  // jsdom không có scrollIntoView (form cuộn tới ô lỗi đầu tiên)
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const ROOM_TYPES = [
  { id: 1, name: 'Phòng đôi', servesLongTerm: true, servesShortTerm: true, status: 'ACTIVE' },
  { id: 2, name: 'Phòng ngắn ngày', servesLongTerm: false, servesShortTerm: true, status: 'ACTIVE' },
  { id: 3, name: 'Phòng cũ', servesLongTerm: true, servesShortTerm: true, status: 'INACTIVE' },
]

function openNew(props = {}) {
  render(<ContractSheet residentId={5} residentName="Nguyễn Thị Lan" onClose={() => {}} onDone={() => {}} {...props} />)
  return screen.findByRole('dialog')
}

const pick = (scope, name) => fireEvent.click(within(scope).getByRole('button', { name }))
const roomGroup = (scope) => within(scope).getByRole('group', { name: 'Loại phòng' })
const pickRoom = async (scope, name) => fireEvent.click(await within(roomGroup(scope)).findByRole('button', { name }))
const setStart = (scope, value) =>
  fireEvent.change(within(scope).getByLabelText(/^Ngày bắt đầu/), { target: { value } })
// Mức chăm sóc hiện hành của người cao tuổi (đánh giá đầu vào đã xác nhận)
const assessed = (level) => api.on('GET', '/residents/5', json(200, { id: 5, currentCareLevel: level, careNeeds: [] }))
const save = (scope) => pick(scope, 'Lưu hợp đồng nháp')
// Bán trú: điền một dòng lịch đến (thứ, giờ đến, giờ về)
const fillArrival = (scope, i, day, from = '07:30', to = '16:30') => {
  fireEvent.change(within(scope).getByLabelText(`Thứ trong tuần dòng ${i}`), { target: { value: String(day) } })
  fireEvent.change(within(scope).getByLabelText(`Giờ đến dòng ${i}`), { target: { value: from } })
  fireEvent.change(within(scope).getByLabelText(`Giờ về dòng ${i}`), { target: { value: to } })
}

describe('ContractSheet', () => {
  it('mở cho một người cao tuổi: một trang ba phần, chỉ hiện họ tên, không có ô chọn, không báo thiếu người cao tuổi', async () => {
    const dialog = await openNew()

    expect(within(dialog).getByText('Nguyễn Thị Lan')).toBeInTheDocument()
    expect(within(dialog).queryByRole('combobox', { name: 'Người cao tuổi' })).toBeNull()
    expect(api.calls('GET', '/residents')).toHaveLength(0)
    expect(within(dialog).getByText('01 · Lưu trú')).toBeInTheDocument()
    expect(within(dialog).getByText('02 · Mức, phòng')).toBeInTheDocument()
    expect(within(dialog).getByText('03 · Dịch vụ')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Tiếp' })).toBeNull()
    expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeInTheDocument()

    save(dialog)
    expect(await within(dialog).findByText('Chọn loại lưu trú')).toBeInTheDocument()
    expect(within(dialog).queryByText(/đặt cọc/i)).toBeNull()
    expect(within(dialog).queryByText('Chọn người cao tuổi')).toBeNull()
    expect(api.calls('POST', '/contracts')).toHaveLength(0)
  })

  // 004 FR-019: hợp đồng nội trú có loại phòng (hoặc giường), thiếu thì Ghi nhận đã ký bị 409 CONTRACT_ROOM_REQUIRED (Q-482) (BF-01 bước 9)
  it('noiTru_chonLoaiPhongPhucVuLoaiLuuTru_guiRoomTypeId', async () => {
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    api.on('POST', '/contracts', json(201, { id: 9 }))
    const dialog = await openNew()

    pick(dialog, 'Nội trú dài hạn')
    setStart(dialog, '20/11/2026')
    pick(dialog, 'Theo tháng')
    save(dialog)
    expect(await within(dialog).findByText('Chọn loại phòng')).toBeInTheDocument()
    expect(api.calls('POST', '/contracts')).toHaveLength(0)

    const rooms = roomGroup(dialog)
    expect(await within(rooms).findByRole('button', { name: 'Phòng đôi' })).toBeInTheDocument()
    expect(within(rooms).queryByRole('button', { name: 'Phòng ngắn ngày' })).toBeNull()
    expect(within(rooms).queryByRole('button', { name: 'Phòng cũ' })).toBeNull()
    pick(rooms, 'Phòng đôi')
    save(dialog)

    await vi.waitFor(() => expect(api.calls('POST', '/contracts')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/contracts')[0][1].body)).toMatchObject({
      residentId: 5,
      residenceType: 'LONG_TERM_RESIDENTIAL',
      startDate: '2026-11-20',
      careLevel: 'REGULAR',
      residencyFeeBillingPeriod: 'MONTH',
      roomTypeId: 1,
    })
    expect(JSON.parse(api.calls('POST', '/contracts')[0][1].body)).not.toHaveProperty('noDepositRequired')
  })

  // Q-464: phí chăm sóc ghi rõ phần đã gồm; phụ phí chăm sóc chọn được cùng dịch vụ đi kèm; tiêm (dữ liệu cũ) không chọn được
  it('phiChamSocDaGom_phuPhiChonDuoc_khongCoTiem', async () => {
    assessed('SPECIAL')
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 31, type: 'CARE', name: 'Chăm sóc cơ bản', careLevelCode: 'SPECIAL', status: 'ACTIVE' },
        { id: 91, type: 'CARE_SUPPLEMENT', name: 'Nuôi ăn qua sonde', billingPeriod: 'MONTH', status: 'ACTIVE' },
        { id: 92, type: 'INJECTION', name: 'Tiêm theo y lệnh', billingPeriod: 'OCCURRENCE', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const dialog = await openNew()

    pick(dialog, 'Nội trú dài hạn')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Phụ phí chăm sóc' }))
    expect(within(dialog).getByRole('button', { name: 'Chọn Nuôi ăn qua sonde' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Chọn Tiêm theo y lệnh' })).toBeNull()
  })

  // Q-300, 6.4, Q-426: dịch vụ chăm sóc theo mức và phí lưu trú theo loại phòng là tác động kèm lựa chọn mức, loại phòng;
  // không tick tay; dịch vụ đi kèm chỉ bốn loại (phục hồi, hoạt động, đưa đi khám, tiêm), gập sẵn, luôn ngoài gói
  it('dichVuChamSocVaPhiPhong_datTheoMucVaLoaiPhong_dichVuDiKemChiBonLoai', async () => {
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 31, type: 'CARE', name: 'Chăm sóc cơ bản', careLevelCode: 'BASIC', status: 'ACTIVE' },
        { id: 32, type: 'CARE', name: 'Chăm sóc thường xuyên', careLevelCode: 'REGULAR', status: 'ACTIVE' },
        {
          id: 41,
          type: 'RESIDENCY_FEE',
          name: 'Phí lưu trú phòng đôi',
          roomTypeId: 1,
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        {
          id: 42,
          type: 'RESIDENCY_FEE',
          name: 'Phí lưu trú phòng bốn giường',
          roomTypeId: 2,
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        { id: 51, type: 'MEAL', name: 'Suất ăn', status: 'ACTIVE' },
        { id: 71, type: 'CONSUMABLE', name: 'Tã người lớn', status: 'ACTIVE' },
        { id: 81, type: 'REHABILITATION', name: 'Phục hồi chức năng', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    api.on('POST', '/contracts', json(201, { id: 9 }))
    const dialog = await openNew()

    pick(dialog, 'Nội trú dài hạn')
    setStart(dialog, '20/11/2026')
    pick(dialog, 'Theo tháng')
    await pickRoom(dialog, 'Phòng đôi')

    const fixed = await within(dialog).findByRole('list', { name: 'Theo mức chăm sóc, loại phòng' })
    expect(within(fixed).getByText('Chăm sóc thường xuyên')).toBeInTheDocument()
    expect(within(fixed).getByText('Phí lưu trú phòng đôi')).toBeInTheDocument()
    expect(within(fixed).queryByText('Chăm sóc cơ bản')).toBeNull()

    const extras = within(dialog).getByRole('button', { name: 'Dịch vụ đi kèm' })
    expect(within(dialog).getByText('Thêm sau được qua điều chỉnh lưu trú')).toBeInTheDocument()
    expect(extras).toHaveAttribute('aria-expanded', 'false')
    expect(within(dialog).queryByRole('button', { name: 'Chọn Phục hồi chức năng' })).toBeNull()
    fireEvent.click(extras)
    expect(within(dialog).getByRole('button', { name: 'Chọn Phục hồi chức năng' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Chọn Suất ăn' })).toBeNull()
    expect(within(dialog).queryByRole('button', { name: 'Chọn Tã người lớn' })).toBeNull()
    expect(within(dialog).queryByText(/Thuộc gói/)).toBeNull()
    pick(dialog, 'Chọn Phục hồi chức năng')
    expect(within(dialog).getByRole('button', { name: 'Dịch vụ đi kèm (1)' })).toBeInTheDocument()

    save(dialog)
    await vi.waitFor(() => expect(api.calls('POST', '/contracts')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/contracts')[0][1].body)
    expect(body.services).toEqual([
      { serviceId: 32, inPackage: false },
      { serviceId: 41, inPackage: false },
      { serviceId: 81, inPackage: false },
    ])
  })

  it('suaNhap_dongCuCuaMucKhac_thayBangDichVuTheoMucHienTai_guiNgoaiGoi', async () => {
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 31, type: 'CARE', name: 'Chăm sóc cơ bản', careLevelCode: 'BASIC', status: 'ACTIVE' },
        { id: 32, type: 'CARE', name: 'Chăm sóc thường xuyên', careLevelCode: 'REGULAR', status: 'ACTIVE' },
        {
          id: 41,
          type: 'RESIDENCY_FEE',
          name: 'Phí lưu trú phòng đôi',
          roomTypeId: 1,
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        {
          id: 42,
          type: 'RESIDENCY_FEE',
          name: 'Phí lưu trú phòng bốn giường',
          roomTypeId: 2,
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        { id: 81, type: 'REHABILITATION', name: 'Phục hồi chức năng', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    api.on('GET', '/contracts/7', json(200, { id: 7 }, { ETag: '"3"' }))
    api.on('PUT', '/contracts/7', json(200, { id: 7 }))
    const contract = {
      id: 7,
      residentId: 5,
      residenceType: 'LONG_TERM_RESIDENTIAL',
      startDate: '2026-11-20',
      careLevel: 'REGULAR',
      residencyFeeBillingPeriod: 'MONTH',
      roomTypeId: 1,
      services: [
        { serviceId: 31, inPackage: false },
        { serviceId: 42, inPackage: false },
        { serviceId: 81, inPackage: true },
      ],
    }
    render(<ContractSheet contract={contract} residentName="Nguyễn Thị Lan" onClose={() => {}} onDone={() => {}} />)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Sửa hợp đồng nháp' })).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/^Ngày bắt đầu/)).toHaveValue('20/11/2026')
    const fixed = await within(dialog).findByRole('list', { name: 'Theo mức chăm sóc, loại phòng' })
    expect(within(fixed).getByText('Chăm sóc thường xuyên')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Chọn Phục hồi chức năng' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await vi.waitFor(() => expect(within(dialog).getByRole('button', { name: 'Lưu hợp đồng nháp' })).not.toBeDisabled())

    save(dialog)
    await vi.waitFor(() => expect(api.calls('PUT', '/contracts/7')).toHaveLength(1))
    const request = api.calls('PUT', '/contracts/7')[0][1]
    expect(request.headers['If-Match']).toBe('"3"')
    const body = JSON.parse(request.body)
    // Q-479: khoản cọc do hệ thống tính, không gửi
    expect(body).not.toHaveProperty('depositAmount')
    expect(body).not.toHaveProperty('noDepositRequired')
    expect(body.services).toEqual([
      { serviceId: 32, inPackage: false },
      { serviceId: 41, inPackage: false },
      { serviceId: 81, inPackage: false },
    ])
  })

  // Q-462: dài hạn chỉ tháng; ngắn ngày tháng, ngày; bán trú tháng, buổi; bán trú không có ô loại phòng
  it('kyTinhPhiTheoLoaiLuuTru_banTruKhongCoLoaiPhong', async () => {
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const dialog = await openNew()

    expect(within(dialog).queryByRole('button', { name: 'Theo tháng' })).toBeNull()
    pick(dialog, 'Nội trú dài hạn')
    expect(within(dialog).getByRole('button', { name: 'Theo tháng' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Theo ngày' })).toBeNull()
    expect(within(dialog).queryByRole('button', { name: 'Theo buổi' })).toBeNull()
    expect(roomGroup(dialog)).toBeInTheDocument()

    pick(dialog, 'Nội trú ngắn ngày')
    expect(within(dialog).getByRole('button', { name: 'Theo tháng' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Theo ngày' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Theo buổi' })).toBeNull()

    pick(dialog, 'Bán trú')
    expect(within(dialog).getByRole('button', { name: 'Theo buổi' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Theo tháng' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Theo ngày' })).toBeNull()
    expect(within(dialog).queryByRole('group', { name: 'Loại phòng' })).toBeNull()
  })

  // Q-462: ngắn ngày giá ngày gắn phí lưu trú kỳ ngày của loại phòng, không gắn phí giá tháng
  it('nganNgayGiaNgay_ganPhiLuuTruKyNgay', async () => {
    assessed('BASIC')
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 31, type: 'CARE', name: 'Chăm sóc cơ bản', careLevelCode: 'BASIC', status: 'ACTIVE' },
        {
          id: 41,
          type: 'RESIDENCY_FEE',
          name: 'Phòng đôi theo tháng',
          roomTypeId: 1,
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        {
          id: 43,
          type: 'RESIDENCY_FEE',
          name: 'Phòng đôi theo ngày',
          roomTypeId: 1,
          billingPeriod: 'DAY',
          status: 'ACTIVE',
        },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const dialog = await openNew()

    pick(dialog, 'Nội trú ngắn ngày')
    pick(dialog, 'Theo ngày')
    await pickRoom(dialog, 'Phòng đôi')
    const fixed = await within(dialog).findByRole('list', { name: 'Theo mức chăm sóc, loại phòng' })
    expect(within(fixed).getByText('Phòng đôi theo ngày')).toBeInTheDocument()
    expect(within(fixed).queryByText('Phòng đôi theo tháng')).toBeNull()
  })

  // Q-462: bán trú giá tháng gắn dòng buổi bán trú kỳ tháng, không gắn dòng giá buổi
  it('banTruGiaThang_ganDongBuoiBanTruKyThang', async () => {
    assessed('BASIC')
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 31, type: 'CARE', name: 'Chăm sóc cơ bản', careLevelCode: 'BASIC', status: 'ACTIVE' },
        { id: 61, type: 'DAY_CARE_SESSION', name: 'Bán trú theo buổi', billingPeriod: 'SESSION', status: 'ACTIVE' },
        { id: 62, type: 'DAY_CARE_SESSION', name: 'Bán trú theo tháng', billingPeriod: 'MONTH', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    api.on('POST', '/contracts', json(201, { id: 9 }))
    const dialog = await openNew()

    pick(dialog, 'Bán trú')
    setStart(dialog, '20/11/2026')
    pick(dialog, 'Theo tháng')
    const fixed = await within(dialog).findByRole('list', { name: 'Theo mức chăm sóc, loại phòng' })
    expect(within(fixed).getByText('Bán trú theo tháng')).toBeInTheDocument()
    expect(within(fixed).queryByText('Bán trú theo buổi')).toBeNull()
    pick(dialog, 'Thêm ngày đến')
    fillArrival(dialog, 1, 2)
    save(dialog)
    await vi.waitFor(() => expect(api.calls('POST', '/contracts')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/contracts')[0][1].body)
    expect(body.residencyFeeBillingPeriod).toBe('MONTH')
    expect(body.services).toEqual([
      { serviceId: 31, inPackage: false },
      { serviceId: 62, inPackage: false },
    ])
  })

  // Bán trú tự gắn dịch vụ buổi bán trú (Q-426), không gửi loại phòng
  it('banTru_tuGanBuoiBanTru_khongGuiLoaiPhong', async () => {
    assessed('BASIC')
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 31, type: 'CARE', name: 'Chăm sóc cơ bản', careLevelCode: 'BASIC', status: 'ACTIVE' },
        { id: 61, type: 'DAY_CARE_SESSION', name: 'Bán trú theo buổi', billingPeriod: 'SESSION', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    api.on('POST', '/contracts', json(201, { id: 9 }))
    const dialog = await openNew()

    pick(dialog, 'Bán trú')
    setStart(dialog, '20/11/2026')
    pick(dialog, 'Theo buổi')
    const fixed = await within(dialog).findByRole('list', { name: 'Theo mức chăm sóc, loại phòng' })
    expect(within(fixed).getByText('Bán trú theo buổi')).toBeInTheDocument()

    // Kiểm thử 2026-12-11: chưa có lịch đến thì không lưu được
    save(dialog)
    expect(await within(dialog).findByText('Bán trú cần ít nhất một ngày đến trong tuần')).toBeInTheDocument()
    pick(dialog, 'Thêm ngày đến')
    expect(await within(dialog).findByText('Chọn thứ cho mỗi dòng lịch đến')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Thứ trong tuần dòng 1'), { target: { value: '2' } })
    expect(await within(dialog).findByText('Nhập giờ đến, giờ về cho mỗi dòng lịch đến')).toBeInTheDocument()
    fillArrival(dialog, 1, 2, '16:30', '07:30')
    expect(await within(dialog).findByText('Giờ về phải sau giờ đến trong cùng một ngày')).toBeInTheDocument()
    expect(api.calls('POST', '/contracts')).toHaveLength(0)

    fillArrival(dialog, 1, 2)
    save(dialog)
    await vi.waitFor(() => expect(api.calls('POST', '/contracts')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/contracts')[0][1].body)
    expect(body.services).toEqual([
      { serviceId: 31, inPackage: false },
      { serviceId: 61, inPackage: false },
    ])
    expect(body).not.toHaveProperty('roomTypeId')
    expect(body.arrivalSchedule).toEqual([{ dayOfWeek: 2, arrivalTime: '07:30', departureTime: '16:30' }])
  })

  // Tóm tắt chi phí theo đơn giá hiện hành; Q-479: khoản cọc tạm tính 1 tháng phí cố định (chăm sóc + phí lưu trú), dịch vụ
  // đi kèm không vào cọc; không có ô nhập cọc
  it('tomTatChiPhiTheoDonGiaHienHanh_cocTamTinhMotThang_khongSuaTay', async () => {
    api.on(
      'GET',
      '/services',
      json(200, [
        {
          id: 31,
          type: 'CARE',
          name: 'Chăm sóc cơ bản',
          careLevelCode: 'BASIC',
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        {
          id: 32,
          type: 'CARE',
          name: 'Chăm sóc thường xuyên',
          careLevelCode: 'REGULAR',
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        {
          id: 41,
          type: 'RESIDENCY_FEE',
          name: 'Phí phòng đôi',
          roomTypeId: 1,
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        { id: 81, type: 'REHABILITATION', name: 'Phục hồi chức năng', billingPeriod: 'SESSION', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const price = (unitPrice) =>
      json(200, [
        { id: 1, unitPrice: unitPrice - 1000, effectiveFrom: '2020-01-01', effectiveTo: '2026-10-31' },
        { id: 2, unitPrice, effectiveFrom: '2026-11-01' },
      ])
    api.on('GET', '/services/31/price-versions', price(5_000_000))
    api.on('GET', '/services/32/price-versions', price(8_000_000))
    api.on('GET', '/services/41/price-versions', price(6_000_000))
    api.on('GET', '/services/81/price-versions', price(150_000))
    const dialog = await openNew()

    pick(dialog, 'Nội trú dài hạn')
    setStart(dialog, '20/11/2026')
    // Q-462: phí lưu trú theo loại phòng và kỳ tính của hợp đồng
    pick(dialog, 'Theo tháng')
    await pickRoom(dialog, 'Phòng đôi')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dịch vụ đi kèm' }))
    pick(dialog, 'Chọn Phục hồi chức năng')

    const summary = within(dialog).getByRole('region', { name: 'Tóm tắt chi phí' })
    expect(await within(summary).findByText('8.000.000 đ/tháng')).toBeInTheDocument()
    expect(await within(summary).findByText('150.000 đ/buổi')).toBeInTheDocument()
    await vi.waitFor(() =>
      expect(within(summary).getByText('Mỗi tháng').parentElement).toHaveTextContent('14.000.000 đ'),
    )

    expect(within(summary).getByText('Đặt cọc').parentElement).toHaveTextContent('14.000.000 đ (tạm tính)')
    expect(within(dialog).queryByLabelText(/^Khoản đặt cọc/)).toBeNull()
  })

  // Kiểm thử BF-01 2026-12-10: chưa chọn loại phòng, kỳ tính phí lưu trú thì chưa có phí lưu trú; tóm tắt không hiện tổng,
  // cọc, ứng trước, chi phí ban đầu (trước đây hiện 20.000.000 đ rồi hợp đồng ra 46.000.000 đ), chọn đủ thì mới tính
  it('tomTat_chuaCoPhiLuuTru_khongHienTong', async () => {
    assessed('BASIC')
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 31, type: 'CARE', name: 'Chăm sóc cơ bản', careLevelCode: 'BASIC', billingPeriod: 'MONTH', status: 'ACTIVE' },
        { id: 41, type: 'RESIDENCY_FEE', name: 'Phí phòng đôi', roomTypeId: 1, billingPeriod: 'MONTH', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const price = (unitPrice) => json(200, [{ id: 1, unitPrice, effectiveFrom: '2026-01-01' }])
    api.on('GET', '/services/31/price-versions', price(5_000_000))
    api.on('GET', '/services/41/price-versions', price(6_000_000))
    const dialog = await openNew()

    pick(dialog, 'Nội trú dài hạn')
    setStart(dialog, '20/11/2026')
    await pickRoom(dialog, 'Phòng đôi')
    const summary = within(dialog).getByRole('region', { name: 'Tóm tắt chi phí' })
    expect(await within(summary).findByText('5.000.000 đ/tháng')).toBeInTheDocument()
    expect(within(summary).getByText('Chọn loại phòng và kỳ tính phí lưu trú để tính tổng.')).toBeInTheDocument()
    for (const label of ['Mỗi tháng', 'Đặt cọc', 'Ứng trước tháng đầu', 'Chi phí ban đầu'])
      expect(within(summary).queryByText(label)).toBeNull()

    pick(dialog, 'Theo tháng')
    const row = (label) => within(summary).getByText(label).parentElement
    await vi.waitFor(() => expect(row('Chi phí ban đầu')).toHaveTextContent('22.000.000 đ'))
    expect(within(summary).queryByText('Chọn loại phòng và kỳ tính phí lưu trú để tính tổng.')).toBeNull()
  })

  // Tóm tắt cộng phí cố định (lưu trú, chăm sóc theo mức, phụ phí chăm sóc, buổi bán trú) theo kỳ của dòng: "Mỗi tháng",
  // "Mỗi ngày"; dịch vụ đi kèm tính theo lần chỉ hiện đơn giá, không cộng (chủ dự án duyệt 2026-11-29)
  it('tomTat_congPhiCoDinhTheoKy_khongCongDichVuDiKem', async () => {
    assessed('SPECIAL')
    api.on(
      'GET',
      '/services',
      json(200, [
        {
          id: 31,
          type: 'CARE',
          name: 'Chăm sóc cơ bản',
          careLevelCode: 'SPECIAL',
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        {
          id: 43,
          type: 'RESIDENCY_FEE',
          name: 'Phòng đôi theo ngày',
          roomTypeId: 1,
          billingPeriod: 'DAY',
          status: 'ACTIVE',
        },
        { id: 91, type: 'CARE_SUPPLEMENT', name: 'Nuôi ăn qua sonde', billingPeriod: 'MONTH', status: 'ACTIVE' },
        { id: 93, type: 'MEDICAL_ESCORT', name: 'Đưa đi khám', billingPeriod: 'OCCURRENCE', status: 'ACTIVE' },
        { id: 94, type: 'REHABILITATION', name: 'Phục hồi theo ngày', billingPeriod: 'DAY', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const price = (unitPrice) => json(200, [{ id: 1, unitPrice, effectiveFrom: '2026-01-01' }])
    api.on('GET', '/services/31/price-versions', price(5_000_000))
    api.on('GET', '/services/43/price-versions', price(180_000))
    api.on('GET', '/services/91/price-versions', price(1_500_000))
    api.on('GET', '/services/93/price-versions', price(200_000))
    api.on('GET', '/services/94/price-versions', price(70_000))
    const dialog = await openNew()

    pick(dialog, 'Nội trú ngắn ngày')
    setStart(dialog, '20/11/2026')
    pick(dialog, 'Theo ngày')
    await pickRoom(dialog, 'Phòng đôi')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Phụ phí chăm sóc' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dịch vụ đi kèm' }))
    pick(dialog, 'Chọn Nuôi ăn qua sonde')
    pick(dialog, 'Chọn Đưa đi khám')
    pick(dialog, 'Chọn Phục hồi theo ngày')

    const summary = within(dialog).getByRole('region', { name: 'Tóm tắt chi phí' })
    expect(await within(summary).findByText('200.000 đ/lần')).toBeInTheDocument()
    expect(await within(summary).findByText('70.000 đ/ngày')).toBeInTheDocument()
    const row = (label) => within(summary).getByText(label).parentElement
    await vi.waitFor(() => expect(row('Mỗi tháng')).toHaveTextContent('6.500.000 đ'))
    expect(row('Mỗi ngày')).toHaveTextContent('180.000 đ')
    expect(within(summary).queryByText('Mỗi lần')).toBeNull()
  })

  // Chi phí ban đầu = tiền cọc + ứng trước tháng đầu (chủ dự án chọn 2026-11-29, chỉ là số hiển thị): ứng trước là phí cố
  // định giá tháng (chăm sóc theo mức, phí lưu trú), không gồm phụ phí chăm sóc; Q-479: khoản cọc gồm cả phụ phí chăm sóc
  it('Q_479_chiPhiBanDau_cocGomPhuPhi_ungTruocKhongGom', async () => {
    assessed('SPECIAL')
    api.on(
      'GET',
      '/services',
      json(200, [
        {
          id: 32,
          type: 'CARE',
          name: 'Chăm sóc thường xuyên',
          careLevelCode: 'SPECIAL',
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        {
          id: 41,
          type: 'RESIDENCY_FEE',
          name: 'Phí phòng đôi',
          roomTypeId: 1,
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        { id: 91, type: 'CARE_SUPPLEMENT', name: 'Nuôi ăn qua sonde', billingPeriod: 'MONTH', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const price = (unitPrice) => json(200, [{ id: 1, unitPrice, effectiveFrom: '2026-01-01' }])
    api.on('GET', '/services/32/price-versions', price(8_000_000))
    api.on('GET', '/services/41/price-versions', price(6_000_000))
    api.on('GET', '/services/91/price-versions', price(1_500_000))
    const dialog = await openNew()

    pick(dialog, 'Nội trú dài hạn')
    setStart(dialog, '20/11/2026')
    pick(dialog, 'Theo tháng')
    await pickRoom(dialog, 'Phòng đôi')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Phụ phí chăm sóc' }))
    pick(dialog, 'Chọn Nuôi ăn qua sonde')

    const summary = within(dialog).getByRole('region', { name: 'Tóm tắt chi phí' })
    const row = (label) => within(summary).getByText(label).parentElement
    await vi.waitFor(() => expect(row('Mỗi tháng')).toHaveTextContent('15.500.000 đ'))
    expect(row('Đặt cọc')).toHaveTextContent('15.500.000 đ (tạm tính)')
    expect(row('Ứng trước tháng đầu')).toHaveTextContent('14.000.000 đ')
    expect(row('Chi phí ban đầu')).toHaveTextContent('29.500.000 đ')
  })

  // 004 FR-021: hợp đồng nội trú không bắt đầu sớm hơn giường đã phân bổ; báo ngay dưới ô ngày bắt đầu
  it('noiTru_ngayBatDauSomHonGiuong_baoNgayDuoiO', async () => {
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    api.on(
      'GET',
      '/bed-allocations',
      json(200, [
        {
          id: 4,
          status: 'FUTURE',
          plannedStartAt: '2026-11-25T01:00:00Z',
          location: { roomId: 1, area: 'Khu A', floor: 'Tầng 2', room: 'Phòng 201', bed: 'G2', label: 'P201 – G2' },
        },
      ]),
    )
    api.on('GET', '/rooms', json(200, [{ id: 1, roomTypeId: 1 }]))
    const dialog = await openNew()

    pick(dialog, 'Nội trú dài hạn')
    expect(await within(dialog).findByText('Phòng 201, G2 · Khu A – Tầng 2')).toBeInTheDocument()
    setStart(dialog, '20/11/2026')
    expect(
      within(dialog).getByText('Giường bắt đầu 25/11/2026; ngày bắt đầu hợp đồng không được sớm hơn (FR-021)'),
    ).toBeInTheDocument()
    setStart(dialog, '25/11/2026')
    expect(within(dialog).queryByText(/ngày bắt đầu hợp đồng không được sớm hơn/)).toBeNull()
  })

  // defaults (chủ dự án duyệt 2026-11-27): chép lại loại lưu trú, ngày bắt đầu, loại phòng đã ghi; kỳ tính phí không điền
  // sẵn; mức chăm sóc là mức hiện hành, chỉ đọc (Q-478)
  it('defaults_dienSanLoaiLuuTruNgayLoaiPhong_mucTheoDanhGia_khongDienKy', async () => {
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const dialog = await openNew({
      defaults: {
        residenceType: 'LONG_TERM_RESIDENTIAL',
        startDate: '2026-11-20',
        roomTypeId: 1,
      },
    })

    expect(within(dialog).getByRole('button', { name: 'Nội trú dài hạn' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByLabelText(/^Ngày bắt đầu/)).toHaveValue('20/11/2026')
    expect(await within(dialog).findByText('Chăm sóc thường xuyên (theo đánh giá đầu vào)')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Thường xuyên' })).toBeNull()
    expect(await within(roomGroup(dialog)).findByRole('button', { name: 'Phòng đôi' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(dialog).getByRole('button', { name: 'Theo tháng' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(dialog).queryByRole('button', { name: 'Không yêu cầu đặt cọc' })).toBeNull()
  })

  // Q-478: chưa có đánh giá đầu vào (chưa có mức hiện hành) thì không lưu được hợp đồng
  it('Q_478_chuaCoDanhGiaDauVao_khongLuuDuoc', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, currentCareLevel: null, careNeeds: [] }))
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const dialog = await openNew()

    expect(await within(dialog).findByText('Chưa có đánh giá đầu vào')).toBeInTheDocument()
    pick(dialog, 'Bán trú')
    setStart(dialog, '20/11/2026')
    pick(dialog, 'Theo buổi')
    save(dialog)
    expect(await within(dialog).findByText('Cần đánh giá đầu vào trước khi lập hợp đồng')).toBeInTheDocument()
    expect(api.calls('POST', '/contracts')).toHaveLength(0)
  })

  // Màn lập hợp đồng không hiện mô tả phí chăm sóc (danh sách việc của mức), chủ dự án bỏ 2026-12-08
  it('khongHienMoTaPhiChamSoc', async () => {
    api.on(
      'GET',
      '/services',
      json(200, [
        {
          id: 32,
          type: 'CARE',
          name: 'Chăm sóc thường xuyên',
          careLevelCode: 'REGULAR',
          includedTasks: 'Hỗ trợ tắm rửa\nTheo dõi chỉ số hằng ngày',
          status: 'ACTIVE',
        },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const dialog = await openNew()

    pick(dialog, 'Nội trú dài hạn')
    expect(await within(dialog).findByRole('list', { name: 'Theo mức chăm sóc, loại phòng' })).toBeInTheDocument()
    expect(within(dialog).queryByText('Hỗ trợ tắm rửa')).toBeNull()
    expect(within(dialog).queryByText(/Phí chăm sóc (đã )?gồm/)).toBeNull()
  })

  // Mục 15: đánh giá có nhu cầu chăm sóc thì khối Phụ phí chăm sóc mở sẵn, không chọn sẵn dòng nào (Q-307)
  // Q-509: phụ phí chăm sóc (sonde…) là việc y tế của Điều dưỡng, chỉ chọn được khi mức là Chăm sóc đặc biệt
  it('Q_509_mucKhongPhaiDacBiet_anPhuPhi_coGhiChu', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, currentCareLevel: 'REGULAR', careNeeds: ['Nuôi ăn qua sonde'] }))
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 91, type: 'CARE_SUPPLEMENT', name: 'Nuôi ăn qua sonde', billingPeriod: 'MONTH', status: 'ACTIVE' },
        { id: 81, type: 'REHABILITATION', name: 'Phục hồi chức năng', status: 'ACTIVE' },
      ]),
    )
    const dialog = await openNew()

    expect(await within(dialog).findByText(/chỉ chọn được khi mức chăm sóc/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Phụ phí chăm sóc' })).toBeNull()
    expect(within(dialog).queryByRole('button', { name: 'Chọn Nuôi ăn qua sonde' })).toBeNull()
  })

  it('muc15_coNhuCauChamSoc_moSanPhuPhi_khongChonSan', async () => {
    api.on('GET', '/residents/5', json(200, { id: 5, currentCareLevel: 'SPECIAL', careNeeds: ['Nuôi ăn qua sonde'] }))
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 91, type: 'CARE_SUPPLEMENT', name: 'Nuôi ăn qua sonde', billingPeriod: 'MONTH', status: 'ACTIVE' },
        { id: 81, type: 'REHABILITATION', name: 'Phục hồi chức năng', status: 'ACTIVE' },
      ]),
    )
    const dialog = await openNew()

    const supplement = await within(dialog).findByRole('button', { name: 'Chọn Nuôi ăn qua sonde' })
    expect(supplement).toHaveAttribute('aria-pressed', 'false')
    expect(within(dialog).getByRole('button', { name: 'Dịch vụ đi kèm' })).toHaveAttribute('aria-expanded', 'false')
    expect(within(dialog).queryByRole('button', { name: 'Chọn Phục hồi chức năng' })).toBeNull()
  })

  // Mục 16 (Q-479): giá ngày × số ngày hợp đồng (dưới 30 ngày), giá buổi × số buổi một tuần × 4
  it('muc16_cocTamTinh_giaNgayTheoSoNgay_giaBuoiTheoLich', async () => {
    assessed('BASIC')
    api.on(
      'GET',
      '/services',
      json(200, [
        {
          id: 31,
          type: 'CARE',
          name: 'Chăm sóc cơ bản',
          careLevelCode: 'BASIC',
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
        {
          id: 43,
          type: 'RESIDENCY_FEE',
          name: 'Phòng đôi theo ngày',
          roomTypeId: 1,
          billingPeriod: 'DAY',
          status: 'ACTIVE',
        },
        { id: 61, type: 'DAY_CARE_SESSION', name: 'Bán trú theo buổi', billingPeriod: 'SESSION', status: 'ACTIVE' },
      ]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    const price = (unitPrice) => json(200, [{ id: 1, unitPrice, effectiveFrom: '2026-01-01' }])
    api.on('GET', '/services/31/price-versions', price(5_000_000))
    api.on('GET', '/services/43/price-versions', price(180_000))
    api.on('GET', '/services/61/price-versions', price(200_000))
    const dialog = await openNew()
    const summary = within(dialog).getByRole('region', { name: 'Tóm tắt chi phí' })
    const row = (label) => within(summary).getByText(label).parentElement

    pick(dialog, 'Nội trú ngắn ngày')
    setStart(dialog, '20/11/2026')
    fireEvent.change(within(dialog).getByLabelText(/^Ngày kết thúc/), { target: { value: '29/11/2026' } })
    pick(dialog, 'Theo ngày')
    await pickRoom(dialog, 'Phòng đôi')
    // 5.000.000 + 180.000 × 10 ngày
    await vi.waitFor(() => expect(row('Đặt cọc')).toHaveTextContent('6.800.000 đ (tạm tính)'))

    pick(dialog, 'Bán trú')
    fireEvent.change(within(dialog).getByLabelText(/^Ngày kết thúc/), { target: { value: '' } })
    pick(dialog, 'Theo buổi')
    pick(dialog, 'Thêm ngày đến')
    pick(dialog, 'Thêm ngày đến')
    fireEvent.change(within(dialog).getByLabelText('Thứ trong tuần dòng 1'), { target: { value: '2' } })
    fireEvent.change(within(dialog).getByLabelText('Thứ trong tuần dòng 2'), { target: { value: '4' } })
    // 5.000.000 + 200.000 × 2 buổi × 4
    await vi.waitFor(() => expect(row('Đặt cọc')).toHaveTextContent('6.600.000 đ (tạm tính)'))
    // Kiểm thử bán trú 2026-12-09: ứng trước tháng đầu quy đổi giá buổi như backend (trước chỉ cộng 5.000.000)
    expect(row('Ứng trước tháng đầu')).toHaveTextContent('6.600.000 đ')
    expect(row('Chi phí ban đầu')).toHaveTextContent('13.200.000 đ')
  })

  // Q-479: hợp đồng đã lưu, chưa đổi gì thì Tóm tắt hiện khoản cọc hệ thống đã tính
  it('Q_479_suaNhap_chuaDoi_hienCocDaTinh', async () => {
    api.on(
      'GET',
      '/services',
      json(200, [
        {
          id: 32,
          type: 'CARE',
          name: 'Chăm sóc thường xuyên',
          careLevelCode: 'REGULAR',
          billingPeriod: 'MONTH',
          status: 'ACTIVE',
        },
      ]),
    )
    api.on(
      'GET',
      '/services/32/price-versions',
      json(200, [{ id: 1, unitPrice: 8_000_000, effectiveFrom: '2026-01-01' }]),
    )
    api.on('GET', '/room-types', json(200, ROOM_TYPES))
    api.on('GET', '/contracts/7', json(200, { id: 7 }, { ETag: '"3"' }))
    const contract = {
      id: 7,
      residentId: 5,
      residenceType: 'DAY_CARE',
      startDate: '2026-11-20',
      careLevel: 'REGULAR',
      residencyFeeBillingPeriod: 'MONTH',
      services: [{ serviceId: 32, inPackage: false }],
      depositAmount: 9_000_000,
    }
    render(<ContractSheet contract={contract} residentName="Nguyễn Thị Lan" onClose={() => {}} onDone={() => {}} />)
    const dialog = await screen.findByRole('dialog')
    const summary = within(dialog).getByRole('region', { name: 'Tóm tắt chi phí' })

    await vi.waitFor(() => expect(within(summary).getByText('Đặt cọc').parentElement).toHaveTextContent('9.000.000 đ'))
    expect(within(summary).queryByText(/tạm tính/)).toBeNull()
  })
})

function renderDetail(contract, props = {}) {
  render(
    <ContractDetail
      contract={{ id: 3, residentId: 5, contractNumber: 'HD-001', allowedCommands: [], ...contract }}
      residentName="Nguyễn Thị Lan"
      residentCode="NCT-0005"
      onChanged={() => {}}
      onEdit={() => {}}
      Title="h2"
      Description="p"
      {...props}
    />,
  )
}

describe('ContractDetail', () => {
  beforeEach(() => {
    api.on('GET', '/contracts/3/addenda', json(200, []))
  })

  // Thu tiền ban đầu: đã thu = sổ cọc + số dư (cọc và ứng trước tháng đầu thu cùng lúc, Q-483, Q-484)
  it('dauKhung_soHopDongTrangThai_dongPhuHoTenMa_datCocCanVaDaThu', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'NOT_SATISFIED', requiredAmount: 5_000_000 }))
    api.on('GET', '/residents/5/balance', json(200, { depositBalance: 5_000_000, balance: 1_000_000 }))
    renderDetail({ status: 'ACTIVE' })

    const title = screen.getByRole('heading', { name: /Hợp đồng HD-001/ })
    expect(within(title).getByText('Hiệu lực')).toBeInTheDocument()
    expect(screen.getByText('Nguyễn Thị Lan · NCT-0005')).toBeInTheDocument()
    expect(await screen.findByText('Cần cọc 5.000.000 đ · đã thu 6.000.000 đ')).toBeInTheDocument()
    expect(screen.queryByText(/Trường tài chính được ẩn/)).toBeNull()
    expect(screen.queryByText(/Kế toán xác nhận đặt cọc/)).toBeNull()
  })

  // Q-482: ghi nhận đã ký từ hợp đồng Nháp, ngày ký mặc định hôm nay
  it('ghiNhanDaKy_chiChonNguoiDaiDienConHieuLuc_ngayKyMacDinhHomNay', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on(
      'GET',
      '/residents/5/relationships',
      json(200, [
        { id: 1, status: 'ACTIVE', representative: true, familyMember: { id: 11, fullName: 'Trần Văn Đại' } },
        { id: 2, status: 'ACTIVE', representative: false, familyMember: { id: 12, fullName: 'Trần Thị Liên' } },
        { id: 4, status: 'ACTIVE', representative: true, familyMember: { id: 14, fullName: 'Trần Thị Hoa' } },
        { id: 3, status: 'ENDED', representative: true, familyMember: { id: 13, fullName: 'Trần Văn Cũ' } },
      ]),
    )
    renderDetail({ status: 'DRAFT', allowedCommands: ['record-signed'] }, { canUpdate: true })

    fireEvent.click(await screen.findByRole('button', { name: 'Nộp bản scan' }))
    const form = screen.getByRole('form', { name: 'Nộp bản scan hợp đồng đã ký' })
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
    expect(within(form).getByLabelText(/^Ngày ký/)).toHaveValue(today.split('-').reverse().join('/'))
    const representatives = await within(form).findByRole('radiogroup', { name: /Người đại diện ký/ })
    expect(within(representatives).getByRole('radio', { name: 'Trần Văn Đại' })).not.toBeChecked()
    expect(within(representatives).queryByRole('radio', { name: 'Trần Thị Liên' })).toBeNull()
    expect(within(representatives).queryByRole('radio', { name: 'Trần Văn Cũ' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất hợp đồng' }))
    expect(await within(form).findByText('Chọn người đại diện ký')).toBeInTheDocument()
    expect(within(form).getByText('Chọn bản scan hợp đồng đã ký')).toBeInTheDocument()
    fireEvent.change(within(form).getByLabelText(/^Ngày ký/), { target: { value: '01/01/2099' } })
    expect(within(form).getByText('Ngày ký không sau hôm nay')).toBeInTheDocument()
    expect(api.calls('POST', '/contracts/3/record-signed')).toHaveLength(0)
  })

  // Chủ dự án chọn 2026-12-01: chỉ một người đại diện Hiệu lực thì ghi sẵn tên, nộp bản scan xong bấm Hoàn tất hợp đồng
  it('nopBanScan_motNguoiDaiDien_ghiSanTen_hoanTat', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on(
      'GET',
      '/residents/5/relationships',
      json(200, [
        { id: 1, status: 'ACTIVE', representative: true, familyMember: { id: 11, fullName: 'Trần Văn Đại' } },
      ]),
    )
    api.on('POST', '/files', json(201, { fileId: 77 }))
    api.on('POST', '/contracts/3/record-signed', json(200, { contract: { id: 3, status: 'ACTIVE' }, warnings: [] }))
    const changed = vi.fn()
    renderDetail({ status: 'DRAFT', allowedCommands: ['record-signed'] }, { canUpdate: true, onChanged: changed })

    fireEvent.click(await screen.findByRole('button', { name: 'Nộp bản scan' }))
    const form = screen.getByRole('form', { name: 'Nộp bản scan hợp đồng đã ký' })
    expect(await within(form).findByText('Trần Văn Đại')).toBeInTheDocument()
    expect(within(form).queryByRole('radiogroup')).toBeNull()
    fireEvent.change(within(form).getByLabelText(/^Bản scan hợp đồng đã ký/), {
      target: { files: [new File(['x'], 'hd.pdf', { type: 'application/pdf' })] },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất hợp đồng' }))

    await vi.waitFor(() => expect(api.calls('POST', '/contracts/3/record-signed')).toHaveLength(1))
    expect(JSON.parse(api.calls('POST', '/contracts/3/record-signed')[0][1].body).signingRepresentativeId).toBe(11)
    await vi.waitFor(() => expect(changed).toHaveBeenCalledWith('Đã nộp bản scan, hợp đồng Hiệu lực'))
  })

  // FR-021: hợp đồng nội trú phải có giường đã phân bổ trước khi hoàn tất hợp đồng: thiếu thì khóa nút
  it('ghiNhanDaKy_noiTruChuaCoGiuong_khoaNutLuu', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on('GET', '/residents/5/relationships', json(200, []))
    api.on('GET', '/bed-allocations', json(200, []))
    api.on('GET', '/rooms', json(200, []))
    api.on('GET', '/room-types', json(200, []))
    renderDetail(
      {
        status: 'DRAFT',
        residenceType: 'LONG_TERM_RESIDENTIAL',
        startDate: '2026-11-20',
        allowedCommands: ['record-signed'],
      },
      { canUpdate: true },
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Nộp bản scan' }))
    expect(
      await screen.findByText('Chưa có giường phân bổ: chọn giường trước khi hoàn tất hợp đồng'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hoàn tất hợp đồng' })).toBeDisabled()
  })

  // Audit 2026-11-30: không có điều khoản khác chuẩn thì không có nút gửi duyệt; Nháp ghi cọc thu sau khi ký; form ký
  // có liên kết tải PDF
  it('audit_nhap_khongNutDuyetDieuKhoan_cocThuSauKhiKy_formKyCoTaiPdf', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'NOT_SATISFIED', requiredAmount: 5_000_000 }))
    api.on('GET', '/residents/5/balance', problem(404, 'NOT_FOUND'))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on('GET', '/residents/5/relationships', json(200, []))
    api.on('GET', '/contracts/3/document', json(200, {}))
    renderDetail(
      { status: 'DRAFT', allowedCommands: ['update', 'submit-terms-for-approval', 'record-signed', 'cancel'] },
      { canUpdate: true },
    )

    expect(await screen.findByText('Cần cọc 5.000.000 đ · Thu sau khi hoàn tất hợp đồng')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gửi duyệt điều khoản/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Nộp bản scan' }))
    const form = screen.getByRole('form', { name: 'Nộp bản scan hợp đồng đã ký' })
    fireEvent.click(within(form).getByRole('button', { name: 'Tải PDF' }))
    await vi.waitFor(() => expect(api.calls('GET', '/contracts/3/document')).toHaveLength(1))
  })

  it('audit_coDieuKhoanKhacChuan_hienNutGuiDuyet', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'NOT_SATISFIED' }))
    api.on(
      'GET',
      '/contracts/3/non-standard-terms',
      json(200, [
        { type: 'PRICE', description: 'Giá chăm sóc', standardValue: '3.000.000', proposedValue: '2.500.000' },
      ]),
    )
    renderDetail(
      { status: 'DRAFT', allowedCommands: ['submit-terms-for-approval', 'record-signed'] },
      { canUpdate: true },
    )

    expect(await screen.findByRole('button', { name: /Gửi duyệt điều khoản/ })).toBeInTheDocument()
  })

  // Q-482: không còn Gửi ký; Hành chính tải PDF hợp đồng Nháp để in, ký
  it('taiPdfHopDong_khongConGuiKy', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on('GET', '/contracts/3/document', json(200, {}))
    renderDetail(
      { status: 'DRAFT', allowedCommands: ['update', 'submit-terms-for-approval', 'record-signed', 'cancel'] },
      { canUpdate: true },
    )

    expect(screen.queryByRole('button', { name: 'Gửi ký' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Trả về nháp' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tải PDF hợp đồng' }))
    await vi.waitFor(() => expect(api.calls('GET', '/contracts/3/document')).toHaveLength(1))
    await vi.waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled())
  })

  // kiểm thử BF-01 2026-12-10: hợp đồng Hiệu lực xem lại được bản scan đã ký
  it('hopDongHieuLuc_xemBanScan', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    window.open = vi.fn()
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on('GET', '/files/77', json(200, {}))
    renderDetail({ status: 'ACTIVE', allowedCommands: [], scanFileId: 77 }, { canUpdate: true })

    fireEvent.click(screen.getByRole('button', { name: 'Xem bản scan' }))
    await vi.waitFor(() => expect(window.open).toHaveBeenCalledWith('blob:x', '_blank', 'noopener'))
  })

  // Nháp chưa đạt điều kiện ký: backend 409, khung hiện lỗi
  it('taiPdfHopDong_chuaDatDieuKien_hienLoi', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on('GET', '/contracts/3/document', problem(409, 'CONDITION_NOT_MET'))
    renderDetail({ status: 'DRAFT', allowedCommands: ['record-signed', 'cancel'] }, { canUpdate: true })

    fireEvent.click(screen.getByRole('button', { name: 'Tải PDF hợp đồng' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  // 4b (chủ dự án duyệt 2026-11-21): khung chi tiết ghi loại phòng và các dịch vụ đăng ký bằng tên; Chi phí có đơn giá,
  // "Mỗi tháng"
  it('hienLoaiPhongVaChiPhiBangTen_donGiaMoiThang', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on('GET', '/room-types', json(200, [{ id: 101, name: 'Phòng 2 giường', status: 'ACTIVE' }]))
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 7, type: 'CARE', name: 'Chăm sóc cơ bản', billingPeriod: 'MONTH' },
        { id: 8, type: 'RESIDENCY_FEE', name: 'Phí phòng 2 giường', roomTypeId: 101, billingPeriod: 'MONTH' },
        { id: 9, type: 'REHABILITATION', name: 'Phục hồi chức năng', billingPeriod: 'SESSION' },
      ]),
    )
    const price = (unitPrice) => json(200, [{ id: 1, unitPrice, effectiveFrom: '2026-01-01' }])
    api.on('GET', '/services/7/price-versions', price(5_000_000))
    api.on('GET', '/services/8/price-versions', price(4_000_000))
    api.on('GET', '/services/9/price-versions', price(150_000))
    renderDetail({
      status: 'DRAFT',
      residenceType: 'LONG_TERM_RESIDENTIAL',
      startDate: '2026-11-20',
      roomTypeId: 101,
      services: [
        { serviceId: 7, inPackage: false },
        { serviceId: 8, inPackage: false },
        { serviceId: 9, inPackage: false },
      ],
    })

    expect(await screen.findByText('Phòng 2 giường')).toBeInTheDocument()
    const costs = screen.getByRole('region', { name: 'Chi phí' })
    expect(await within(costs).findByText('Chăm sóc cơ bản')).toBeInTheDocument()
    expect(within(costs).getByText('Phí phòng 2 giường')).toBeInTheDocument()
    expect(await within(costs).findByText('150.000 đ/buổi')).toBeInTheDocument()
    expect(await within(costs).findByText('9.000.000 đ')).toBeInTheDocument()
    expect(within(costs).getByText('Mỗi tháng')).toBeInTheDocument()
  })

  // Chi phí ban đầu ở khung chi tiết (chủ dự án chọn 2026-11-29, như form lập): ứng trước tháng đầu là phí cố định giá
  // tháng không gồm phụ phí chăm sóc; chi phí ban đầu = khoản cần đặt cọc + ứng trước
  it('chiTiet_chiPhiBanDau_cocCongUngTruoc', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'NOT_SATISFIED', requiredAmount: 9_000_000 }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on('GET', '/room-types', json(200, [{ id: 101, name: 'Phòng 2 giường', status: 'ACTIVE' }]))
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 7, type: 'CARE', name: 'Chăm sóc cơ bản', billingPeriod: 'MONTH' },
        { id: 8, type: 'RESIDENCY_FEE', name: 'Phí phòng 2 giường', roomTypeId: 101, billingPeriod: 'MONTH' },
        { id: 91, type: 'CARE_SUPPLEMENT', name: 'Nuôi ăn qua sonde', billingPeriod: 'MONTH' },
      ]),
    )
    const price = (unitPrice) => json(200, [{ id: 1, unitPrice, effectiveFrom: '2026-01-01' }])
    api.on('GET', '/services/7/price-versions', price(5_000_000))
    api.on('GET', '/services/8/price-versions', price(4_000_000))
    api.on('GET', '/services/91/price-versions', price(1_000_000))
    renderDetail({
      status: 'ACTIVE',
      residenceType: 'LONG_TERM_RESIDENTIAL',
      startDate: '2026-11-20',
      roomTypeId: 101,
      services: [
        { serviceId: 7, inPackage: false },
        { serviceId: 8, inPackage: false },
        { serviceId: 91, inPackage: false },
      ],
    })

    const costs = await screen.findByRole('region', { name: 'Chi phí' })
    const row = (label) => within(costs).getByText(label).parentElement
    await vi.waitFor(() => expect(row('Chi phí ban đầu')).toHaveTextContent('18.000.000 đ'))
    expect(row('Ứng trước tháng đầu')).toHaveTextContent('9.000.000 đ')
    expect(row('Mỗi tháng')).toHaveTextContent('10.000.000 đ')
  })

  // Bán trú giá buổi: "Mỗi buổi" chỉ cộng buổi bán trú, không cộng phục hồi tính theo buổi (dịch vụ đi kèm); chăm sóc theo
  // mức vẫn ở "Mỗi tháng" (chủ dự án duyệt 2026-11-29)
  it('banTruGiaBuoi_moiBuoiChiCongBuoiBanTru', async () => {
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on(
      'GET',
      '/services',
      json(200, [
        { id: 7, type: 'CARE', name: 'Chăm sóc cơ bản', billingPeriod: 'MONTH' },
        { id: 61, type: 'DAY_CARE_SESSION', name: 'Bán trú theo buổi', billingPeriod: 'SESSION' },
        { id: 9, type: 'REHABILITATION', name: 'Phục hồi chức năng', billingPeriod: 'SESSION' },
      ]),
    )
    const price = (unitPrice) => json(200, [{ id: 1, unitPrice, effectiveFrom: '2026-01-01' }])
    api.on('GET', '/services/7/price-versions', price(3_000_000))
    api.on('GET', '/services/61/price-versions', price(250_000))
    api.on('GET', '/services/9/price-versions', price(150_000))
    renderDetail({
      status: 'DRAFT',
      residenceType: 'DAY_CARE',
      startDate: '2026-11-20',
      arrivalSchedule: [
        { dayOfWeek: 5, date: null, arrivalTime: '07:30', departureTime: '16:30' },
        { dayOfWeek: 1, date: null, arrivalTime: '07:30', departureTime: '16:30' },
      ],
      services: [
        { serviceId: 7, inPackage: false },
        { serviceId: 61, inPackage: false },
        { serviceId: 9, inPackage: false },
      ],
    })

    // Kiểm thử bán trú 2026-12-09: chi tiết hợp đồng hiện lịch đến đã thỏa thuận
    expect(await screen.findByText('Lịch đến')).toBeInTheDocument()
    expect(screen.getByText('Lịch đến').parentElement).toHaveTextContent('Thứ Hai')
    expect(screen.getByText('Lịch đến').parentElement).toHaveTextContent('Thứ Sáu')
    const costs = await screen.findByRole('region', { name: 'Chi phí' })
    expect(await within(costs).findByText('150.000 đ/buổi')).toBeInTheDocument()
    const row = (label) => within(costs).getByText(label).parentElement
    await vi.waitFor(() => expect(row('Mỗi buổi')).toHaveTextContent('250.000 đ'))
    expect(row('Mỗi tháng')).toHaveTextContent('3.000.000 đ')
  })
})
