import { Badge } from '@/components/ui/badge'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { SYSTEM_POSITIONS } from './staffPositions'

const OTHER_GROUP = 'Khác'
const rank = (position) => {
  const i = SYSTEM_POSITIONS.findIndex((p) => p.toLowerCase() === (position ?? '').trim().toLowerCase())
  return i < 0 ? SYSTEM_POSITIONS.length : i
}

/**
 * Nhân viên cùng ca trong chi tiết ca: gom theo chức danh (thứ tự 2.3), người phụ trách ca, Bác sĩ trực lên đầu nhóm,
 * còn lại theo tên. Chỉ dùng trường có trong hợp đồng (ca: staff[], leadStaffId; nhân viên: fullName, position).
 */
export function ShiftMembers({ shift, staff = [] }) {
  const members = (shift.staff ?? []).map((m) => {
    const person = staff.find((p) => p.id === m.staffId)
    return {
      id: m.staffId,
      name: person?.fullName ?? `Nhân viên #${m.staffId}`,
      position: person?.position?.trim() || OTHER_GROUP,
      lead: shift.leadStaffId === m.staffId,
      doctor: Boolean(m.onDutyDoctor),
    }
  })
  const groups = new Map()
  for (const m of members) groups.set(m.position, [...(groups.get(m.position) ?? []), m])
  const ordered = [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'vi'))
  const lead = members.find((m) => m.lead)
  const doctor = members.find((m) => m.doctor)

  return (
    <section className="flex flex-col gap-4" aria-label="Nhân viên cùng ca">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="type-title">
          Nhân viên cùng ca <span className="text-muted-foreground">({members.length})</span>
        </h3>
        {(lead || doctor) && (
          <p className="type-body-sm text-muted-foreground">
            {[lead && `Phụ trách ca: ${lead.name}`, doctor && `Bác sĩ trực: ${doctor.name}`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>
      {members.length === 0 ? (
        <p className="type-body-sm text-muted-foreground">Ca chưa có nhân viên.</p>
      ) : (
        ordered.map(([position, people]) => (
          <div key={position} className="flex flex-col gap-2">
            <h4 className="type-label text-muted-foreground">
              {position} · {people.length}
            </h4>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[...people]
                .sort(
                  (a, b) =>
                    Number(b.lead) - Number(a.lead) ||
                    Number(b.doctor) - Number(a.doctor) ||
                    a.name.localeCompare(b.name, 'vi'),
                )
                .map((m) => (
                  <li key={m.id} className="flex min-w-0 items-center gap-3 rounded-lg border bg-card px-3 py-2">
                    <ResidentAvatar name={m.name} code={String(m.id)} />
                    <span className="min-w-0 flex-1 truncate" title={m.name}>
                      {m.name}
                    </span>
                    {m.lead && <Badge variant="held">Phụ trách ca</Badge>}
                    {m.doctor && <Badge variant="neutral-outline">Bác sĩ trực</Badge>}
                  </li>
                ))}
            </ul>
          </div>
        ))
      )}
    </section>
  )
}
