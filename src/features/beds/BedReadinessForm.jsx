import { useEffect, useRef, useState } from 'react'
import { getBedsByIdReadinessConditions, postBedsByIdConfirmReadiness } from '@/api'
import { Button } from '@/components/ui/button'
import { SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'

// Trưởng tầng được giao hoặc Người phụ trách ca xác nhận giường Chờ sẵn sàng thành Trống (BR-M03-09, 003 FR-044).
// Điều kiện hỏi lại backend lúc mở và lúc ghi; cụ cũ thuộc diện cách ly thì bắt buộc khử khuẩn và dùng bảo hộ.
export function BedReadinessForm({ bed, onSaved, onClose }) {
  const [conditions, setConditions] = useState(null)
  const [disinfected, setDisinfected] = useState(false)
  const [ppeUsed, setPpeUsed] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const key = useRef(null)
  useEffect(() => {
    let current = true
    getBedsByIdReadinessConditions({ path: { id: bed.id } })
      .then((result) => {
        if (current) setConditions(result.data)
      })
      .catch((cause) => {
        if (current) setError(problemOf(cause))
      })
    return () => {
      current = false
    }
  }, [bed.id])
  const required = conditions?.disinfectionRequired === true
  const canSubmit = conditions?.allowed === true && (!required || (disinfected && ppeUsed))
  async function submit(event) {
    event.preventDefault()
    if (pending.current || !canSubmit) return
    const body = { disinfected, ppeUsed, ...(note.trim() && { note: note.trim() }) }
    const signature = JSON.stringify(body)
    if (key.current?.signature !== signature) key.current = { signature, key: crypto.randomUUID() }
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      await postBedsByIdConfirmReadiness({
        path: { id: bed.id },
        body,
        headers: { 'Idempotency-Key': key.current.key },
      })
      onSaved()
    } catch (cause) {
      setError(problemOf(cause))
      if (cause.status && cause.status < 500) key.current = null
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <>
      <SheetHeader className="px-0">
        <SheetTitle>Xác nhận giường sẵn sàng</SheetTitle>
        <SheetDescription>{bed.location.label}</SheetDescription>
      </SheetHeader>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ProblemAlert problem={error} />
        {!conditions && !error && <p aria-busy="true">Đang kiểm tra điều kiện…</p>}
        {conditions && (
          <>
            <p>
              {required
                ? 'Bắt buộc khử khuẩn và dùng bảo hộ trước khi nhận người mới.'
                : 'Kiểm tra giường trước khi xác nhận.'}
            </p>
            {!conditions.allowed && <p>Giường chưa đủ điều kiện xác nhận sẵn sàng.</p>}
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                className="size-5"
                checked={disinfected}
                disabled={busy}
                onChange={(event) => setDisinfected(event.target.checked)}
              />
              Đã khử khuẩn
            </label>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                className="size-5"
                checked={ppeUsed}
                disabled={busy}
                onChange={(event) => setPpeUsed(event.target.checked)}
              />
              Đã dùng bảo hộ
            </label>
            <label className="flex flex-col gap-2" htmlFor="bed-readiness-note">
              Ghi chú
              <textarea
                id="bed-readiness-note"
                className="min-h-24 rounded-md border bg-background p-3"
                maxLength={2000}
                value={note}
                disabled={busy}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || !canSubmit}>
            {busy ? 'Đang xác nhận…' : 'Xác nhận sẵn sàng'}
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Đóng
          </Button>
        </div>
      </form>
    </>
  )
}
