import { useCallback, useState } from 'react'
import {
  getResidentsByResidentIdRelationships,
  getResidentsByResidentIdVisitPickupWishes,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { ResidentPicker } from './FamilyMembersPage'
import { VisitPickupWishes } from './right-change-requests/VisitPickupWishes'

// Mong muốn của người cao tuổi về khách thăm, người đón (012 FR-020a; Phụ lục 27 dòng "Mong muốn về khách thăm, người
// đón": Trưởng tầng, Điều dưỡng, Hành chính ghi; Quản lý viện xem). Thay màn mẫu "Người thân" (test luồng BF-12
// 2026-12-05): Trưởng tầng, Điều dưỡng không mở được màn Người thân và quyền nên ghi mong muốn ở đây.

const WISHES = 'VISITOR_PREFERENCE'

export function VisitorWishesPage() {
  const { can } = usePermissions()
  const [resident, setResident] = useState(null)
  const [wishes, setWishes] = useState(null)
  const [relationships, setRelationships] = useState([])
  const [failure, setFailure] = useState(null)
  const [announcement, setAnnouncement] = useState('')

  const load = useCallback(async (residentId) => {
    // Quan hệ chỉ để chọn người thân trong khung ghi; vai trò không xem được quan hệ thì để trống
    getResidentsByResidentIdRelationships({ path: { residentId } })
      .then(({ data }) => setRelationships(data))
      .catch(() => setRelationships([]))
    try {
      const { data } = await getResidentsByResidentIdVisitPickupWishes({ path: { residentId } })
      setWishes(data)
      setFailure(null)
    } catch (error) {
      setWishes({ effective: [], conflictingRights: [] })
      setFailure(problemOf(error))
    }
  }, [])

  function pick(next) {
    setResident(next)
    setWishes(null)
    setRelationships([])
    load(next.id)
  }

  if (failure?.status === 403) {
    return <PermissionDeniedState label="Mong muốn khách thăm, người đón" />
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={resident ? `Mong muốn của ${resident.name}` : 'Mong muốn khách thăm, người đón'}
        subtitle={
          resident
            ? `${resident.code}. Người cao tuổi muốn gặp, không muốn gặp hoặc không muốn cho đón.`
            : 'Chọn người cao tuổi để xem và ghi mong muốn về khách thăm, người đón.'
        }
      />
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {!resident ? (
        <ResidentPicker onPick={pick} />
      ) : (
        <>
          <div>
            <Button variant="ghost" className="h-11" onClick={() => setResident(null)}>
              Chọn người cao tuổi khác
            </Button>
          </div>
          <ProblemAlert problem={failure} />
          {wishes === null ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <VisitPickupWishes
              residentId={resident.id}
              residentName={resident.name}
              wishes={wishes}
              relationships={relationships}
              canCreate={can(WISHES, 'CREATE')}
              onChanged={(message) => {
                setAnnouncement(message)
                load(resident.id)
              }}
            />
          )}
        </>
      )}
    </div>
  )
}
