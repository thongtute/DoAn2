/* =========================================================
   CSDL GIẢ – db/yeu-cau-thue.js
   Khách gửi / rút yêu cầu thuê; nhân viên duyệt hoặc từ chối.
   Bảng: YeuCauThue
   ========================================================= */

// Khách gửi yêu cầu thuê một phòng còn trống
DB.guiYeuCau = function (maTK, d) {
  return DB.tx(function () {
    const tk = DB.get('TaiKhoan', maTK) || DB.fail('Vui lòng đăng nhập.');
    if (tk.MaVaiTro !== DB.ROLE.KHACH) DB.fail('Chỉ tài khoản khách mới gửi yêu cầu thuê.');
    const p = DB.get('PhongTro', d.MaPhong) || DB.fail('Không tìm thấy phòng.');
    if (p.TrangThai !== 'Trống') DB.fail('Phòng này hiện không còn trống.');
    const soNguoi = +d.SoNguoiO;
    if (!(soNguoi >= 1 && soNguoi <= p.SoNguoiToiDa)) DB.fail('Số người ở phải từ 1 đến ' + p.SoNguoiToiDa + '.');
    if (!d.NgayDuKienVao) DB.fail('Chọn ngày dự kiến vào ở.');
    if (d.NgayDuKienVao < DB.today()) DB.fail('Ngày dự kiến vào ở không được ở quá khứ.');
    if (d.ThoiGianXemPhong && d.ThoiGianXemPhong < DB.now()) DB.fail('Thời gian xem phòng phải sau thời điểm hiện tại.');
    const dangCho = DB.find('YeuCauThue', function (y) {
      return y.MaTaiKhoan === tk.MaTaiKhoan && y.MaPhong === p.MaPhong && y.TrangThai === 'Chờ duyệt';
    });
    if (dangCho) DB.fail('Bạn đã có một yêu cầu đang chờ duyệt cho phòng này.');
    return DB.insert('YeuCauThue', {
      MaTaiKhoan: tk.MaTaiKhoan, MaPhong: p.MaPhong, NgayGui: DB.today(), NgayDuKienVao: d.NgayDuKienVao,
      SoNguoiO: soNguoi, ThoiGianXemPhong: d.ThoiGianXemPhong || null, GhiChu: d.GhiChu || null,
      TrangThai: 'Chờ duyệt', LyDoTuChoi: null
    });
  });
};

// Nhân viên duyệt yêu cầu (phòng phải còn trống)
DB.duyetYeuCau = function (id) {
  return DB.tx(function () {
    const y = DB.get('YeuCauThue', id) || DB.fail('Không tìm thấy yêu cầu.');
    if (y.TrangThai !== 'Chờ duyệt') DB.fail('Yêu cầu này đã được xử lý.');
    if (DB.get('PhongTro', y.MaPhong).TrangThai !== 'Trống') DB.fail('Phòng không còn trống – hãy từ chối yêu cầu.');
    y.TrangThai = 'Đã duyệt';
    return y;
  });
};

// Nhân viên từ chối yêu cầu (bắt buộc có lý do)
DB.tuChoiYeuCau = function (id, lyDo) {
  return DB.tx(function () {
    const y = DB.get('YeuCauThue', id) || DB.fail('Không tìm thấy yêu cầu.');
    if (!(lyDo || '').trim()) DB.fail('Bắt buộc nhập lý do từ chối.');
    if (y.TrangThai === 'Từ chối') DB.fail('Yêu cầu đã bị từ chối trước đó.');
    const daLapHD = DB.find('HopDong', function (h) { return h.MaYeuCau === y.MaYeuCau; });
    if (daLapHD) DB.fail('Yêu cầu đã được lập hợp đồng.');
    y.TrangThai = 'Từ chối';
    y.LyDoTuChoi = lyDo.trim();
  });
};

// Khách rút yêu cầu đang chờ duyệt của chính mình
DB.rutYeuCau = function (id, maTK) {
  return DB.tx(function () {
    const y = DB.get('YeuCauThue', id) || DB.fail('Không tìm thấy yêu cầu.');
    if (y.MaTaiKhoan !== +maTK) DB.fail('Bạn không có quyền với yêu cầu này.');
    if (y.TrangThai !== 'Chờ duyệt') DB.fail('Chỉ rút được yêu cầu đang chờ duyệt.');
    DB.remove('YeuCauThue', id);
  });
};
