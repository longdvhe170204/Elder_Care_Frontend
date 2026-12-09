import { describe, expect, it } from 'vitest'
import { convertLocation } from './alertView'

describe('convertLocation', () => {
  it('BR_47_nutCoDinh_layChoGanNutThayViTenTang', () => {
    const alert = {
      typeKey: 'FIXED_BUTTON:1',
      description: 'Nút khẩn cấp: Nhà vệ sinh, Phòng 201, Tầng 2, Nhà A',
      floorName: 'Tầng 2, Nhà A',
    }
    expect(convertLocation(alert)).toBe('Nhà vệ sinh, Phòng 201, Tầng 2, Nhà A')
  })

  it('yeuCauHoTro_ghepTangVaChoNguoiGuiChon', () => {
    const alert = { typeKey: 'SOS', floorName: 'Tầng 2', chosenPlace: 'ROOM', placeNote: 'cạnh giường' }
    expect(convertLocation(alert, { ROOM: 'Trong phòng' })).toBe('Tầng 2, Trong phòng, cạnh giường')
  })
})
