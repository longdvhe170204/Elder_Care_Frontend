import { useEffect, useState } from 'react'
import { getContractsById, getResidencyChangeRequestsById, getResidentsById } from '@/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDate } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { ChangeContent } from './ChangeParts'
import { ADDENDUM_STATUS, addendumNoText } from './changeRequestRules'

// Bản in phụ lục hợp đồng cho người đại diện ký (004 FR-043d, Q-420; W3) theo mẫu phụ lục hợp đồng (D chốt 2026-12-20): quốc hiệu,
// hai bên (thông tin viện, người đại diện ghi tay như hợp đồng PDF, Q-482), Điều 1 sửa đổi trước, sau, Điều 2, 3, số bản, chỗ ký. In bằng trình duyệt (window.print); phần nút không in.
export function AddendumPrint({ id, onNavigate = () => {} }) {
  const [request, setRequest] = useState(null)
  const [residentName, setResidentName] = useState('')
  const [contractNumber, setContractNumber] = useState('')
  const [contractSignedDate, setContractSignedDate] = useState('')
  const [failure, setFailure] = useState(null)

  useEffect(() => {
    let live = true
    if (!id) return
    getResidencyChangeRequestsById({ path: { id } })
      .then(({ data }) => {
        if (!live) return
        setRequest(data)
        if (data.residentId)
          getResidentsById({ path: { id: data.residentId } })
            .then(({ data: r }) => live && setResidentName(r.personalInfo?.fullName ?? ''))
            .catch(() => {})
        if (data.contractId)
          getContractsById({ path: { id: data.contractId } })
            .then(({ data: c }) => {
              if (!live) return
              setContractNumber(c.contractNumber ?? '')
              setContractSignedDate(c.signedDate ?? '')
            })
            .catch(() => {})
      })
      .catch((e) => live && setFailure(problemOf(e)))
    return () => {
      live = false
    }
  }, [id])

  if (failure) return <ProblemAlert problem={failure} />
  if (!request) return <Skeleton className="h-64 w-full" />
  const addendum = request.addendum

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 print:max-w-none">
      <div className="flex flex-wrap justify-end gap-2 print:hidden">
        <Button variant="ghost" className="h-11" onClick={() => onNavigate('residency-changes', { id })}>
          Về yêu cầu điều chỉnh hợp đồng
        </Button>
        <Button className="h-11" onClick={() => window.print()}>
          In phụ lục
        </Button>
      </div>
      <article className="flex flex-col gap-3 rounded-2xl border bg-card p-6 print:border-0 print:p-0 print:text-black">
        <header className="flex flex-col items-center gap-0.5 text-center">
          <p className="type-body font-bold uppercase">Cộng hòa xã hội chủ nghĩa Việt Nam</p>
          <p className="type-body font-semibold">Độc lập - Tự do - Hạnh phúc</p>
          <h1 className="mt-4 type-title uppercase">{`${addendumNoText(addendum?.addendumNo)} hợp đồng`}</h1>
          <p className="type-body-sm italic">
            {`(Sửa đổi, bổ sung Hợp đồng dịch vụ chăm sóc số ${contractNumber || request.contractId}${contractSignedDate ? ` ký ngày ${formatDate(contractSignedDate)}` : ''})`}
          </p>
          {addendum && (
            <p className="type-caption text-muted-foreground print:hidden">
              {`Trạng thái: ${ADDENDUM_STATUS[addendum.status] ?? addendum.status}`}
            </p>
          )}
        </header>
        <p className="type-body">Hôm nay, ngày …… tháng …… năm ……, tại ……………………………………. Chúng tôi gồm:</p>
        <section className="flex flex-col gap-1 type-body">
          <p className="font-bold">BÊN A (Bên cung cấp dịch vụ, sau đây gọi là Bên A): ELDER CARE</p>
          <p>Địa chỉ: ……………………………………………………………………………………</p>
          <p>Đại diện bởi ông/bà: ………………………………… Chức vụ: ……………………………</p>
        </section>
        <section className="flex flex-col gap-1 type-body">
          <p className="font-bold">BÊN B (Người đại diện của người cao tuổi, sau đây gọi là Bên B)</p>
          <p>Ông/Bà: ………………………………………… Quan hệ với người cao tuổi: …………………</p>
          <p>CMND/CCCD số: ……………… do ……………………… cấp ngày ………………</p>
          <p>Hộ khẩu thường trú tại: ……………………………………………………………………</p>
          <p>{`Người cao tuổi: ${residentName || `mã ${request.residentId}`}`}</p>
        </section>
        <p className="type-body">
          {`Hai bên cùng thống nhất lập Phụ lục hợp đồng này sửa đổi, bổ sung một số điều khoản của Hợp đồng số ${contractNumber || request.contractId}${contractSignedDate ? ` ký ngày ${formatDate(contractSignedDate)}` : ''} (sau đây gọi là Hợp đồng) như sau:`}
        </p>
        <h2 className="type-card-title">Điều 1: Sửa đổi nội dung Hợp đồng như sau</h2>
        <ChangeContent content={request} headingClassName="type-body-sm font-semibold" />
        <p className="type-body">
          <strong className="font-bold">Điều 2: </strong>
          Các nội dung khác của Hợp đồng không thay đổi, giữ nguyên hiệu lực.
        </p>
        <p className="type-body">
          <strong className="font-bold">Điều 3: </strong>
          {`Phụ lục này có hiệu lực từ ngày ${formatDate(addendum?.effectiveDate ?? request.requestedEffectiveDate)}; nếu hai bên ký muộn hơn ngày đó thì có hiệu lực từ ngày ký. Phụ lục là một phần không thể tách rời của Hợp đồng.`}
        </p>
        <p className="type-body">
          Hai bên đã đọc lại Phụ lục này, đều thống nhất và ký, ghi rõ họ tên vào Phụ lục này để làm bằng chứng. Phụ lục
          được lập thành 02 (hai) bản có giá trị pháp lý như nhau, mỗi bên giữ 01 (một) bản.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-8 text-center">
          <div className="flex flex-col gap-16">
            <span className="type-card-title">BÊN A</span>
            <span className="type-caption italic">(Ký, ghi rõ họ tên, đóng dấu)</span>
          </div>
          <div className="flex flex-col gap-16">
            <span className="type-card-title">BÊN B</span>
            <span className="type-caption italic">(Ký, ghi rõ họ tên)</span>
          </div>
        </div>
      </article>
    </div>
  )
}
