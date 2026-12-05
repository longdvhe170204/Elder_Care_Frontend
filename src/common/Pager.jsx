import { Button } from '@/components/ui/button'

export function Pager({ page, pages, setPage, label }) {
  if (pages < 2) return null
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-2">
      <Button type="button" variant="outline" className="h-11" disabled={page === 0} onClick={() => setPage(page - 1)}>
        Trước
      </Button>
      <span className="type-body-sm text-muted-foreground tabular-nums" role="status">
        Trang {page + 1}/{pages}
      </span>
      <Button
        type="button"
        variant="outline"
        className="h-11"
        disabled={page === pages - 1}
        onClick={() => setPage(page + 1)}
      >
        Sau
      </Button>
    </nav>
  )
}
