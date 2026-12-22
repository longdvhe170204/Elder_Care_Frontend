// Khu vực, tầng, phòng còn dùng để đưa vào ô chọn mới; danh sách đầy đủ vẫn giữ để ghi tên cho dữ liệu cũ
export const stillActive = (list) => (list ?? []).filter((item) => item.status !== 'INACTIVE')
