import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MoneyInput } from '@/common/MoneyInput'
import { SELECT } from './FormParts'
import { assetRowErrors, assetUnits, usableAssetTypes } from './procurementAssets'

// Q-544: khối Tài sản ghi tăng trong form Ghi đã mua (quy tắc ở procurementAssets.js)
export function ProcurementAssetRows({ request, rows, onChange, types, submitted }) {
  const errors = assetRowErrors(rows)
  const units = assetUnits(request, rows)
  const set = (index, field, value) => onChange(rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)))
  const show = (index, name) => (submitted && errors[index][name]) || null

  return (
    <div className="flex flex-col gap-3">
      <p className="type-body-sm">
        Tài sản ghi tăng cùng lúc khi lưu (nguồn Mua mới, vị trí mặc định là kho tài sản). Mỗi cái là một tài sản; sửa
        tên, số cái, nguyên giá cho đúng hóa đơn.
      </p>
      {rows.map((row, index) => {
        const id = (name) => `procurement-asset-${index}-${name}`
        const codes = units.filter((u) => u.row === row).map((u) => u.code)
        return (
          <fieldset key={index} className="flex flex-col gap-3 rounded-lg border p-3">
            <legend className="px-1 type-label">{`Dòng ${index + 1}: ${request.lines[index]?.name ?? ''}`}</legend>
            <Field data-invalid={!!show(index, 'type') || undefined}>
              <FieldLabel htmlFor={id('type')}>Loại tài sản</FieldLabel>
              <select
                id={id('type')}
                className={SELECT}
                value={row.typeId}
                onChange={(e) => set(index, 'typeId', e.target.value)}
                aria-invalid={!!show(index, 'type') || undefined}
              >
                <option value="">Chọn loại</option>
                {usableAssetTypes(types).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {show(index, 'type') && <FieldError>{errors[index].type}</FieldError>}
            </Field>
            <Field data-invalid={!!show(index, 'name') || undefined}>
              <FieldLabel htmlFor={id('name')}>Tên tài sản</FieldLabel>
              <Input
                id={id('name')}
                className="h-11"
                value={row.name}
                onChange={(e) => set(index, 'name', e.target.value)}
                aria-invalid={!!show(index, 'name') || undefined}
              />
              {show(index, 'name') && <FieldError>{errors[index].name}</FieldError>}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={!!show(index, 'count') || undefined}>
                <FieldLabel htmlFor={id('count')}>Số cái</FieldLabel>
                <Input
                  id={id('count')}
                  className="h-11"
                  inputMode="numeric"
                  value={row.count}
                  onChange={(e) => set(index, 'count', e.target.value)}
                  aria-invalid={!!show(index, 'count') || undefined}
                />
                {show(index, 'count') && <FieldError>{errors[index].count}</FieldError>}
              </Field>
              <Field data-invalid={!!show(index, 'cost') || undefined}>
                <FieldLabel htmlFor={id('cost')}>Nguyên giá mỗi cái</FieldLabel>
                <MoneyInput
                  id={id('cost')}
                  value={row.unitCost}
                  onChange={(value) => set(index, 'unitCost', value)}
                  aria-invalid={!!show(index, 'cost') || undefined}
                />
                {show(index, 'cost') && <FieldError>{errors[index].cost}</FieldError>}
              </Field>
            </div>
            {codes.length > 0 && <p className="type-caption text-muted-foreground">{`Mã: ${codes.join(', ')}`}</p>}
          </fieldset>
        )
      })}
    </div>
  )
}
