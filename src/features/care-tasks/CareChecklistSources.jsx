import { careTime } from './careChecklistView'

const COMMON_KIND = { ROUTINE: 'Sinh hoạt', ACTIVITY: 'Hoạt động toàn viện' }

// Nguồn điều dưỡng được trả riêng, không biến thành care_task hoặc nút ghi thuốc của M04.
export function CareChecklistSources({ data }) {
  const doses = data.medicationDoses ?? [],
    alerts = data.openAlerts ?? [],
    handover = data.handoverTasks ?? {},
    common = data.commonSchedule ?? []
  return (
    <div className="flex flex-col gap-6">
      {common.length > 0 && (
        // Lịch chung của viện trong giờ ca (mốc sinh hoạt cố định, buổi hoạt động toàn viện): chỉ để xem, không ghi nhận
        <section aria-label="Lịch chung của viện" className="flex flex-col gap-3">
          <h2 className="type-title">Lịch chung của viện</h2>
          <ul className="flex flex-col divide-y rounded-lg border bg-card">
            {common.map((item) => (
              <li key={`${item.kind}-${item.at}-${item.name}`} className="flex items-baseline gap-4 px-4 py-3">
                <span className="w-13 shrink-0 type-label tabular-nums text-muted-foreground">{careTime(item.at)}</span>
                <span className="min-w-0 flex-1">{item.name}</span>
                <span className="type-body-sm text-muted-foreground">{COMMON_KIND[item.kind] ?? ''}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {doses.length > 0 && (
        <section aria-label="Liều thuốc" className="flex flex-col gap-3">
          <h2 className="type-title">Liều thuốc</h2>
          {doses.map((dose) => (
            <div key={dose.doseKey} className="rounded-lg border bg-card p-4">
              <p>{dose.medication?.description ?? `Liều thuốc ${dose.doseKey}`}</p>
              {dose.plannedAt && (
                <p className="type-body-sm text-muted-foreground">Dự kiến {careTime(dose.plannedAt)}</p>
              )}
              {dose.awaitingHandoverConfirmation && <p>Chờ xác nhận bàn giao</p>}
              {dose.awaitingRecordingAfterReturn && <p>Chờ ghi nhận sau khi trở về</p>}
              {dose.onlineRequired && <p>Cần kết nối mạng để ghi nhận liều thuốc.</p>}
            </div>
          ))}
        </section>
      )}
      {alerts.length > 0 && (
        <section aria-label="Cảnh báo đang mở" className="flex flex-col gap-3">
          <h2 className="type-title">Cảnh báo đang mở</h2>
          {alerts.map((alert) => (
            <p key={alert.id}>Cảnh báo #{alert.id}</p>
          ))}
        </section>
      )}
      {(handover.receiveAtStart || handover.prepareAtEnd) && (
        <section aria-label="Chốt công việc ca" className="flex flex-col gap-3">
          <h2 className="type-title">Chốt công việc ca</h2>
          {handover.receiveAtStart && <p>Nhận bàn giao đầu ca</p>}
          {handover.prepareAtEnd && <p>Lập bàn giao cuối ca</p>}
        </section>
      )}
    </div>
  )
}
