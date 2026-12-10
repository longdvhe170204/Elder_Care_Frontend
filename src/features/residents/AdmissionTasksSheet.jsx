import { useCallback, useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import {
  getResidentsById,
  getResidentsByIdAssessments,
  getResidentsByResidentIdMedicationReconciliations,
  getResidentsByResidentIdPrescriptions,
  postResidentsByIdAssessments,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDate } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { AssessmentSheet } from '../assessments/AssessmentForm'
import { admissionMedication, reconciliationStatus } from '../admissions/admissionProgress'
import { CARE_LEVEL_LABELS } from '../assessments/assessmentLabels'
import { GENDER_LABELS, STATUS_LABELS, ageOf } from './residentLabels'

// Việc tiếp nhận của Bác sĩ, Điều dưỡng (chủ dự án duyệt 2026-11-26; DESIGN.md 5.3): mở từ tab Đang tiếp nhận của màn
// Người cao tuổi, cùng kiểu dòng với Hồ sơ tiếp nhận (dấu trạng thái, tên bước, cột thao tác). Bác sĩ không đọc được lượt
// đăng ký, hợp đồng (api-004, 403). Từ Q-476 (mục 10 việc để sau BF-01) chỉ còn hai việc: đánh giá đầu vào (bắt buộc,
// ADM_A) và đối chiếu thuốc (BF-01 bước 12, phiếu "tiếp nhận"); bỏ xác nhận sức khỏe ban đầu, kiểm chứng mục tự khai, phiếu
// nguyện vọng. Popup giữa màn như các form bước của Hồ sơ tiếp nhận. Chỉ hiển thị, không tự tạo việc (Q-307).

const DONE = 'done'

const found = (result) => result.status === 'fulfilled'

async function loadState(residentId) {
  const [profile, assessments, reconciliations, orders] = await Promise.allSettled([
    getResidentsById({ path: { id: residentId } }),
    getResidentsByIdAssessments({ path: { id: residentId } }),
    getResidentsByResidentIdMedicationReconciliations({ path: { residentId } }),
    getResidentsByResidentIdPrescriptions({ path: { residentId } }),
  ])
  if (!found(profile)) throw profile.reason
  return {
    profile: profile.value.data,
    assessments: found(assessments) ? assessments.value.data : [],
    // Không đọc được phiếu (403, lỗi) thì undefined: bước ghi "Không có quyền xem"
    reconciliation: admissionMedication(
      found(reconciliations) ? reconciliations.value.data : undefined,
      found(orders) ? orders.value.data : undefined,
    ),
  }
}

// Các bước và trạng thái; open: khung cần mở khi bấm nút, navigate: màn sở hữu cần mở
function stepsOf({ profile, assessments, reconciliation }, can) {
  const commands = profile.allowedCommands ?? []
  const has = (...names) => names.some((n) => commands.includes(n))
  const initialConfirmed = assessments.some((a) => a.type === 'INITIAL' && a.status === 'CONFIRMED')
  const draft = assessments.find((a) => a.status === 'DRAFT')
  const medication = reconciliationStatus(reconciliation)
  return [
    {
      key: 'assessment',
      label: 'Đánh giá đầu vào và mức chăm sóc',
      required: true,
      state: initialConfirmed ? DONE : null,
      note: draft ? 'Có phiếu nháp' : 'Chưa lập phiếu',
      action: draft
        ? { label: 'Mở phiếu', open: 'assessment', draftId: draft.id }
        : has('CREATE_ASSESSMENT') && { label: 'Lập đánh giá', open: 'create-assessment' },
      who: 'Bác sĩ',
    },
    {
      // BF-01 bước 12 (Q-411, Q-461): không chặn Hoàn tất tiếp nhận, không có dấu *
      key: 'reconciliation',
      label: 'Nhập thuốc đang dùng',
      state: medication.state === 'done' ? DONE : null,
      closedLabel: medication.closedLabel,
      note: medication.detail,
      urgent: medication.urgent,
      // Q-518: phiếu "tiếp nhận" chỉ Bác sĩ lập và xác nhận
      action: medication.state === 'pending' &&
        (can('MEDICATION_RECONCILIATION', 'CREATE') || can('MEDICATION_RECONCILIATION', 'CONFIRM')) && {
          label: 'Nhận đơn thuốc mới',
          navigate: ['medication', { residentId: profile.id, mode: 'newrx' }],
        },
      who: 'Bác sĩ, Điều dưỡng',
    },
  ]
}

export function AdmissionTasksSheet({ residentId, onClose, onOpenProfile, onChanged, onNavigate }) {
  const { can } = usePermissions()
  const [data, setData] = useState(null)
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  const [opened, setOpened] = useState(null)
  const [notice, setNotice] = useState(null)

  const load = useCallback(async () => {
    try {
      setData(await loadState(residentId))
      setFailure(null)
    } catch (error) {
      setFailure(problemOf(error))
    }
  }, [residentId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp việc khi mở khung
    load()
  }, [load])

  function closeInner() {
    setOpened(null)
    load()
    onChanged?.()
  }

  async function run(action) {
    setNotice(null)
    if (action.navigate) return onNavigate?.(...action.navigate)
    if (action.open !== 'create-assessment') return setOpened(action)
    setFailure(null)
    setBusy(true)
    try {
      const { data: created } = await postResidentsByIdAssessments({
        path: { id: residentId },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { type: 'INITIAL' },
      })
      await load()
      setOpened({ open: 'assessment', draftId: created.id })
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  const profile = data?.profile
  const info = profile?.personalInfo
  const steps = data ? stepsOf(data, can) : []
  const doneCount = steps.filter((s) => s.state === DONE).length
  // Nút chính: việc đầu tiên của bạn, bước bắt buộc trước, không bắt buộc sau (như Hồ sơ tiếp nhận, DESIGN.md 5.3)
  const open = steps.filter((s) => s.state !== DONE && s.action)
  const next = open.find((s) => s.required) ?? open[0]
  const age = ageOf(info?.dateOfBirth)

  return (
    <>
      {/* Khung việc luôn mở; khung của từng việc mở chồng lên, đóng thì về đây */}
      <Sheet open onOpenChange={(next) => !next && !opened && onClose()}>
        <SheetContent side="center" className="gap-0 p-0 sm:max-w-xl">
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex shrink-0 flex-col gap-1 border-b px-6 pt-6 pb-4 pr-12">
              <SheetTitle className="type-title">
                {info ? `Việc tiếp nhận: ${info.fullName}` : 'Việc tiếp nhận'}
              </SheetTitle>
              <SheetDescription className="tabular-nums">
                {profile
                  ? [
                      profile.profileCode,
                      [GENDER_LABELS[info.gender], age !== null && `${age} tuổi`].filter(Boolean).join(', '),
                      `${STATUS_LABELS[profile.status] ?? profile.status}${profile.statusSince ? ` từ ${formatDate(profile.statusSince)}` : ''}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Đang tải'}
              </SheetDescription>
              {data && (
                <p className="type-caption text-muted-foreground tabular-nums">
                  {doneCount} trên {steps.length} việc xong
                </p>
              )}
              {notice && (
                <p role="status" className="type-body-sm text-success-foreground">
                  {notice}
                </p>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {!data && !failure && (
                <div aria-busy="true" className="flex flex-col gap-2 p-6">
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                </div>
              )}
              {failure && (
                <div className="p-6">
                  <ProblemAlert problem={failure} />
                </div>
              )}
              {data && (
                <ol aria-label="Các việc tiếp nhận" className="flex flex-col">
                  {steps.map((step) => {
                    const done = step.state === DONE
                    const primary = step === next
                    return (
                      <li
                        key={step.key}
                        aria-label={step.label}
                        className={cn(
                          'grid grid-cols-[1.5rem_minmax(0,1fr)_11rem] items-center gap-3 border-b px-6 py-3',
                          primary && 'bg-accent/60',
                        )}
                      >
                        {/* Dấu như Hồ sơ tiếp nhận: xong, việc của bạn, chờ người khác */}
                        {done ? (
                          <span className="flex size-4 items-center justify-center rounded-full bg-success-foreground text-card">
                            <Check aria-hidden className="size-3" strokeWidth={3} />
                          </span>
                        ) : step.action ? (
                          <span aria-hidden className="size-4 rounded-full border-2 border-primary" />
                        ) : (
                          <span aria-hidden className="size-4 rounded-full border-[1.5px] border-dashed border-input" />
                        )}
                        <div className="flex min-w-0 flex-col">
                          <span className="type-body-sm">
                            {step.label}
                            {step.required && (
                              <span aria-hidden="true" className="text-destructive">
                                {' '}
                                *
                              </span>
                            )}
                          </span>
                          {!done && step.note && (
                            <span className={cn('type-caption', step.urgent ? 'text-destructive' : 'text-muted-foreground')}>
                              {step.note}
                            </span>
                          )}
                        </div>
                        <div className="flex justify-end">
                          {done ? (
                            <span className="type-body-sm text-success-foreground">Xong</span>
                          ) : step.action ? (
                            <Button
                              type="button"
                              variant={primary ? 'default' : 'outline'}
                              className="h-10 w-full"
                              disabled={busy}
                              onClick={() => run(step.action)}
                            >
                              {step.action.label}
                            </Button>
                          ) : (
                            <span className="type-body-sm text-muted-foreground">
                              {step.closedLabel ?? `Chờ ${step.who}`}
                            </span>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>

            <div className="flex shrink-0 justify-end gap-3 border-t px-6 py-4">
              <Button type="button" variant="outline" className="h-11" onClick={() => onOpenProfile(residentId)}>
                Mở hồ sơ
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {opened?.open === 'assessment' && (
        <AssessmentSheet
          assessmentId={opened.draftId}
          residentId={residentId}
          residentName={info?.fullName}
          resident={profile}
          residentStatus={profile?.status}
          currentLevel={profile?.currentCareLevel ?? null}
          canConfirm={(profile?.allowedCommands ?? []).includes('CONFIRM_ASSESSMENT')}
          onClose={closeInner}
          onChanged={load}
          onConfirmed={(result) => {
            closeInner()
            const level = CARE_LEVEL_LABELS[result?.assessment?.careLevel]
            setNotice(level ? `Đã xác nhận đánh giá đầu vào: ${level}` : 'Đã xác nhận đánh giá đầu vào')
          }}
        />
      )}
    </>
  )
}
