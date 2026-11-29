import { useCallback, useEffect, useState } from 'react'
import {
  getProcurementUrgentItems,
  postProcurementUrgentItems,
  postProcurementUrgentItemsByIdByCommand,
  putProcurementUrgentItemsById,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { problemOf } from '@/common/problem'
import { MoneyInput } from '@/common/MoneyInput'
import { Choices, SELECT, TextField } from './FormParts'
import { URGENT_ITEM_TYPES, money, typeLabel } from './procurementLabels'

// Bảng Hàng được phép mua gấp của từng bộ phận (019 FR-008e, BR-M11-24, Q-464; chủ dự án chọn 2026-11-29). Quản lý viện
// thêm, sửa, ngừng hiệu lực, bật lại; Phụ trách bộ phận, Kế toán chỉ xem. Nút theo allowedCommands backend trả (lệnh vẫn
// được backend kiểm lại); sửa gửi If-Match theo version. Mục chỉ ngừng hiệu lực, không xóa vì yêu cầu có thể đã tham chiếu.

const wholeNumber = (text) => (/^\d+$/.test(String(text).trim()) ? Number(String(text).trim()) : null)

function ItemForm({ item, departments, onCancel, onDone }) {
  const [key] = useState(() => crypto.randomUUID())
  const [departmentId, setDepartmentId] = useState(item ? String(item.departmentId) : '')
  const [name, setName] = useState(item?.name ?? '')
  const [type, setType] = useState(item?.type ?? '')
  const [maxAmount, setMaxAmount] = useState(item ? String(item.maxAmount) : '')
  const [note, setNote] = useState(item?.note ?? '')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  const errors = {
    department: !departmentId && 'Chọn bộ phận',
    name: !name.trim() && 'Nhập tên hàng hoặc dịch vụ',
    type: !type && 'Chọn loại',
    maxAmount: !(wholeNumber(maxAmount) > 0) && 'Nhập hạn mức lớn hơn 0',
  }
  const show = (field) => (submitted && errors[field]) || null

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setFailure(null)
    const body = {
      departmentId: Number(departmentId),
      name: name.trim(),
      type,
      maxAmount: wholeNumber(maxAmount),
      ...(note.trim() && { note: note.trim() }),
    }
    try {
      if (item) {
        await putProcurementUrgentItemsById({
          path: { id: item.id },
          headers: { 'Idempotency-Key': key, 'If-Match': `"${item.version}"` },
          body,
        })
        onDone(`Đã sửa mục "${body.name}"`)
      } else {
        await postProcurementUrgentItems({ headers: { 'Idempotency-Key': key }, body })
        onDone(`Đã thêm mục "${body.name}" vào bảng`)
      }
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border p-4">
      <h3 className="type-card-title">{item ? `Sửa mục "${item.name}"` : 'Thêm mục vào bảng'}</h3>
      <FieldGroup>
        <Field data-invalid={!!show('department') || undefined}>
          <FieldLabel htmlFor="urgent-item-department">Bộ phận của mục</FieldLabel>
          <select
            id="urgent-item-department"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            disabled={!!item}
            aria-invalid={!!show('department') || undefined}
            className={SELECT}
          >
            <option value="">Chọn một bộ phận</option>
            {(departments ?? [])
              .filter((d) => d.active !== false)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
          {show('department') && <FieldError>{errors.department}</FieldError>}
        </Field>
        <TextField
          id="urgent-item-name"
          label="Tên hàng hoặc dịch vụ"
          value={name}
          onChange={setName}
          error={show('name')}
        />
        <Choices label="Loại" options={URGENT_ITEM_TYPES} value={type} onChange={setType} error={show('type')} />
        <Field data-invalid={!!show('maxAmount') || undefined}>
          <FieldLabel htmlFor="urgent-item-max">Hạn mức mỗi lần (đồng)</FieldLabel>
          <MoneyInput
            id="urgent-item-max"
            value={maxAmount}
            onChange={setMaxAmount}
            aria-invalid={!!show('maxAmount') || undefined}
          />
          {show('maxAmount') && <FieldError>{errors.maxAmount}</FieldError>}
        </Field>
        <TextField id="urgent-item-note" label="Ghi chú (không bắt buộc)" value={note} onChange={setNote} />
      </FieldGroup>
      <p className="type-body-sm text-muted-foreground">
        Tài sản mua mới không có trong bảng này: phải chờ Quản lý viện duyệt. Mục đã có yêu cầu tham chiếu chỉ ngừng
        hiệu lực, không xóa.
      </p>
      <ProblemAlert problem={failure} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" className="h-11" onClick={onCancel}>
          Quay lại
        </Button>
        <Button type="submit" className="h-11" disabled={busy}>
          Lưu mục
        </Button>
      </div>
    </form>
  )
}

export function UrgentItemsSheet({ departments, role, onClose, onChanged }) {
  const [items, setItems] = useState(null)
  const [failure, setFailure] = useState(null)
  const [form, setForm] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [busy, setBusy] = useState(false)
  const canAdd = role === 'NURSING_HOME_MANAGER'

  const load = useCallback(
    () =>
      getProcurementUrgentItems({ query: {} })
        .then(({ data }) => {
          setItems(data)
          setFailure(null)
        })
        .catch((e) => {
          setItems([])
          setFailure(problemOf(e))
        }),
    [],
  )

  useEffect(() => {
    load()
  }, [load])

  const departmentName = (id) => departments?.find((d) => d.id === id)?.name ?? `Bộ phận mã ${id}`

  async function command(item, name, message) {
    setBusy(true)
    setFailure(null)
    try {
      await postProcurementUrgentItemsByIdByCommand({
        path: { id: item.id, command: name },
        headers: { 'Idempotency-Key': crypto.randomUUID(), 'If-Match': `"${item.version}"` },
      })
      setAnnouncement(message)
      onChanged?.()
      await load()
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  const allowed = (item, name) => (item.allowedCommands ?? []).includes(name)

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="overflow-y-auto p-6 sm:max-w-3xl">
        <SheetTitle className="type-title">Hàng được phép mua gấp</SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Quản lý viện lập cho từng bộ phận. Mua trong bảng và trong hạn mức thì mặc nhiên được duyệt, không cần chờ
          Quản lý viện; ngoài bảng thì phải chờ duyệt như bình thường.
        </SheetDescription>
        <div className="mt-4 flex flex-col gap-4">
          {canAdd && !form && (
            <div>
              <Button className="h-11" onClick={() => setForm({})}>
                Thêm mục
              </Button>
            </div>
          )}
          {form && (
            <ItemForm
              key={form.item?.id ?? 'new'}
              item={form.item}
              departments={departments}
              onCancel={() => setForm(null)}
              onDone={(message) => {
                setForm(null)
                setAnnouncement(message)
                onChanged?.()
                load()
              }}
            />
          )}
          <p role="status" className="empty:hidden type-body-sm">
            {announcement}
          </p>
          <ProblemAlert problem={form ? null : failure} />
          {items === null ? (
            <Skeleton className="h-24 w-full" />
          ) : items.length === 0 ? (
            !failure && <p className="type-body-sm text-muted-foreground">Chưa có mục nào trong bảng.</p>
          ) : (
            <Table variant="grid" aria-label="Hàng được phép mua gấp">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Tên hàng hoặc dịch vụ</TableHead>
                  <TableHead>Loại</TableHead>
                  <TableHead>Bộ phận</TableHead>
                  <TableHead className="text-right">Hạn mức mỗi lần</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>
                    <span className="sr-only">Thao tác</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-normal">
                      <span className="type-card-title">{item.name}</span>
                      {item.note && <span className="block type-caption text-muted-foreground">{item.note}</span>}
                    </TableCell>
                    <TableCell className="whitespace-normal">{typeLabel(item.type)}</TableCell>
                    <TableCell className="whitespace-normal">{departmentName(item.departmentId)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(item.maxAmount)}</TableCell>
                    <TableCell>
                      <StatusBadge status={item.status === 'ACTIVE' ? 'Hiệu lực' : 'Ngừng hiệu lực'} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap justify-end gap-2">
                        {allowed(item, 'update') && (
                          <Button
                            variant="tonal"
                            className="h-9"
                            aria-label={`Sửa ${item.name}`}
                            onClick={() => setForm({ item })}
                          >
                            Sửa
                          </Button>
                        )}
                        {allowed(item, 'deactivate') && (
                          <Button
                            variant="tonal"
                            className="h-9"
                            disabled={busy}
                            aria-label={`Ngừng hiệu lực ${item.name}`}
                            onClick={() => command(item, 'deactivate', `Đã ngừng hiệu lực mục "${item.name}"`)}
                          >
                            Ngừng
                          </Button>
                        )}
                        {allowed(item, 'activate') && (
                          <Button
                            variant="tonal"
                            className="h-9"
                            disabled={busy}
                            aria-label={`Bật lại ${item.name}`}
                            onClick={() => command(item, 'activate', `Đã bật lại mục "${item.name}"`)}
                          >
                            Bật lại
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
