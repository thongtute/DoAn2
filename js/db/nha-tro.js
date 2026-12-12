/* =========================================================
   CSDL GIẢ – db/nha-tro.js
   UC-07, 08, 09: dãy trọ, loại phòng, phòng trọ (kèm ảnh phòng).
   Bảng: DayTro, LoaiPhong, PhongTro, AnhPhong
   ========================================================= */
(function (_) {
  'use strict';
  const { T, get, insert, remove, removeWhere, tx, fail, hdCuaPhong, nguoiO } = _;

  /* ---------------- Dãy trọ ---------------- */
  function luuDayTro(d, id) {
    return tx(() => {
      ['TenDayTro', 'SoNha', 'Duong', 'PhuongXa', 'TinhThanhPho'].forEach(k => { if (!(d[k] || '').trim()) fail('Nhập đủ các ô bắt buộc.'); });
      if (T('DayTro').some(x => x.MaDayTro !== +id && x.TenDayTro.toLowerCase() === d.TenDayTro.trim().toLowerCase())) fail('Tên dãy trọ đã tồn tại.');
      const row = { TenDayTro: d.TenDayTro.trim(), SoNha: d.SoNha.trim(), Duong: d.Duong.trim(), PhuongXa: d.PhuongXa.trim(), QuanHuyen: (d.QuanHuyen || '').trim() || null, TinhThanhPho: d.TinhThanhPho.trim(), MoTa: d.MoTa || null };
      if (d.AnhDaiDien !== undefined) row.AnhDaiDien = d.AnhDaiDien;
      if (id) return Object.assign(get('DayTro', id), row);
      return insert('DayTro', Object.assign({ AnhDaiDien: null }, row));
    });
  }
  // Xóa dãy: chỉ chặn khi có phòng đã từng có hợp đồng (phải giữ lịch sử hóa đơn).
  // Phòng chưa từng cho thuê được xóa kèm cùng ảnh, yêu cầu thuê, sự cố của chúng.
  function xoaDayTroDuKien(id) {
    const ps = T('PhongTro').filter(p => p.MaDayTro === +id);
    const ids = new Set(ps.map(p => p.MaPhong));
    return {
      phong: ps.length,
      coHopDong: ps.filter(p => T('HopDong').some(h => h.MaPhong === p.MaPhong)).map(p => p.TenPhong).sort(),
      yeuCau: T('YeuCauThue').filter(y => ids.has(y.MaPhong)).length,
      suCo: T('SuCo').filter(s => s.MaDayTro === +id).length
    };
  }
  function xoaDayTro(id) {
    return tx(() => {
      const d = get('DayTro', id) || fail('Không tìm thấy dãy trọ.');
      const k = xoaDayTroDuKien(id);
      if (k.coHopDong.length) fail(`Không xóa được: ${k.coHopDong.length} phòng đã có hợp đồng (${k.coHopDong.slice(0, 5).join(', ')}${k.coHopDong.length > 5 ? '…' : ''}) – phải giữ lịch sử hợp đồng, hóa đơn.`);
      T('PhongTro').filter(p => p.MaDayTro === d.MaDayTro).forEach(p => xoaPhongKem(p.MaPhong));
      const sc = new Set(T('SuCo').filter(s => s.MaDayTro === d.MaDayTro).map(s => s.MaSuCo));
      removeWhere('AnhSuCo', a => sc.has(a.MaSuCo));
      removeWhere('SuCo', s => sc.has(s.MaSuCo));
      remove('DayTro', id);
      return k;
    });
  }

  /* ---------------- Loại phòng ---------------- */
  function luuLoaiPhong(d, id) {
    return tx(() => {
      const ten = (d.TenLoaiPhong || '').trim();
      if (!ten) fail('Nhập tên loại phòng.');
      if (T('LoaiPhong').some(x => x.MaLoaiPhong !== +id && x.TenLoaiPhong.toLowerCase() === ten.toLowerCase())) fail('Tên loại phòng đã tồn tại.');
      const row = { TenLoaiPhong: ten, MoTa: d.MoTa || null, GiaThamKhao: d.GiaThamKhao === '' ? null : +d.GiaThamKhao, SoNguoiToiDaMacDinh: d.SoNguoiToiDaMacDinh === '' ? null : +d.SoNguoiToiDaMacDinh };
      if (row.GiaThamKhao != null && row.GiaThamKhao < 0) fail('Giá tham khảo không âm.');
      if (row.SoNguoiToiDaMacDinh != null && row.SoNguoiToiDaMacDinh < 1) fail('Số người mặc định phải lớn hơn 0.');
      return id ? Object.assign(get('LoaiPhong', id), row) : insert('LoaiPhong', row);
    });
  }
  function xoaLoaiPhong(id) {
    return tx(() => {
      const n = T('PhongTro').filter(p => p.MaLoaiPhong === +id).length;
      if (n) fail(`Không xóa được: còn ${n} phòng thuộc loại này.`);
      remove('LoaiPhong', id);
    });
  }

  /* ---------------- Phòng trọ ---------------- */
  function luuPhong(d, id, anhMoi = [], anhXoa = []) {
    return tx(() => {
      const ten = (d.TenPhong || '').trim().toUpperCase();
      if (!d.MaDayTro || !d.MaLoaiPhong || !ten) fail('Nhập đủ dãy, loại phòng và tên phòng.');
      if (T('PhongTro').some(p => p.MaPhong !== +id && p.MaDayTro === +d.MaDayTro && p.TenPhong.toUpperCase() === ten)) fail(`Phòng ${ten} đã có trong dãy này.`);
      const row = {
        MaDayTro: +d.MaDayTro, MaLoaiPhong: +d.MaLoaiPhong, TenPhong: ten, Tang: d.Tang === '' ? null : +d.Tang,
        DienTich: +d.DienTich, GiaThue: +d.GiaThue, SoNguoiToiDa: +d.SoNguoiToiDa,
        TienNghi: (d.TienNghi || []).join(', ') || null, MoTa: d.MoTa || null
      };
      if (!(row.DienTich > 0)) fail('Diện tích phải lớn hơn 0.');
      if (!(row.GiaThue >= 0)) fail('Giá thuê không hợp lệ.');
      if (!(row.SoNguoiToiDa > 0)) fail('Số người tối đa phải lớn hơn 0.');
      if (row.Tang != null && row.Tang < 0) fail('Tầng không âm.');
      let p;
      if (id) {
        p = get('PhongTro', id);
        const hd = hdCuaPhong(id);
        if (hd && nguoiO(hd).length > row.SoNguoiToiDa) fail(`Phòng đang có ${nguoiO(hd).length} người ở – không giảm số người tối đa xuống ${row.SoNguoiToiDa}.`);
        Object.assign(p, row);
      } else p = insert('PhongTro', Object.assign(row, { TrangThai: 'Trống' }));
      anhXoa.forEach(a => remove('AnhPhong', a));
      anhMoi.forEach(src => insert('AnhPhong', { MaPhong: p.MaPhong, DuongDan: src, MoTa: null }));
      return p;
    });
  }
  function doiTrangThaiPhong(id, tt) {
    return tx(() => {
      const p = get('PhongTro', id) || fail('Không tìm thấy phòng.');
      if (tt === 'Đã thuê') fail('“Đã thuê” do hệ thống đặt khi lập hợp đồng.');
      if (p.TrangThai === 'Đã thuê') fail('Phòng đang cho thuê – không đổi trạng thái tay.');
      p.TrangThai = tt;
    });
  }
  // Phòng chưa từng có hợp đồng: xóa kèm ảnh, yêu cầu thuê, sự cố (+ ảnh sự cố) của phòng
  function xoaPhongKem(maPhong) {
    const sc = new Set(T('SuCo').filter(s => s.MaPhong === maPhong).map(s => s.MaSuCo));
    removeWhere('AnhSuCo', a => sc.has(a.MaSuCo));
    removeWhere('SuCo', s => sc.has(s.MaSuCo));
    removeWhere('YeuCauThue', y => y.MaPhong === maPhong);
    removeWhere('AnhPhong', a => a.MaPhong === maPhong);
    remove('PhongTro', maPhong);
  }
  function xoaPhong(id) {
    return tx(() => {
      const p = get('PhongTro', id) || fail('Không tìm thấy phòng.');
      if (p.TrangThai === 'Đã thuê') fail('Không xóa phòng đang cho thuê.');
      if (T('HopDong').some(h => h.MaPhong === p.MaPhong)) fail('Phòng đã có lịch sử hợp đồng – không xóa được (phải giữ lịch sử hóa đơn). Có thể chuyển sang “Đang sửa chữa” để ẩn khỏi web.');
      xoaPhongKem(p.MaPhong);
    });
  }

  Object.assign(_, {
    luuDayTro, xoaDayTro, xoaDayTroDuKien, luuLoaiPhong, xoaLoaiPhong,
    luuPhong, doiTrangThaiPhong, xoaPhong
  });
})(window.__ancuDB);
