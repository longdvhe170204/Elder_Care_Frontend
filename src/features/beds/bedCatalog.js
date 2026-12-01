import * as api from '@/api'

// T018: chỉ dùng các hàm client sinh từ phần hợp đồng 003 đã duyệt.
export const catalogs = {
  areas: {
    label: 'khu vực',
    title: 'Khu vực',
    fields: ['code', 'name'],
    list: api.getAreas,
    detail: api.getAreasById,
    create: api.postAreas,
    update: api.putAreasById,
    deactivate: api.postAreasByIdDeactivate,
    reactivate: api.postAreasByIdReactivate,
    remove: api.deleteAreasById,
  },
  floors: {
    label: 'tầng',
    title: 'Tầng',
    fields: ['areaId', 'code', 'name', 'buildingName', 'careLevel'],
    list: api.getFloors,
    detail: api.getFloorsById,
    create: api.postFloors,
    update: api.putFloorsById,
    deactivate: api.postFloorsByIdDeactivate,
    reactivate: api.postFloorsByIdReactivate,
    remove: api.deleteFloorsById,
  },
  'room-types': {
    label: 'loại phòng',
    title: 'Loại phòng',
    fields: ['name', 'standardBeds', 'defaultCareLevels', 'servesLongTerm', 'servesShortTerm'],
    list: api.getRoomTypes,
    detail: api.getRoomTypesById,
    create: api.postRoomTypes,
    update: api.putRoomTypesById,
    deactivate: api.postRoomTypesByIdDeactivate,
    reactivate: api.postRoomTypesByIdReactivate,
    remove: api.deleteRoomTypesById,
  },
  rooms: {
    label: 'phòng',
    title: 'Phòng',
    fields: ['floorId', 'code', 'name', 'roomTypeId', 'allowedCareLevels', 'genderPolicy'],
    list: api.getRooms,
    detail: api.getRoomsById,
    create: api.postRooms,
    update: api.putRoomsById,
    deactivate: api.postRoomsByIdDeactivate,
    reactivate: api.postRoomsByIdReactivate,
    remove: api.deleteRoomsById,
  },
  'bed-transfer-reasons': {
    label: 'lý do',
    title: 'Lý do chuyển',
    fields: ['code', 'name', 'medicalSafety'],
    list: api.getBedTransferReasons,
    detail: api.getBedTransferReasonsById,
    create: api.postBedTransferReasons,
    update: api.putBedTransferReasonsById,
    deactivate: api.postBedTransferReasonsByIdDeactivate,
    reactivate: api.postBedTransferReasonsByIdReactivate,
    remove: api.deleteBedTransferReasonsById,
  },
  beds: {
    label: 'giường',
    title: 'Giường',
    fields: ['roomId', 'code'],
    detail: api.getBedsById,
    create: api.postBeds,
    update: api.putBedsById,
  },
}
export const careLevels = [
  { code: 'BASIC', label: 'Chăm sóc cơ bản' },
  { code: 'FREQUENT', label: 'Chăm sóc thường xuyên' },
  { code: 'SPECIAL', label: 'Chăm sóc đặc biệt' },
]
// Q-480: nhãn mức theo mã, dùng ở tầng, phòng và khung phân bổ giường
export const careLevelLabel = (code) => careLevels.find((level) => level.code === code)?.label
export const bedStates = {
  EMPTY: 'Trống',
  OCCUPIED: 'Đang sử dụng',
  HELD: 'Đang giữ chỗ',
  AWAITING_READY: 'Chờ sẵn sàng',
  UNDER_MAINTENANCE: 'Đang bảo trì',
  SUSPENDED: 'Tạm ngừng sử dụng',
  RETIRED: 'Không sử dụng',
}
export const actionNames = {
  create: 'Thêm',
  update: 'Sửa',
  deactivate: 'Ngừng hiệu lực',
  reactivate: 'Kích hoạt lại',
  remove: 'Xóa',
}
