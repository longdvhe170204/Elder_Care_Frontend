import * as React from "react"
import { cn } from "cn"

// DESIGN.md 7.2 data-table (6.43.0; 6.55.0 đổi tiêu đề cột sang nền nhạt --muted, chữ chính đậm vì nền xanh đậm trùng
// menu, nặng mắt): variant="grid" là bảng có viền ngoài bo góc, kẻ ngang giữa các dòng; mặc định "plain" giữ kiểu cũ.
const TableVariant = React.createContext("plain")

function Table({
  className,
  variant = "plain",
  ...props
}) {
  return (
    <TableVariant.Provider value={variant}>
      <div
        data-slot="table-container"
        data-variant={variant}
        className={cn(
          "relative w-full overflow-x-auto",
          variant === "grid" && "rounded-lg border bg-card"
        )}
      >
        <table
          data-slot="table"
          className={cn("w-full caption-bottom text-sm", className)}
          {...props}
        />
      </div>
    </TableVariant.Provider>
  )
}

function TableHeader({
  className,
  ...props
}) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({
  className,
  ...props
}) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({
  className,
  ...props
}) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({
  className,
  ...props
}) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({
  className,
  ...props
}) {
  const grid = React.useContext(TableVariant) === "grid"
  return (
    <th
      data-slot="table-head"
      className={cn(
        "text-left align-middle font-medium whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        grid
          ? "h-11 bg-muted px-4 font-semibold text-foreground"
          : "h-10 px-2 text-foreground",
        className
      )}
      {...props}
    />
  )
}

function TableCell({
  className,
  ...props
}) {
  const grid = React.useContext(TableVariant) === "grid"
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        grid ? "px-4 py-2.5" : "p-2",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
