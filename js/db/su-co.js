/* =========================================================
   CSDL GIẢ – db/su-co.js
   Khách hoặc nhân viên báo sự cố; nhân viên tiếp nhận, hoàn thành hoặc hủy.
   Bảng: SuCo, AnhSuCo
   ========================================================= */

// Khách / nhân viên báo sự cố. anh: danh sách ảnh (chuỗi).
DB.baoSuCo = function (d, anh) {
  if (!anh) anh = [];
  return DB.tx(function () {
    if (!d.MaDayTro) DB.fail('Chọn dãy trọ.');
    if (!DB.LOAI_SU_CO.includes(d.LoaiSuCo)) DB.fail('Chọn loại sự cố.');
    if (!(d.TieuDe || '').trim() || !(d.MoTa || '').trim()) DB.fail('Nhập tiêu đề và mô tả.');
    if (d.MaPhong) {
      const p = DB.get('PhongTro', d.MaPhong);
      if (p.MaDayTro !== +d.MaDayTro) DB.fail('Phòng không thuộc dãy đã chọn.');
    }
    const s = DB.insert('SuCo', {
      MaDayTro: +d.MaDayTro,
      MaPhong: d.MaPhong ? +d.MaPhong : null,
      MaKhachThue: d.MaKhachThue ? +d.MaKhachThue : null,
      MaNhanVien: null,
      LoaiSuCo: d.LoaiSuCo,
      TieuDe: d.TieuDe.trim(),
      MoTa: d.MoTa.trim(),
      MucDo: d.MucDo === 'Khẩn cấp' ? 'Khẩn cấp' : 'Thường',
      ThoiGianBao: DB.now(),
      NguoiXuLy: null, SdtNguoiXuLy: null, NgayHenXuLy: null, KetQuaXuLy: null, NgayHoanThanh: null,
      ChiPhiSuaChua: null, BenChiuChiPhi: null, TrangThai: 'Chờ tiếp nhận', LyDoHuy: null,
      MaNhanVienGhi: d.MaNhanVienGhi ? +d.MaNhanVienGhi : null,
      ThoiGianTiepNhan: null,
      DaThuPhi: false
    });
    anh.forEach(function (src) {
      DB.insert('AnhSuCo', { MaSuCo: s.MaSuCo, DuongDan: src, MoTa: null });
    });
    return s;
  });
};

// Nhân viên tiếp nhận: ghi người xử lý và ngày hẹn
DB.tiepNhanSuCo = function (id, d, maNV) {
  return DB.tx(function () {
    const s = DB.get('SuCo', id) || DB.fail('Không tìm thấy sự cố.');
    if (s.TrangThai !== 'Chờ tiếp nhận') DB.fail('Sự cố đã được tiếp nhận hoặc kết thúc.');
    if (!(d.NguoiXuLy || '').trim() || !d.NgayHenXuLy) DB.fail('Nhập người xử lý và ngày hẹn.');
    s.TrangThai = 'Đang xử lý';
    s.MaNhanVien = maNV || null;
    s.MucDo = d.MucDo || s.MucDo;
    s.NguoiXuLy = d.NguoiXuLy.trim();
    s.SdtNguoiXuLy = d.SdtNguoiXuLy || null;
    s.NgayHenXuLy = d.NgayHenXuLy;
    s.ThoiGianTiepNhan = DB.now();
  });
};

// Hoàn thành sự cố: kết quả, ngày, chi phí và bên chịu chi phí
DB.hoanThanhSuCo = function (id, d) {
  return DB.tx(function () {
    const s = DB.get('SuCo', id) || DB.fail('Không tìm thấy sự cố.');
    if (s.TrangThai !== 'Đang xử lý') DB.fail('Chỉ hoàn thành được sự cố đang xử lý.');
    if (!(d.KetQuaXuLy || '').trim() || !d.NgayHoanThanh) DB.fail('Bắt buộc nhập kết quả xử lý và ngày hoàn thành.');
    if (d.NgayHoanThanh < s.ThoiGianBao.slice(0, 10)) DB.fail('Ngày hoàn thành không được trước ngày báo.');
    const chiPhi = +d.ChiPhiSuaChua || 0;
    if (chiPhi < 0) DB.fail('Chi phí không âm.');
    if (chiPhi > 0 && d.BenChiuChiPhi === 'Khách thuê' && !s.MaPhong) {
      DB.fail('Sự cố khu vực chung không tính chi phí cho khách thuê.');
    }
    s.TrangThai = 'Đã xử lý';
    s.KetQuaXuLy = d.KetQuaXuLy.trim();
    s.NgayHoanThanh = d.NgayHoanThanh;
    s.ChiPhiSuaChua = chiPhi;
    if (chiPhi > 0) s.BenChiuChiPhi = d.BenChiuChiPhi || 'Chủ trọ';
    else s.BenChiuChiPhi = null;
    s.DaThuPhi = false;
  });
};

// Hủy sự cố. Khách chỉ hủy được khi sự cố còn "Chờ tiếp nhận".
DB.huySuCo = function (id, lyDo, laKhach) {
  return DB.tx(function () {
    const s = DB.get('SuCo', id) || DB.fail('Không tìm thấy sự cố.');
    if (laKhach && s.TrangThai !== 'Chờ tiếp nhận') DB.fail('Chỉ hủy được khi sự cố còn “Chờ tiếp nhận”.');
    if (s.TrangThai !== 'Chờ tiếp nhận' && s.TrangThai !== 'Đang xử lý') DB.fail('Sự cố đã kết thúc – không hủy được.');
    if (!(lyDo || '').trim()) DB.fail('Bắt buộc nhập lý do hủy.');
    s.TrangThai = 'Đã hủy';
    s.LyDoHuy = lyDo.trim();
    s.ThoiGianHuy = DB.now();
  });
};
