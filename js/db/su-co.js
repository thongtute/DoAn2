/* =========================================================
   CSDL GIẢ – db/su-co.js
   UC-18, 19: khách / nhân viên báo sự cố, tiếp nhận, hoàn thành, hủy.
   Bảng: SuCo, AnhSuCo
   ========================================================= */
(function (_) {
  'use strict';
  const { LOAI_SU_CO, get, insert, tx, fail, now } = _;

  function baoSuCo(d, anh = []) {
    return tx(() => {
      if (!d.MaDayTro) fail('Chọn dãy trọ.');
      if (!LOAI_SU_CO.includes(d.LoaiSuCo)) fail('Chọn loại sự cố.');
      if (!(d.TieuDe || '').trim() || !(d.MoTa || '').trim()) fail('Nhập tiêu đề và mô tả.');
      if (d.MaPhong && get('PhongTro', d.MaPhong).MaDayTro !== +d.MaDayTro) fail('Phòng không thuộc dãy đã chọn.');
      const s = insert('SuCo', {
        MaDayTro: +d.MaDayTro, MaPhong: d.MaPhong ? +d.MaPhong : null, MaKhachThue: d.MaKhachThue ? +d.MaKhachThue : null, MaNhanVien: null,
        LoaiSuCo: d.LoaiSuCo, TieuDe: d.TieuDe.trim(), MoTa: d.MoTa.trim(), MucDo: d.MucDo === 'Khẩn cấp' ? 'Khẩn cấp' : 'Thường',
        ThoiGianBao: now(), NguoiXuLy: null, SdtNguoiXuLy: null, NgayHenXuLy: null, KetQuaXuLy: null, NgayHoanThanh: null,
        ChiPhiSuaChua: null, BenChiuChiPhi: null, TrangThai: 'Chờ tiếp nhận', LyDoHuy: null,
        MaNhanVienGhi: d.MaNhanVienGhi ? +d.MaNhanVienGhi : null, ThoiGianTiepNhan: null, DaThuPhi: false // [+]
      });
      anh.forEach(src => insert('AnhSuCo', { MaSuCo: s.MaSuCo, DuongDan: src, MoTa: null }));
      return s;
    });
  }
  function tiepNhanSuCo(id, d, maNV) {
    return tx(() => {
      const s = get('SuCo', id) || fail('Không tìm thấy sự cố.');
      if (s.TrangThai !== 'Chờ tiếp nhận') fail('Sự cố đã được tiếp nhận hoặc kết thúc.');
      if (!(d.NguoiXuLy || '').trim() || !d.NgayHenXuLy) fail('Nhập người xử lý và ngày hẹn.');
      Object.assign(s, { TrangThai: 'Đang xử lý', MaNhanVien: maNV || null, MucDo: d.MucDo || s.MucDo, NguoiXuLy: d.NguoiXuLy.trim(), SdtNguoiXuLy: d.SdtNguoiXuLy || null, NgayHenXuLy: d.NgayHenXuLy, ThoiGianTiepNhan: now() });
    });
  }
  function hoanThanhSuCo(id, d) {
    return tx(() => {
      const s = get('SuCo', id) || fail('Không tìm thấy sự cố.');
      if (s.TrangThai !== 'Đang xử lý') fail('Chỉ hoàn thành được sự cố đang xử lý.');
      if (!(d.KetQuaXuLy || '').trim() || !d.NgayHoanThanh) fail('Bắt buộc nhập kết quả xử lý và ngày hoàn thành.');
      if (d.NgayHoanThanh < s.ThoiGianBao.slice(0, 10)) fail('Ngày hoàn thành không được trước ngày báo.');
      const cp = +d.ChiPhiSuaChua || 0;
      if (cp < 0) fail('Chi phí không âm.');
      if (cp > 0 && d.BenChiuChiPhi === 'Khách thuê' && !s.MaPhong) fail('Sự cố khu vực chung không tính chi phí cho khách thuê.');
      Object.assign(s, { TrangThai: 'Đã xử lý', KetQuaXuLy: d.KetQuaXuLy.trim(), NgayHoanThanh: d.NgayHoanThanh, ChiPhiSuaChua: cp, BenChiuChiPhi: cp > 0 ? (d.BenChiuChiPhi || 'Chủ trọ') : null, DaThuPhi: false });
    });
  }
  function huySuCo(id, lyDo, laKhach) {
    return tx(() => {
      const s = get('SuCo', id) || fail('Không tìm thấy sự cố.');
      if (laKhach && s.TrangThai !== 'Chờ tiếp nhận') fail('Chỉ hủy được khi sự cố còn “Chờ tiếp nhận”.');
      if (!['Chờ tiếp nhận', 'Đang xử lý'].includes(s.TrangThai)) fail('Sự cố đã kết thúc – không hủy được.');
      if (!(lyDo || '').trim()) fail('Bắt buộc nhập lý do hủy.');
      Object.assign(s, { TrangThai: 'Đã hủy', LyDoHuy: lyDo.trim(), ThoiGianHuy: now() });
    });
  }

  Object.assign(_, { baoSuCo, tiepNhanSuCo, hoanThanhSuCo, huySuCo });
})(window.__ancuDB);
