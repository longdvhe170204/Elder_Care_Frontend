import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, FileUp, Plus, Trash2 } from 'lucide-react'
import { postResidentsByResidentIdPrescriptionsNewPrescription } from '@/api/api006'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProblemAlert } from '@/common/ProblemAlert'
import { loadFileUrl, uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { loadPrescriptionBoard } from './prescriptions'
import { PrescriptionDocViewer } from './PrescriptionDocViewer'
import { ResidentPicker } from './ResidentPicker'
import { todayVN } from './doseRound'
import { OPEN, SLOT, lineToItem, ordersToStop, splitTimes, toPositive } from './newPrescription'

// Q-520: nhập đơn thuốc mới thay phiếu đối chiếu. Cả đơn nhập một lần; lưu là thuốc theo đơn cũ ngừng hết, thuốc mới
// dùng ngay; thuốc dùng khi cần theo dặn gia đình giữ hoặc ngừng theo ý kiến bác sĩ khám trên danh sách thuốc in.
const emptyLine = () => ({ name: '', strength: '', dose: '1', unit: 'viên', times: '08:00', note: '', endDate: '', qty: '', expiry: '' })

// embedded: nằm trong cột phải của tab "Thuốc của cụ" (gộp tab 2026-12-19), người cao tuổi cố định, có nút quay lại
export function NewPrescriptionPanel({ initialResident = null, onResidentChange, onSaved, onDone, embedded = false, onCancel }) {
  const [resident, setResident] = useState(initialResident)
  const [board, setBoard] = useState(null)
  const [header, setHeader] = useState({
    facility: '',
    prescriber: '',
    date: todayVN(),
    giver: '',
    fileId: null,
  })
  // Ảnh/PDF đơn gốc: tải lên ngay, xem cạnh bảng thuốc khi nhập; lưu đơn thì gắn vào thuốc (Q-520)
  const [doc, setDoc] = useState(null)
  // Đơn gốc chỉ mở khi người nhập bấm xem, để bảng thuốc đủ rộng
  const [showDoc, setShowDoc] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [lines, setLines] = useState([emptyLine()])
  const [prnMarks, setPrnMarks] = useState({})
  const [problem, setProblem] = useState(null)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const key = useRef(crypto.randomUUID())

  useEffect(() => {
    if (!resident?.id) return
    let live = true
    loadPrescriptionBoard(resident.id)
      .then((b) => {
        if (!live) return
        setBoard(b)
      })
      .catch((e) => live && setProblem(problemOf(e)))
    return () => {
      live = false
    }
  }, [resident?.id])

  useEffect(() => () => doc?.url && URL.revokeObjectURL(doc.url), [doc])

  async function chooseFile(file) {
    if (!file) return
    setUploading(true)
    setProblem(null)
    try {
      const fileId = await uploadFile(file)
      const url = await loadFileUrl(fileId).catch(() => URL.createObjectURL(file))
      setDoc({ name: file.name, type: file.type, url })
      setShowDoc(false)
      setHeader((h) => ({ ...h, fileId }))
    } catch (e) {
      setProblem(problemOf(e))
    } finally {
      setUploading(false)
    }
  }

  function pick(r) {
    setResident(r)
    onResidentChange?.(r)
    setBoard(null)
    setLines([emptyLine()])
    setDoc(null)
    setShowDoc(false)
    setHeader((h) => ({ ...h, fileId: null }))
    setPrnMarks({})
    setProblem(null)
    setSubmitted(false)
    key.current = crypto.randomUUID()
  }

  const residentName =
    resident?.personalInfo?.fullName ??
    resident?.name ??
    (board?.resident?.profileCode ? board.resident.name : null) ??
    `người cao tuổi mã ${resident?.id}`
  // Cụ đang làm thủ tục vào viện: thuốc chờ Hoàn tất tiếp nhận mới dùng (BF-01 bước 12, Q-57)
  const admission = board?.resident?.status === 'ADMISSION_IN_PROGRESS'
  const orders = board?.prescriptions ?? []
  const medications = board?.medications ?? []
  const prnOrders = orders.filter((o) => o.type === 'PRN' && OPEN.includes(o.statusCode))
  const stopping = ordersToStop(orders, prnMarks)
  const keeping = prnOrders.filter((o) => prnMarks[o.id] === 'keep')
  const filled = lines.filter((l) => l.name.trim())
  const today = todayVN()
  const blank = (v) => !String(v ?? '').trim()
  const hasLetter = (v) => /\p{L}/u.test(v ?? '')
  // Tên người: chỉ chữ, khoảng trắng và dấu . ' -
  const personName = (v) => /^\p{L}[\p{L}\p{M} .'-]*$/u.test(String(v ?? '').trim())
  // Ô gõ sai thì báo ngay; ô còn trống chỉ báo khi đã bấm lưu (DESIGN.md 7.4)
  const shown = (errors, values) =>
    Object.fromEntries(Object.entries(errors).map(([k, msg]) => [k, (submitted || !blank(values[k])) && msg]))
  const headerIssues = {
    facility: blank(header.facility) ? 'Nhập cơ sở kê đơn' : !hasLetter(header.facility) && 'Tên cơ sở phải có chữ',
    prescriber: blank(header.prescriber)
      ? 'Nhập bác sĩ kê đơn'
      : !personName(header.prescriber) && 'Họ tên chỉ gồm chữ',
    date: !header.date ? 'Chọn ngày kê' : header.date > today && 'Không được sau hôm nay',
    giver: blank(header.giver) ? 'Nhập người giao thuốc' : !personName(header.giver) && 'Họ tên chỉ gồm chữ',
    file: !header.fileId && 'Tải ảnh hoặc PDF đơn thuốc',
  }
  const headerErrors = shown(headerIssues, { ...header, file: header.fileId })
  // Mọi ô của mọi dòng bắt buộc trừ Ghi chú (D yêu cầu 2026-12-19); dòng thừa thì xóa
  const lineErrorsOf = (l) => {
    const times = splitTimes(l.times)
    return {
      name: blank(l.name) ? 'Nhập tên thuốc' : !hasLetter(l.name) && 'Tên thuốc phải có chữ',
      strength: blank(l.strength) ? 'Nhập hàm lượng' : !/\d/.test(l.strength) && 'Hàm lượng phải có số, vd 500mg',
      unit: blank(l.unit) ? 'Nhập đơn vị' : !/^\p{L}[\p{L}\p{M} ]*$/u.test(l.unit.trim()) && 'Đơn vị chỉ gồm chữ, vd viên',
      dose: blank(l.dose) ? 'Nhập liều' : !toPositive(l.dose) && 'Liều phải là số lớn hơn 0',
      times:
        times.length === 0 || times.some((t) => !SLOT.test(t))
          ? 'Giờ dạng HH:mm, cách nhau dấu phẩy'
          : new Set(times).size < times.length && 'Giờ dùng bị trùng',
      endDate: !l.endDate
        ? 'Chọn ngày'
        : (l.endDate < today ? 'Không được trước hôm nay' : header.date && l.endDate < header.date && 'Không được trước ngày kê'),
      qty: blank(l.qty) ? 'Nhập số lượng' : !toPositive(l.qty) && 'Nhập số lớn hơn 0',
      expiry: !l.expiry ? 'Chọn hạn dùng' : l.expiry < today && 'Thuốc đã hết hạn',
    }
  }
  const lineErrors = lines.map((l) => Object.values(lineErrorsOf(l)).some(Boolean))
  const cellError = (msg) => msg && <span className="block whitespace-normal text-xs font-normal text-destructive">{msg}</span>
  const unmarked = prnOrders.filter((o) => !prnMarks[o.id])
  const missing =
    Object.values(headerIssues).some(Boolean) ||
    lineErrors.some(Boolean) ||
    unmarked.length > 0

  const setLine = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  function setName(i, name) {
    const med = medications.find((m) => m.name?.trim().toLowerCase() === name.trim().toLowerCase())
    setLine(i, med ? { name, strength: med.concentration ?? '', unit: med.usageUnit || 'viên' } : { name })
  }

  async function submit() {
    setSubmitted(true)
    if (missing) return
    setSaving(true)
    setProblem(null)
    try {
      const items = filled.map((l) => lineToItem(l, header, medications))
      const { data } = await postResidentsByResidentIdPrescriptionsNewPrescription({
        path: { residentId: resident.id },
        headers: { 'Idempotency-Key': key.current },
        body: { items, prnDecisions: prnOrders.map((o) => ({ prescriptionId: o.id, keep: prnMarks[o.id] === 'keep' })) },
      })
      const created = (data ?? []).map((p) => p.id).join(', ')
      onSaved?.(
        `Đã lưu đơn mới cho ${residentName}: thuốc ${created} ${admission ? 'chờ Hoàn tất tiếp nhận mới dùng' : 'dùng từ bây giờ'}.` +
          (stopping.length ? ` Đã ngừng: ${stopping.map((o) => `${o.id} ${o.drug}`).join(', ')}.` : ''),
      )
      onDone?.({ ...resident, profileCode: board?.resident?.profileCode, personalInfo: { fullName: residentName } })
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setSaving(false)
    }
  }

  const field = 'flex flex-col gap-1 text-xs font-medium text-muted-foreground'
  return (
    <div className={embedded ? 'flex min-w-0 flex-col gap-4' : 'grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]'}>
      {!embedded && <ResidentPicker onPick={pick} selectedId={resident?.id} />}
      {!resident ? (
        <p className="rounded-2xl border bg-card px-4 py-6 text-center type-body-sm text-muted-foreground">
          Chọn người cao tuổi để nhập đơn thuốc mới.
        </p>
      ) : (
        <section
          aria-label={`Nhận đơn thuốc mới của ${residentName}`}
          className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm"
        >
          <header className="flex flex-col gap-1">
            {embedded && (
              <Button type="button" variant="outline" size="sm" className="mb-1 self-start rounded-xl" onClick={onCancel}>
                Quay lại danh sách thuốc
              </Button>
            )}
            <h2 className="type-title">Nhận đơn thuốc mới · {residentName}</h2>
            <p className="type-body-sm text-muted-foreground">
              Chép đúng đơn của nơi kê. Lưu là dùng ngay; thuốc theo đơn cũ ngừng hết (Q-520).
            </p>
          </header>
          <ProblemAlert problem={problem} />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className={field}>
              <label htmlFor="new-rx-facility">Cơ sở kê đơn *</label>
              <Input id="new-rx-facility" maxLength={255} value={header.facility} onChange={(e) => setHeader((h) => ({ ...h, facility: e.target.value }))} aria-invalid={headerErrors.facility ? true : undefined} />
              {cellError(headerErrors.facility)}
            </div>
            <div className={field}>
              <label htmlFor="new-rx-prescriber">Bác sĩ kê đơn *</label>
              <Input id="new-rx-prescriber" maxLength={255} value={header.prescriber} onChange={(e) => setHeader((h) => ({ ...h, prescriber: e.target.value }))} aria-invalid={headerErrors.prescriber ? true : undefined} />
              {cellError(headerErrors.prescriber)}
            </div>
            <div className={field}>
              <label htmlFor="new-rx-date">Ngày kê *</label>
              <Input id="new-rx-date" type="date" max={today} value={header.date} onChange={(e) => setHeader((h) => ({ ...h, date: e.target.value }))} aria-invalid={headerErrors.date ? true : undefined} />
              {cellError(headerErrors.date)}
            </div>
            <div className={field}>
              <label htmlFor="new-rx-giver">Người giao thuốc *</label>
              <Input id="new-rx-giver" maxLength={255} value={header.giver} onChange={(e) => setHeader((h) => ({ ...h, giver: e.target.value }))} aria-invalid={headerErrors.giver ? true : undefined} />
              {cellError(headerErrors.giver)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium hover:bg-muted',
                headerErrors.file && 'border-destructive text-destructive ring-3 ring-destructive/20',
              )}
            >
              <FileUp className="size-4" aria-hidden />
              {uploading ? 'Đang tải lên…' : doc ? 'Đổi ảnh/PDF đơn' : 'Tải ảnh/PDF đơn *'}
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                className="sr-only"
                aria-label="Tải ảnh hoặc PDF đơn thuốc"
                aria-invalid={headerErrors.file ? true : undefined}
                disabled={uploading}
                onChange={(e) => chooseFile(e.target.files?.[0])}
              />
            </label>
            {cellError(headerErrors.file)}
            {doc && (
              <>
                <Button type="button" variant="outline" size="sm" aria-pressed={showDoc} onClick={() => setShowDoc((v) => !v)}>
                  {showDoc ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  {showDoc ? 'Ẩn đơn gốc' : 'Xem đơn gốc'}
                </Button>
                <span className="type-body-sm text-muted-foreground">Đơn gốc: {doc.name} · lưu kèm thuốc khi lưu đơn</span>
              </>
            )}
          </div>

          <div className={cn('grid grid-cols-1 gap-4', doc && showDoc && 'xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <div className="flex min-w-0 flex-col gap-2">
            <h3 className="type-label">Các thuốc trong đơn ({filled.length})</h3>
            <datalist id="new-rx-catalog">
              {medications.map((m) => (
                <option key={m.id} value={m.name}>{`${m.name} ${m.concentration ?? ''}`}</option>
              ))}
            </datalist>
            <div className="overflow-x-auto rounded-xl border">
              <Table className="min-w-[1180px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8">#</TableHead>
                    <TableHead className="min-w-48">Thuốc *</TableHead>
                    <TableHead>Hàm lượng *</TableHead>
                    <TableHead>Liều *</TableHead>
                    <TableHead>Đơn vị *</TableHead>
                    <TableHead>Giờ dùng *</TableHead>
                    <TableHead className="min-w-44">Ghi chú</TableHead>
                    <TableHead className="w-40">Dùng đến ngày *</TableHead>
                    <TableHead className="w-24">Số lượng giao *</TableHead>
                    <TableHead className="w-40">Hạn dùng *</TableHead>
                    <TableHead className="w-10">
                      <span className="sr-only">Xóa</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((l, i) => {
                    const errs = shown(lineErrorsOf(l), { ...l, times: l.times })
                    const bad = Object.values(errs).some(Boolean)
                    return (
                      <TableRow key={i} className={cn(bad && 'bg-red-50/60 dark:bg-red-950/20')}>
                        <TableCell>{i + 1}</TableCell>
                        <TableCell>
                          <Input maxLength={255} aria-label={`Tên thuốc dòng ${i + 1}`} list="new-rx-catalog" value={l.name} onChange={(e) => setName(i, e.target.value)} aria-invalid={errs.name ? true : undefined} />
                          {cellError(errs.name)}
                        </TableCell>
                        <TableCell>
                          <Input maxLength={100} aria-label={`Hàm lượng dòng ${i + 1}`} value={l.strength} onChange={(e) => setLine(i, { strength: e.target.value })} aria-invalid={errs.strength ? true : undefined} />
                          {cellError(errs.strength)}
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Liều dòng ${i + 1}`} inputMode="decimal" value={l.dose} onChange={(e) => setLine(i, { dose: e.target.value })} aria-invalid={errs.dose ? true : undefined} />
                          {cellError(errs.dose)}
                        </TableCell>
                        <TableCell>
                          <Input maxLength={30} aria-label={`Đơn vị dòng ${i + 1}`} value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })} aria-invalid={errs.unit ? true : undefined} />
                          {cellError(errs.unit)}
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Giờ dùng dòng ${i + 1}`} placeholder="08:00, 20:00" value={l.times} onChange={(e) => setLine(i, { times: e.target.value })} aria-invalid={errs.times ? true : undefined} />
                          {cellError(errs.times)}
                        </TableCell>
                        <TableCell>
                          <Input maxLength={500} aria-label={`Ghi chú dòng ${i + 1}`} placeholder="Sau ăn" value={l.note} onChange={(e) => setLine(i, { note: e.target.value })} />
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Dùng đến ngày dòng ${i + 1}`} className="w-40" type="date" min={today} value={l.endDate} onChange={(e) => setLine(i, { endDate: e.target.value })} aria-invalid={errs.endDate ? true : undefined} />
                          {cellError(errs.endDate)}
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Số lượng dòng ${i + 1}`} className="w-24" inputMode="decimal" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} aria-invalid={errs.qty ? true : undefined} />
                          {cellError(errs.qty)}
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Hạn dùng dòng ${i + 1}`} className="w-40" type="date" min={today} value={l.expiry} onChange={(e) => setLine(i, { expiry: e.target.value })} aria-invalid={errs.expiry ? true : undefined} />
                          {cellError(errs.expiry)}
                        </TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Xóa dòng ${i + 1}`}
                            onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [emptyLine()]))}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
                <Plus className="size-4" aria-hidden /> Thêm thuốc trong đơn
              </Button>
            </div>
          </div>
          {doc && showDoc && <PrescriptionDocViewer key={doc.url} url={doc.url} type={doc.type} />}
          </div>

          {prnOrders.length > 0 && (
            <div className="flex flex-col gap-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 dark:border-sky-900 dark:bg-sky-950/20">
              <h3 className="type-label text-sky-900 dark:text-sky-200">
                Thuốc dùng khi cần: chép ý kiến bác sĩ khám trên danh sách in *
              </h3>
              {prnOrders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-200 pt-2 dark:border-sky-900">
                  <span className="type-body-sm">
                    {o.id} {o.drug} · {o.dose}
                  </span>
                  <div className="flex gap-1.5" role="group" aria-label={`Ý kiến bác sĩ khám cho ${o.drug}`}>
                    <Button
                      type="button"
                      size="sm"
                      variant={prnMarks[o.id] === 'keep' ? 'default' : 'outline'}
                      aria-pressed={prnMarks[o.id] === 'keep'}
                      onClick={() => setPrnMarks((m) => ({ ...m, [o.id]: 'keep' }))}
                    >
                      Tiếp tục
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={prnMarks[o.id] === 'stop' ? 'destructive' : 'outline'}
                      aria-pressed={prnMarks[o.id] === 'stop'}
                      onClick={() => setPrnMarks((m) => ({ ...m, [o.id]: 'stop' }))}
                    >
                      Ngừng
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <div className="flex max-w-2xl flex-col gap-1">
              <span className="type-body-sm font-medium text-red-700 dark:text-red-300">
                {stopping.length
                  ? `Lưu xong sẽ ngừng: ${stopping.map((o) => `${o.id} ${o.drug} · ${o.dose}`).join(', ')}`
                  : 'Cụ chưa có thuốc theo đơn nào.'}
              </span>
              {keeping.length > 0 && (
                <span className="type-body-sm text-muted-foreground">
                  Giữ (dùng khi cần, bác sĩ khám cho tiếp tục): {keeping.map((o) => `${o.id} ${o.drug}`).join(', ')}
                </span>
              )}
              {submitted && missing && (
                <span role="alert" className="type-body-sm text-red-700 dark:text-red-300">
                  {unmarked.length
                    ? `Chọn Tiếp tục hoặc Ngừng cho: ${unmarked.map((o) => o.drug).join(', ')}.`
                    : 'Còn ô thiếu hoặc sai: xem các ô tô đỏ ở trên.'}
                </span>
              )}
            </div>
            <Button type="button" className="h-11" disabled={saving} onClick={submit}>
              Lưu đơn mới và dùng ngay
            </Button>
          </footer>
        </section>
      )}
    </div>
  )
}
