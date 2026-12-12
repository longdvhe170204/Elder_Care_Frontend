import { useEffect, useRef, useState } from 'react'
import { FileUp, Plus, Trash2 } from 'lucide-react'
import { postResidentsByResidentIdPrescriptionsNewPrescription } from '@/api/api006'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProblemAlert } from '@/common/ProblemAlert'
import { loadFileUrl, uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { loadPrescriptionBoard } from './prescriptions'
import { ResidentPicker } from './ResidentPicker'
import { todayVN } from './doseRound'
import { OPEN, SLOT, SOURCES, lineToItem, ordersToStop, splitTimes } from './newPrescription'

// Q-520: nhập đơn thuốc mới thay phiếu đối chiếu. Cả đơn nhập một lần; lưu là thuốc theo đơn cũ ngừng hết, thuốc mới
// dùng ngay; thuốc dùng khi cần theo dặn gia đình giữ hoặc ngừng theo ý kiến bác sĩ khám trên danh sách thuốc in.
const emptyLine = () => ({ name: '', strength: '', dose: '1', unit: 'viên', times: '08:00', qty: '', expiry: '' })

export function NewPrescriptionPanel({ initialResident = null, onSaved, onDone }) {
  const [resident, setResident] = useState(initialResident)
  const [board, setBoard] = useState(null)
  const [header, setHeader] = useState({
    source: null,
    facility: '',
    prescriber: '',
    date: todayVN(),
    giver: '',
    fileId: null,
  })
  // Ảnh/PDF đơn gốc: tải lên ngay, xem cạnh bảng thuốc khi nhập; lưu đơn thì gắn vào thuốc (Q-520)
  const [doc, setDoc] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [lines, setLines] = useState([emptyLine()])
  const [prnMarks, setPrnMarks] = useState({})
  const [issues, setIssues] = useState([])
  const [reasons, setReasons] = useState({})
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
      setHeader((h) => ({ ...h, fileId }))
    } catch (e) {
      setProblem(problemOf(e))
    } finally {
      setUploading(false)
    }
  }

  function pick(r) {
    setResident(r)
    setBoard(null)
    setLines([emptyLine()])
    setDoc(null)
    setHeader((h) => ({ ...h, fileId: null }))
    setPrnMarks({})
    setIssues([])
    setReasons({})
    setProblem(null)
    setSubmitted(false)
    key.current = crypto.randomUUID()
  }

  const residentName =
    resident?.personalInfo?.fullName ??
    resident?.name ??
    (board?.resident?.profileCode ? board.resident.name : null) ??
    `người cao tuổi mã ${resident?.id}`
  // Cụ đang làm thủ tục vào viện: mặc định là thuốc đang dùng khi vào viện (BF-01 bước 12)
  const admission = board?.resident?.status === 'ADMISSION_IN_PROGRESS'
  const source = header.source ?? (board?.resident?.status === 'ADMISSION_IN_PROGRESS' ? SOURCES[2] : SOURCES[0])
  const orders = board?.prescriptions ?? []
  const medications = board?.medications ?? []
  const prnOrders = orders.filter((o) => o.type === 'PRN' && OPEN.includes(o.statusCode))
  const stopping = ordersToStop(orders, prnMarks)
  const keeping = prnOrders.filter((o) => prnMarks[o.id] === 'keep')
  const filled = lines.filter((l) => l.name.trim())
  const lineErrors = filled.map(
    (l) =>
      !(Number(String(l.dose).replace(',', '.')) > 0) ||
      splitTimes(l.times).length === 0 ||
      splitTimes(l.times).some((t) => !SLOT.test(t)),
  )
  const unmarked = prnOrders.filter((o) => !prnMarks[o.id])
  const missing =
    !header.facility.trim() ||
    !header.prescriber.trim() ||
    !header.date ||
    filled.length === 0 ||
    lineErrors.some(Boolean) ||
    unmarked.length > 0 ||
    issues.some((i) => !reasons[`${i.lineNumber}:${i.issueCode}`]?.trim())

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
      const items = filled.map((l, idx) => {
        const item = lineToItem(l, { ...header, source }, medications)
        const confirms = issues
          .filter((i) => i.lineNumber === idx + 1)
          .map((i) => ({ issueCode: i.issueCode, reason: reasons[`${i.lineNumber}:${i.issueCode}`].trim() }))
        if (confirms.length) item.prescription.issueConfirmations = confirms
        return item
      })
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
      if (error?.problem?.errorCode === 'ISSUES_REQUIRE_CONFIRMATION') {
        setIssues(error.problem.issues ?? [])
        key.current = crypto.randomUUID()
      } else {
        setProblem(problemOf(error))
      }
    } finally {
      setSaving(false)
    }
  }

  const field = 'flex flex-col gap-1 text-xs font-medium text-muted-foreground'
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <ResidentPicker onPick={pick} selectedId={resident?.id} />
      {!resident ? (
        <p className="rounded-2xl border bg-card px-4 py-6 text-center type-body-sm text-muted-foreground">
          Chọn người cao tuổi để nhập đơn thuốc mới.
        </p>
      ) : (
        <section
          aria-label={`Nhận đơn thuốc mới của ${residentName}`}
          className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm"
        >
          <header className="flex flex-col gap-1">
            <h2 className="type-title">Nhận đơn thuốc mới · {residentName}</h2>
            <p className="type-body-sm text-muted-foreground">
              Chép đúng đơn của nơi kê. Lưu là dùng ngay; thuốc theo đơn cũ ngừng hết (Q-520).
            </p>
          </header>
          <ProblemAlert problem={problem} />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <label className={field}>
              Loại giấy *
              <select
                className="h-9 rounded-lg border bg-background px-2 text-sm text-foreground"
                value={source}
                onChange={(e) => setHeader((h) => ({ ...h, source: e.target.value }))}
              >
                {SOURCES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className={field}>
              Cơ sở kê đơn *
              <Input value={header.facility} onChange={(e) => setHeader((h) => ({ ...h, facility: e.target.value }))} />
            </label>
            <label className={field}>
              Bác sĩ kê đơn *
              <Input value={header.prescriber} onChange={(e) => setHeader((h) => ({ ...h, prescriber: e.target.value }))} />
            </label>
            <label className={field}>
              Ngày kê *
              <Input type="date" value={header.date} onChange={(e) => setHeader((h) => ({ ...h, date: e.target.value }))} />
            </label>
            <label className={field}>
              Người giao thuốc
              <Input value={header.giver} onChange={(e) => setHeader((h) => ({ ...h, giver: e.target.value }))} />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium hover:bg-muted">
              <FileUp className="size-4" aria-hidden />
              {uploading ? 'Đang tải lên…' : doc ? 'Đổi ảnh/PDF đơn' : 'Tải ảnh/PDF đơn'}
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                className="sr-only"
                aria-label="Tải ảnh hoặc PDF đơn thuốc"
                disabled={uploading}
                onChange={(e) => chooseFile(e.target.files?.[0])}
              />
            </label>
            {doc && <span className="type-body-sm text-muted-foreground">Đơn gốc: {doc.name} · lưu kèm thuốc khi lưu đơn</span>}
          </div>

          <div className={cn('grid gap-4', doc && 'xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <div className="flex flex-col gap-2">
            <h3 className="type-label">Các thuốc trong đơn ({filled.length})</h3>
            <datalist id="new-rx-catalog">
              {medications.map((m) => (
                <option key={m.id} value={m.name}>{`${m.name} ${m.concentration ?? ''}`}</option>
              ))}
            </datalist>
            <div className="overflow-x-auto rounded-xl border">
              <Table className="min-w-[880px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8">#</TableHead>
                    <TableHead>Thuốc</TableHead>
                    <TableHead>Hàm lượng</TableHead>
                    <TableHead>Liều</TableHead>
                    <TableHead>Đơn vị</TableHead>
                    <TableHead>Giờ dùng</TableHead>
                    <TableHead>Số lượng giao</TableHead>
                    <TableHead>Hạn dùng</TableHead>
                    <TableHead className="w-10">
                      <span className="sr-only">Xóa</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((l, i) => {
                    const bad = submitted && l.name.trim() && lineErrors[filled.indexOf(l)]
                    return (
                      <TableRow key={i} className={cn(bad && 'bg-red-50/60 dark:bg-red-950/20')}>
                        <TableCell>{i + 1}</TableCell>
                        <TableCell>
                          <Input aria-label={`Tên thuốc dòng ${i + 1}`} list="new-rx-catalog" value={l.name} onChange={(e) => setName(i, e.target.value)} />
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Hàm lượng dòng ${i + 1}`} value={l.strength} onChange={(e) => setLine(i, { strength: e.target.value })} />
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Liều dòng ${i + 1}`} inputMode="decimal" value={l.dose} onChange={(e) => setLine(i, { dose: e.target.value })} />
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Đơn vị dòng ${i + 1}`} value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })} />
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Giờ dùng dòng ${i + 1}`} placeholder="08:00, 20:00" value={l.times} onChange={(e) => setLine(i, { times: e.target.value })} />
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Số lượng dòng ${i + 1}`} inputMode="decimal" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} />
                        </TableCell>
                        <TableCell>
                          <Input aria-label={`Hạn dùng dòng ${i + 1}`} type="date" value={l.expiry} onChange={(e) => setLine(i, { expiry: e.target.value })} />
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
          {doc && (
            <figure className="flex flex-col gap-1">
              <figcaption className="type-label">Đơn gốc</figcaption>
              {doc.type === 'application/pdf' ? (
                <iframe title="Đơn thuốc gốc" src={doc.url} className="h-[480px] w-full rounded-xl border" />
              ) : (
                <img src={doc.url} alt="Ảnh đơn thuốc gốc" className="max-h-[480px] w-full rounded-xl border object-contain" />
              )}
            </figure>
          )}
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

          {issues.length > 0 && (
            <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/20">
              <h3 className="type-label text-amber-900 dark:text-amber-200">Trùng hoạt chất hoặc dị ứng: ghi lý do để lưu</h3>
              {issues.map((i) => {
                const k = `${i.lineNumber}:${i.issueCode}`
                return (
                  <label key={k} className={field}>
                    Dòng {i.lineNumber}: {i.issueType === 'ALLERGY_CONFLICT' ? 'Dị ứng' : 'Trùng hoạt chất'} {i.activeIngredient ?? ''}
                    <Input value={reasons[k] ?? ''} onChange={(e) => setReasons((r) => ({ ...r, [k]: e.target.value }))} />
                  </label>
                )
              })}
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
                    : 'Nhập đủ cơ sở kê, bác sĩ kê, ngày kê; mỗi thuốc có liều và giờ dùng dạng HH:mm.'}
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
