// Hai cột trong popup chi tiết (DESIGN.md 7.2 popup-two-pane): trái là tên, trạng thái, thông tin, nút lệnh; phải là
// nội dung, lịch sử hoặc form của lệnh đang chọn. Dưới 768px xếp một cột, cuộn cả thân.
export function TwoPane({ side, children }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:grid md:grid-cols-[300px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
      <div className="flex min-w-0 flex-col gap-4 border-b bg-muted p-5 md:overflow-y-auto md:border-r md:border-b-0">
        {side}
      </div>
      {/* pt-16 chừa nút Đóng ở góc phải */}
      <div className="flex min-w-0 flex-col gap-4 p-5 pt-16 md:overflow-y-auto">{children}</div>
    </div>
  )
}
