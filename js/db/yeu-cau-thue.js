/* =========================================================
   CSDL GIẢ – db/yeu-cau-thue.js
   UC-05, 06: khách gửi / rút yêu cầu thuê, nhân viên duyệt / từ chối.
   Bảng: YeuCauThue
   ========================================================= */
(function (_) {
  'use strict';
  const { ROLE, T, get, insert, remove, tx, fail, today, now } = _;

  function guiYeuCau(maTK, d) {
    return tx(() => {
      const tk = get('TaiKhoan', maTK) || fail('Vui lòng đăng nhập.');
      if (tk.MaVaiTro !== ROLE.KHACH) fail('Chỉ tài khoản khách mới gửi yêu cầu thuê.');
      const p = get('PhongTro', d.MaPhong) || fail('Không tìm thấy phòng.');
      if (p.TrangThai !== 'Trống') fail('Phòng này hiện không còn trống.');
      const sl = +d.SoNguoiO;
      if (!(sl >= 1 && sl <= p.SoNguoiToiDa)) fail(`Số người ở phải từ 1 đến ${p.SoNguoiToiDa}.`);
      if (!d.NgayDuKienVao) fail('Chọn ngày dự kiến vào ở.');
      if (d.NgayDuKienVao < today()) fail('Ngày dự kiến vào ở không được ở quá khứ.');
      if (d.ThoiGianXemPhong && d.ThoiGianXemPhong < now()) fail('Thời gian xem phòng phải sau thời điểm hiện tại.');
      if (T('YeuCauThue').some(y => y.MaTaiKhoan === tk.MaTaiKhoan && y.MaPhong === p.MaPhong && y.TrangThai === 'Chờ duyệt')) fail('Bạn đã có một yêu cầu đang chờ duyệt cho phòng này.');
      return insert('YeuCauThue', { MaTaiKhoan: tk.MaTaiKhoan, MaPhong: p.MaPhong, NgayGui: today(), NgayDuKienVao: d.NgayDuKienVao, SoNguoiO: sl, ThoiGianXemPhong: d.ThoiGianXemPhong || null, GhiChu: d.GhiChu || null, TrangThai: 'Chờ duyệt', LyDoTuChoi: null });
    });
  }
  function duyetYeuCau(id) {
    return tx(() => {
      const y = get('YeuCauThue', id) || fail('Không tìm thấy yêu cầu.');
      if (y.TrangThai !== 'Chờ duyệt') fail('Yêu cầu này đã được xử lý.');
      if (get('PhongTro', y.MaPhong).TrangThai !== 'Trống') fail('Phòng không còn trống – hãy từ chối yêu cầu.');
      y.TrangThai = 'Đã duyệt';
      return y;
    });
  }
  function tuChoiYeuCau(id, lyDo) {
    return tx(() => {
      const y = get('YeuCauThue', id) || fail('Không tìm thấy yêu cầu.');
      if (!(lyDo || '').trim()) fail('Bắt buộc nhập lý do từ chối.');
      if (y.TrangThai === 'Từ chối') fail('Yêu cầu đã bị từ chối trước đó.');
      if (T('HopDong').some(h => h.MaYeuCau === y.MaYeuCau)) fail('Yêu cầu đã được lập hợp đồng.');
      Object.assign(y, { TrangThai: 'Từ chối', LyDoTuChoi: lyDo.trim() });
    });
  }
  function rutYeuCau(id, maTK) {
    return tx(() => {
      const y = get('YeuCauThue', id) || fail('Không tìm thấy yêu cầu.');
      if (y.MaTaiKhoan !== +maTK) fail('Bạn không có quyền với yêu cầu này.');
      if (y.TrangThai !== 'Chờ duyệt') fail('Chỉ rút được yêu cầu đang chờ duyệt.');
      remove('YeuCauThue', id);
    });
  }

  Object.assign(_, { guiYeuCau, duyetYeuCau, tuChoiYeuCau, rutYeuCau });
})(window.__ancuDB);
