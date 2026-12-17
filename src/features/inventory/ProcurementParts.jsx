import { useEffect, useRef, useState } from 'react'
import {
  getAssetTypes,
  getProcurementUrgentItems,
  postAssets,
  postProcurementRequests,
  postProcurementRequestsByIdByCommand,
  putProcurementRequestsById,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate, formatDateTime } from '@/common/dateTime'
import { openFile, uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import {
  METHODS,
  PROCUREMENT_STATUS_LABELS,
  PROCUREMENT_TYPES,
  URGENT_ITEM_TYPES,
  isFinal,
  legacyMedication,
  lineAmount,
  methodLabel,
  money,
  settlementLabel,
  settlementOf,
  todayVn,
  typeLabel,
} from './procurementLabels'
import { Choices, Info, ReasonField, SELECT, TextField } from './FormParts'
import { FileInput } from '@/common/FileInput'
import { MoneyInput } from '@/common/MoneyInput'
import { ProcurementSteps } from './ProcurementSteps'
import { ProcurementAssetRows } from './ProcurementAssetRows'
import { assetRowErrors, assetRowsOf, assetTotal, assetUnits } from './procurementAssets'

// Khung chi tiết và khung lập, sửa yêu cầu mua sắm (019 T008; bảng FR-008 → FR-008c; luồng BF-18). Nút lệnh chỉ theo
// allowedCommands backend trả (api-019 bổ sung 2026-11-10; DESIGN.md 7.4), backend kiểm lại khi gọi; sửa Nháp gửi If-Match
// theo version. BF-18 dễ dùng (2026-12-04): thanh các bước và "Đang chờ"; hiện ngày mua, nhà cung cấp, chứng từ cho Kế toán
// đối chiếu; gợi ý cách chi tiền và gắn tài sản; yêu cầu loại thuốc cũ (Q-461) chỉ còn Hủy.

const wholeNumber = (text) => (/^\d+$/.test(String(text).trim()) ? Number(String(text).trim()) : null)

function MoneyField({ id, label, value, onChange, error, description, ...rest }) {
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <MoneyInput id={id} value={value} onChange={onChange} aria-invalid={!!error || undefined} {...rest} />
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

function Receipts({ ids }) {
  const [failure, setFailure] = useState(null)
  return (
    <div className="flex flex-col gap-1">
      <span className="type-caption text-muted-foreground">Chứng từ</span>
      <div className="flex flex-wrap gap-2">
        {ids.map((id, index) => (
          <Button
            key={id}
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => openFile(id).catch((e) => setFailure(problemOf(e)))}
          >
            {`Mở chứng từ ${index + 1}`}
          </Button>
        ))}
      </div>
      <ProblemAlert problem={failure} />
    </div>
  )
}

export function ProcurementDetail({
  request,
  departmentName,
  residentName,
  urgentItems = [],
  initialMode = null,
  onChanged,
  onEdit,
  onAddAsset,
  Title,
  Description,
}) {
  // Vừa lưu nháp mua gấp thì vào ngay khung "Mua gấp theo bảng"
  const [mode, setMode] = useState(() =>
    initialMode === 'urgent' && (request.allowedCommands ?? []).includes('record-urgent-purchase') ? 'urgent' : null,
  )
  const [reason, setReason] = useState('')
  const [approved, setApproved] = useState('')
  const [actual, setActual] = useState('')
  const [purchasedOn, setPurchasedOn] = useState('')
  const [supplier, setSupplier] = useState('')
  const [receipts, setReceipts] = useState([])
  const [advanceAmount, setAdvanceAmount] = useState('')
  const [moneyOn, setMoneyOn] = useState('')
  const [method, setMethod] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  const uploaded = useRef({ files: null, ids: [] })
  // Q-544: tài sản ghi tăng cùng form Ghi đã mua; mã đã ghi tăng được nhớ để gửi lại không tạo trùng
  const [assetRows, setAssetRows] = useState([])
  const [assetTypes, setAssetTypes] = useState(null)
  const createdAssets = useRef(new Set())

  const status = request.status
  const allowed = (command) => (request.allowedCommands ?? []).includes(command)
  const legacy = legacyMedication(request)
  const label = `yêu cầu #${request.id}`
  const today = todayVn()

  function open(next) {
    setMode(next)
    setReason('')
    setSubmitted(false)
    setFailure(null)
    setMoneyOn('')
    setMethod('')
    setAdvanceAmount(String(request.approvedAmount ?? ''))
    if (next === 'purchase') setAssetRows(assetRowsOf(request))
  }

  async function run(command, body, message) {
    setBusy(true)
    setFailure(null)
    try {
      await postProcurementRequestsByIdByCommand({
        path: { id: request.id, command },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body,
      })
      setMode(null)
      onChanged(message)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  const reasonError = submitted && !reason.trim() ? 'Nhập lý do' : null

  function withReason(command, message) {
    setSubmitted(true)
    if (!reason.trim()) return
    run(command, { reason: reason.trim() }, message)
  }

  // Để trống là duyệt đúng tổng dự kiến; giảm thì bắt buộc lý do; không duyệt tăng, không duyệt 0 đồng (không chi thì Từ chối)
  const approvedValue = approved.trim() === '' ? null : wholeNumber(approved)
  const approveErrors = {
    amount:
      approved.trim() !== '' &&
      (approvedValue === null || approvedValue <= 0 || approvedValue > request.estimatedTotal) &&
      `Nhập số lớn hơn 0 và không quá ${money(request.estimatedTotal)}. Không chi thì bấm Từ chối.`,
    reason:
      approvedValue !== null &&
      approvedValue < request.estimatedTotal &&
      !reason.trim() &&
      'Giảm số được duyệt thì nhập lý do',
  }

  function approve() {
    setSubmitted(true)
    if (approveErrors.amount || approveErrors.reason) return
    const body = {}
    if (approvedValue !== null) body.approvedAmount = approvedValue
    if (reason.trim()) body.reason = reason.trim()
    run('approve', body, `Đã duyệt ${label}`)
  }

  const linkable = ['ASSET', 'SERVICE'].includes(request.type)
  const noLinkYet = linkable && !(request.linkedSourceTotal > 0)
  const withAssets = request.type === 'ASSET' && noLinkYet && status === 'APPROVED'
  const assetPurchase = mode === 'purchase' && withAssets

  useEffect(() => {
    if (!assetPurchase || assetTypes !== null) return
    getAssetTypes()
      .then(({ data }) => setAssetTypes(data))
      .catch(() => setAssetTypes([]))
  }, [assetPurchase, assetTypes])

  const actualValue = assetPurchase ? assetTotal(assetRows) : wholeNumber(actual)
  const purchaseErrors = {
    actual: !assetPurchase && actualValue === null && 'Nhập số tiền thực tế',
    assets: assetPurchase && assetRowErrors(assetRows).some((row) => Object.values(row).some(Boolean)),
    date: !purchasedOn ? 'Chọn ngày mua' : purchasedOn > today && 'Ngày mua không sau hôm nay',
    supplier: !supplier.trim() && 'Nhập nhà cung cấp',
    receipts: receipts.length === 0 && 'Chọn ảnh hóa đơn hoặc phiếu bán hàng',
  }

  async function recordWith(errors, command, body, message, before) {
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setFailure(null)
    try {
      // Tệp đã tải ở lần gửi trước (bị chặn) thì dùng lại, không tải lần nữa
      if (uploaded.current.files !== receipts) {
        uploaded.current = { files: receipts, ids: await Promise.all(receipts.map((f) => uploadFile(f))) }
      }
      if (before) await before()
    } catch (e) {
      setFailure(problemOf(e))
      setBusy(false)
      return
    }
    setBusy(false)
    run(command, { ...body, receiptFileIds: uploaded.current.ids }, message)
  }

  const purchaseBody = () => ({ actualAmount: actualValue, purchasedOn, supplier: supplier.trim() })

  // Ghi tăng lần lượt từng cái (nguồn Mua mới, gắn yêu cầu này); cái đã ghi ở lần gửi trước thì bỏ qua
  async function createAssets() {
    for (const { code, typeId, name, acquisitionCost } of assetUnits(request, assetRows)) {
      if (createdAssets.current.has(code)) continue
      await postAssets({
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: {
          code,
          typeId,
          name,
          acquisitionCost,
          departmentId: request.departmentId,
          source: 'PURCHASED',
          procurementRequestId: request.id,
        },
      })
      createdAssets.current.add(code)
    }
  }

  function recordPurchased() {
    recordWith(
      purchaseErrors,
      'record-purchased',
      purchaseBody(),
      assetPurchase
        ? `Đã ghi tăng ${assetUnits(request, assetRows).length} tài sản và ghi đã mua ${label}, chờ Kế toán đối chiếu`
        : `Đã ghi đã mua ${label}, chờ Kế toán đối chiếu`,
      assetPurchase ? createAssets : undefined,
    )
  }

  // Q-469 (BR-M11-24): mua gấp trước khi duyệt, chỉ khi mọi dòng thuộc bảng Hàng được phép mua gấp; backend kiểm hạn mức
  const urgentErrors = { ...purchaseErrors, reason: !reason.trim() && 'Nhập lý do không chờ duyệt được' }

  function recordUrgent() {
    recordWith(
      urgentErrors,
      'record-urgent-purchase',
      { ...purchaseBody(), reason: reason.trim() },
      `Đã ghi mua gấp theo bảng ${label}, chờ Kế toán đối chiếu`,
    )
  }

  // Q-470 (BR-M11-25): Kế toán ghi đã đưa tiền cho bộ phận (đường tạm ứng)
  const advanceErrors = {
    amount: !(wholeNumber(advanceAmount) > 0) && 'Nhập số tiền đã đưa',
    date: !moneyOn && 'Chọn ngày đưa tiền',
    method: !method && 'Chọn hình thức',
  }

  function recordAdvance() {
    setSubmitted(true)
    if (Object.values(advanceErrors).some(Boolean)) return
    run(
      'record-advance',
      { advanceAmount: wholeNumber(advanceAmount), advancedOn: moneyOn, method },
      `Đã ghi đã đưa tiền ${label}`,
    )
  }

  // Q-543: người đi mua là người trả tiền hàng. Xác nhận khớp chỉ kiểm chứng từ; còn tiền chênh (số thực tế − số đã tạm
  // ứng) thì sang Chờ quyết toán, Kế toán xác nhận đã trả người mua hoặc bộ phận đã trả lại kèm ngày, hình thức
  const difference = settlementOf(request)
  const payBuyer = difference > 0
  const settleErrors = {
    date: !moneyOn
      ? 'Chọn ngày'
      : request.purchasedOn && moneyOn < request.purchasedOn
        ? 'Không trước ngày mua'
        : moneyOn > today && 'Không sau hôm nay',
    method: !method && 'Chọn hình thức',
  }
  const settleCommand = payBuyer ? 'Xác nhận đã trả người mua' : 'Xác nhận bộ phận đã trả lại'

  function confirmSettlement() {
    setSubmitted(true)
    if (Object.values(settleErrors).some(Boolean)) return
    run(
      'confirm-settlement',
      { settledOn: moneyOn, method },
      payBuyer ? `Đã ghi trả người mua ${label}` : `Đã ghi bộ phận trả lại ${label}`,
    )
  }

  const show = (errors, name) => (submitted && errors[name]) || null
  const back = (
    <Button variant="ghost" className="h-11" onClick={() => open(null)}>
      Quay lại
    </Button>
  )

  // FR-008b: tài sản chỉ xác nhận khớp khi tổng nguyên giá đã gắn bằng số thực tế; chưa bằng thì chỉ còn Trả lại
  const assetMismatch =
    request.type === 'ASSET' &&
    ['PENDING_RECONCILIATION', 'DISCREPANCY'].includes(status) &&
    request.actualAmount != null &&
    (request.linkedSourceTotal ?? 0) !== request.actualAmount
  const linkHint =
    request.type === 'ASSET'
      ? 'Chưa gắn tài sản nào. Khi Ghi đã mua, nhập luôn các tài sản mua được: hệ thống ghi tăng cùng lúc và lấy tổng nguyên giá làm số tiền thực tế để Kế toán đối chiếu (Q-544).'
      : 'Chưa gắn kết quả bảo trì nào. Ghi kết quả bảo trì thuê ngoài ở màn Tài sản và chọn yêu cầu này trước khi ghi đã mua.'
  // Đường chi tiền (Q-470) cho người mới: chưa đưa tiền, chưa tự ứng thì nói rõ hai cách
  const moneyHint =
    status === 'APPROVED' && !request.advance && !request.selfAdvanced && request.approvalBasis !== 'URGENT_LIST'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <StatusBadge status={PROCUREMENT_STATUS_LABELS[status] ?? status} />
        <Title className="type-title">{`Yêu cầu #${request.id}: ${typeLabel(request.type)}`}</Title>
        <Description className="type-body-sm text-muted-foreground">{departmentName}</Description>
      </div>
      <ProcurementSteps request={request} />
      {legacy && !isFinal(request) && (
        <p role="note" className="rounded-lg border p-3 type-body-sm">
          Loại Thuốc đã bỏ từ 28/11/2026 vì viện không cấp thuốc (Q-461). Yêu cầu này không gửi duyệt, không sửa được
          nữa, chỉ còn Hủy. Mua thuốc hoặc đồ dùng cho người cao tuổi: dùng Đề nghị mua hộ.
        </p>
      )}
      <div className="grid gap-3">
        <Info label="Lý do">{request.reason}</Info>
        {(request.neededOn || request.neededBy) && (
          <Info label="Cần lúc">
            {request.neededBy ? formatDateTime(request.neededBy) : formatDate(request.neededOn)}
          </Info>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Info label="Tổng dự kiến">{money(request.estimatedTotal)}</Info>
          {request.approvedAmount != null && <Info label="Số được duyệt">{money(request.approvedAmount)}</Info>}
          {request.actualAmount != null && <Info label="Số tiền thực tế">{money(request.actualAmount)}</Info>}
          {linkable && request.linkedSourceTotal > 0 && (
            <Info label={request.type === 'ASSET' ? 'Tổng nguyên giá đã gắn' : 'Chi phí bảo trì đã gắn'}>
              {money(request.linkedSourceTotal)}
            </Info>
          )}
          {request.purchasedOn && <Info label="Ngày mua">{formatDate(request.purchasedOn)}</Info>}
          {request.supplier && <Info label="Nhà cung cấp">{request.supplier}</Info>}
        </div>
        {request.receiptFileIds?.length > 0 && <Receipts ids={request.receiptFileIds} />}
        {noLinkYet && ['APPROVED', 'PENDING_RECONCILIATION'].includes(status) && !assetMismatch && (
          <p role="note" className="rounded-lg border p-3 type-body-sm">
            {linkHint}
          </p>
        )}
        {assetMismatch && (
          <p role="note" className="rounded-lg border p-3 type-body-sm">
            {`Tổng nguyên giá tài sản đã gắn (${money(request.linkedSourceTotal ?? 0)}) khác số tiền thực tế (${money(request.actualAmount)}) nên chưa xác nhận khớp được. Kế toán dùng Trả lại để bộ phận ghi tăng đủ tài sản rồi ghi đã mua lại.`}
          </p>
        )}
        {moneyHint && (
          <Info label="Cách chi tiền">
            Chưa đưa tiền. Cần tạm ứng thì báo Kế toán ghi đã đưa tiền rồi mới đi mua; không tạm ứng thì người mua tự
            trả, Kế toán trả lại sau khi đối chiếu.
          </Info>
        )}
        {request.originalRequestId && <Info label="Bổ sung cho">{`Yêu cầu #${request.originalRequestId}`}</Info>}
        {request.approvalBasis === 'URGENT_LIST' && (
          <Info label="Mua gấp theo bảng">
            {`Mặc nhiên được duyệt theo bảng Hàng được phép mua gấp. Lý do: ${request.urgentReason ?? '—'}`}
          </Info>
        )}
        {request.selfAdvanced && (
          <Info label="Cách chi tiền">Người mua tự ứng tiền túi; Kế toán trả lại khi đối chiếu</Info>
        )}
        {request.advance && (
          <Info label="Đã đưa tiền">
            {`${money(request.advance.amount)}, ${formatDate(request.advance.date)}, ${methodLabel(request.advance.method).toLowerCase()}`}
          </Info>
        )}
        {request.reimbursement && (
          <Info label="Đã trả cho người mua">
            {`${money(request.reimbursement.amount)}, ${formatDate(request.reimbursement.date)}, ${methodLabel(request.reimbursement.method).toLowerCase()}`}
          </Info>
        )}
        {request.refund && (
          <Info label="Bộ phận đã trả lại">
            {`${money(request.refund.amount)}, ${formatDate(request.refund.date)}, ${methodLabel(request.refund.method).toLowerCase()}`}
          </Info>
        )}
        {request.supplierPaidDirectly && <Info label="Cách chi tiền">Viện đã trả thẳng nhà cung cấp</Info>}
      </div>

      <section aria-labelledby={`lines-${request.id}`} className="flex flex-col gap-2">
        <h3 id={`lines-${request.id}`} className="type-card-title">
          Các dòng
        </h3>
        <ul className="flex flex-col divide-y rounded-lg border">
          {request.lines.map((line, index) => (
            <li key={line.id ?? index} className="flex flex-col gap-0.5 p-3">
              <div className="flex justify-between gap-2">
                <span className="type-label">{line.name}</span>
                <span className="type-body-sm tabular-nums">{money(lineAmount(line))}</span>
              </div>
              <span className="type-body-sm text-muted-foreground tabular-nums">
                {`${line.quantity}${line.unit ? ` ${line.unit}` : ''} × ${money(line.estimatedUnitPrice)}`}
              </span>
              {line.urgentItemId != null && (
                <span className="type-body-sm text-muted-foreground">
                  {`${urgentItems.find((i) => i.id === line.urgentItemId)?.name ?? `Mục #${line.urgentItemId}`} (mục mua gấp)`}
                </span>
              )}
              {line.residentId != null && (
                <span className="type-body-sm text-muted-foreground">
                  {`${residentName(line.residentId)}, đơn #${line.prescriptionId}; ${line.activeIngredient} ${line.strength}, ${line.dosageForm}`}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <ProblemAlert problem={failure} />

      {mode === 'approve' && (
        <div className="flex flex-col gap-3 border-t pt-4">
          <MoneyField
            id="procurement-approved"
            label="Số được duyệt"
            value={approved}
            onChange={setApproved}
            error={show(approveErrors, 'amount')}
            placeholder={`Để trống là duyệt ${money(request.estimatedTotal)}`}
            description="Được giảm, không được tăng. Không chi thì dùng Từ chối."
          />
          <ReasonField
            id="procurement-reason"
            value={reason}
            onChange={setReason}
            error={show(approveErrors, 'reason')}
          />
          <div className="flex justify-end gap-2">
            {back}
            <Button className="h-11" disabled={busy} onClick={approve}>
              Xác nhận duyệt
            </Button>
          </div>
        </div>
      )}

      {['reject', 'cancel', 'return'].includes(mode) && (
        <div className="flex flex-col gap-3 border-t pt-4">
          {mode === 'cancel' && status === 'DRAFT' ? (
            <p className="type-body-sm">Hủy yêu cầu Nháp này? Yêu cầu đã hủy không mở lại được.</p>
          ) : (
            <ReasonField id="procurement-reason" value={reason} onChange={setReason} error={reasonError} />
          )}
          <div className="flex justify-end gap-2">
            {back}
            {mode === 'reject' && (
              <Button className="h-11" disabled={busy} onClick={() => withReason('reject', `Đã từ chối ${label}`)}>
                Xác nhận từ chối
              </Button>
            )}
            {mode === 'return' && (
              <Button
                className="h-11"
                disabled={busy}
                onClick={() => withReason('return-for-reconciliation', `Đã trả lại ${label} để ghi đã mua lại`)}
              >
                Xác nhận trả lại
              </Button>
            )}
            {mode === 'cancel' && (
              <Button
                variant="destructive"
                className="h-11"
                disabled={busy}
                onClick={() =>
                  status === 'DRAFT' ? run('cancel', {}, `Đã hủy ${label}`) : withReason('cancel', `Đã hủy ${label}`)
                }
              >
                Xác nhận hủy
              </Button>
            )}
          </div>
        </div>
      )}

      {(mode === 'purchase' || mode === 'urgent') && (
        <div className="flex flex-col gap-3 border-t pt-4">
          {mode === 'purchase' && noLinkYet && !assetPurchase && <p className="type-body-sm">{linkHint}</p>}
          {assetPurchase && (
            <ProcurementAssetRows
              request={request}
              rows={assetRows}
              onChange={setAssetRows}
              types={assetTypes}
              submitted={submitted}
            />
          )}
          <FieldGroup>
            {/* Demo 2026-11-25: ô tiền dạng xxx.xxx.xxx đ; Q-544: tài sản thì là tổng nguyên giá, không nhập tay */}
            <MoneyField
              id="procurement-actual"
              label="Số tiền thực tế"
              value={assetPurchase ? String(actualValue) : actual}
              onChange={assetPurchase ? () => {} : setActual}
              readOnly={assetPurchase || undefined}
              error={show(purchaseErrors, 'actual')}
              description={
                [
                  assetPurchase && 'Tổng nguyên giá các tài sản ở trên.',
                  request.approvedAmount != null && `Số được duyệt: ${money(request.approvedAmount)}`,
                ]
                  .filter(Boolean)
                  .join(' ') || null
              }
            />
            <TextField
              id="procurement-date"
              label="Ngày mua"
              type="date"
              max={today}
              value={purchasedOn}
              onChange={setPurchasedOn}
              error={show(purchaseErrors, 'date')}
            />
            <TextField
              id="procurement-supplier"
              label="Nhà cung cấp"
              value={supplier}
              onChange={setSupplier}
              error={show(purchaseErrors, 'supplier')}
            />
            <Field data-invalid={!!show(purchaseErrors, 'receipts') || undefined}>
              <FieldLabel htmlFor="procurement-receipts">Chứng từ</FieldLabel>
              <FileInput
                id="procurement-receipts"
                multiple
                accept="image/*,application/pdf"
                onChange={(e) => setReceipts([...(e.target.files ?? [])])}
                aria-invalid={!!show(purchaseErrors, 'receipts') || undefined}
              />
              {show(purchaseErrors, 'receipts') && <FieldError>{purchaseErrors.receipts}</FieldError>}
            </Field>
            {mode === 'urgent' && (
              <ReasonField
                id="procurement-urgent-reason"
                label="Lý do không chờ duyệt được"
                value={reason}
                onChange={setReason}
                error={show(urgentErrors, 'reason')}
              />
            )}
          </FieldGroup>
          <p className="type-body-sm text-muted-foreground">
            {mode === 'urgent'
              ? 'Mọi dòng thuộc bảng Hàng được phép mua gấp và trong hạn mức thì yêu cầu mặc nhiên được duyệt theo bảng, sang thẳng Chờ đối chiếu; Quản lý viện được báo. Đây là đường tự ứng: Kế toán trả lại khi đối chiếu. Ngày mua không trước ngày lập yêu cầu, không sau hôm nay.'
              : 'Số thực tế khác số được duyệt vẫn ghi được. Đối chiếu xong, Kế toán trả người mua phần còn thiếu (không tạm ứng thì trả toàn bộ) hoặc bộ phận trả lại phần tạm ứng thừa.'}
          </p>
          <div className="flex justify-end gap-2">
            {back}
            {mode === 'urgent' ? (
              <Button className="h-11" disabled={busy} onClick={recordUrgent}>
                Lưu mua gấp
              </Button>
            ) : (
              <Button className="h-11" disabled={busy} onClick={recordPurchased}>
                Lưu đã mua
              </Button>
            )}
          </div>
        </div>
      )}

      {mode === 'advance' && (
        <div className="flex flex-col gap-3 border-t pt-4">
          <FieldGroup>
            <MoneyField
              id="procurement-advance-amount"
              label="Số tiền đã đưa"
              value={advanceAmount}
              onChange={setAdvanceAmount}
              error={show(advanceErrors, 'amount')}
            />
            <TextField
              id="procurement-advance-on"
              label="Ngày đưa tiền"
              type="date"
              max={today}
              value={moneyOn}
              onChange={setMoneyOn}
              error={show(advanceErrors, 'date')}
            />
            <Choices
              label="Hình thức"
              options={METHODS}
              value={method}
              onChange={setMethod}
              error={show(advanceErrors, 'method')}
            />
          </FieldGroup>
          <p className="type-body-sm text-muted-foreground">
            Việc đưa tiền làm ngoài hệ thống, hệ thống chỉ ghi nhận. Số tiền không quá số được duyệt; chỉ ghi một lần.
          </p>
          <div className="flex justify-end gap-2">
            {back}
            <Button className="h-11" disabled={busy} onClick={recordAdvance}>
              Lưu đã đưa tiền
            </Button>
          </div>
        </div>
      )}

      {mode === 'match' && (
        <div className="flex flex-col gap-3 border-t pt-4">
          <p role="status" className="type-body-sm font-medium">
            {difference === 0
              ? 'Không có phần chênh, yêu cầu xong ngay'
              : `Sau khi khớp: ${settlementLabel(difference)}`}
          </p>
          {request.advance && (
            <p className="type-body-sm text-muted-foreground">
              {`Số tiền thực tế ${money(request.actualAmount)} trừ số đã tạm ứng ${money(request.advance.amount)}.`}
            </p>
          )}
          <p className="type-body-sm text-muted-foreground">Chứng từ sai thì dùng Trả lại để bộ phận ghi đã mua lại.</p>
          <div className="flex justify-end gap-2">
            {back}
            <Button
              className="h-11"
              disabled={busy}
              onClick={() => run('confirm-match', {}, `Đã xác nhận khớp ${label}`)}
            >
              Xác nhận khớp
            </Button>
          </div>
        </div>
      )}

      {mode === 'settle' && (
        <div className="flex flex-col gap-3 border-t pt-4">
          {request.advance && (
            <p className="type-body-sm text-muted-foreground">
              {`Số tiền thực tế ${money(request.actualAmount ?? 0)} trừ số đã tạm ứng ${money(request.advance.amount)}.`}
            </p>
          )}
          <FieldGroup>
            <TextField
              id="procurement-settled-on"
              label={payBuyer ? 'Ngày trả người mua' : 'Ngày bộ phận trả lại'}
              type="date"
              min={request.purchasedOn ?? undefined}
              max={today}
              value={moneyOn}
              onChange={setMoneyOn}
              error={show(settleErrors, 'date')}
            />
            <Choices
              label="Hình thức"
              options={METHODS}
              value={method}
              onChange={setMethod}
              error={show(settleErrors, 'method')}
            />
          </FieldGroup>
          <p className="type-body-sm text-muted-foreground">
            Việc trả, nhận tiền làm ngoài hệ thống, hệ thống chỉ ghi nhận.
          </p>
          <div className="flex justify-end gap-2">
            {back}
            <Button className="h-11" disabled={busy} onClick={confirmSettlement}>
              {settleCommand}
            </Button>
          </div>
        </div>
      )}

      {mode === null && (
        <div className="flex flex-wrap justify-end gap-2">
          {status === 'DRAFT' && allowed('cancel') && (
            <Button variant="ghost" className="h-11" onClick={() => open('cancel')}>
              Hủy yêu cầu…
            </Button>
          )}
          {allowed('update') && !legacy && (
            <Button variant="outline" className="h-11" onClick={onEdit}>
              Sửa nháp…
            </Button>
          )}
          {allowed('submit') && !legacy && (
            <Button className="h-11" disabled={busy} onClick={() => run('submit', undefined, `Đã gửi duyệt ${label}`)}>
              Gửi duyệt
            </Button>
          )}
          {allowed('withdraw') && (
            <Button
              variant="outline"
              className="h-11"
              disabled={busy}
              onClick={() => run('withdraw', undefined, `Đã rút ${label} về Nháp`)}
            >
              Rút lại về Nháp
            </Button>
          )}
          {allowed('reject') && (
            <Button variant="outline" className="h-11" onClick={() => open('reject')}>
              Từ chối…
            </Button>
          )}
          {allowed('approve') && !legacy && (
            <Button className="h-11" onClick={() => open('approve')}>
              Duyệt…
            </Button>
          )}
          {status === 'APPROVED' && allowed('cancel') && (
            <Button variant="ghost" className="h-11" onClick={() => open('cancel')}>
              Hủy yêu cầu…
            </Button>
          )}
          {request.type === 'ASSET' &&
            status === 'APPROVED' &&
            !withAssets &&
            allowed('record-purchased') &&
            onAddAsset && (
              <Button variant="outline" className="h-11" onClick={() => onAddAsset(request)}>
                Ghi tăng tài sản cho yêu cầu này…
              </Button>
            )}
          {allowed('record-purchased') && !legacy && (
            <Button className="h-11" onClick={() => open('purchase')}>
              Ghi đã mua…
            </Button>
          )}
          {allowed('record-urgent-purchase') && !legacy && (
            <Button variant="outline" className="h-11" onClick={() => open('urgent')}>
              Mua gấp theo bảng…
            </Button>
          )}
          {allowed('record-advance') && (
            <Button className="h-11" onClick={() => open('advance')}>
              Ghi đã đưa tiền…
            </Button>
          )}
          {allowed('return-for-reconciliation') && (
            <Button variant="ghost" className="h-11" onClick={() => open('return')}>
              Trả lại…
            </Button>
          )}
          {allowed('confirm-match') && (
            <Button className="h-11" onClick={() => open('match')}>
              Xác nhận khớp…
            </Button>
          )}
          {allowed('confirm-settlement') && (
            <Button className="h-11" onClick={() => open('settle')}>
              {`${settleCommand}…`}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

const EMPTY_LINE = { name: '', quantity: '', estimatedUnitPrice: '', urgentItemId: '' }

// Cách mua (BF-18 bước 2 và 4b): chờ duyệt rồi mua, hoặc mua gấp theo bảng (lưu nháp rồi ghi mua gấp ngay)
const HOW = [
  ['APPROVAL', 'Chờ duyệt rồi mới mua'],
  ['URGENT', 'Mua gấp theo bảng (không chờ duyệt)'],
]

function lineErrors(line, urgent) {
  return {
    urgent: urgent && !line.urgentItemId && 'Chọn mục trong bảng mua gấp',
    // Mua gấp: tên lấy từ mục đã chọn, ô chỉ đọc nên chỉ báo ở ô chọn mục
    name: !urgent && !line.name.trim() && 'Nhập tên hàng hoặc dịch vụ',
    quantity: !(Number(line.quantity) > 0) && 'Nhập số lượng lớn hơn 0',
    estimatedUnitPrice: wholeNumber(String(line.estimatedUnitPrice)) === null && 'Nhập đơn giá dự kiến',
  }
}

function LineFields({ index, line, urgent, urgentChoices, onChange, onRemove, errors }) {
  const id = (name) => `procurement-line-${index}-${name}`
  const set = (name) => (value) => onChange({ ...line, [name]: value })
  const err = (name) => errors?.[name] || null
  const picked = urgentChoices.find((c) => String(c.id) === String(line.urgentItemId))
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border p-4">
      <legend className="px-1 type-label">{`Dòng ${index + 1}`}</legend>
      {(urgent || urgentChoices.length > 0) && (
        <Field data-invalid={!!err('urgent') || undefined}>
          <FieldLabel htmlFor={id('urgent')}>Chọn từ bảng mua gấp</FieldLabel>
          <select
            id={id('urgent')}
            value={line.urgentItemId ?? ''}
            onChange={(e) => {
              const item = urgentChoices.find((c) => String(c.id) === e.target.value)
              onChange(
                item ? { ...line, urgentItemId: String(item.id), name: item.name } : { ...line, urgentItemId: '' },
              )
            }}
            aria-invalid={!!err('urgent') || undefined}
            className={SELECT}
          >
            <option value="">
              {!urgent
                ? 'Không chọn, nhập tay'
                : urgentChoices.length === 0
                  ? 'Bảng mua gấp của bộ phận chưa có mục loại này'
                  : 'Chọn một mục'}
            </option>
            {urgentChoices.map((c) => (
              <option key={c.id} value={c.id}>
                {`${c.name}, tối đa ${money(c.maxAmount)}`}
              </option>
            ))}
          </select>
          {picked && (
            <span className="type-body-sm text-muted-foreground">{`Hạn mức mỗi lần: ${money(picked.maxAmount)}`}</span>
          )}
          {urgent && urgentChoices.length === 0 && (
            <FieldDescription>
              Chọn loại khác có mục trong bảng, hoặc chọn Chờ duyệt rồi mới mua. Quản lý viện thêm mục ở Hàng được phép
              mua gấp.
            </FieldDescription>
          )}
          {err('urgent') && <FieldError>{err('urgent')}</FieldError>}
        </Field>
      )}
      <TextField
        id={id('name')}
        label="Tên hàng hoặc dịch vụ"
        value={line.name}
        readOnly={urgent}
        onChange={(value) =>
          onChange({ ...line, name: value, urgentItemId: picked && value === picked.name ? line.urgentItemId : '' })
        }
        error={err('name')}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id={id('quantity')}
          label="Số lượng"
          inputMode="decimal"
          value={line.quantity}
          onChange={set('quantity')}
          error={err('quantity')}
        />
        <MoneyField
          id={id('price')}
          label="Đơn giá dự kiến"
          value={String(line.estimatedUnitPrice)}
          onChange={set('estimatedUnitPrice')}
          error={err('estimatedUnitPrice')}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="type-body-sm text-muted-foreground">
          Thành tiền <span className="tabular-nums text-foreground">{money(lineAmount(line))}</span>
        </span>
        {onRemove && (
          <Button type="button" variant="ghost" className="h-11" onClick={onRemove}>
            {`Bỏ dòng ${index + 1}`}
          </Button>
        )}
      </div>
    </fieldset>
  )
}

const text = (value) => (value == null ? '' : String(value))

const formLine = (line) => ({
  name: text(line.name),
  quantity: text(line.quantity),
  estimatedUnitPrice: text(line.estimatedUnitPrice),
  urgentItemId: text(line.urgentItemId),
})

/**
 * Lập yêu cầu Nháp (FR-008), hoặc sửa Nháp khi có {@code editing}: điền lại nội dung đã lưu, gửi PUT kèm If-Match theo
 * version (api-019 bổ sung 2026-11-10). Backend tính lại thành tiền, tổng và kiểm quyền người lập. Không còn loại thuốc
 * (Q-461). Chọn "Mua gấp theo bảng" thì mọi dòng chọn từ bảng; lưu xong trang mở ngay yêu cầu để ghi mua gấp
 * (onDone(message, { urgent: true, departmentId })).
 */
export function CreateProcurementSheet({ departments, editing = null, defaultDepartmentId = '', onClose, onDone }) {
  const [key] = useState(() => crypto.randomUUID())
  const [how, setHow] = useState('APPROVAL')
  const [departmentId, setDepartmentId] = useState(text(editing?.departmentId ?? defaultDepartmentId))
  const [type, setType] = useState(text(editing?.type))
  const [neededOn, setNeededOn] = useState(text(editing?.neededOn))
  const [reason, setReason] = useState(text(editing?.reason))
  const [lines, setLines] = useState(editing ? editing.lines.map(formLine) : [EMPTY_LINE])
  const [urgentItems, setUrgentItems] = useState([])
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const urgent = how === 'URGENT'
  // Nút bấm: Lưu nháp hay Lưu và gửi duyệt (chủ dự án 2026-12-16)
  const andSubmit = useRef(false)

  // Q-469: bảng Hàng được phép mua gấp của bộ phận đã chọn; chỉ liệt kê để chọn, không điền sẵn, không xếp hạng
  useEffect(() => {
    if (!departmentId) return undefined
    let cancelled = false
    getProcurementUrgentItems({ query: { departmentId: Number(departmentId), status: 'ACTIVE' } })
      .then(({ data }) => !cancelled && setUrgentItems(data))
      .catch(() => !cancelled && setUrgentItems([]))
    return () => {
      cancelled = true
    }
  }, [departmentId])

  const urgentChoices = !departmentId
    ? []
    : urgentItems.filter(
        (i) => i.status === 'ACTIVE' && String(i.departmentId) === String(departmentId) && i.type === type,
      )
  const types = urgent ? URGENT_ITEM_TYPES : PROCUREMENT_TYPES
  const total = lines.reduce((sum, l) => sum + lineAmount(l), 0)
  const errors = {
    department: !departmentId && 'Chọn bộ phận',
    type: !type && 'Chọn loại yêu cầu',
    reason: !reason.trim() && (urgent ? 'Nhập lý do cần mua' : 'Nhập lý do'),
  }
  const linesErrors = lines.map((l) => lineErrors(l, urgent))
  const show = (name) => (submitted && errors[name]) || null

  function pickHow(next) {
    setHow(next)
    if (next === 'URGENT') {
      setNeededOn('')
      if (!URGENT_ITEM_TYPES.some(([c]) => c === type)) setType('')
    }
  }

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean) || linesErrors.some((e) => Object.values(e).some(Boolean))) return
    setBusy(true)
    setFailure(null)
    const body = { departmentId: Number(departmentId), type }
    if (neededOn) body.neededOn = neededOn
    body.reason = reason.trim()
    body.lines = lines.map((l) => {
      const line = {
        name: l.name.trim(),
        quantity: Number(l.quantity),
        estimatedUnitPrice: Number(l.estimatedUnitPrice),
      }
      return l.urgentItemId ? { ...line, urgentItemId: Number(l.urgentItemId) } : line
    })
    try {
      if (editing) {
        await putProcurementRequestsById({
          path: { id: editing.id },
          headers: { 'Idempotency-Key': key, 'If-Match': `"${editing.version}"` },
          body,
        })
        onDone(`Đã lưu yêu cầu #${editing.id} ở Nháp`, andSubmit.current && { submit: true, id: editing.id })
        return
      }
      await postProcurementRequests({ headers: { 'Idempotency-Key': key }, body })
      if (urgent) {
        onDone('Đã lưu nháp; ghi số tiền, chứng từ để hoàn tất mua gấp', {
          urgent: true,
          departmentId: Number(departmentId),
        })
        return
      }
      onDone(
        'Đã lập yêu cầu ở Nháp; bấm Gửi duyệt khi đủ thông tin',
        andSubmit.current && { submit: true, departmentId: Number(departmentId) },
      )
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="overflow-y-auto p-6 sm:max-w-2xl">
        <SheetTitle className="type-title">
          {editing ? `Sửa yêu cầu mua sắm #${editing.id}` : 'Lập yêu cầu mua sắm'}
        </SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          {urgent
            ? 'Chỉ mua được các mục trong bảng Hàng được phép mua gấp của bộ phận, trong hạn mức. Lưu xong ghi ngay số tiền và chứng từ; yêu cầu mặc nhiên được duyệt theo bảng.'
            : 'Yêu cầu lưu ở Nháp; gửi duyệt rồi thì không sửa được nội dung, muốn đổi thì rút lại về Nháp.'}
        </SheetDescription>
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
          <FieldGroup>
            {!editing && <Choices label="Cách mua" options={HOW} value={how} onChange={pickHow} />}
            <Field data-invalid={!!show('department') || undefined}>
              <FieldLabel htmlFor="procurement-department">Bộ phận</FieldLabel>
              {departments === null || departments.length > 0 ? (
                <select
                  id="procurement-department"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  aria-invalid={!!show('department') || undefined}
                  className={SELECT}
                >
                  <option value="">{departments === null ? 'Đang tải…' : 'Chọn một bộ phận'}</option>
                  {(departments ?? [])
                    .filter((d) => d.active !== false)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              ) : (
                <Input
                  id="procurement-department"
                  inputMode="numeric"
                  className="h-11"
                  placeholder="Mã bộ phận"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value.replace(/\D/g, ''))}
                  aria-invalid={!!show('department') || undefined}
                />
              )}
              {show('department') && <FieldError>{errors.department}</FieldError>}
            </Field>
            <Choices label="Loại yêu cầu" options={types} value={type} onChange={setType} error={show('type')} />
            {!urgent && (
              <p className="-mt-2 type-body-sm text-muted-foreground">
                Tài sản là đồ dùng lâu dài cần theo dõi (máy, thiết bị, xe, đồ gỗ). Đồ ăn chọn Nguyên liệu; đồ tiêu dùng
                (giấy, dép, găng tay) chọn Khác.
              </p>
            )}
            {!urgent && (
              <>
                <TextField
                  id="procurement-needed-on"
                  label="Ngày cần (không bắt buộc)"
                  type="date"
                  min={todayVn()}
                  value={neededOn}
                  onChange={setNeededOn}
                />
              </>
            )}
            <ReasonField
              id="procurement-create-reason"
              label={urgent ? 'Lý do cần mua' : 'Lý do'}
              value={reason}
              onChange={setReason}
              error={show('reason')}
            />
          </FieldGroup>

          {lines.map((line, index) => (
            <LineFields
              key={index}
              index={index}
              line={line}
              urgent={urgent}
              urgentChoices={urgentChoices}
              errors={submitted ? linesErrors[index] : null}
              onChange={(next) => setLines((all) => all.map((l, i) => (i === index ? next : l)))}
              onRemove={lines.length > 1 ? () => setLines((all) => all.filter((_, i) => i !== index)) : null}
            />
          ))}
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => setLines((all) => [...all, EMPTY_LINE])}
            >
              Thêm dòng
            </Button>
            <span className="type-label tabular-nums">{`Tổng dự kiến: ${money(total)}`}</span>
          </div>

          <ProblemAlert problem={failure} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" className="h-11" onClick={onClose}>
              Quay lại
            </Button>
            {!urgent && (
              <Button
                type="submit"
                variant="outline"
                className="h-11"
                disabled={busy}
                onClick={() => (andSubmit.current = false)}
              >
                Lưu nháp
              </Button>
            )}
            <Button type="submit" className="h-11" disabled={busy} onClick={() => (andSubmit.current = !urgent)}>
              {urgent ? 'Lưu và ghi mua gấp' : 'Lưu và gửi duyệt'}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
