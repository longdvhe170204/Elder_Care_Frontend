import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { AdmissionWorkspacePage } from './AdmissionWorkspacePage'

// Hồ sơ tiếp nhận (chủ dự án duyệt 2026-11-17, đề xuất A): một màn cho một lượt tiếp nhận theo BF-01; trạng thái từng
// bước lấy từ tiến trình và điều kiện của 004 (FR-003, FR-004), nút mở đúng form tại chỗ. Màn chỉ hiện trạng thái đã ghi,
// không tự làm bước thay người (Q-306, Q-307). Bố cục một cột, bộ lọc chip (chủ dự án duyệt 2026-11-26); form các bước mở
// popup (audit 2026-11-27).

let api

const APPLICATION = {
  id: 7,
  residentId: 5,
  applicationDate: '2026-11-12',
  desiredResidenceType: 'LONG_TERM_RESIDENTIAL',
  expectedCareLevel: 'REGULAR',
  desiredAdmissionDate: '2026-11-20',
  status: 'IN_PROGRESS',
  admissionOpinion: [],
}

const CONDITIONS = {
  conditions: [
    { code: 'ADM_A_ASSESSMENT', name: 'Đánh giá đầu vào còn hạn', status: 'MET' },
    { code: 'ADM_B_CONTRACT', name: 'Hợp đồng Hiệu lực', status: 'NOT_MET' },
    { code: 'ADM_C_DEPOSIT', name: 'Đặt cọc', status: 'NOT_MET' },
    { code: 'ADM_D_BED', name: 'Giường đã về Trống', status: 'MET' },
    { code: 'ADM_E_CONTRACT_LEVEL', name: 'Mức hợp đồng trùng mức đánh giá', status: 'MET' },
    { code: 'ADM_F_CONTACTS', name: 'Liên hệ chính, người đại diện', status: 'MET' },
  ],
  warnings: [],
  admissionOpinion: {
    id: 1,
    opinion: 'AGREE',
    source: { type: 'RESIDENT' },
    recordedAt: '2026-11-12T03:00:00Z',
  },
}

const RESIDENT = {
  id: 5,
  profileCode: 'NCT-2026-009003',
  status: 'ADMISSION_IN_PROGRESS',
  currentCareLevel: 'REGULAR',
  personalInfo: { fullName: 'Lê Thị Cúc', gender: 'FEMALE' },
  allowedCommands: ['COMPLETE_ADMISSION'],
}

const met = (codes) => ({
  ...CONDITIONS,
  conditions: CONDITIONS.conditions.map((c) => (codes.includes(c.code) ? { ...c, status: 'MET' } : c)),
})

const permissions = (...pairs) =>
  json(
    200,
    pairs.map(([fn, operation]) => ({ function: fn, operation })),
  )

beforeEach(() => {
  api = mockRoutes()
  api.on(
    'GET',
    '/me/permissions',
    permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['ADMISSION_CONTRACT_DEPOSIT', 'CREATE']),
  )
  api.on('GET', '/admission-applications/7', json(200, APPLICATION, { ETag: '"2"' }))
  api.on('GET', '/admission-applications/7/admission-conditions', json(200, CONDITIONS))
  api.on('GET', '/residents/5', json(200, RESIDENT))
  api.on('GET', '/residents/5/initial-health-record', json(200, { residentId: 5 }))
  api.on('GET', '/contracts', json(200, []))
  // Bước theo module khác (đối chiếu thuốc, khai báo cư trú, kế hoạch chăm sóc): mặc định không có quyền xem
  for (const path of ['medication-reconciliations', 'prescriptions', 'residence-registrations', 'care-plans'])
    api.on('GET', `/residents/5/${path}`, problem(403, 'PERMISSION_DENIED'))
})

function renderPage(onNavigate = vi.fn()) {
  render(
    <PermissionsProvider>
      <AdmissionWorkspacePage id={7} onNavigate={onNavigate} />
    </PermissionsProvider>,
  )
  return onNavigate
}

const heading = () => screen.findByRole('heading', { level: 1, name: 'Tiếp nhận Lê Thị Cúc' })
// Danh sách bước (mục 1: không còn bộ lọc, luôn hiện đủ các bước)
async function showSteps() {
  await heading()
  return screen.getByRole('list', { name: 'Các bước tiếp nhận' })
}

const step = (steps, name) => within(steps).getByRole('listitem', { name })

// Mục 14: bước trước chưa xong thì có hộp nhắc; bấm "Vẫn tiếp tục" để làm tiếp bước vừa bấm
function goOnIfReminded() {
  const go = screen.queryByRole('button', { name: 'Vẫn tiếp tục' })
  if (go) fireEvent.click(go)
}

describe('AdmissionWorkspacePage', () => {
  // Chủ dự án 2026-11-27: đầu màn chỉ còn "Tiếp nhận <họ tên>", bỏ hai dòng phụ. Mục 1 việc để sau BF-01 (chủ dự án chốt
  // 2026-11-30): bỏ thanh tiến độ và bốn chip lọc; 13 bước đánh số theo thứ tự làm
  it('muc1_khongConTienDo_khongConBoLoc_13BuocDanhSoTheoThuTu', async () => {
    renderPage()

    const steps = await showSteps()
    expect(screen.queryByText(/Lượt /)).toBeNull()
    expect(screen.queryByRole('region', { name: 'Tiến độ tiếp nhận' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Lọc bước' })).toBeNull()
    expect(screen.getByText(/Bước bắt buộc trước khi hoàn tất tiếp nhận/)).toBeInTheDocument()
    const rows = within(steps).getAllByRole('listitem', { name: /./ }).filter((li) => li.getAttribute('aria-label'))
    expect(rows.map((li) => li.getAttribute('aria-label'))).toEqual([
      'Hồ sơ người cao tuổi và lượt đăng ký',
      'Người thân: liên hệ chính, người đại diện',
      'Ý kiến của người cao tuổi về việc vào ở',
      'Bản đồng ý chia sẻ dữ liệu',
      'Hồ sơ sức khỏe ban đầu',
      'Nguyện vọng cuối đời, nguyện vọng khi điều trị',
      'Đánh giá đầu vào và mức chăm sóc',
      'Phân bổ giường',
      'Hợp đồng',
      'Thu tiền ban đầu',
      'Nhập thuốc đang dùng',
      'Khai báo cư trú',
      'Kế hoạch chăm sóc',
    ])
    expect(within(rows[0]).getByText('1.')).toBeInTheDocument()
    expect(within(rows[12]).getByText('13.')).toBeInTheDocument()
  })

  it('motNutChinh_buocNguoiKhacChiGhiChoVaiTro', async () => {
    renderPage()

    const steps = await showSteps()
    const contract = step(steps, 'Hợp đồng')
    expect(within(contract).getByRole('button', { name: 'Lập hợp đồng' })).toBeInTheDocument()
    expect(within(contract).getByLabelText('bắt buộc')).toBeInTheDocument()
    const deposit = step(steps, 'Thu tiền ban đầu')
    expect(within(deposit).getByText('Chờ Kế toán')).toBeInTheDocument()
    expect(within(deposit).queryByRole('button')).toBeNull()
  })

  // Chủ dự án 2026-12-07: hồ sơ ở bước tiếp nhận mở popup giữa màn; Cập nhật thông tin, các phần mở ngay trong popup đó,
  // không chồng thêm khung thứ hai
  it('hoSo_moPopupGiuaMan_capNhatThongTinTrongCungPopup', async () => {
    api.on(
      'GET',
      '/residents/5',
      json(
        200,
        {
          ...RESIDENT,
          personalInfo: { fullName: 'Lê Thị Cúc', gender: 'FEMALE', dateOfBirth: '1940-01-01' },
          allowedCommands: ['UPDATE_PERSONAL_INFO'],
        },
        { ETag: '"1"' },
      ),
    )
    api.on('GET', '/residents/5/linked-profiles', json(200, []))
    renderPage()
    const steps = await showSteps()
    fireEvent.click(within(step(steps, 'Hồ sơ người cao tuổi và lượt đăng ký')).getByRole('button', { name: 'Hồ sơ người cao tuổi và lượt đăng ký' }))
    const popup = await screen.findByRole('dialog')
    expect(popup).toHaveAttribute('data-side', 'center')
    fireEvent.click(await within(popup).findByRole('button', { name: 'Cập nhật thông tin' }))
    expect(await within(popup).findByLabelText('Họ tên')).toHaveValue('Lê Thị Cúc')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    // Hủy thì về lại hồ sơ trong cùng popup
    fireEvent.click(within(popup).getByRole('button', { name: 'Hủy' }))
    expect(await within(popup).findByRole('button', { name: 'Cập nhật thông tin' })).toBeInTheDocument()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })

  // Q-478: chưa có đánh giá đầu vào (chưa có mức hiện hành) thì backend chặn lập hợp đồng; web khóa nút, ghi rõ lý do
  it('muc1_chuaCoDanhGiaDauVao_khoaLapHopDong', async () => {
    api.on('GET', '/residents/5', json(200, { ...RESIDENT, currentCareLevel: null }))
    renderPage()

    const contract = step(await showSteps(), 'Hợp đồng')
    expect(within(contract).queryByRole('button', { name: 'Lập hợp đồng' })).toBeNull()
    expect(within(contract).getByRole('button', { name: 'Cần đánh giá đầu vào trước' })).toBeDisabled()
  })

  // Mục 14: bước trước chưa xong thì nhắc, không chặn; "Vẫn tiếp tục" mở đúng form của bước
  it('muc14_buocTruocChuaXong_hopNhacVanTiepTuc', async () => {
    api.on('GET', '/residents/5/initial-health-record', problem(404, 'NOT_FOUND'))
    api.on(
      'GET',
      '/residents/5',
      json(200, { ...RESIDENT, allowedCommands: ['COMPLETE_ADMISSION', 'WRITE_INITIAL_HEALTH_RECORD'] }),
    )
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, { ...CONDITIONS, warnings: [{ code: 'MISSING_CONSENT', description: 'Chưa có bản đồng ý' }] }),
    )
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Ghi sức khỏe ban đầu' }))
    const remind = await screen.findByRole('dialog', { name: 'Còn bước trước chưa xong' })
    expect(within(remind).getByText('4. Bản đồng ý chia sẻ dữ liệu')).toBeInTheDocument()
    fireEvent.click(within(remind).getByRole('button', { name: 'Quay lại' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(screen.getByRole('button', { name: 'Ghi sức khỏe ban đầu' }))
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Còn bước trước chưa xong' })).getByRole('button', {
        name: 'Vẫn tiếp tục',
      }),
    )
    expect(await screen.findByRole('heading', { name: 'Sức khỏe ban đầu của Lê Thị Cúc' })).toBeInTheDocument()
  })

  // Chủ dự án chọn 2026-11-29 (phương án B): tờ rộng hết khung, từ 1280px các giai đoạn xếp lưới hai cột; bộ lọc chỉ còn
  // một giai đoạn thì giữ một cột
  it('BF_01_giaiDoanHaiCotTuManRong', async () => {
    renderPage()
    const all = await showSteps()
    expect(all.className).toMatch(/xl:grid-cols-2/)
    expect(document.querySelector('.max-w-4xl')).toBeNull()
  })

  it('tatCa_cacBuocChiaTheoGiaiDoan_moiBuocMangTrangThaiCuaDieuKien', async () => {
    renderPage()

    const steps = await showSteps()
    expect(within(steps).getByText('Giường, hợp đồng, đặt cọc, thuốc')).toBeInTheDocument()
    expect(within(step(steps, 'Phân bổ giường')).getByText('Xong')).toBeInTheDocument()
    expect(within(step(steps, 'Bản đồng ý chia sẻ dữ liệu')).getByText('Xong')).toBeInTheDocument()
    expect(within(step(steps, 'Khai báo cư trú')).getByText('Sau tiếp nhận')).toBeInTheDocument()
    // Bỏ nhóm "Hoàn tất tiếp nhận" (2026-11-18): không có dòng Hoàn tất, phiếu đối chiếu thuốc trong các bước
    expect(within(steps).queryByText('Hoàn tất tiếp nhận')).toBeNull()
    expect(within(steps).queryByText(/Phiếu đối chiếu thuốc/)).toBeNull()
  })

  // Dòng chưa đạt mang mã của module sở hữu (001, 003, 012), không phải mã cố định ADM_A, ADM_D, ADM_F của dòng đạt
  it('FR_004_dieuKienChuaDat_maCuaModuleSoHuu_buocVanBaoChuaDat', async () => {
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, {
        ...CONDITIONS,
        conditions: [
          {
            code: 'INITIAL_ASSESSMENT_NOT_CONFIRMED',
            name: 'Chưa có đánh giá đầu vào',
            status: 'NOT_MET',
            module: 'M01',
          },
          { code: 'ADM_B_CONTRACT', name: 'Hợp đồng Hiệu lực', status: 'MET', module: 'M02' },
          { code: 'ADM_C_DEPOSIT', name: 'Đặt cọc', status: 'MET', module: 'M11' },
          { code: 'RESERVED_BED_NOT_READY', name: 'Giường đặt trước chưa sẵn sàng', status: 'NOT_MET', module: 'M03' },
          { code: 'ADM_E_CONTRACT_LEVEL', name: 'Mức hợp đồng', status: 'MET', module: 'M02' },
          { code: 'DBR_02', name: 'Chưa có người đại diện', status: 'NOT_MET', module: 'M10' },
        ],
      }),
    )
    renderPage()

    const steps = await showSteps()
    expect(within(step(steps, 'Đánh giá đầu vào và mức chăm sóc')).getByText('Chờ Bác sĩ')).toBeInTheDocument()
    expect(within(step(steps, 'Phân bổ giường')).getByText('Chờ Hành chính, Trưởng tầng')).toBeInTheDocument()
    expect(
      within(step(steps, 'Người thân: liên hệ chính, người đại diện')).getByText('Chờ Hành chính'),
    ).toBeInTheDocument()
  })

  // Form các bước mở popup tại chỗ; đóng là về thẳng màn này (chủ dự án yêu cầu 2026-11-18)
  it.each([
    ['Ghi bản đồng ý', 'Bản đồng ý của Lê Thị Cúc'],
    ['Ghi sức khỏe ban đầu', 'Sức khỏe ban đầu của Lê Thị Cúc'],
    ['Ghi nguyện vọng', 'Ghi nguyện vọng: Lê Thị Cúc'],
    ['Đánh giá đầu vào', 'Đánh giá: Lê Thị Cúc'],
  ])('buoc_%s_moPopupTaiCho_dongThiVeManTiepNhan', async (button, title) => {
    api.on(
      'GET',
      '/residents/5',
      json(200, {
        ...RESIDENT,
        allowedCommands: [
          'COMPLETE_ADMISSION',
          'RECORD_CONSENT',
          'WRITE_INITIAL_HEALTH_RECORD',
          'RECORD_END_OF_LIFE_WISH',
          'CREATE_ASSESSMENT',
        ],
      }),
    )
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, {
        ...CONDITIONS,
        conditions: CONDITIONS.conditions.map((c) => (c.code === 'ADM_A_ASSESSMENT' ? { ...c, status: 'NOT_MET' } : c)),
        warnings: [
          { code: 'MISSING_CONSENT', description: 'Chưa có bản đồng ý' },
          { code: 'MISSING_END_OF_LIFE_WISH', description: 'Chưa có nguyện vọng cuối đời' },
        ],
      }),
    )
    api.on('GET', '/residents/5/initial-health-record', problem(404, 'NOT_FOUND'))
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: button }))
    const go = screen.queryByRole('button', { name: 'Vẫn tiếp tục' })
    if (go) fireEvent.click(go)
    const dialog = await screen.findByRole('dialog', { name: (n) => n !== 'Còn bước trước chưa xong' })
    expect(await within(dialog).findByRole('heading', { name: title })).toBeInTheDocument()
    expect(within(dialog).queryByText('Các phần của hồ sơ')).toBeNull()
    fireEvent.keyDown(dialog, { key: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('heading', { level: 1, name: 'Tiếp nhận Lê Thị Cúc' })).toBeInTheDocument()
  })

  // Ghi nguyện vọng: popup giữa màn có hai chip, chọn sẵn phiếu còn thiếu (chủ dự án yêu cầu 2026-11-30)
  it('ghiNguyenVong_popupHaiChip_daCoCuoiDoi_chonSanKhiDieuTri', async () => {
    api.on(
      'GET',
      '/residents/5',
      json(200, {
        ...RESIDENT,
        hasEndOfLifeWish: true,
        hasTreatmentWish: false,
        allowedCommands: ['COMPLETE_ADMISSION', 'RECORD_END_OF_LIFE_WISH', 'RECORD_TREATMENT_WISH'],
      }),
    )
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, { ...CONDITIONS, warnings: [{ code: 'MISSING_TREATMENT_WISH', description: 'Chưa có nguyện vọng khi điều trị' }] }),
    )
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nguyện vọng' }))
    goOnIfReminded()
    const dialog = await screen.findByRole('dialog', { name: 'Ghi nguyện vọng: Lê Thị Cúc' })
    const tabs = within(dialog).getByRole('tablist', { name: 'Phiếu nguyện vọng' })
    expect(within(tabs).getByRole('tab', { name: /Khi điều trị/ })).toHaveAttribute('aria-selected', 'true')
    expect(within(tabs).getByRole('tab', { name: /Cuối đời/ })).toHaveAttribute('aria-selected', 'false')
  })

  // Form ghi phiếu nằm ngay trong popup: chưa có phiếu thì hiện sẵn, không qua nút "Ghi phiếu nguyện vọng" (2026-11-30)
  it('ghiNguyenVong_chuaCoPhieu_formNamNgayTrongPopup', async () => {
    api.on(
      'GET',
      '/residents/5',
      json(200, {
        ...RESIDENT,
        hasEndOfLifeWish: false,
        hasTreatmentWish: false,
        allowedCommands: ['COMPLETE_ADMISSION', 'RECORD_END_OF_LIFE_WISH', 'RECORD_TREATMENT_WISH'],
      }),
    )
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, { ...CONDITIONS, warnings: [{ code: 'MISSING_END_OF_LIFE_WISH', description: 'Chưa có nguyện vọng cuối đời' }] }),
    )
    api.on('GET', '/residents/5/end-of-life-wishes', json(200, { hasEndOfLifeWish: false, current: null, history: [], hiddenFields: [] }))
    api.on('GET', '/residents/5/treatment-wishes', json(200, { active: null, history: [], hiddenFields: [] }))
    api.on('GET', '/residents/5/family-contacts', json(200, []))
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nguyện vọng' }))
    goOnIfReminded()
    const dialog = await screen.findByRole('dialog', { name: 'Ghi nguyện vọng: Lê Thị Cúc' })
    const eol = within(dialog).getByRole('tabpanel', { name: 'Nguyện vọng cuối đời' })
    expect(await within(eol).findByRole('form', { name: 'Ghi phiếu nguyện vọng cuối đời' })).toBeInTheDocument()
    expect(within(eol).getByRole('button', { name: 'Lưu phiếu' })).toBeInTheDocument()
    expect(within(eol).queryByRole('button', { name: 'Ghi phiếu nguyện vọng' })).toBeNull()
    expect(within(eol).queryByRole('button', { name: 'Hủy' })).toBeNull()
    // không mở thêm khung thứ hai
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })

  // Đủ bước bắt buộc thì chân màn có nút Hoàn tất tiếp nhận, mở popup tại chỗ xem trước điều kiện (audit 2026-11-27)
  it('duBuocBatBuoc_hoanTatTiepNhanMoPopup_xemTruocDieuKien', async () => {
    api.on('GET', '/admission-applications/7/admission-conditions', json(200, met(['ADM_B_CONTRACT', 'ADM_C_DEPOSIT'])))
    api.on('GET', '/residents/5/conditions/COMPLETE_ADMISSION', json(200, []))
    renderPage()

    const footer = await screen.findByRole('region', { name: 'Hoàn tất tiếp nhận' })
    fireEvent.click(within(footer).getByRole('button', { name: 'Hoàn tất tiếp nhận' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Hoàn tất tiếp nhận' })).toBeInTheDocument()
    await waitFor(() => expect(api.calls('GET', '/residents/5/conditions/COMPLETE_ADMISSION')).toHaveLength(1))
  })

  it('conBuocBatBuoc_khongCoNutHoanTat', async () => {
    renderPage()
    await heading()
    expect(screen.queryByRole('region', { name: 'Hoàn tất tiếp nhận' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hoàn tất tiếp nhận' })).toBeNull()
  })

  it('004_T114_capNhatDangKy_moFormNgayTrenMan', async () => {
    api.on(
      'GET',
      '/me/permissions',
      permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['ADMISSION_CONTRACT_DEPOSIT', 'UPDATE']),
    )
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật đăng ký' }))
    expect(await screen.findByRole('heading', { name: 'Cập nhật đăng ký tiếp nhận' })).toBeInTheDocument()
  })

  it('FR_004a_ghiYKien_guiNguonVaYKien', async () => {
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, { ...CONDITIONS, admissionOpinion: null }),
    )
    api.on('POST', '/admission-applications/7/admission-opinion', json(201, { id: 2, opinion: 'AGREE' }))
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Ghi ý kiến' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Ý kiến của Lê Thị Cúc về việc vào ở' })).toBeInTheDocument()
    fireEvent.click(
      within(within(dialog).getByRole('group', { name: 'Nguồn' })).getByRole('button', { name: 'Người cao tuổi' }),
    )
    fireEvent.click(
      within(within(dialog).getByRole('group', { name: 'Ý kiến' })).getByRole('button', { name: 'Đồng ý' }),
    )
    // Q-475: người cao tuổi tự nói Đồng ý thì bắt buộc bản ký hoặc điểm chỉ
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ý kiến' }))
    expect(await within(dialog).findByText('Chọn tệp bản ký hoặc điểm chỉ')).toBeInTheDocument()
    expect(api.calls('POST', '/admission-applications/7/admission-opinion')).toHaveLength(0)

    api.on('POST', '/files', json(201, { fileId: 55 }))
    const signed = new File(['x'], 'ban-ky.pdf', { type: 'application/pdf' })
    fireEvent.change(within(dialog).getByLabelText(/Bản ký hoặc điểm chỉ/), { target: { files: [signed] } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ý kiến' }))

    await waitFor(() => expect(api.calls('POST', '/admission-applications/7/admission-opinion')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/admission-applications/7/admission-opinion')[0][1].body)
    expect(body).toEqual({ opinion: 'AGREE', source: { type: 'RESIDENT' }, evidenceFileId: 55 })
  })

  // Q-475: nguồn khác hoặc Không bày tỏ được thì bắt buộc ghi hoàn cảnh và người chứng kiến, tệp không bắt buộc
  it('Q_475_khongBayToDuoc_batBuocGhiHoanCanh', async () => {
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, { ...CONDITIONS, admissionOpinion: null }),
    )
    api.on('POST', '/admission-applications/7/admission-opinion', json(201, { id: 3, opinion: 'UNABLE_TO_EXPRESS' }))
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Ghi ý kiến' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(
      within(within(dialog).getByRole('group', { name: 'Nguồn' })).getByRole('button', { name: 'Nhân viên quan sát' }),
    )
    fireEvent.click(
      within(within(dialog).getByRole('group', { name: 'Ý kiến' })).getByRole('button', { name: 'Không bày tỏ được' }),
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ý kiến' }))
    expect(await within(dialog).findByText('Ghi hoàn cảnh ghi nhận và người chứng kiến')).toBeInTheDocument()

    fireEvent.change(within(dialog).getByLabelText(/Hoàn cảnh ghi nhận, người chứng kiến/), {
      target: { value: 'Cụ không nói được, Điều dưỡng Lan chứng kiến' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ý kiến' }))

    await waitFor(() => expect(api.calls('POST', '/admission-applications/7/admission-opinion')).toHaveLength(1))
    const body = JSON.parse(api.calls('POST', '/admission-applications/7/admission-opinion')[0][1].body)
    expect(body).toEqual({
      opinion: 'UNABLE_TO_EXPRESS',
      source: { type: 'OBSERVING_STAFF' },
      note: 'Cụ không nói được, Điều dưỡng Lan chứng kiến',
    })
    expect(api.calls('POST', '/files')).toHaveLength(0)
  })

  it('nguoiThanChuaXong_ghiNguoiThanMoManSoHuuChonSanNguoiCaoTuoi', async () => {
    api.on(
      'GET',
      '/me/permissions',
      permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['FAMILY_MEMBER_PERMISSION', 'CREATE']),
    )
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, {
        ...CONDITIONS,
        conditions: CONDITIONS.conditions.map((c) => (c.code === 'ADM_F_CONTACTS' ? { ...c, status: 'NOT_MET' } : c)),
      }),
    )
    const onNavigate = renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Ghi người thân' }))
    expect(onNavigate).toHaveBeenCalledWith('family-members', { residentId: 5, openAdd: true })
  })

  it('F10_F11_luotDaTiepNhan_ghiTrangThaiLuot_yKienTuLuotDangKy_dieuKienGhiXong', async () => {
    api.on(
      'GET',
      '/me/permissions',
      permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['ADMISSION_CONTRACT_DEPOSIT', 'UPDATE']),
    )
    api.on(
      'GET',
      '/admission-applications/7',
      json(
        200,
        { ...APPLICATION, status: 'ADMITTED', admissionOpinion: [CONDITIONS.admissionOpinion] },
        { ETag: '"3"' },
      ),
    )
    renderPage()

    expect(await heading()).toBeInTheDocument()
    expect(screen.getByText('Lượt đã tiếp nhận')).toBeInTheDocument()
    const steps = screen.getByRole('list', { name: 'Các bước tiếp nhận' })
    expect(within(step(steps, 'Ý kiến của người cao tuổi về việc vào ở')).getByText('Xong')).toBeInTheDocument()
    expect(within(step(steps, 'Hợp đồng')).getByText('Xong')).toBeInTheDocument()
    // Ý kiến chỉ ghi được khi lượt đang mở (api-004 admission-opinion); lượt đóng không cập nhật đăng ký
    expect(screen.queryByRole('button', { name: 'Ghi ý kiến' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cập nhật đăng ký' })).toBeNull()
    expect(api.calls('GET', '/admission-applications/7/admission-conditions')).toHaveLength(0)
  })

  // Lỗi demo 2026-12-01: sau tiếp nhận Hành chính không đọc được hồ sơ sức khỏe ban đầu (404, Q-400) nên bước hiện
  // "Chưa làm"; bước theo cờ hasInitialHealthRecord của hồ sơ người cao tuổi
  it('Q_400_luotDaTiepNhan_khongDocDuocHoSoSucKhoe_vanXongTheoCo', async () => {
    api.on('GET', '/admission-applications/7', json(200, { ...APPLICATION, status: 'ADMITTED' }, { ETag: '"3"' }))
    api.on('GET', '/residents/5', json(200, { ...RESIDENT, status: 'IN_RESIDENCE', hasInitialHealthRecord: true }))
    api.on('GET', '/residents/5/initial-health-record', problem(404, 'NOT_FOUND'))
    renderPage()

    expect(await heading()).toBeInTheDocument()
    const steps = screen.getByRole('list', { name: 'Các bước tiếp nhận' })
    expect(within(step(steps, 'Hồ sơ sức khỏe ban đầu')).getByText('Xong')).toBeInTheDocument()
  })

  // BF-01 bước 12, 15a, 16 sau Hoàn tất tiếp nhận: đối chiếu thuốc, khai báo cư trú, kế hoạch chăm sóc theo bản ghi thật
  it('BF_01_luotDaTiepNhan_doiChieuThuoc_khaiBao_keHoach_theoBanGhi', async () => {
    api.on(
      'GET',
      '/me/permissions',
      permissions(['MEDICATION_RECONCILIATION', 'VIEW'], ['MEDICATION_RECONCILIATION', 'CONFIRM']),
    )
    api.on('GET', '/admission-applications/7', json(200, { ...APPLICATION, status: 'ADMITTED' }, { ETag: '"3"' }))
    api.on(
      'GET',
      '/residents/5/medication-reconciliations',
      json(200, [{ id: 3, reason: 'ADMISSION', status: 'OPEN', items: [], deadlineAt: '2026-01-01T03:00:00Z', overdue: true }]),
    )
    api.on(
      'GET',
      '/residents/5/residence-registrations',
      json(200, [{ id: 8, status: 'CONFIRMED', dueAt: '2026-01-01T03:00:00Z' }]),
    )
    api.on('GET', '/residents/5/care-plans', json(200, [{ id: 4, status: 'PENDING_APPROVAL' }]))
    const onNavigate = renderPage()
    await heading()

    const steps = screen.getByRole('list', { name: 'Các bước tiếp nhận' })
    const reconciliation = step(steps, 'Nhập thuốc đang dùng')
    expect(within(reconciliation).getByText('Chưa nhập thuốc đang dùng')).toBeInTheDocument()
    expect(within(step(steps, 'Khai báo cư trú')).getByText('Xong')).toBeInTheDocument()
    expect(within(step(steps, 'Kế hoạch chăm sóc')).getByText('Chờ duyệt')).toBeInTheDocument()
    expect(within(step(steps, 'Kế hoạch chăm sóc')).getByText('Chưa làm')).toBeInTheDocument()

    fireEvent.click(within(reconciliation).getByRole('button', { name: 'Nhận đơn thuốc mới' }))
    expect(onNavigate).toHaveBeenCalledWith('medication', { residentId: 5, mode: 'newrx' })
  })

  // Bước Phân bổ giường chỉ có nút khi điều kiện Chưa đạt; đã có giường thì ghi giường; bỏ link Danh sách chờ ở dòng bước
  it('buocGiuong_daDat_khongCoNut_ghiGiuongDaPhanBo', async () => {
    api.on('GET', '/me/permissions', permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['BED_ALLOCATION', 'CREATE']))
    api.on(
      'GET',
      '/bed-allocations',
      json(200, [
        {
          id: 4,
          status: 'FUTURE',
          plannedStartAt: '2026-11-20T01:00:00Z',
          location: { roomId: 1, area: 'Khu A', floor: 'Tầng 2', room: 'Phòng 201', bed: 'G2', label: 'P201 – G2' },
        },
      ]),
    )
    api.on('GET', '/rooms', json(200, [{ id: 1, roomTypeId: 1 }]))
    api.on('GET', '/room-types', json(200, [{ id: 1, name: 'Phòng đôi' }]))
    renderPage()

    const bed = step(await showSteps(), 'Phân bổ giường')
    expect(within(bed).queryByRole('button', { name: 'Chọn giường' })).toBeNull()
    expect(await within(bed).findByText('Phòng 201, G2 · Khu A – Tầng 2 (Phòng đôi)')).toBeInTheDocument()
  })

  it('buocGiuong_chuaDat_chonGiuongMoPopupPhanBo_khongCoLinkDanhSachCho', async () => {
    api.on('GET', '/me/permissions', permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['BED_ALLOCATION', 'CREATE']))
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, {
        ...CONDITIONS,
        conditions: CONDITIONS.conditions.map((c) =>
          c.code === 'ADM_D_BED'
            ? { code: 'RESERVED_BED_NOT_READY', name: 'Chưa phân bổ giường', status: 'NOT_MET', module: 'M03' }
            : c,
        ),
      }),
    )
    renderPage()

    const bed = step(await showSteps(), 'Phân bổ giường')
    expect(within(bed).queryByRole('button', { name: 'Mở Danh sách chờ' })).toBeNull()
    expect(screen.queryByText(/Chưa có giường phù hợp: mở Danh sách chờ/)).toBeNull()
    fireEvent.click(within(bed).getByRole('button', { name: 'Chọn giường' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Phân bổ giường' })).toBeInTheDocument()
  })

  // Thu tiền ban đầu (audit 2026-11-27): dòng "Cần … · đã thu …", cần = cọc + ứng trước tháng đầu (Q-483, Q-484); hợp đồng
  // Nháp thì chờ ghi nhận đã ký; Hiệu lực thì ghi thu trong popup (Q-482)
  it('datCoc_hopDongNhap_choGhiNhanDaKy_ghiCanVaDaThu', async () => {
    api.on('GET', '/me/permissions', permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['BALANCE_LEDGER', 'CREATE']))
    api.on('GET', '/contracts', json(200, [{ id: 3, residentId: 5, status: 'DRAFT', depositAmount: 5_000_000 }]))
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'NOT_SATISFIED', requiredAmount: 5_000_000, advanceAmount: 3_000_000 }))
    api.on('GET', '/residents/5/balance', problem(404, 'NOT_FOUND'))
    renderPage()
    await heading()

    const deposit = step(screen.getByRole('list', { name: 'Các bước tiếp nhận' }), 'Thu tiền ban đầu')
    expect(await within(deposit).findByText('Cần 8.000.000 đ · đã thu 0 đ')).toBeInTheDocument()
    expect(within(deposit).getByText('Chờ hoàn tất hợp đồng')).toBeInTheDocument()
    expect(within(deposit).queryByRole('button', { name: 'Thu tiền ban đầu' })).toBeNull()
  })

  it('datCoc_hopDongHieuLuc_ghiThuMoPopup', async () => {
    api.on('GET', '/me/permissions', permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['BALANCE_LEDGER', 'CREATE']))
    api.on(
      'GET',
      '/contracts',
      json(200, [{ id: 3, residentId: 5, status: 'ACTIVE', depositAmount: 5_000_000 }]),
    )
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'NOT_SATISFIED' }))
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Thu tiền ban đầu' }))
    goOnIfReminded()
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Thu tiền ban đầu' })).toBeInTheDocument()
  })

  // Đầu popup ghi thu cọc là "tên · mã hồ sơ" như các popup khác; mã nộp tiền chỉ hiện kèm nhãn khi chọn chuyển khoản
  it('datCoc_popupHienMaHoSo_khongHienMaNopTien', async () => {
    api.on('GET', '/me/permissions', permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['BALANCE_LEDGER', 'CREATE']))
    api.on(
      'GET',
      '/contracts',
      json(200, [{ id: 3, residentId: 5, status: 'ACTIVE', depositAmount: 5_000_000 }]),
    )
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'NOT_SATISFIED' }))
    api.on('GET', '/residents/5/balance', json(200, { paymentCode: 'NCTQG0BHWP', depositBalance: 0, balance: 0 }))
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Thu tiền ban đầu' }))
    goOnIfReminded()
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Lê Thị Cúc · NCT-2026-009003')).toBeInTheDocument()
    await waitFor(() => expect(api.calls('GET', '/residents/5/balance').length).toBeGreaterThan(0))
    expect(within(dialog).queryByText(/NCTQG0BHWP/)).toBeNull()
  })

  // Hợp đồng Hiệu lực đã thu đủ cọc (GET /contracts/{id}/deposit SATISFIED) thì bước Đặt cọc ghi Xong
  it('datCoc_daDapUng_buocXong', async () => {
    api.on(
      'GET',
      '/contracts',
      json(200, [{ id: 3, residentId: 5, status: 'ACTIVE', depositAmount: 5_000_000 }]),
    )
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    // Q-484: bước theo điều kiện ADM_C_DEPOSIT của backend (cọc và ứng trước tháng đầu), không tự ghi Xong khi chỉ đủ cọc
    api.on('GET', '/admission-applications/7/admission-conditions', json(200, met(['ADM_C_DEPOSIT'])))
    renderPage()

    const steps = await showSteps()
    await waitFor(() => expect(within(step(steps, 'Thu tiền ban đầu')).getByText('Xong')).toBeInTheDocument())
  })

  it('Q484_chiDuCoc_buocThuTienBanDauChuaXong', async () => {
    api.on(
      'GET',
      '/contracts',
      json(200, [{ id: 3, residentId: 5, status: 'ACTIVE', depositAmount: 5_000_000 }]),
    )
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'SATISFIED' }))
    renderPage()

    const steps = await showSteps()
    await waitFor(() => expect(within(step(steps, 'Thu tiền ban đầu')).queryByText('Xong')).toBeNull())
  })

  // Sửa hợp đồng nháp ngay trên màn, không chuyển sang màn Hợp đồng; chi tiết hợp đồng mở popup
  it('suaHopDong_moChiTietRoiFormTrenMan', async () => {
    api.on(
      'GET',
      '/contracts',
      json(200, [
        {
          id: 3,
          contractNumber: 'HD-003',
          residentId: 5,
          status: 'DRAFT',
          residenceType: 'LONG_TERM_RESIDENTIAL',
          startDate: '2026-11-20',
          careLevel: 'REGULAR',
          allowedCommands: ['update'],
        },
      ]),
    )
    api.on('GET', '/contracts/3', json(200, { id: 3, residentId: 5, status: 'DRAFT' }, { ETag: '"1"' }))
    api.on('GET', '/contracts/3/deposit', json(200, { status: 'NOT_SATISFIED' }))
    api.on('GET', '/contracts/3/addenda', json(200, []))
    api.on('GET', '/contracts/3/non-standard-terms', json(200, []))
    api.on('GET', '/services', json(200, []))
    api.on(
      'GET',
      '/me/permissions',
      permissions(['ADMISSION_CONTRACT_DEPOSIT', 'VIEW'], ['ADMISSION_CONTRACT_DEPOSIT', 'UPDATE']),
    )
    const onNavigate = renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Mở hợp đồng' }))
    expect(await screen.findByRole('heading', { name: /Hợp đồng HD-003/ })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa nội dung' }))
    expect(await screen.findByRole('heading', { name: 'Sửa hợp đồng nháp' })).toBeInTheDocument()
    expect(onNavigate).not.toHaveBeenCalledWith('contracts')
  })

  // BR-M02-22: mức của hợp đồng khác mức đánh giá đầu vào thì ghi rõ ở bước Hợp đồng và việc cần làm
  it('mucHopDongLechDanhGia_ghiRoOBuocHopDong', async () => {
    api.on('GET', '/residents/5', json(200, { ...RESIDENT, currentCareLevel: 'REGULAR' }))
    api.on('GET', '/contracts', json(200, [{ id: 3, residentId: 5, status: 'DRAFT', careLevel: 'BASIC' }]))
    renderPage()

    const contract = step(await showSteps(), 'Hợp đồng')
    expect(
      within(contract).getByText(
        'Hợp đồng ghi cơ bản, đánh giá đầu vào là thường xuyên: sửa mức chăm sóc của hợp đồng',
      ),
    ).toBeInTheDocument()
  })

  // Phương án C "liền sau hợp đồng" (chủ dự án chọn 2026-11-21): lưu hợp đồng nháp nội trú xong mở ngay khung chọn giường,
  // ngày vào lấy từ hợp đồng (chủ dự án xác nhận không vi phạm Q-307), bỏ qua được bằng "Để sau"
  it('C_luuHopDongNoiTru_moNgayChonGiuong_ngayVaoTuHopDong', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    api.on(
      'GET',
      '/me/permissions',
      permissions(['ADMISSION_CONTRACT_DEPOSIT', 'CREATE'], ['BED_ALLOCATION', 'CREATE']),
    )
    api.on(
      'GET',
      '/admission-applications/7/admission-conditions',
      json(200, {
        ...CONDITIONS,
        conditions: CONDITIONS.conditions.map((c) =>
          c.code === 'ADM_D_BED'
            ? { code: 'RESERVED_BED_NOT_READY', name: 'Chưa phân bổ giường', status: 'NOT_MET', module: 'M03' }
            : c,
        ),
      }),
    )
    api.on('GET', '/services', json(200, []))
    api.on('GET', '/room-types', json(200, [{ id: 1, name: 'Phòng đôi', servesLongTerm: true, status: 'ACTIVE' }]))
    api.on('GET', '/bed-allocations', json(200, []))
    api.on('GET', '/rooms', json(200, []))
    api.on('GET', '/bed-allocations/suitable-beds', json(200, []))
    api.on(
      'POST',
      '/contracts',
      json(201, {
        contract: {
          id: 9,
          residentId: 5,
          residenceType: 'LONG_TERM_RESIDENTIAL',
          startDate: '2026-11-25',
          roomTypeId: 1,
        },
      }),
    )
    renderPage()
    await heading()

    fireEvent.click(await screen.findByRole('button', { name: 'Lập hợp đồng' }))
    goOnIfReminded()
    const dialog = await screen.findByRole('dialog')
    // Điền sẵn từ lượt đăng ký: loại lưu trú, ngày muốn vào; mức là mức hiện hành (Q-478)
    expect(within(dialog).getByRole('button', { name: 'Nội trú dài hạn' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(within(dialog).getByLabelText(/^Ngày bắt đầu/), { target: { value: '25/11/2026' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Theo tháng' }))
    fireEvent.click(
      await within(within(dialog).getByRole('group', { name: 'Loại phòng' })).findByRole('button', {
        name: 'Phòng đôi',
      }),
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu hợp đồng nháp' }))

    expect(await screen.findByRole('heading', { name: 'Chọn giường cho hợp đồng vừa lập' })).toBeInTheDocument()
    expect(await screen.findByLabelText(/^Ngày vào dự kiến/)).toHaveValue('25/11/2026')
    expect(screen.getByRole('button', { name: 'Để sau' })).toBeInTheDocument()
  })

  // Không tải được hợp đồng thì báo, không hiện nút Lập hợp đồng như khi chưa có hợp đồng
  it('taiHopDongLoi_khongHienLapHopDong', async () => {
    api.on('GET', '/contracts', problem(500, 'INTERNAL'))
    renderPage()

    const contract = step(await showSteps(), 'Hợp đồng')
    expect(within(contract).queryByRole('button', { name: 'Lập hợp đồng' })).toBeNull()
    expect(within(contract).getByText('Không tải được hợp đồng')).toBeInTheDocument()
  })

  // Chú thích 26 Phụ lục 27: quyền ghi của dòng "Tiếp nhận, hợp đồng, đặt cọc" chỉ hiệu lực với Hành chính (AC-09); Kế toán
  // (AC-14) có quyền ở /me/permissions nhưng không lập hợp đồng
  it.each([
    [['AC-09'], true],
    [['AC-14'], false],
  ])('chuThich26_vaiTro_%s_lapHopDong_%s', async (roles, canCreate) => {
    api.on(
      'GET',
      '/me/permissions',
      json(200, [
        { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'VIEW' },
        { function: 'ADMISSION_CONTRACT_DEPOSIT', operation: 'CREATE', footnoteCodes: [26] },
      ]),
    )
    api.on('GET', '/me', json(200, { roles }))
    renderPage()

    const contract = step(await showSteps(), 'Hợp đồng')
    await waitFor(() => expect(api.calls('GET', '/me')).toHaveLength(1))
    if (canCreate) expect(await within(contract).findByRole('button', { name: 'Lập hợp đồng' })).toBeInTheDocument()
    else await waitFor(() => expect(within(contract).getByText('Chờ Hành chính')).toBeInTheDocument())
  })
})
