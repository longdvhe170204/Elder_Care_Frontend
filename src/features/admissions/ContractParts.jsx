import { useEffect, useRef, useState } from 'react'
import {
  getContractsById,
  getContractsByIdAddenda,
  getContractsByIdContent,
  getContractsByIdDeposit,
  getContractsByIdDocument,
  getContractsByIdNonStandardTerms,
  getParametersByCode,
  getResidentsById,
  getResidentsByResidentIdRelationships,
  getServices,
  postContracts,
  postContractsByIdCancel,
  postContractsByIdRecordSigned,
  postContractsByIdSubmitTermsForApproval,
  putContractsById,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Pager } from '@/common/Pager'
import { usePaged } from '@/common/usePaged'
import { ProblemAlert } from '@/common/ProblemAlert'
import { CARE_INCLUDES } from '@/common/careIncludes'
import { formatDate } from '@/common/dateTime'
import { uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import {
  ADDENDUM_STATUS,
  BILLING_PERIODS,
  CARE_LEVELS,
  CHANGE_TYPES,
  changeValueText,
  CONTRACT_STATUS,
  PERIODS_OF_RESIDENCE,
  RESIDENCE_TYPES,
  SELECT,
  labelOf,
  money,
  newKey,
} from './admissionLabels'
import { getRoomTypes } from '@/api/api003'
import { CONTRACT_REASONS } from '@/common/quickChoices'

import { Choices, Info, ReasonField, ResidentSelect } from './FormParts'
import { FileInput } from '@/common/FileInput'
import { DateField } from '@/common/DateField'
import { DiscardChangesDialog } from '@/common/DiscardChangesDialog'
import { displayDate, isoDate } from '@/common/dateText'
import { Toggle } from '@/components/ui/toggle'
import { ChevronDown } from 'lucide-react'
import { cn } from 'cn'
import { useBedChangeNames } from './useBedChangeNames'
import { bedText, roomTypeMismatch, useAllocatedBed } from './useAllocatedBed'
import { useInitialCollected } from './useInitialPayment'
import { advanceOf, priceOn, usePriceVersions } from './contractPrices'
import { saveBlob } from '@/features/balance/download'
import { TimeField } from '@/common/TimeField'

// Hôm nay ở Việt Nam, dạng yyyy-MM-dd (en-CA định dạng đúng kiểu này)
const vietnamToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())

// Khung chi tiết và form của hợp đồng (004 T038; US3, US4, FR-019 → FR-025a, FR-028 → FR-031). Nút lệnh theo
// allowedCommands của hợp đồng; trường tài chính ẩn theo quyền (hiddenFields); đặt cọc chỉ đọc vì 017 tính (FR-030).

const REASON_COMMANDS = {
  'submit-terms-for-approval': [
    'Gửi duyệt điều khoản…',
    'Gửi Quản lý viện duyệt điều khoản khác chuẩn',
    postContractsByIdSubmitTermsForApproval,
    'Đã gửi duyệt điều khoản',
  ],
  cancel: ['Hủy hợp đồng', 'Hủy hợp đồng', postContractsByIdCancel, 'Đã hủy hợp đồng'],
}

// Nộp bản scan (lệnh Ghi nhận đã ký, FR-021; Q-482: từ Nháp, không qua Gửi ký). Chủ dự án chọn 2026-12-01 "một nút, giữ dữ
// liệu": bản scan trước; ngày ký điền sẵn hôm nay (không sau hôm nay; backend kiểm thêm không trước ngày lập,
// SIGNED_DATE_INVALID); người ký: chỉ một người đại diện Hiệu lực thì ghi sẵn tên, nhiều người thì chọn chip; nút
// "Hoàn tất hợp đồng". Nội trú phải có giường đã phân bổ: kiểm trước, thiếu thì khóa nút. Backend chặn thêm theo điều kiện
// ký (CONDITION_NOT_MET).
const SIGN_FORM_ID = 'record-signed-form'

// onDownload: tải bản PDF ngay trong form khi chưa in (audit 2026-11-30)
function RecordSignedPanel({ contract, bedLine, bedMissing, onDownload, downloading, onBusy, onDone }) {
  const [dateText, setDateText] = useState(() => displayDate(vietnamToday()))
  const [representatives, setRepresentatives] = useState(null)
  const [representativeId, setRepresentativeId] = useState('')
  const [file, setFile] = useState(null)
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState(null)
  const today = vietnamToday()

  useEffect(() => {
    getResidentsByResidentIdRelationships({ path: { residentId: contract.residentId } })
      // chỉ người đại diện có quan hệ Hiệu lực mới ký được (backend REPRESENTATIVE_REQUIRED)
      .then(({ data }) => {
        const active = data.filter((r) => r.status === 'ACTIVE' && r.representative)
        setRepresentatives(active)
        if (active.length === 1) setRepresentativeId(String(active[0].familyMember.id))
      })
      .catch((e) => {
        setRepresentatives([])
        setFailure(problemOf(e))
      })
  }, [contract.residentId])

  const signedDate = isoDate(dateText)
  const errors = {
    date: !dateText.trim()
      ? 'Nhập ngày ký'
      : !signedDate
        ? 'Nhập ngày có thật, dạng DD/MM/YYYY'
        : signedDate > today && 'Ngày ký không sau hôm nay',
    representative: !representativeId && 'Chọn người đại diện ký',
    file: !file && 'Chọn bản scan hợp đồng đã ký',
  }
  const shown = (key) => (submitted ? errors[key] || null : null)

  async function save(event) {
    event.preventDefault()
    setSubmitted(true)
    if (bedMissing || Object.values(errors).some(Boolean)) return
    onBusy(true)
    setFailure(null)
    try {
      const scanFileId = await uploadFile(file)
      await postContractsByIdRecordSigned({
        path: { id: contract.id },
        headers: newKey(),
        body: { signedDate, signingRepresentativeId: Number(representativeId), scanFileId },
      })
      onDone('Đã nộp bản scan, hợp đồng Hiệu lực')
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      onBusy(false)
    }
  }

  return (
    <form
      id={SIGN_FORM_ID}
      onSubmit={save}
      noValidate
      aria-label="Nộp bản scan hợp đồng đã ký"
      className="flex flex-col gap-4 rounded-xl bg-muted/50 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="type-label">Nộp bản scan hợp đồng đã ký</h3>
        {onDownload && (
          <p className="type-body-sm text-muted-foreground">
            Chưa in hợp đồng?{' '}
            <Button type="button" variant="link" className="h-auto p-0" disabled={downloading} onClick={onDownload}>
              {downloading ? 'Đang tạo PDF…' : 'Tải PDF'}
            </Button>
          </p>
        )}
      </div>
      {bedLine && (
        <p className={cn('type-body-sm', bedMissing ? 'text-destructive' : 'text-success-foreground')}>{bedLine}</p>
      )}
      <Field data-invalid={!!shown('file') || undefined}>
        <FieldLabel htmlFor="signed-scan">
          Bản scan hợp đồng đã ký
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        </FieldLabel>
        <FileInput
          id="signed-scan"
          accept="application/pdf,image/*"
          aria-invalid={!!shown('file') || undefined}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        {shown('file') && <FieldError>{shown('file')}</FieldError>}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={!!shown('date') || undefined}>
          <FieldLabel htmlFor="signed-date">
            Ngày ký
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </FieldLabel>
          <DateField
            id="signed-date"
            value={dateText}
            onChange={setDateText}
            max={today}
            invalid={!!shown('date')}
            aria-required="true"
          />
          {shown('date') && <FieldError>{shown('date')}</FieldError>}
        </Field>
        <Field data-invalid={!!shown('representative') || undefined}>
          <span id="signed-representative-label" className="type-label">
            Người đại diện ký
            <span aria-hidden="true" className="ml-1 text-destructive">
              *
            </span>
          </span>
          {representatives === null ? (
            <span className="type-body-sm text-muted-foreground">Đang tải…</span>
          ) : representatives.length === 0 ? (
            <span className="type-body-sm text-destructive">Chưa có người đại diện Hiệu lực</span>
          ) : representatives.length === 1 ? (
            <span className="type-body flex h-11 items-center">{representatives[0].familyMember.fullName}</span>
          ) : (
            <div role="radiogroup" aria-labelledby="signed-representative-label" className="flex flex-wrap gap-2">
              {representatives.map((r) => {
                const id = String(r.familyMember.id)
                return (
                  <label
                    key={r.id}
                    className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-input bg-background px-3 type-body-sm has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                  >
                    <input
                      type="radio"
                      name="signed-representative"
                      className="sr-only"
                      checked={representativeId === id}
                      onChange={() => setRepresentativeId(id)}
                    />
                    {r.familyMember.fullName}
                  </label>
                )
              })}
            </div>
          )}
          {shown('representative') && <FieldError>{shown('representative')}</FieldError>}
        </Field>
      </div>
      {failure && <ProblemAlert problem={failure} />}
    </form>
  )
}

const STATUS_DOT = {
  DRAFT: 'bg-muted-foreground',
  ACTIVE: 'bg-success-foreground',
}

// Chi tiết hợp đồng (audit BF-01 2026-11-27, chủ dự án duyệt bản phác): đầu khung số hợp đồng và chấm trạng thái; phần lệnh
// (Nộp bản scan, Hủy, Gửi duyệt điều khoản) mở ngay dưới đầu khung; thông tin hai cột;
// Chi phí có đơn giá và tổng phí cố định theo kỳ ("Mỗi tháng", "Mỗi ngày", "Mỗi buổi"); Đặt cọc "Cần … · đã thu …"; chân khung: "Hủy hợp đồng…" chữ đỏ bên trái, lệnh khác bên
// phải, nút chính "Nộp bản scan" (lệnh Ghi nhận đã ký; đổi tên 2026-12-01). Q-482 (chủ dự án chốt 2026-11-30): bỏ Gửi ký, Trả về nháp; nút "Tải PDF hợp đồng" tải bản
// mẫu Bên A, Bên B để in, ký (backend chặn Nháp chưa đạt điều kiện ký, hiện lỗi ở khung). Audit 2026-11-30 (chủ dự án
// duyệt): chân khung một hàng căn phải, nút chính cuối hàng; "Gửi duyệt điều khoản…" chỉ khi có điều khoản khác chuẩn; Chi
// phí có dòng "Đặt cọc" ngay trên "Chi phí ban đầu"; hợp đồng Nháp ghi "Thu sau khi hoàn tất hợp đồng"; form có "Tải PDF".
// framed: trong popup thì
// đầu, chân cố định, giữa cuộn; ở màn Hợp đồng (khung chi tiết) thì xếp liền.
export function ContractDetail({
  contract,
  residentName,
  residentCode,
  canUpdate,
  onChanged,
  onEdit,
  Title,
  Description,
  framed = false,
}) {
  const [deposit, setDeposit] = useState(null)
  const [addenda, setAddenda] = useState([])
  const [current, setCurrent] = useState(null)
  const [terms, setTerms] = useState([])
  const [mode, setMode] = useState(null)
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  const [roomTypeName, setRoomTypeName] = useState(null)
  const [catalog, setCatalog] = useState({})
  const [downloading, setDownloading] = useState(false)
  // Trong popup mỗi trang hai phụ lục
  const addendaPaged = usePaged(addenda, framed ? 2 : Number.MAX_SAFE_INTEGER)
  const bedNames = useBedChangeNames(
    addenda
      .filter((a) => a.changeTypes?.includes('BED') || a.changeTypes?.includes('SERVICE'))
      .flatMap((a) => [a.contentBefore, a.contentAfter]),
  )
  const allocated = useAllocatedBed(contract.residentId, contract.id)
  const collected = useInitialCollected(contract.residentId, contract.id)
  const mismatch = roomTypeMismatch(allocated, contract.roomTypeId)
  const allowed = canUpdate ? (contract.allowedCommands ?? []) : []
  const draft = contract.status === 'DRAFT'
  const active = contract.status === 'ACTIVE'
  const residential = ['LONG_TERM_RESIDENTIAL', 'SHORT_TERM_RESIDENTIAL'].includes(contract.residenceType)
  // FR-020a: Hành chính tải bản PDF của hợp đồng Nháp (không chờ duyệt điều khoản) hoặc đã ký
  const printable =
    canUpdate && (draft ? !contract.awaitingTermsApproval : ['ACTIVE', 'ENDED', 'TERMINATED'].includes(contract.status))
  // BR-M02-09: hợp đồng hiệu lực tại một ngày = bản gốc + phụ lục đã áp dụng tới ngày đó
  const shown = { ...contract, ...(current?.content ?? {}) }
  const services = shown.services ?? []
  const prices = usePriceVersions(services.map((s) => s.serviceId))
  const priceOf = (id) => (prices[id] ? priceOn(prices[id], shown.startDate ?? vietnamToday()) : undefined)
  const lines = services.map((s) => ({
    type: catalog[s.serviceId]?.type,
    billingPeriod: catalog[s.serviceId]?.billingPeriod,
    price: priceOf(s.serviceId),
  }))
  const totals = feeTotals(lines)
  // Chi phí ban đầu = khoản cần đặt cọc + ứng trước tháng đầu (chủ dự án chọn 2026-11-29, như form lập; chỉ là số hiển thị)
  // Q-484: ứng trước tháng đầu do 004 tính (GET /contracts/{id}/deposit advanceAmount); chưa đọc được thì tính tạm ở web
  const advance = deposit?.advanceAmount ?? advanceOf(lines)
  const depositRequired = !deposit
    ? null
    : deposit.notRequired || deposit.status === 'NOT_REQUIRED'
      ? 0
      : (deposit.requiredAmount ?? null)
  const initialCost = advance != null && depositRequired != null ? advance + depositRequired : null

  // Loại phòng, dịch vụ đăng ký ghi bằng tên (4b, chủ dự án duyệt 2026-11-21); không đọc được danh mục thì ghi "mã …"
  useEffect(() => {
    let cancelled = false
    if (contract.roomTypeId)
      getRoomTypes({ query: {} })
        .then(({ data }) => !cancelled && setRoomTypeName(data.find((t) => t.id === contract.roomTypeId)?.name ?? null))
        .catch(() => {})
    if (contract.services?.length)
      getServices({ query: {} })
        .then(({ data }) => !cancelled && setCatalog(Object.fromEntries(data.map((s) => [s.id, s]))))
        .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [contract.roomTypeId, contract.services?.length])

  useEffect(() => {
    let cancelled = false
    if (active)
      getContractsByIdContent({ path: { id: contract.id }, query: { date: vietnamToday() } })
        .then(({ data }) => !cancelled && setCurrent(data))
        .catch(() => {})
    getContractsByIdDeposit({ path: { id: contract.id } })
      .then(({ data }) => !cancelled && setDeposit(data))
      .catch(() => {})
    getContractsByIdAddenda({ path: { id: contract.id } })
      .then(({ data }) => !cancelled && setAddenda(data))
      .catch(() => {})
    if (draft)
      getContractsByIdNonStandardTerms({ path: { id: contract.id } })
        .then(({ data }) => !cancelled && setTerms(data))
        .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [contract.id, draft, active])

  function open(next) {
    setMode(next)
    setReason('')
    setSubmitted(false)
    setFailure(null)
  }

  async function run(call, body, message) {
    setBusy(true)
    setFailure(null)
    try {
      const { data } = await call({ path: { id: contract.id }, headers: newKey(), ...(body && { body }) })
      const warnings = (data?.warnings ?? []).map((w) => w.description).filter(Boolean)
      open(null)
      onChanged(warnings.length ? `${message}. Lưu ý: ${warnings.join('; ')}` : message)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  // FR-020a: bản hợp đồng PDF để in, ký; hợp đồng đã ký tải lại được
  async function downloadDocument() {
    setDownloading(true)
    setFailure(null)
    try {
      const { data } = await getContractsByIdDocument({ path: { id: contract.id }, responseType: 'blob' })
      saveBlob(data, `hop-dong-${contract.contractNumber ?? contract.id}.pdf`)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setDownloading(false)
    }
  }

  function submitReason() {
    setSubmitted(true)
    if (!reason.trim()) return
    const [, , call, message] = REASON_COMMANDS[mode]
    run(call, { reason: reason.trim() }, message)
  }

  const bed = allocated.bed
  // FR-021: giường phải bắt đầu trong hoặc trước ngày bắt đầu hợp đồng (chủ dự án yêu cầu kiểm trước 2026-11-27)
  const bedLate = !!(bed?.startDate && contract.startDate && bed.startDate > contract.startDate)
  const bedBlocked = residential && (!bed || bedLate)
  const bedLine = residential
    ? !bed
      ? 'Chưa có giường phân bổ: chọn giường trước khi hoàn tất hợp đồng'
      : bedLate
        ? `Giường ${bedText(bed.location)} bắt đầu ${formatDate(bed.startDate)}, sau ngày bắt đầu hợp đồng ${formatDate(contract.startDate)}: sửa ngày bắt đầu hợp đồng, hoặc chọn lại giường`
        : `Giường: ${bedText(bed.location)}${bed.startDate ? `, bắt đầu ${formatDate(bed.startDate)}` : ''}`
    : null

  const header = (
    <div className={cn('flex flex-col gap-1', framed && 'shrink-0 border-b px-6 pt-5 pr-12 pb-3')}>
      <Title className="type-title flex flex-wrap items-center gap-x-3">
        {`Hợp đồng ${contract.contractNumber ?? 'chưa có số'}`}
        <span className="type-body-sm inline-flex items-center gap-1.5 font-normal">
          <span aria-hidden="true" className={cn('size-2 rounded-full', STATUS_DOT[contract.status] ?? 'bg-border')} />
          {CONTRACT_STATUS[contract.status] ?? contract.status}
        </span>
      </Title>
      <Description className="type-body-sm text-muted-foreground">
        {[residentName, residentCode].filter(Boolean).join(' · ')}
      </Description>
    </div>
  )

  const panel =
    mode === 'record-signed' ? (
      <RecordSignedPanel
        contract={contract}
        bedLine={bedLine}
        bedMissing={bedBlocked}
        onDownload={printable ? downloadDocument : null}
        downloading={downloading}
        onBusy={setBusy}
        onDone={(m) => {
          open(null)
          onChanged(m)
        }}
      />
    ) : mode ? (
      <div className="flex flex-col gap-3 rounded-xl bg-muted/50 p-4">
        <h3 className="type-label">{REASON_COMMANDS[mode][1]}</h3>
        <ReasonField
          id="contract-reason"
          options={CONTRACT_REASONS[mode]}
          value={reason}
          onChange={setReason}
          error={submitted && !reason.trim() ? 'Nhập lý do' : null}
        />
      </div>
    ) : null

  const alerts = (
    <>
      {panel}
      {failure && <ProblemAlert problem={failure} />}
      {contract.overdueSince && (
        <p className="type-body-sm text-destructive">{`Quá hạn từ ${formatDate(contract.overdueSince)}`}</p>
      )}
    </>
  )
  const info = (
    <>
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <Info label="Loại lưu trú">{labelOf(RESIDENCE_TYPES, shown.residenceType)}</Info>
        <Info label="Thời gian">
          {`Từ ${formatDate(shown.startDate)}${shown.endDate ? ` đến ${formatDate(shown.endDate)}` : ''}`}
        </Info>
        <Info label="Mức chăm sóc">{labelOf(CARE_LEVELS, shown.careLevel)}</Info>
        <Info label="Kỳ tính phí lưu trú">{labelOf(BILLING_PERIODS, shown.residencyFeeBillingPeriod)}</Info>
        {contract.roomTypeId && (
          <Info label="Loại phòng">{roomTypeName ?? `Loại phòng mã ${contract.roomTypeId}`}</Info>
        )}
        {bed && <Info label="Giường đã phân bổ">{bedText(bed.location)}</Info>}
        {contract.signedDate && <Info label="Ngày ký">{formatDate(contract.signedDate)}</Info>}
        {contract.terminationReason && <Info label="Lý do chấm dứt">{contract.terminationReason}</Info>}
      </div>
      {mismatch && (
        <p className="type-body-sm rounded-md border border-warning-foreground/40 bg-warning px-3 py-2 text-warning-foreground">
          {mismatch}
        </p>
      )}
      {current?.addendumId && (
        <p className="type-caption text-muted-foreground">
          {`Theo phụ lục hiệu lực từ ${formatDate(current.effectiveFrom)}; bản gốc giữ nguyên.`}
        </p>
      )}
    </>
  )
  const costs = (
    <>
      {services.length > 0 && (
        <section aria-labelledby="contract-services" className="flex flex-col gap-1">
          <h3 id="contract-services" className="type-label">
            Chi phí
          </h3>
          <ul className="flex flex-col">
            {services.map((s) => (
              <li key={s.serviceId} className="type-body-sm flex flex-wrap justify-between gap-x-4 py-0.5">
                <span>{catalog[s.serviceId]?.name ?? `Dịch vụ mã ${s.serviceId}`}</span>
                <span className="tabular-nums text-muted-foreground">
                  {priceText(priceOf(s.serviceId), catalog[s.serviceId]?.billingPeriod)}
                </span>
              </li>
            ))}
          </ul>
          {totals.length > 0 && (
            <div className="flex flex-col border-t pt-2">
              {totals.map((t) => (
                <p key={t.period} className="flex justify-between gap-4 type-body-sm font-medium">
                  <span>{t.label}</span>
                  <span className="tabular-nums">{money(t.total)}</span>
                </p>
              ))}
            </div>
          )}
          {initialCost != null && (
            <div className="flex flex-col border-t pt-2">
              <p className="flex justify-between gap-4 type-body-sm">
                <span>Ứng trước tháng đầu</span>
                <span className="tabular-nums">{money(advance)}</span>
              </p>
              <p className="flex justify-between gap-4 type-body-sm">
                <span>Đặt cọc</span>
                <span className="tabular-nums">{money(depositRequired)}</span>
              </p>
              <p className="flex justify-between gap-4 type-body-sm font-medium">
                <span>Chi phí ban đầu</span>
                <span className="tabular-nums">{money(initialCost)}</span>
              </p>
            </div>
          )}
        </section>
      )}
      {deposit && (
        <section className="flex flex-col gap-1">
          <h3 className="type-label">Thu tiền ban đầu</h3>
          <p className="type-body-sm tabular-nums">
            {[
              // cọc và ứng trước tháng đầu thu cùng lúc (Q-483, Q-484); số cần thu đã có ở dòng "Chi phí ban đầu" thì không nhắc lại
              initialCost == null && depositRequired != null && `Cần cọc ${money(depositRequired)}`,
              // Q-482: sổ cọc, sổ số dư mở khi hợp đồng Hiệu lực, hợp đồng Nháp chưa thu được
              ...(draft
                ? ['Thu sau khi hoàn tất hợp đồng']
                : [
                    collected != null && `đã thu ${money(collected)}`,
                    collected != null &&
                      initialCost != null &&
                      (collected >= initialCost ? 'Đã thu đủ' : 'Chưa thu đủ'),
                  ]),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </section>
      )}
    </>
  )
  const extras = (
    <>
      {terms.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="type-label">Điều khoản khác chuẩn</h3>
          <ul className="flex flex-col gap-1">
            {terms.map((t) => (
              <li key={t.type} className="type-body-sm">
                {t.description}
                <span className="block type-caption text-muted-foreground">{`Chuẩn: ${t.standardValue}; đề xuất: ${t.proposedValue}`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {addenda.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="type-label">Phụ lục</h3>
          <ul className="flex flex-col gap-1">
            {addendaPaged.items.map((a) => (
              <li key={a.id} className="type-body-sm">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span>{`Hiệu lực ${formatDate(a.effectiveDate)}`}</span>
                  <span className="type-caption text-muted-foreground">{ADDENDUM_STATUS[a.status] ?? a.status}</span>
                </span>
                {(a.changeTypes ?? []).map((type) => (
                  <span key={type} className="block">
                    {`${labelOf(CHANGE_TYPES, type)}: ${changeValueText(type, a.contentBefore, bedNames)} → ${changeValueText(type, a.contentAfter, bedNames)}`}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          <Pager {...addendaPaged} label="Trang phụ lục" />
        </section>
      )}
    </>
  )
  // Trong popup chia hai cột để không phải cuộn: thông tin bên trái, chi phí bên phải; đang làm một lệnh thì ô nhập của
  // lệnh ở cột trái, thông tin hợp đồng sang cột phải, chi phí hiện lại sau khi đóng lệnh
  const body = framed ? (
    <div className="grid min-h-0 flex-1 content-start items-start gap-x-6 gap-y-4 overflow-y-auto px-6 py-4 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        {alerts}
        {!panel && info}
        {!panel && extras}
      </div>
      <div className="flex min-w-0 flex-col gap-3">{panel ? info : costs}</div>
    </div>
  ) : (
    <div className="flex flex-col gap-6">
      {alerts}
      {info}
      {costs}
      {extras}
    </div>
  )

  const footerClass = cn('flex flex-wrap items-center gap-3', framed ? 'shrink-0 border-t px-6 py-4' : 'border-t pt-4')
  const footer = mode ? (
    <div className={cn(footerClass, 'justify-end')}>
      <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => open(null)}>
        Thôi
      </Button>
      {mode === 'record-signed' ? (
        <Button type="submit" form={SIGN_FORM_ID} className="h-11" disabled={busy || bedBlocked}>
          {busy ? 'Đang lưu…' : 'Hoàn tất hợp đồng'}
        </Button>
      ) : (
        <Button
          className="h-11"
          variant={mode === 'cancel' ? 'destructive' : 'default'}
          disabled={busy}
          onClick={submitReason}
        >
          {REASON_COMMANDS[mode][1]}
        </Button>
      )}
    </div>
  ) : allowed.length > 0 || printable ? (
    <div className={cn(footerClass, 'justify-end')}>
      {allowed.includes('cancel') && (
        <Button
          variant="ghost"
          className="mr-auto h-11 px-2 text-destructive hover:text-destructive"
          onClick={() => open('cancel')}
        >
          {REASON_COMMANDS.cancel[0]}
        </Button>
      )}
      {allowed.includes('update') && (
        <Button variant="outline" className="h-11" onClick={() => onEdit(contract)}>
          Sửa nội dung
        </Button>
      )}
      {/* chỉ khi có điều khoản khác chuẩn: không có thì backend trả 409 NO_NON_STANDARD_TERMS (audit 2026-11-30) */}
      {terms.length > 0 && allowed.includes('submit-terms-for-approval') && (
        <Button variant="outline" className="h-11" onClick={() => open('submit-terms-for-approval')}>
          {REASON_COMMANDS['submit-terms-for-approval'][0]}
        </Button>
      )}
      {printable && (
        <Button variant="outline" className="h-11" disabled={downloading} onClick={downloadDocument}>
          {downloading ? 'Đang tạo PDF…' : 'Tải PDF hợp đồng'}
        </Button>
      )}
      {allowed.includes('record-signed') && (
        <Button className="h-11" onClick={() => open('record-signed')}>
          Nộp bản scan
        </Button>
      )}
    </div>
  ) : null

  return (
    <div className={cn('flex flex-col', framed ? 'h-full min-h-0' : 'gap-6')}>
      {header}
      {body}
      {footer}
    </div>
  )
}

const DAYS = [
  [1, 'Thứ hai'],
  [2, 'Thứ ba'],
  [3, 'Thứ tư'],
  [4, 'Thứ năm'],
  [5, 'Thứ sáu'],
  [6, 'Thứ bảy'],
  [7, 'Chủ nhật'],
]

// Lập hợp đồng Nháp hoặc sửa Nháp (tải lại để lấy ETag cho If-Match). residentId: người cao tuổi đã biết khi lập mới
// (mở từ màn Hồ sơ tiếp nhận); khi đó và khi sửa chỉ hiện họ tên ở đầu khung, không có ô chọn người cao tuổi khác
// (chủ dự án yêu cầu 2026-11-17). Ô chọn chỉ còn khi lập từ danh sách Hợp đồng, chưa gắn với ai.
// Audit BF-01 2026-11-27 (chủ dự án duyệt): một trang ba phần (Lưu trú; Mức, phòng; Dịch vụ), cột phải Tóm tắt chi
// phí, đầu và chân khung cố định, đóng khi đã nhập thì hỏi lại. Dịch vụ theo Q-426: dịch vụ chăm sóc theo mức, phí lưu trú
// theo loại phòng, buổi bán trú theo loại lưu trú là tác động kèm lựa chọn (Q-300), không tick tay; chỉ phục hồi, hoạt động,
// đưa đi khám, tiêm là dịch vụ đi kèm chọn được (gập lại, không bắt buộc), luôn ngoài gói, tính theo lần (chủ dự án bỏ nút
// "Thuộc gói" 2026-11-27; lưu lại thì mọi dòng gửi inPackage false); suất ăn, người thân ở lại, thuốc, vật phẩm, vật tư
// đi theo luồng riêng nên không có trong form. Tóm tắt hiện "Ứng trước tháng đầu" (một tháng phí cố định giá tháng) và "Chi
// phí ban đầu" = cọc + ứng trước; chỉ là số hiển thị, không chặn tiếp nhận (chủ dự án chọn 2026-11-29).
// Mục 13, 15, 16 việc để sau BF-01 (chủ dự án chốt 2026-11-30): mức chăm sóc chỉ đọc, là mức hiện hành của người cao tuổi
// (đánh giá đầu vào đã xác nhận, Q-478), kèm danh sách việc của mức (includedTasks, Q-477); bỏ phần Đặt cọc: mọi hợp đồng
// đều đặt cọc, khoản cọc do hệ thống tính khi lưu (Q-479), Tóm tắt hiện contract.depositAmount, chưa lưu hoặc đã đổi thì
// web tính tạm theo cùng công thức (depositEstimate); tách hai khối "Phụ phí chăm sóc" (mở sẵn khi đánh giá có nhu cầu
// chăm sóc, không tự chọn) và "Dịch vụ đi kèm" (gập, thêm sau được qua điều chỉnh lưu trú).
// defaults (lập mới từ Hồ sơ tiếp nhận; chủ dự án duyệt 2026-11-27, chép lại thông tin Hành chính đã ghi, không phải gợi ý
// Q-307): residenceType, startDate (yyyy-MM-dd) từ lượt đăng ký; roomTypeId của giường đã phân bổ. Sửa được trước khi lưu.
// Kỳ tính phí, dịch vụ đi kèm không điền sẵn.
const FORM_ID = 'contract-form'
// Q-464: phụ phí chăm sóc (sonde, thay băng, khí quản, oxy); bỏ tiêm (viện không khám chữa bệnh)
const SUPPLEMENT_TYPES = ['CARE_SUPPLEMENT']
const EXTRA_TYPES = ['REHABILITATION', 'ACTIVITY', 'MEDICAL_ESCORT']
const UNIT_OF = { MONTH: 'tháng', DAY: 'ngày', SESSION: 'buổi', OCCURRENCE: 'lần', UNIT: 'đơn vị' }
// CFG-M02-19 mặc định (Q-479); vai trò không đọc được tham số thì tính tạm theo mặc định
const DEFAULT_DEPOSIT_MONTHS = 1

// Khoản cọc tạm tính, cùng công thức với backend (Q-479, DepositAmount): số tháng × phí cố định một tháng (phí lưu trú hoặc
// buổi bán trú, phí chăm sóc theo mức, phụ phí chăm sóc); giá tháng lấy đơn giá, giá ngày × 30 (hợp đồng có ngày kết thúc
// dưới 30 ngày thì × số ngày), giá buổi × số buổi một tuần theo lịch đến × 4. null khi một dòng chưa xem được đơn giá.
const DEPOSIT_TYPES = ['CARE', 'RESIDENCY_FEE', 'DAY_CARE_SESSION', 'CARE_SUPPLEMENT']
function depositEstimate({ lines, months, startDate, endDate, schedule }) {
  const fixed = lines.filter((l) => DEPOSIT_TYPES.includes(l.type))
  if (fixed.length === 0 || fixed.some((l) => l.price === undefined)) return null
  const days =
    startDate && endDate ? Math.min(30, Math.round((new Date(endDate) - new Date(startDate)) / 86_400_000) + 1) : 30
  const sessions = schedule.filter((r) => r.dayOfWeek != null).length * 4
  const units = { MONTH: 1, DAY: days, SESSION: sessions }
  return months * fixed.reduce((sum, l) => sum + l.price * (units[l.billingPeriod] ?? 0), 0)
}

const priceText = (price, period) =>
  price === undefined ? 'Chưa xem được đơn giá' : `${money(price)}/${UNIT_OF[period] ?? 'lần'}`

// Phí cố định của hợp đồng (Q-462, Q-464 (8)) cộng theo kỳ tính của dòng; dịch vụ đi kèm chỉ thu khi dùng nên không cộng
// (chủ dự án duyệt 2026-11-29). Kỳ có dòng chưa xem được đơn giá thì không hiện tổng của kỳ đó.
const FEE_TYPES = ['CARE', 'RESIDENCY_FEE', 'DAY_CARE_SESSION', 'CARE_SUPPLEMENT']
const PERIOD_TOTALS = [
  ['MONTH', 'Mỗi tháng'],
  ['DAY', 'Mỗi ngày'],
  ['SESSION', 'Mỗi buổi'],
]
function feeTotals(lines) {
  return PERIOD_TOTALS.flatMap(([period, label]) => {
    const group = lines.filter((l) => FEE_TYPES.includes(l.type) && l.billingPeriod === period)
    if (group.length === 0 || group.some((l) => l.price === undefined)) return []
    return [{ period, label, total: group.reduce((sum, l) => sum + l.price, 0) }]
  })
}

function ContractCostSummary({ lines, deposit, advance, initialCost }) {
  const totals = feeTotals(lines)
  return (
    <section
      aria-labelledby="contract-cost"
      className="flex h-fit flex-col gap-3 rounded-xl bg-muted/50 p-4 md:sticky md:top-0 xl:gap-2 xl:p-3"
    >
      <h3 id="contract-cost" className="type-card-title">
        Tóm tắt chi phí
      </h3>
      {lines.length === 0 ? (
        <p className="type-body-sm text-muted-foreground">Chưa có khoản nào.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lines.map((l) => (
            <li key={l.id} className="flex flex-col">
              <span className="type-body-sm">{l.name}</span>
              <span className="type-caption tabular-nums text-muted-foreground">
                {priceText(l.price, l.billingPeriod)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {totals.length > 0 && (
        <div className="flex flex-col gap-1 border-t pt-3">
          {totals.map((t) => (
            <p key={t.period} className="flex items-baseline justify-between gap-2">
              <span className="type-label">{t.label}</span>
              <span className="type-card-title tabular-nums whitespace-nowrap">{money(t.total)}</span>
            </p>
          ))}
        </div>
      )}
      {deposit && (
        <p className="flex items-baseline justify-between gap-2 border-t pt-3">
          <span className="type-label">Đặt cọc</span>
          <span className="type-body-sm tabular-nums whitespace-nowrap">{deposit}</span>
        </p>
      )}
      {advance != null && (
        <p className="flex items-baseline justify-between gap-2">
          <span className="type-label">Ứng trước tháng đầu</span>
          <span className="type-body-sm tabular-nums whitespace-nowrap">{money(advance)}</span>
        </p>
      )}
      {initialCost != null && (
        <p className="flex items-baseline justify-between gap-2 border-t pt-3">
          <span className="type-label">Chi phí ban đầu</span>
          <span className="type-card-title tabular-nums whitespace-nowrap">{money(initialCost)}</span>
        </p>
      )}
    </section>
  )
}

function Required() {
  return (
    <span aria-hidden="true" className="text-destructive">
      *
    </span>
  )
}

function Section({ number, title, className, children }) {
  return (
    <section
      aria-label={title}
      className={cn(
        'flex flex-col gap-5 border-t py-6 first:border-0 first:pt-0 xl:min-w-0 xl:gap-3 xl:border-t-0 xl:px-4 xl:py-0 xl:first:pl-0',
        className,
      )}
    >
      <h3 className="type-label">{`${number} · ${title}`}</h3>
      {children}
    </section>
  )
}

function DateInput({ id, label, required, value, onChange, error }) {
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>
        {label}
        {required && <Required />}
      </FieldLabel>
      <DateField id={id} value={value} onChange={onChange} invalid={!!error} aria-required={required || undefined} />
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

export function ContractSheet({
  contract,
  residentId: presetResidentId = null,
  residentName = null,
  residentCode = null,
  defaults = {},
  onClose,
  onDone,
}) {
  const editing = !!contract
  const fixedResident = editing || presetResidentId != null
  const [etag, setEtag] = useState(null)
  const [catalog, setCatalog] = useState(null)
  const [residentId, setResidentId] = useState(
    contract ? String(contract.residentId) : presetResidentId ? String(presetResidentId) : '',
  )
  const [type, setType] = useState(contract?.residenceType ?? defaults.residenceType ?? '')
  const [startText, setStartText] = useState(displayDate(contract?.startDate ?? defaults.startDate))
  const [endText, setEndText] = useState(displayDate(contract?.endDate))
  // Mức chăm sóc hiện hành và nhu cầu chăm sóc của người cao tuổi (Q-478: mức của hợp đồng là mức đã đánh giá); undefined
  // khi chưa tải, null khi chưa có đánh giá đầu vào
  const [person, setPerson] = useState(undefined)
  const [depositMonths, setDepositMonths] = useState(DEFAULT_DEPOSIT_MONTHS)
  const [period, setPeriod] = useState(contract?.residencyFeeBillingPeriod ?? '')
  const [picked, setPicked] = useState(
    () => new Map((contract?.services ?? []).map((s) => [s.serviceId, !!s.inPackage])),
  )
  const [schedule, setSchedule] = useState(contract?.arrivalSchedule ?? [])
  const [roomTypes, setRoomTypes] = useState(null)
  const [roomTypeId, setRoomTypeId] = useState(() => {
    const id = contract ? contract.roomTypeId : defaults.roomTypeId
    return id ? String(id) : ''
  })
  // Dịch vụ đi kèm gập sẵn; sửa hợp đồng đã có dòng ngoài chăm sóc, phí lưu trú thì mở sẵn. Phụ phí chăm sóc mở sẵn khi
  // đánh giá có nhu cầu chăm sóc (null: theo đánh giá, chưa bấm)
  const [extrasOpen, setExtrasOpen] = useState(() => (contract?.services ?? []).length > 2)
  const [supplementsOpen, setSupplementsOpen] = useState(null)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const form = useRef(null)
  const allocated = useAllocatedBed(residentId, null)

  useEffect(() => {
    getServices({ query: {} })
      .then(({ data }) => setCatalog(data.filter((s) => s.status === 'ACTIVE')))
      .catch(() => setCatalog([]))
    getRoomTypes({ query: {} })
      .then(({ data }) => setRoomTypes(data.filter((t) => t.status === 'ACTIVE')))
      .catch(() => setRoomTypes([]))
    if (editing)
      getContractsById({ path: { id: contract.id } })
        .then(({ etag: tag }) => setEtag(tag))
        .catch((e) => setFailure(problemOf(e)))
    getParametersByCode({ path: { code: 'CFG-M02-19' } })
      .then(({ data }) => {
        const months = Number(data?.currentValue ?? data?.defaultValue)
        if (months > 0) setDepositMonths(months)
      })
      .catch(() => {})
  }, [editing, contract?.id])

  useEffect(() => {
    if (!residentId) return undefined
    let live = true
    getResidentsById({ path: { id: Number(residentId) } })
      .then(({ data }) => live && setPerson({ level: data.currentCareLevel ?? null, needs: data.careNeeds ?? [] }))
      .catch(() => live && setPerson({ level: null, needs: [] }))
    return () => {
      live = false
    }
  }, [residentId])
  const level = person?.level ?? ''

  const startDate = isoDate(startText)
  const endDate = isoDate(endText)
  // Ngày bắt đầu của giường đã phân bổ: hợp đồng nội trú không được bắt đầu sớm hơn (004 FR-021)
  const bedStart = allocated.bed?.startDate ?? null
  // 004 FR-019: hợp đồng nội trú ghi loại phòng (giường do phân bổ của 003); chỉ loại phòng phục vụ loại lưu trú đã chọn
  const residential = type === 'LONG_TERM_RESIDENTIAL' || type === 'SHORT_TERM_RESIDENTIAL'
  const bedError =
    residential &&
    bedStart &&
    startDate &&
    startDate < bedStart &&
    `Giường bắt đầu ${displayDate(bedStart)}; ngày bắt đầu hợp đồng không được sớm hơn (FR-021)`
  const roomTypeOptions = (roomTypes ?? [])
    .filter((t) => (type === 'SHORT_TERM_RESIDENTIAL' ? t.servesShortTerm : t.servesLongTerm))
    .sort((a, b) => (a.standardBeds ?? 99) - (b.standardBeds ?? 99))
    .map((t) => [String(t.id), t.name])
  const periodOptions = BILLING_PERIODS.filter(([value]) => (PERIODS_OF_RESIDENCE[type] ?? []).includes(value))
  const errors = {
    resident: !residentId && 'Chọn người cao tuổi',
    type: !type && 'Chọn loại lưu trú',
    start: !startText.trim() ? 'Nhập ngày bắt đầu' : !startDate ? 'Nhập ngày có thật, dạng DD/MM/YYYY' : bedError,
    end: endText.trim()
      ? !endDate
        ? 'Nhập ngày có thật, dạng DD/MM/YYYY'
        : startDate && endDate < startDate && 'Ngày kết thúc không trước ngày bắt đầu'
      : type === 'SHORT_TERM_RESIDENTIAL' && 'Nội trú ngắn ngày cần ngày kết thúc',
    level: !!residentId && !level && 'Cần đánh giá đầu vào trước khi lập hợp đồng',
    roomType: residential && !roomTypeId && 'Chọn loại phòng',
    period: type && !period && 'Chọn kỳ tính phí lưu trú',
  }
  const shown = (key) => (submitted ? errors[key] || null : null)

  function changeType(next) {
    setType(next)
    // Kỳ đã chọn không hợp loại lưu trú mới thì bỏ, người dùng chọn lại (không tự chọn thay)
    if (period && !(PERIODS_OF_RESIDENCE[next] ?? []).includes(period)) setPeriod('')
    if (next === 'DAY_CARE') setRoomTypeId('')
  }

  // Q-300, 6.4, Q-426: dịch vụ theo lựa chọn mức, loại phòng, loại lưu trú; dòng cũ của mức, loại phòng khác bị thay khi lưu
  const services = catalog ?? []
  const careService = services.find((s) => s.type === 'CARE' && s.careLevelCode === level)
  // Q-462: phí lưu trú, buổi bán trú lấy dòng có kỳ tính trùng kỳ của hợp đồng (giá tháng, giá ngày hoặc giá buổi)
  const feeService = residential
    ? services.find(
        (s) => s.type === 'RESIDENCY_FEE' && s.roomTypeId === Number(roomTypeId) && s.billingPeriod === period,
      )
    : type === 'DAY_CARE'
      ? services.find((s) => s.type === 'DAY_CARE_SESSION' && s.billingPeriod === period)
      : undefined
  const fixedServices = [careService, feeService].filter(Boolean)
  const fixedTypes = ['CARE', 'RESIDENCY_FEE', 'DAY_CARE_SESSION']
  const supplementServices = services.filter((s) => SUPPLEMENT_TYPES.includes(s.type))
  // Dịch vụ đi kèm: ba loại của Q-426; hợp đồng nháp cũ có dòng loại khác thì vẫn hiện để bỏ được
  const otherServices = services.filter(
    (s) =>
      EXTRA_TYPES.includes(s.type) ||
      (picked.has(s.id) && !fixedTypes.includes(s.type) && !SUPPLEMENT_TYPES.includes(s.type)),
  )
  const extraServices = [...supplementServices, ...otherServices]
  const prices = usePriceVersions([...fixedServices, ...extraServices].map((s) => s.id))
  const priceDate = startDate ?? vietnamToday()
  const priceOf = (s) => (prices[s.id] ? priceOn(prices[s.id], priceDate) : undefined)
  const summaryLines = [...fixedServices, ...extraServices.filter((s) => picked.has(s.id))].map((s) => ({
    id: s.id,
    name: s.name,
    type: s.type,
    billingPeriod: s.billingPeriod,
    price: priceOf(s),
  }))
  const monthlyFixed = fixedServices.filter((s) => s.billingPeriod === 'MONTH')
  // Một tháng phí cố định giá tháng (chăm sóc theo mức, phí lưu trú hoặc buổi bán trú); phụ phí chăm sóc không gồm
  const monthlyFixedTotal =
    monthlyFixed.length > 0 && monthlyFixed.every((s) => priceOf(s) !== undefined)
      ? monthlyFixed.reduce((sum, s) => sum + priceOf(s), 0)
      : null
  const snapshot = JSON.stringify([residentId, type, startText, endText, period, [...picked], schedule, roomTypeId])
  const [initialSnapshot] = useState(snapshot)
  // Ba ngày đến một trang để popup không phải cuộn
  const schedulePaged = usePaged(
    schedule.map((row, i) => ({ row, i })),
    3,
  )
  const dirty = snapshot !== initialSnapshot

  // Q-479: hợp đồng đã lưu, chưa đổi gì thì hiện khoản cọc hệ thống đã tính; chưa lưu hoặc đã đổi thì tính tạm
  const savedDeposit = editing && !dirty && contract.depositAmount != null ? Number(contract.depositAmount) : null
  const estimate =
    savedDeposit ?? depositEstimate({ lines: summaryLines, months: depositMonths, startDate, endDate, schedule })
  const depositSummary =
    estimate == null ? null : savedDeposit != null ? money(savedDeposit) : `${money(estimate)} (tạm tính)`
  const initialCost = monthlyFixedTotal != null && estimate != null ? estimate + monthlyFixedTotal : null

  function requestClose() {
    if (busy) return
    if (dirty) setConfirmClose(true)
    else onClose()
  }

  async function save(event) {
    event.preventDefault()
    setSubmitted(true)
    // danh mục chưa tải xong thì chưa biết dòng nào là dịch vụ theo mức, theo loại phòng
    if (Object.values(errors).some(Boolean)) {
      requestAnimationFrame(() => {
        const first = form.current?.querySelector('[data-invalid="true"]')
        first?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        first?.querySelector('input, button')?.focus({ preventScroll: true })
      })
      return
    }
    if (catalog === null) return
    setBusy(true)
    setFailure(null)
    const body = {
      residentId: Number(residentId),
      residenceType: type,
      startDate,
      ...(endDate && { endDate }),
      careLevel: level,
      residencyFeeBillingPeriod: period,
      services: [
        ...fixedServices.map((s) => ({ serviceId: s.id, inPackage: false })),
        ...extraServices.filter((s) => picked.has(s.id)).map((s) => ({ serviceId: s.id, inPackage: false })),
      ],
      ...(type === 'DAY_CARE' && { arrivalSchedule: schedule }),
      ...(residential && { roomTypeId: Number(roomTypeId) }),
    }
    try {
      if (editing) {
        await putContractsById({ path: { id: contract.id }, headers: { ...newKey(), 'If-Match': etag }, body })
        onDone('Đã sửa hợp đồng nháp')
      } else {
        const { data } = await postContracts({ headers: newKey(), body })
        onDone('Đã lập hợp đồng nháp', data?.contract)
      }
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  function toggleService(id) {
    setPicked((current) => {
      const next = new Map(current)
      if (next.has(id)) next.delete(id)
      else next.set(id, false)
      return next
    })
  }

  const pickedOf = (list) => list.filter((s) => picked.has(s.id)).length
  const showSupplements = supplementsOpen ?? (person?.needs?.length > 0 || pickedOf(supplementServices) > 0)
  // Mỗi lúc mở một khối, mỗi trang ba dịch vụ để popup không phải cuộn; khối đang mở thì tạm ẩn danh sách việc của mức
  const supplementPaged = usePaged(supplementServices, 3)
  const extraPaged = usePaged(otherServices, 3)
  const showExtras = extrasOpen && !showSupplements
  const levelTasks = (careService?.includedTasks ?? '')
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean)

  // Một khối dịch vụ chọn được (phụ phí chăm sóc, dịch vụ đi kèm): nút gập kèm số đã chọn, mỗi dòng nút Chọn
  function serviceBlock({ id, title, list, paged, open, onToggle, note }) {
    if (list.length === 0) return null
    const count = pickedOf(list)
    return (
      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="ghost"
          className="h-auto justify-start gap-1 self-start px-0 type-label hover:bg-transparent"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
        >
          {`${title}${count ? ` (${count})` : ''}`}
          <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </Button>
        {note && <p className="type-caption text-muted-foreground">{note}</p>}
        {open && (
          <ul id={id} className="flex flex-col">
            {paged.items.map((s) => {
              const on = picked.has(s.id)
              return (
                <li
                  key={s.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b py-3 last:border-0 xl:gap-x-2 xl:py-1.5"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="type-body-sm">{s.name}</span>
                    <span className="type-caption tabular-nums text-muted-foreground">
                      {priceText(priceOf(s), s.billingPeriod)}
                    </span>
                  </span>
                  <span className="flex flex-wrap justify-end gap-2">
                    <Toggle
                      variant="outline"
                      className="h-9 px-3"
                      pressed={on}
                      aria-label={`Chọn ${s.name}`}
                      onPressedChange={() => toggleService(s.id)}
                    >
                      {on ? 'Đã chọn' : 'Chọn'}
                    </Toggle>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {open && <Pager {...paged} label={`Trang ${title.toLowerCase()}`} />}
      </div>
    )
  }

  return (
    <Sheet open onOpenChange={(next) => !next && requestClose()}>
      <SheetContent side="center" className="gap-0 p-0 sm:max-w-5xl xl:max-w-[1232px]">
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex shrink-0 flex-col gap-1 border-b px-6 pt-5 pr-12 pb-3">
            <SheetTitle className="type-title">{editing ? 'Sửa hợp đồng nháp' : 'Lập hợp đồng nháp'}</SheetTitle>
            {fixedResident && (
              <SheetDescription>
                {[residentName ?? `Mã ${residentId}`, residentCode].filter(Boolean).join(' · ')}
              </SheetDescription>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 xl:py-3">
            <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_16rem] xl:gap-4">
              <form
                id={FORM_ID}
                ref={form}
                onSubmit={save}
                noValidate
                aria-busy={busy || undefined}
                aria-label={editing ? 'Sửa hợp đồng nháp' : 'Lập hợp đồng nháp'}
              >
                <FieldGroup
                  className={cn(
                    'gap-0 xl:grid xl:items-start xl:divide-x',
                    // bán trú: cột Lưu trú rộng hơn để mỗi ngày đến nằm một dòng
                    type === 'DAY_CARE' ? 'xl:grid-cols-[2fr_1fr_1fr]' : 'xl:grid-cols-[0.9fr_1.2fr_1fr]',
                  )}
                >
                  <Section number="01" title="Lưu trú">
                    {!fixedResident && (
                      <ResidentSelect
                        id="contract-resident"
                        value={residentId}
                        onChange={setResidentId}
                        error={shown('resident')}
                        onFailure={(e) => setFailure(problemOf(e))}
                      />
                    )}
                    <Choices
                      label="Loại lưu trú"
                      required
                      options={RESIDENCE_TYPES}
                      value={type}
                      onChange={changeType}
                      error={shown('type')}
                    />
                    <div className={cn('grid gap-4 sm:grid-cols-2 xl:gap-3', type !== 'DAY_CARE' && 'xl:grid-cols-1')}>
                      <DateInput
                        id="contract-start"
                        label="Ngày bắt đầu"
                        required
                        value={startText}
                        onChange={setStartText}
                        error={shown('start') || bedError || null}
                      />
                      <DateInput
                        id="contract-end"
                        label="Ngày kết thúc"
                        required={type === 'SHORT_TERM_RESIDENTIAL'}
                        value={endText}
                        onChange={setEndText}
                        error={shown('end')}
                      />
                    </div>
                    {type === 'DAY_CARE' && (
                      <Field>
                        <FieldLabel>Lịch đến theo tuần</FieldLabel>
                        {schedulePaged.items.map(({ row, i }) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-center gap-2 xl:flex-nowrap xl:[&>*]:shrink-0 xl:[&>select]:w-28"
                          >
                            <select
                              aria-label={`Thứ trong tuần dòng ${i + 1}`}
                              className={SELECT}
                              value={row.dayOfWeek ?? ''}
                              onChange={(e) =>
                                setSchedule((s) =>
                                  s.map((r, j) => (j === i ? { ...r, dayOfWeek: Number(e.target.value) } : r)),
                                )
                              }
                            >
                              <option value="">Chọn thứ</option>
                              {DAYS.map(([d, text]) => (
                                <option key={d} value={d}>
                                  {text}
                                </option>
                              ))}
                            </select>
                            <TimeField
                              aria-label={`Giờ đến dòng ${i + 1}`}
                              className="w-32 xl:w-28"
                              value={row.arrivalTime ?? ''}
                              onChange={(v) =>
                                setSchedule((s) => s.map((r, j) => (j === i ? { ...r, arrivalTime: v } : r)))
                              }
                            />
                            <TimeField
                              aria-label={`Giờ về dòng ${i + 1}`}
                              className="w-32 xl:w-28"
                              value={row.departureTime ?? ''}
                              onChange={(v) =>
                                setSchedule((s) => s.map((r, j) => (j === i ? { ...r, departureTime: v } : r)))
                              }
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-11 xl:px-1"
                              onClick={() => setSchedule((s) => s.filter((_, j) => j !== i))}
                            >
                              {`Bỏ dòng ${i + 1}`}
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          className="h-11 self-start"
                          onClick={() => {
                            setSchedule((s) => [...s, {}])
                            schedulePaged.setPage(Math.floor(schedule.length / 3))
                          }}
                        >
                          Thêm ngày đến
                        </Button>
                        <Pager {...schedulePaged} label="Trang ngày đến" />
                      </Field>
                    )}
                  </Section>

                  <Section
                    number="02"
                    title="Mức, phòng"
                    className="xl:gap-2 xl:[&_[data-slot=toggle-group]]:grid xl:[&_[data-slot=toggle-group]]:w-full xl:[&_[data-slot=toggle-group]]:grid-cols-2 xl:[&_[data-slot=toggle-group-item]]:px-2"
                  >
                    <div className={cn('grid gap-5 xl:gap-2', residential && allocated.bed && 'xl:grid-cols-2')}>
                      {/* Q-478: mức của hợp đồng là mức đã đánh giá, chỉ đọc */}
                      <Field data-invalid={!!errors.level || undefined}>
                        <Info label="Mức chăm sóc">
                          {person === undefined && residentId
                            ? 'Đang tải'
                            : level
                              ? `Chăm sóc ${labelOf(CARE_LEVELS, level).toLowerCase()} (theo đánh giá đầu vào)`
                              : 'Chưa có đánh giá đầu vào'}
                        </Info>
                        {errors.level && person !== undefined && <FieldError>{errors.level}</FieldError>}
                      </Field>
                      {residential && allocated.bed && (
                        <Info label="Giường đã phân bổ">{bedText(allocated.bed.location)}</Info>
                      )}
                    </div>
                    {residential && (
                      <Choices
                        label="Loại phòng"
                        required
                        options={roomTypeOptions}
                        value={roomTypeId}
                        onChange={setRoomTypeId}
                        error={shown('roomType')}
                      />
                    )}
                    {residential && roomTypeMismatch(allocated, roomTypeId) && (
                      <p className="type-body-sm rounded-md border border-warning-foreground/40 bg-warning px-3 py-2 text-warning-foreground">
                        {roomTypeMismatch(allocated, roomTypeId)}
                      </p>
                    )}
                    {type && (
                      <Choices
                        label="Kỳ tính phí lưu trú"
                        required
                        options={periodOptions}
                        value={period}
                        onChange={setPeriod}
                        error={shown('period')}
                      />
                    )}
                  </Section>

                  <Section number="03" title="Dịch vụ">
                    {fixedServices.length > 0 && (
                      <ul aria-label="Theo mức chăm sóc, loại phòng" className="flex flex-col gap-1 type-body-sm">
                        {fixedServices.map((s) => (
                          <li key={s.id} className="flex flex-wrap justify-between gap-x-4">
                            <span>{s.name}</span>
                            <span className="tabular-nums text-muted-foreground">
                              {priceText(priceOf(s), s.billingPeriod)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {careService && levelTasks.length > 0 && !showSupplements && !showExtras && (
                      <section aria-label="Việc của mức chăm sóc" className="flex flex-col gap-1">
                        <span className="type-caption text-muted-foreground">Phí chăm sóc gồm các việc:</span>
                        <ul className="flex list-disc flex-col pl-5 type-caption text-muted-foreground">
                          {levelTasks.map((task) => (
                            <li key={task}>{task}</li>
                          ))}
                        </ul>
                      </section>
                    )}
                    {careService && levelTasks.length === 0 && (
                      <p className="type-caption text-muted-foreground">{`Phí chăm sóc đã gồm: ${CARE_INCLUDES.join('; ').toLowerCase()}.`}</p>
                    )}
                    {serviceBlock({
                      id: 'contract-supplements',
                      title: 'Phụ phí chăm sóc',
                      list: supplementServices,
                      paged: supplementPaged,
                      open: showSupplements,
                      onToggle: () => setSupplementsOpen(!showSupplements),
                    })}
                    {serviceBlock({
                      id: 'contract-extras',
                      title: 'Dịch vụ đi kèm',
                      list: otherServices,
                      paged: extraPaged,
                      open: showExtras,
                      onToggle: () => {
                        setSupplementsOpen(false)
                        setExtrasOpen(!showExtras)
                      },
                      note: 'Thêm sau được qua điều chỉnh lưu trú',
                    })}
                  </Section>
                </FieldGroup>
              </form>
              <ContractCostSummary
                lines={summaryLines}
                deposit={depositSummary}
                advance={monthlyFixedTotal}
                initialCost={initialCost}
              />
            </div>
            {failure && (
              <div className="mt-4">
                <ProblemAlert problem={failure} />
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t px-6 py-4">
            <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={requestClose}>
              Hủy
            </Button>
            <Button type="submit" form={FORM_ID} className="h-11" disabled={busy || (editing && !etag)}>
              {busy ? 'Đang lưu…' : 'Lưu hợp đồng nháp'}
            </Button>
          </div>
        </div>
      </SheetContent>
      <DiscardChangesDialog
        open={confirmClose}
        onKeep={() => setConfirmClose(false)}
        onDiscard={() => {
          setConfirmClose(false)
          onClose()
        }}
      />
    </Sheet>
  )
}
