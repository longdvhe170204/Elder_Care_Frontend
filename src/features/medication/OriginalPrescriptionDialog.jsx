import { useEffect, useState } from 'react'
import { Sheet, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { PopupContent } from '@/common/PopupContent'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDate } from '@/common/dateTime'
import { loadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import { PrescriptionDocViewer } from './PrescriptionDocViewer'

// Q-520: xem lại đơn gốc ở Thuốc của cụ. Popup giữa màn: bên trái các thuốc đã nhập từ cùng đơn (cùng tệp đơn gốc) để
// soát với đơn, bên phải ảnh/PDF đơn phóng to được. order, orders: dạng prescriptionView.
export function OriginalPrescriptionDialog({ order, orders = [], onClose }) {
  const fileId = order?.raw?.prescriber?.prescriptionFileId ?? null
  // Kết quả tải gắn với mã tệp: mở đơn khác thì kết quả cũ không còn hiện
  const [loaded, setLoaded] = useState({ fileId: null, doc: null, problem: null })
  const doc = loaded.fileId === fileId ? loaded.doc : null
  const problem = loaded.fileId === fileId ? loaded.problem : null

  useEffect(() => {
    if (!fileId) return undefined
    let live = true
    let url = null
    loadFile(fileId)
      .then((d) => {
        url = d.url
        if (live) setLoaded({ fileId, doc: d, problem: null })
        else URL.revokeObjectURL(d.url)
      })
      .catch((e) => live && setLoaded({ fileId, doc: null, problem: problemOf(e) }))
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [fileId])

  const prescriber = order?.raw?.prescriber ?? {}
  const lines = orders.filter((o) => o.raw?.prescriber?.prescriptionFileId === fileId)
  const meta = [
    prescriber.prescriberName && `Bác sĩ ${prescriber.prescriberName}`,
    prescriber.prescribedAt && `Kê ngày ${formatDate(prescriber.prescribedAt)}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Sheet open={Boolean(fileId)} onOpenChange={(next) => !next && onClose()}>
      <PopupContent size="lg" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <SheetTitle className="type-title">{`Đơn gốc${prescriber.facilityName ? ` · ${prescriber.facilityName}` : ''}`}</SheetTitle>
          <SheetDescription className="type-body-sm text-muted-foreground">{meta || 'Ảnh/PDF đơn lưu khi nhận đơn thuốc mới'}</SheetDescription>
        </div>
        <ProblemAlert problem={problem} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-label="Thuốc đã nhập từ đơn này" className="flex min-w-0 flex-col gap-2">
            <h3 className="type-label">{`Thuốc đã nhập từ đơn này (${lines.length})`}</h3>
            <ul className="flex flex-col gap-2">
              {lines.map((o) => (
                <li key={o.id} className="flex flex-col gap-0.5 rounded-xl border p-3 type-body-sm">
                  <span className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong className="text-foreground">{o.drug}</strong>
                    <span className="text-xs text-muted-foreground">{o.status}</span>
                  </span>
                  <span>{[o.dose, o.route].filter(Boolean).join(' · ')}</span>
                  {o.frequencyText && <span className="text-muted-foreground">{o.frequencyText}</span>}
                  {o.instructionNote && <span className="text-muted-foreground">{`Ghi chú: ${o.instructionNote}`}</span>}
                  {o.raw?.endedAt && <span className="text-muted-foreground">{`Dùng đến ${formatDate(o.raw.endedAt)}`}</span>}
                </li>
              ))}
            </ul>
          </section>
          {doc ? (
            <PrescriptionDocViewer key={doc.url} url={doc.url} type={doc.type} frameClassName="h-[60dvh]" />
          ) : (
            !problem && <p className="type-body-sm text-muted-foreground">Đang tải đơn gốc…</p>
          )}
        </div>
      </PopupContent>
    </Sheet>
  )
}
