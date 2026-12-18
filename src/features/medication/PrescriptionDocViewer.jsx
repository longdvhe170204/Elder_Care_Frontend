import { useState } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Ảnh/PDF đơn gốc (Q-520): dùng ở màn nhập đơn mới và popup xem lại đơn ở Thuốc của cụ.
// Ảnh phóng to để đọc: 100% là vừa khung, mỗi bước 25%; PDF dùng thanh công cụ của trình duyệt.
const ZOOM_MIN = 100
const ZOOM_MAX = 300
const ZOOM_STEP = 25

export function PrescriptionDocViewer({ url, type, frameClassName = 'h-[480px]' }) {
  const [zoom, setZoom] = useState(ZOOM_MIN)
  const pdf = type === 'application/pdf'
  return (
    <figure className="flex min-w-0 flex-col gap-1">
      <figcaption className="flex items-center justify-between gap-2">
        <span className="type-label">Đơn gốc</span>
        {!pdf && (
          <span className="flex items-center gap-1">
            <Button type="button" variant="outline" size="icon-sm" aria-label="Thu nhỏ đơn" disabled={zoom <= ZOOM_MIN} onClick={() => setZoom((z) => Math.max(ZOOM_MIN, z - ZOOM_STEP))}>
              <ZoomOut className="size-4" aria-hidden />
            </Button>
            <span className="type-body-sm w-12 text-center tabular-nums" aria-live="polite">{`${zoom}%`}</span>
            <Button type="button" variant="outline" size="icon-sm" aria-label="Phóng to đơn" disabled={zoom >= ZOOM_MAX} onClick={() => setZoom((z) => Math.min(ZOOM_MAX, z + ZOOM_STEP))}>
              <ZoomIn className="size-4" aria-hidden />
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={zoom === ZOOM_MIN} onClick={() => setZoom(ZOOM_MIN)}>
              Vừa khung
            </Button>
          </span>
        )}
      </figcaption>
      {pdf ? (
        <iframe title="Đơn thuốc gốc" src={url} className={cn('w-full rounded-xl border', frameClassName)} />
      ) : (
        <div className={cn('overflow-auto rounded-xl border', frameClassName)}>
          {zoom === ZOOM_MIN ? (
            <img src={url} alt="Ảnh đơn thuốc gốc" className="h-full w-full object-contain" />
          ) : (
            <img src={url} alt="Ảnh đơn thuốc gốc" className="h-auto max-w-none" style={{ width: `${zoom}%` }} />
          )}
        </div>
      )}
    </figure>
  )
}
