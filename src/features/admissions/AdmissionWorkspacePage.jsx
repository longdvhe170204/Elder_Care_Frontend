import { useCallback, useEffect, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import {
  getAdmissionApplicationsById,
  getAdmissionApplicationsByIdAdmissionConditions,
  getContracts,
  getResidentsById,
  getResidentsByIdInitialHealthRecord,
  getResidentsByResidentIdCarePlans,
  getResidentsByResidentIdMedicationReconciliations,
  getResidentsByResidentIdPrescriptions,
  getResidentsByResidentIdResidenceRegistrations,
} from '@/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { usePermissions } from '@/common/permissions/permissions'
import { PopupSide } from '@/common/popupSide'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { BedAllocationSheet } from '../beds/BedAllocationSheet'
import { ResidentDetail, ResidentPartSheet } from '../residents/ResidentDetail'
import { APPLICATION_STATUS, CARE_LEVELS, OPEN_STATUSES, RESIDENCE_TYPES, labelOf, money } from './admissionLabels'
import { ApplicationSheet, OpinionSheet } from './ApplicationParts'
import { ContractDetail, ContractSheet } from './ContractParts'
import { ConsentRecordSheet } from '../consents/ConsentRecordSheet'
import { InitialHealthSheet } from '../residents/InitialHealthSheet'
import { WishTab } from '../wishes/WishTab'
import { admissionMedication, admissionProgress, pickCarePlan, pickRegistration } from './admissionProgress'
import { bedText, roomTypeMismatch, useAllocatedBed } from './useAllocatedBed'
import { useInitialPayment } from './useInitialPayment'
import { PaymentSheet } from '../balance/PaymentSheet'
import { CompleteAdmissionPopup } from './CompleteAdmissionPopup'

// Hồ sơ tiếp nhận (chủ dự án duyệt 2026-11-17, đề xuất A; DESIGN.md 5.3): một màn cho một lượt tiếp nhận, đi theo các
// bước BF-01. Trạng thái từng bước lấy từ điều kiện tiếp nhận của 004 (FR-004; mã ADM_A → ADM_F);
// nút mở đúng form đang có trong khung trượt, hoặc màn sở hữu khi form nằm ở màn khác. Chỉ hiện trạng thái đã ghi, không
// tự làm bước thay người (Q-306, Q-307); backend vẫn kiểm mọi lệnh. 004 T114 (chủ dự án yêu cầu 2026-11-17): danh sách đăng
// ký mở thẳng màn này; bước thuộc hồ sơ người cao tuổi mở đúng phần (part) của ResidentDetail; cập nhật đăng ký ở đây.
// Bố cục một cột (chủ dự án duyệt 2026-11-26): một tờ, ba cột cố định (dấu trạng thái, nội dung, thao tác), bước bắt
// buộc có dấu *, dòng Hoàn tất tiếp nhận dính chân màn; bỏ cột Điều kiện bên phải và khối Việc tiếp theo. Mục 1, 14 việc để
// sau BF-01 (chủ dự án chốt 2026-11-30): bỏ thanh tiến độ và bốn chip lọc, 13 bước đánh số theo thứ tự làm; chỉ chặn chỗ
// backend chặn (Lập hợp đồng khi chưa có đánh giá đầu vào Q-478; Ghi nhận đã ký khi chưa có giường Q-28 ở chi tiết hợp đồng;
// ghi thu cọc khi hợp đồng chưa Hiệu lực Q-225, Q-482), bước khác còn bước trước chưa xong thì hộp nhắc có nút "Vẫn tiếp tục".

const CLOSED_CONTRACTS = ['CANCELLED', 'TERMINATED']

// Ba cột: dấu trạng thái, nội dung, thao tác; màn hẹp thì thao tác xuống dưới nội dung
const GRID = 'grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 px-4 sm:grid-cols-[1.5rem_minmax(0,1fr)_12.5rem] sm:px-6'
const ACTION = 'col-start-2 pt-2 sm:col-start-3 sm:pt-0 sm:text-right'

function useWorkspace(id) {
  const [state, setState] = useState({ loading: true })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const { data: application } = await getAdmissionApplicationsById({ path: { id } })
        // Lượt đã đóng (Đã tiếp nhận, Đã hủy) không còn danh sách điều kiện: backend trả 409 APPLICATION_CLOSED (004 FR-004)
        const open = OPEN_STATUSES.includes(application.status)
        // Bước theo module khác: không đọc được (403 theo Phụ lục 27, lỗi) thì undefined, bước ghi "Không có quyền xem".
        // Khai báo cư trú, kế hoạch chăm sóc chỉ xét sau Hoàn tất tiếp nhận (BF-01 bước 15a, 16)
        const unreadable = () => ({ data: undefined })
        const admitted = application.status === 'ADMITTED'
        const residentId = application.residentId
        const [conditions, resident, contracts, health, reconciliations, registrations, carePlans, orders] = await Promise.all([
          open ? getAdmissionApplicationsByIdAdmissionConditions({ path: { id } }) : { data: null },
          getResidentsById({ path: { id: application.residentId } }),
          // Không tải được hợp đồng thì báo ở bước Hợp đồng, không coi như chưa có hợp đồng (audit 2026-11-18)
          getContracts({ query: { residentId: application.residentId } }).catch(() => ({ data: [], failed: true })),
          // Hồ sơ sức khỏe ban đầu đã có chưa (Q-476: có hiệu lực ngay khi lưu). 404 là chưa có hồ sơ; lỗi khác đánh dấu
          // failed để bước ghi "Không còn kiểm" thay vì Chưa làm
          getResidentsByIdInitialHealthRecord({ path: { id: application.residentId } }).catch((e) => ({
            data: null,
            failed: e?.status !== 404,
          })),
          getResidentsByResidentIdMedicationReconciliations({ path: { residentId } }).catch(unreadable),
          admitted
            ? getResidentsByResidentIdResidenceRegistrations({ path: { residentId } }).catch(unreadable)
            : unreadable(),
          admitted ? getResidentsByResidentIdCarePlans({ path: { residentId } }).catch(unreadable) : unreadable(),
          getResidentsByResidentIdPrescriptions({ path: { residentId } }).catch(unreadable),
        ])
        if (cancelled) return
        const openContracts = (contracts.data ?? [])
          .filter((c) => c.residentId === application.residentId && !CLOSED_CONTRACTS.includes(c.status))
          .sort((a, b) => b.id - a.id)
        setState({
          loading: false,
          application,
          conditions: conditions.data,
          resident: resident.data,
          contract: openContracts[0] ?? null,
          contractsFailed: !!contracts.failed,
          // Cờ của hồ sơ người cao tuổi trước: Hành chính không đọc được hồ sơ sức khỏe sau tiếp nhận hoặc khi Bác sĩ lập
          // (Q-400, backend trả 404), nên 404 không có nghĩa là chưa có hồ sơ
          healthRecorded:
            typeof resident.data?.hasInitialHealthRecord === 'boolean'
              ? resident.data.hasInitialHealthRecord
              : health.failed
                ? undefined
                : !!health.data,
          reconciliation: admissionMedication(reconciliations.data, orders.data),
          registration: pickRegistration(registrations.data),
          carePlan: pickCarePlan(carePlans.data),
        })
      } catch (e) {
        if (!cancelled) setState({ loading: false, failure: problemOf(e) })
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [id, reload])

  return [state, useCallback(() => setReload((n) => n + 1), [])]
}

// Dấu trạng thái ở đầu dòng bước: xong (tròn đặc xanh lá), việc của bạn (viền xanh đêm), chờ người khác (viền nét đứt),
// sau tiếp nhận hoặc không còn kiểm (gạch ngang)
function StepMark({ view }) {
  if (view === 'done')
    return (
      <span className="flex size-4 items-center justify-center rounded-full bg-success-foreground text-card">
        <Check aria-hidden className="size-3" strokeWidth={3} />
      </span>
    )
  if (view === 'mine') return <span aria-hidden className="size-4 rounded-full border-2 border-primary" />
  if (view === 'wait')
    return <span aria-hidden className="size-4 rounded-full border-[1.5px] border-dashed border-input" />
  return <span aria-hidden className="h-0.5 w-2.5 bg-border" />
}

export function AdmissionWorkspacePage({ id, onNavigate = () => {} }) {
  const { can } = usePermissions()
  const [state, refresh] = useWorkspace(id)
  const [sheet, setSheet] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [collapsed, setCollapsed] = useState([])
  // Hộp nhắc "Vẫn tiếp tục" (mục 14): { before: bước chưa xong đứng trước, go: việc của bước }
  const [remind, setRemind] = useState(null)
  // Giường đã phân bổ hiện ở bước Giường, lệch loại phòng với hợp đồng thì báo ở bước Giường và Hợp đồng (hướng 1, 2026-11-27)
  const allocated = useAllocatedBed(state.resident?.id, state.conditions)
  const contractId = state.contract?.id
  const initial = useInitialPayment(state.resident?.id, contractId, state.conditions)

  if (state.loading) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }
  if (state.failure?.status === 403) return <PermissionDeniedState label="Hồ sơ tiếp nhận" />
  if (state.failure) return <ProblemAlert problem={state.failure} />

  const { application, conditions, resident, contract, contractsFailed } = state
  const mismatch = roomTypeMismatch(allocated, contract?.roomTypeId)
  // Mức của hợp đồng khác mức hiện hành (đánh giá đầu vào đã xác nhận): ghi rõ ở bước Hợp đồng và việc cần làm theo trạng
  // thái hợp đồng (BR-M02-22, FR-023; chủ dự án yêu cầu 2026-11-27)
  const levelMismatch =
    contract?.careLevel && resident.currentCareLevel && contract.careLevel !== resident.currentCareLevel
      ? `Hợp đồng ghi ${labelOf(CARE_LEVELS, contract.careLevel).toLowerCase()}, đánh giá đầu vào là ${labelOf(CARE_LEVELS, resident.currentCareLevel).toLowerCase()}: ${
          contract.status === 'ACTIVE'
            ? 'lập yêu cầu thay đổi lưu trú đổi mức chăm sóc'
            : 'sửa mức chăm sóc của hợp đồng'
        }`
      : null
  const allocatedType = allocated.bed && allocated.roomTypeName(allocated.bed.roomTypeId)
  // Dòng phụ bước Thu tiền ban đầu: cọc và ứng trước tháng đầu thu cùng lúc (audit 2026-11-27, Q-483, Q-484)
  const depositNote =
    !contract || initial.required == null
      ? null
      : `Cần ${money(initial.required)}${initial.collected != null ? ` · đã thu ${money(initial.collected)}` : ''}`
  // Sổ cọc mở khi hợp đồng Hiệu lực (Q-225, Q-482): trước đó chưa ghi thu được
  const depositOpen = contract?.status === 'ACTIVE'
  const info = resident.personalInfo ?? {}
  const name = info.fullName ?? `Người cao tuổi mã ${resident.id}`
  // Lượt đã đóng: ý kiến hiện hành lấy từ lượt đăng ký (api-004 AdmissionApplication.admissionOpinion, hiện hành trước)
  const closed = !OPEN_STATUSES.includes(application.status)
  const opinion = closed ? (application.admissionOpinion?.[0] ?? null) : (conditions?.admissionOpinion ?? null)
  const canComplete = resident.allowedCommands?.includes('COMPLETE_ADMISSION')
  const progress = admissionProgress({
    conditions,
    opinion,
    residentCommands: resident.allowedCommands ?? [],
    healthRecorded: state.healthRecorded,
    // Q-484: bước Thu tiền ban đầu theo điều kiện ADM_C_DEPOSIT của backend (cọc và ứng trước tháng đầu)
    metConditions: [],
    hasContract: !!contract,
    can,
    canComplete,
    closed,
    admitted: application.status === 'ADMITTED',
    // Lượt Đã tiếp nhận không có cảnh báo: đọc cờ của hồ sơ (cờ bị ẩn theo vai trò thì undefined)
    records: {
      consent: resident.hasActiveConsent,
      health: state.healthRecorded,
      endOfLifeWish: resident.hasEndOfLifeWish,
      treatmentWish: resident.hasTreatmentWish,
    },
    reconciliation: state.reconciliation,
    registration: state.registration,
    carePlan: state.carePlan,
    careNeeds: resident.careNeeds,
    residenceType: contract?.residenceType ?? application.desiredResidenceType,
  })
  const { conditionOf } = progress

  function changed(message) {
    setSheet(null)
    if (message) setAnnouncement(message)
    refresh()
  }

  // Mở bản ghi của bước (bước đã xong bấm tên để xem); null khi bước không có chỗ xem
  function openerOf(step) {
    if (step.page) {
      const [page, , withResident, extra] = step.page
      // Màn nhận người cao tuổi chọn sẵn theo mã (Số dư, Người thân và quyền); extra (mở luôn form) chỉ khi bước chưa xong;
      // params (chế độ của màn, ví dụ Đối chiếu thuốc) luôn gửi
      return () =>
        withResident
          ? onNavigate(page, { residentId: resident.id, ...step.params, ...(step.view !== 'done' && extra) })
          : onNavigate(page, step.params)
    }
    if (step.action === 'resident')
      return () => setSheet(step.part ? { kind: 'part', part: step.part } : { kind: 'resident' })
    if (step.action === 'contract' && contract) return () => setSheet({ kind: 'contract' })
    return null
  }

  // Nút của bước chưa xong mà vai trò đang đăng nhập làm được; primary: việc đầu tiên của bạn (một nút chính mỗi màn)
  function actionOf(step, primary) {
    const variant = primary ? 'default' : 'outline'
    // Còn bước trước chưa xong thì nhắc trước, người dùng vẫn tiếp tục được (mục 14)
    const guarded = (onClick) => () => {
      const before = progress.pendingBefore(step.key)
      if (before.length > 0) setRemind({ before, go: onClick })
      else onClick()
    }
    const button = (label, onClick) => (
      <Button variant={variant} className="h-10 w-full max-sm:w-auto" onClick={guarded(onClick)}>
        {label}
      </Button>
    )
    if (step.page) {
      const [, pageLabel] = step.page
      return button(step.minePage ?? step.doLabel ?? pageLabel, openerOf(step))
    }
    // Bản đồng ý: mở thẳng khung ghi nhận, không qua tab Đồng ý (chủ dự án duyệt 2026-11-26)
    if (step.part === 'consent') return button(step.doLabel, () => setSheet({ kind: 'consent' }))
    if (step.part === 'health') return button(step.doLabel, () => setSheet({ kind: 'health' }))
    // Nguyện vọng: popup giữa màn có hai chip, chọn sẵn phiếu còn thiếu (chủ dự án yêu cầu 2026-11-30)
    if (step.part === 'wishes') return button(step.doLabel, () => setSheet({ kind: 'wishes' }))
    if (step.action === 'resident') return button(step.doLabel ?? 'Mở hồ sơ', openerOf(step))
    // Ý kiến chỉ ghi được khi lượt Đang xử lý hoặc Đang chờ (api-004 admission-opinion)
    if (step.action === 'opinion' && !closed) return button(step.doLabel, () => setSheet({ kind: 'opinion' }))
    // Chỉ khi điều kiện giường Chưa đạt: đã có phân bổ (Đạt) hoặc bán trú (Không áp dụng) thì không có nút
    if (step.action === 'bed' && conditionOf(step.condition)?.status === 'NOT_MET')
      return button(step.doLabel, () => setSheet({ kind: 'bed' }))
    if (step.action === 'deposit') {
      if (!depositOpen) return <span className="type-body-sm text-muted-foreground">Chờ hoàn tất hợp đồng</span>
      return button(step.doLabel, () => setSheet({ kind: 'deposit' }))
    }
    if (step.action === 'contract') {
      if (contractsFailed) return <span className="type-caption text-destructive">Không tải được hợp đồng</span>
      // Mở hợp đồng đã có chỉ là xem, không nhắc bước trước
      if (contract)
        return (
          <Button variant={variant} className="h-10 w-full max-sm:w-auto" onClick={openerOf(step)}>
            Mở hợp đồng
          </Button>
        )
      // Q-478: chưa có mức chăm sóc hiện hành (đánh giá đầu vào chưa xác nhận) thì backend chặn lập hợp đồng
      if (can('ADMISSION_CONTRACT_DEPOSIT', 'CREATE') && !resident.currentCareLevel)
        return (
          <Button variant="outline" className="h-10 w-full max-sm:w-auto" disabled>
            Cần đánh giá đầu vào trước
          </Button>
        )
      if (can('ADMISSION_CONTRACT_DEPOSIT', 'CREATE'))
        return button('Lập hợp đồng', () => setSheet({ kind: 'new-contract' }))
    }
    return <span className="type-body-sm text-muted-foreground">Chưa xong</span>
  }

  function rightOf(step) {
    if (step.view === 'mine') return actionOf(step, isNext(step))
    if (step.view === 'wait') return <span className="type-body-sm text-muted-foreground">{`Chờ ${step.who}`}</span>
    if (step.view === 'done') return <span className="type-body-sm text-success-foreground">Xong</span>
    if (step.view === 'missing') return <span className="type-body-sm text-muted-foreground">Chưa làm</span>
    if (step.view === 'closed')
      return <span className="type-body-sm text-muted-foreground">{step.closedLabel ?? 'Không còn kiểm'}</span>
    // Sau tiếp nhận: lượt đã đóng thì mở được màn sở hữu, lượt còn mở thì chỉ ghi chữ
    if (closed && step.page)
      return (
        <Button variant="outline" className="h-10 w-full max-sm:w-auto" onClick={openerOf(step)}>
          {step.page[1]}
        </Button>
      )
    return <span className="type-body-sm text-muted-foreground">Sau tiếp nhận</span>
  }

  const phases = progress.phases
    .map((phase) => ({ ...phase, rows: phase.steps }))
    .filter((phase) => phase.rows.length > 0)
  const ready = !closed && !!conditions && progress.requiredLeft === 0
  // Việc đầu tiên của bạn là nút chính; đủ bước bắt buộc thì nút chính là Hoàn tất tiếp nhận (một nút chính mỗi màn)
  const isNext = (step) => !(ready && canComplete) && step.key === progress.next?.key

  return (
    // Tờ rộng hết khung; từ 1280px các giai đoạn xếp lưới hai cột (chủ dự án chọn phương án B 2026-11-29, DESIGN.md 5.3)
    <div className="flex w-full flex-col gap-4">
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <div className="flex flex-col rounded-xl border bg-card">
        <header className={cn(GRID, 'items-center gap-y-3 py-5')}>
          <ResidentAvatar
            name={name}
            code={resident.profileCode ?? String(resident.id)}
            className="-ml-2 size-10 type-label"
          />
          <div className="flex flex-col gap-1">
            <h1 className="type-page text-primary">{`Tiếp nhận ${name}`}</h1>
            {/* Bỏ hai dòng phụ (giới tính, tuổi, mã, ngày đăng ký; mức dự kiến, ý kiến) theo chủ dự án 2026-11-27; lượt đã đóng
                vẫn ghi trạng thái lượt */}
            {closed && (
              <p className="type-body-sm text-muted-foreground">
                {`Lượt ${(APPLICATION_STATUS[application.status] ?? application.status).toLowerCase()}`}
              </p>
            )}
          </div>
          {can('ADMISSION_CONTRACT_DEPOSIT', 'UPDATE') && !closed && (
            <div className={ACTION}>
              <Button
                variant="outline"
                className="h-10 w-full max-sm:w-auto"
                onClick={() => setSheet({ kind: 'edit-application' })}
              >
                Cập nhật đăng ký
              </Button>
            </div>
          )}
        </header>

        <p className="border-t px-4 py-3 type-caption text-muted-foreground sm:px-6">
          <span className="text-destructive">*</span> Bước bắt buộc trước khi hoàn tất tiếp nhận
        </p>
        <ol aria-label="Các bước tiếp nhận" className={cn('grid', phases.length > 1 && 'xl:grid-cols-2')}>
          {phases.map((phase) => {
            const isCollapsed = collapsed.includes(phase.title)
            const after = phase.steps.every((s) => s.view === 'after')
            return (
              <li key={phase.title} className={cn('flex flex-col', phases.length > 1 && 'xl:even:border-l')}>
                <h2>
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() =>
                      setCollapsed((list) =>
                        isCollapsed ? list.filter((t) => t !== phase.title) : [...list, phase.title],
                      )
                    }
                    className="flex min-h-10 w-full items-center gap-2 border-y bg-muted px-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:px-6"
                  >
                    <span className="flex-1 type-label">{phase.title}</span>
                    <span className="type-caption text-muted-foreground">
                      {after
                        ? 'Mở sau khi hoàn tất'
                        : phase.total
                          ? `${phase.done} trên ${phase.total} xong`
                          : 'Không còn kiểm'}
                    </span>
                    <ChevronDown
                      aria-hidden
                      className={cn('size-4 text-muted-foreground transition-transform', isCollapsed && '-rotate-90')}
                    />
                  </button>
                </h2>
                {!isCollapsed && (
                  <ol className="flex flex-col">
                    {phase.rows.map((step) => {
                      const open = step.view === 'done' && openerOf(step)
                      const showNote = step.note && (step.view === 'mine' || step.view === 'wait')
                      return (
                        <li
                          key={step.key}
                          aria-label={step.label}
                          className={cn(
                            GRID,
                            'min-h-14 items-center border-t border-border/60 py-2.5 first:border-t-0',
                            isNext(step) && 'bg-accent/30',
                          )}
                        >
                          <span className="flex justify-center">
                            <StepMark view={step.view} />
                          </span>
                          <span className="flex flex-col gap-0.5">
                            <span
                              className={cn(
                                'type-body-sm',
                                step.view === 'mine' || step.view === 'wait' ? 'font-medium' : 'text-muted-foreground',
                              )}
                            >
                              <span className="mr-1.5 font-normal text-muted-foreground tabular-nums">
                                {`${step.number}.`}
                              </span>
                              {open ? (
                                <button
                                  type="button"
                                  onClick={open}
                                  className="text-left underline-offset-4 outline-none hover:underline focus-visible:underline"
                                >
                                  {step.label}
                                </button>
                              ) : (
                                step.label
                              )}
                              {step.required && (
                                <span className="ml-0.5 text-destructive" aria-label="bắt buộc">
                                  *
                                </span>
                              )}
                            </span>
                            {showNote && <span className="type-caption text-muted-foreground">{step.note}</span>}
                            {step.detail && (
                              <span
                                className={cn(
                                  'type-caption',
                                  step.urgent ? 'text-destructive' : 'text-muted-foreground',
                                )}
                              >
                                {step.detail}
                              </span>
                            )}
                            {step.key === 'bed' && allocated.bed && (
                              <span className="type-caption text-muted-foreground">
                                {bedText(allocated.bed.location) + (allocatedType ? ` (${allocatedType})` : '')}
                              </span>
                            )}
                            {step.key === 'contract' && levelMismatch && (
                              <span className="type-caption text-warning-foreground">{levelMismatch}</span>
                            )}
                            {step.key === 'deposit' && depositNote && (
                              <span className="type-caption text-muted-foreground">{depositNote}</span>
                            )}
                            {(step.key === 'bed' || step.key === 'contract') && mismatch && (
                              <span className="type-caption text-warning-foreground">{mismatch}</span>
                            )}
                          </span>
                          <span className={ACTION}>{rightOf(step)}</span>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </li>
            )
          })}
        </ol>

        {/* Chỉ hiện khi đủ bước bắt buộc: một nút chính Hoàn tất tiếp nhận dính chân màn (chủ dự án yêu cầu 2026-11-26); bước
            không bắt buộc còn thiếu đã hiện ở danh sách bước nên không nhắc lại cảnh báo. Backend vẫn kiểm điều kiện */}
        {ready && canComplete && (
          <section
            aria-label="Hoàn tất tiếp nhận"
            className={cn(GRID, 'sticky bottom-0 items-center rounded-b-xl border-t bg-card py-4')}
          >
            <span className={ACTION}>
              <Button className="h-10 w-full max-sm:w-auto" onClick={() => setSheet({ kind: 'complete' })}>
                Hoàn tất tiếp nhận
              </Button>
            </span>
          </section>
        )}
      </div>

      {/* Mục 14: nhắc bước trước chưa xong, không chặn; "Vẫn tiếp tục" làm đúng việc của bước vừa bấm */}
      <Dialog open={!!remind} onOpenChange={(open) => !open && setRemind(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Còn bước trước chưa xong</DialogTitle>
            <DialogDescription>Nên làm theo thứ tự. Các bước sau chưa xong:</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-1 type-body-sm">
            {remind?.before.map((s) => (
              <li key={s.key}>{`${s.number}. ${s.label}`}</li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="outline" className="h-11" onClick={() => setRemind(null)}>
              Quay lại
            </Button>
            <Button
              className="h-11"
              onClick={() => {
                const go = remind.go
                setRemind(null)
                go()
              }}
            >
              Vẫn tiếp tục
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Phần của hồ sơ mở riêng: đóng là về thẳng màn này, không qua màn hồ sơ người cao tuổi (chủ dự án yêu cầu 2026-11-18) */}
      {sheet?.kind === 'part' && (
        <ResidentPartSheet
          residentId={resident.id}
          part={sheet.part}
          onClose={() => changed()}
          onChanged={(message) => {
            if (message) setAnnouncement(message)
            refresh()
          }}
        />
      )}

      <Sheet
        open={
          !!sheet &&
          ![
            'bed',
            'deposit',
            'new-contract',
            'edit-contract',
            'edit-application',
            'part',
            'opinion',
            'consent',
            'health',
            'wishes',
            'complete',
          ].includes(sheet.kind)
        }
        onOpenChange={(open) => !open && changed()}
      >
        {/* Chi tiết hợp đồng (chủ dự án 2026-11-27) và hồ sơ người cao tuổi (2026-12-07) mở popup giữa màn như các bước khác */}
        <SheetContent
          side="center"
          className={sheet?.kind === 'contract' ? 'gap-0 p-0 sm:max-w-3xl' : 'overflow-y-auto p-6 sm:max-w-3xl'}
        >
          {/* Khung con mở từ popup này (lịch sử đính chính, quyết định…) cũng là popup giữa màn */}
          <PopupSide.Provider value="center">
            {sheet?.kind === 'resident' && (
              <ResidentDetail
                residentId={resident.id}
                onChanged={(message) => {
                  if (message) setAnnouncement(message)
                  refresh()
                }}
                Title={SheetTitle}
                Description={SheetDescription}
                inline
              />
            )}
            {sheet?.kind === 'contract' && contract && (
              <ContractDetail
                framed
                contract={contract}
                residentName={name}
                residentCode={resident.profileCode}
                canUpdate={can('ADMISSION_CONTRACT_DEPOSIT', 'UPDATE')}
                onChanged={(message) => {
                  if (message) setAnnouncement(message)
                  refresh()
                }}
                onEdit={(c) => setSheet({ kind: 'edit-contract', contract: c })}
                Title={SheetTitle}
                Description={SheetDescription}
              />
            )}
          </PopupSide.Provider>
        </SheetContent>
      </Sheet>

      {sheet?.kind === 'new-contract' && (
        <ContractSheet
          residentId={resident.id}
          residentName={name}
          residentCode={resident.profileCode}
          defaults={{
            residenceType: application.desiredResidenceType,
            // Đã có giường thì ngày bắt đầu theo ngày vào của giường (FR-021), chưa có thì ngày muốn vào của lượt đăng ký
            startDate: allocated.bed?.startDate ?? application.desiredAdmissionDate,
            roomTypeId: allocated.bed?.roomTypeId,
          }}
          onClose={() => setSheet(null)}
          onDone={(message, saved) => {
            changed(message)
            // Phương án C (chủ dự án chọn 2026-11-21): hợp đồng nội trú vừa lưu mà chưa có giường thì hỏi tiếp chọn giường;
            // hai lệnh vẫn tách, ngày vào lấy từ hợp đồng (chủ dự án xác nhận không vi phạm Q-307)
            if (
              saved &&
              saved.residenceType !== 'DAY_CARE' &&
              progress.steps.bed?.state === 'todo' &&
              can('BED_ALLOCATION', 'CREATE')
            )
              setSheet({ kind: 'bed', afterContract: true, defaultDate: saved.startDate })
          }}
        />
      )}
      {/* Phân bổ giường: khung riêng xl (audit 2026-11-26); chưa có giường phù hợp thì mở Danh sách chờ trong khung (BF-01 bước 7b) */}
      {sheet?.kind === 'bed' && (
        <BedAllocationSheet
          afterContract={sheet.afterContract}
          defaultDate={sheet.defaultDate}
          resident={{
            id: resident.id,
            fullName: name,
            profileCode: resident.profileCode,
            status: resident.status,
            currentCareLevel: resident.currentCareLevel ?? null,
          }}
          onClose={() => changed()}
          onSaved={() => changed('Đã phân bổ giường')}
          onOpenWaitingList={() => onNavigate('waiting-list')}
        />
      )}
      {/* Hoàn tất tiếp nhận: popup tại chỗ (audit 2026-11-27), không qua khung Trạng thái */}
      {sheet?.kind === 'complete' && (
        <CompleteAdmissionPopup
          resident={{
            id: resident.id,
            name,
            code: resident.profileCode,
            residence: labelOf(RESIDENCE_TYPES, contract?.residenceType ?? application.desiredResidenceType),
          }}
          roomTypeId={contract?.roomTypeId}
          opinion={opinion}
          checks={progress.requiredSteps.map((s) => ({ key: s.key, label: s.label }))}
          warnings={[
            progress.steps.consent?.state !== 'done' && 'Chưa có bản đồng ý chia sẻ dữ liệu',
            progress.steps.wishes?.state !== 'done' && 'Chưa đủ phiếu nguyện vọng cuối đời, khi điều trị',
          ].filter(Boolean)}
          accounts={{
            resident: can('RESIDENT_ACCOUNT', 'CREATE'),
            family: can('ACCOUNT_PERMISSION_PARAMETER', 'CREATE'),
          }}
          onClose={() => setSheet(null)}
          onDone={(data) =>
            changed(
              ['Đã hoàn tất tiếp nhận', ...(data?.warnings ?? []).map((w) => w.description)].filter(Boolean).join('. '),
            )
          }
        />
      )}
      {sheet?.kind === 'deposit' && (
        <PaymentSheet
          mode="initial"
          residentId={resident.id}
          residentName={name}
          residentCode={resident.profileCode}
          onClose={() => changed()}
          onDone={(message) => changed(message)}
        />
      )}
      {/* Sửa hợp đồng nháp ngay trên màn này, không chuyển sang màn Hợp đồng (audit 2026-11-18) */}
      {sheet?.kind === 'edit-contract' && (
        <ContractSheet
          contract={sheet.contract}
          residentName={name}
          residentCode={resident.profileCode}
          onClose={() => setSheet(null)}
          onDone={changed}
        />
      )}
      {sheet?.kind === 'health' && (
        <InitialHealthSheet
          residentId={resident.id}
          residentName={name}
          allowedCommands={resident.allowedCommands ?? []}
          onClose={() => setSheet(null)}
          onDone={(message) => changed(message)}
        />
      )}
      {sheet?.kind === 'wishes' && (
        <Sheet open onOpenChange={(open) => !open && changed()}>
          <SheetContent side="center" className="gap-0 p-0 sm:max-w-3xl">
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex shrink-0 flex-col gap-1 border-b px-6 pt-6 pb-4 pr-12">
                <SheetTitle className="type-title">{`Ghi nguyện vọng: ${name}`}</SheetTitle>
                <SheetDescription>{resident.profileCode}</SheetDescription>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                <WishTab
                  residentId={resident.id}
                  status={resident.status}
                  allowedCommands={resident.allowedCommands ?? []}
                  profile={resident}
                  initialTab={resident.hasEndOfLifeWish === false || resident.hasTreatmentWish !== false ? 'eol' : 'tr'}
                  inline
                  onChanged={refresh}
                />
              </div>
            </div>
          </SheetContent>
        </Sheet>
      )}
      {sheet?.kind === 'consent' && (
        <ConsentRecordSheet
          residentId={resident.id}
          residentName={name}
          onClose={() => setSheet(null)}
          onDone={() => changed('Đã ghi nhận bản đồng ý')}
        />
      )}
      {sheet?.kind === 'opinion' && (
        <OpinionSheet
          applicationId={application.id}
          residentId={resident.id}
          residentName={name}
          current={opinion}
          onClose={() => setSheet(null)}
          onDone={changed}
        />
      )}
      {sheet?.kind === 'edit-application' && (
        <ApplicationSheet application={application} onClose={() => setSheet(null)} onDone={changed} />
      )}
    </div>
  )
}
