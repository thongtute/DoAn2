/* =========================================================
   CSDL GIẢ – db/index.js (nạp cuối cùng trong nhóm db/)
   - Khởi động: mở kho localStorage; lần đầu thì sinh dữ liệu mẫu, các lần sau
     thì cập nhật lại trạng thái phụ thuộc ngày (hợp đồng sắp hết hạn, hóa đơn quá hạn).
   - Tạo window.DB: danh sách hàm công khai mà mã của trang được dùng.
   ========================================================= */
(function (_) {
  'use strict';
  const { T, persist, fire, open, seed, hdTrangThai, hdnTrangThai } = _;

  /* ======================= KHỞI ĐỘNG ======================= */
  function syncTrangThai() {
    let doi = false;
    T('HopDong').forEach(h => { const s = hdTrangThai(h); if (h.TrangThai !== s) { h.TrangThai = s; doi = true; } });
    T('HoaDon').forEach(h => { const s = hdnTrangThai(h); if (h.TrangThai !== s) { h.TrangThai = s; doi = true; } });
    if (doi) persist();
  }
  function reset() { seed(); persist(); fire(); }

  if (open()) syncTrangThai(); else { seed(); persist(); }

  /* ======================= API CÔNG KHAI ======================= */
  window.DB = {
    // lõi
    PK: _.PK, ROLE: _.ROLE, TIEN_NGHI: _.TIEN_NGHI, LOAI_SU_CO: _.LOAI_SU_CO, LOAI_PHU_LUC: _.LOAI_PHU_LUC, TRUONG_MAU: _.TRUONG_MAU,
    all: t => T(t), get: _.get, find: (t, f) => T(t).find(f) || null, where: (t, f) => T(t).filter(f),
    reset, memoryOnly: _.memoryOnly, taoLuc: _.taoLuc,
    // ngày, định dạng, mã
    ...pick('today now addDays addMonths diffDays kyDau kyCuoi kyCua kyTruoc kySau kySo kyHienTai lastDay'),
    ...pick('fmtDate fmtDT fmtMoney fmtKy so ma pad'),
    // truy vấn
    ...pick('tenDay diaChi tienNghi tenPhong byTen dvDien dvNuoc hdDangThue hdConLai hdTrangThai hdCuaPhong hdDaiDien'),
    ...pick('nguoiO ktDangO dvHopDong kmHopLe mauMacDinh ttntHienTai giaTriMau dienMau chiSo chiSoTruoc hdTrongKy'),
    ...pick('thanhToanCua hdnDaTra hdnChoXN hdnConLai hdnTrangThai hoaDonCuaHD hanMacDinh suCoChuaThu timTaiKhoan timKhach'),
    // phiên
    ...pick('session login logout'),
    // nghiệp vụ
    ...pick('dangKy doiMatKhau guiMaXacNhan datLaiMatKhau capNhatCaNhan'),
    ...pick('guiYeuCau duyetYeuCau tuChoiYeuCau rutYeuCau'),
    ...pick('luuDayTro xoaDayTro xoaDayTroDuKien luuLoaiPhong xoaLoaiPhong luuPhong doiTrangThaiPhong xoaPhong'),
    ...pick('luuKhachThue lapHopDong xoaHopDong phuLucDuKien lapPhuLuc thanhLyDuKien thanhLy'),
    ...pick('luuMauHD luuDichVu doiTrangThaiDV luuKhuyenMai doiTrangThaiKM xoaKhuyenMai'),
    ...pick('ghiChiSo duThaoHoaDon lapHoaDon xoaHoaDon thuTienMat guiThanhToanQR xacNhanThanhToan tuChoiThanhToan luuThongTinNhanTien'),
    ...pick('baoSuCo tiepNhanSuCo hoanThanhSuCo huySuCo'),
    ...pick('luuNhanVien doiTrangThaiNV luuTaiKhoan khoaTaiKhoan')
  };

  // Lấy các hàm theo tên từ kho nội bộ; thiếu tên nào thì báo ngay (gõ sai / quên nạp file)
  function pick(names) {
    const o = {};
    names.split(' ').forEach(k => {
      if (!(k in _)) throw new Error('db/index.js: không tìm thấy "' + k + '" – kiểm tra thứ tự nạp các file db/*.js');
      o[k] = _[k];
    });
    return o;
  }

  // Trang chỉ dùng window.DB; xóa kho nội bộ để không gọi nhầm hàm nội bộ (T, insert, tx…)
  delete window.__ancuDB;
})(window.__ancuDB);
