/* =========================================================
   CSDL GIẢ – db/danh-muc.js
   UC-12, 13, 24: mẫu hợp đồng, dịch vụ & đơn giá, khuyến mãi.
   Bảng: MauHopDong, DichVu, KhuyenMai
   ========================================================= */
(function (_) {
  'use strict';
  const { T, get, insert, remove, tx, fail, today } = _;

  /* ---------------- UC-12: Mẫu hợp đồng ---------------- */
  function luuMauHD(d, id) {
    return tx(() => {
      if (!(d.TenMau || '').trim()) fail('Nhập tên mẫu.');
      if (!(d.NoiDungDieuKhoan || '').trim()) fail('Nhập nội dung điều khoản.');
      const laMD = !!d.LaMacDinh;
      if (laMD && d.TrangThai === 'Ngừng sử dụng') fail('Mẫu mặc định phải ở trạng thái Đang sử dụng.');
      if (laMD) T('MauHopDong').forEach(m => { m.LaMacDinh = false; }); // tối đa 1 mẫu mặc định
      const row = { TenMau: d.TenMau.trim(), NoiDungDieuKhoan: d.NoiDungDieuKhoan, LaMacDinh: laMD, TrangThai: d.TrangThai || 'Đang sử dụng', NgayCapNhat: today() };
      return id ? Object.assign(get('MauHopDong', id), row) : insert('MauHopDong', row);
    });
  }

  /* ---------------- UC-13: Dịch vụ ---------------- */
  function luuDichVu(d, id) {
    return tx(() => {
      const ten = (d.TenDV || '').trim();
      if (!ten) fail('Nhập tên dịch vụ.');
      if (T('DichVu').some(x => x.MaDV !== +id && x.TenDV.toLowerCase() === ten.toLowerCase())) fail('Tên dịch vụ đã tồn tại.');
      if (d.DonGia === '' || !(+d.DonGia >= 0)) fail('Đơn giá không hợp lệ.');
      const row = { TenDV: ten, LoaiDichVu: d.LoaiDichVu, DonGia: +d.DonGia, DonViTinh: d.DonViTinh, TrangThai: d.TrangThai || 'Đang áp dụng' };
      if (id) {
        const cu = get('DichVu', id);
        if (cu.LoaiDichVu === 'Theo chỉ số' && (row.LoaiDichVu !== cu.LoaiDichVu || row.DonViTinh !== cu.DonViTinh)) fail('Không đổi loại / đơn vị của dịch vụ điện, nước.');
        if (cu.LoaiDichVu === 'Theo chỉ số' && row.TrangThai !== 'Đang áp dụng') fail('Điện, nước luôn áp dụng.');
        return Object.assign(cu, row);
      }
      if (row.LoaiDichVu === 'Theo chỉ số') fail('Hệ thống chỉ có 2 dịch vụ theo chỉ số là điện và nước.');
      return insert('DichVu', row);
    });
  }
  function doiTrangThaiDV(id) {
    return tx(() => {
      const dv = get('DichVu', id) || fail('Không tìm thấy dịch vụ.');
      if (dv.LoaiDichVu === 'Theo chỉ số') fail('Điện, nước luôn áp dụng.');
      dv.TrangThai = dv.TrangThai === 'Đang áp dụng' ? 'Ngừng áp dụng' : 'Đang áp dụng';
      return dv;
    });
  }

  /* ---------------- UC-24: Khuyến mãi ---------------- */
  function luuKhuyenMai(d, id) {
    return tx(() => {
      if (!(d.TenKM || '').trim()) fail('Nhập tên khuyến mãi.');
      const row = { TenKM: d.TenKM.trim(), ThoiHanToiThieu: +d.ThoiHanToiThieu, PhanTramGiam: +d.PhanTramGiam, NgayBatDau: d.NgayBatDau, NgayKetThuc: d.NgayKetThuc || null, TrangThai: d.TrangThai || 'Đang áp dụng' };
      if (!(row.ThoiHanToiThieu > 0)) fail('Thời hạn tối thiểu phải lớn hơn 0.');
      if (!(row.PhanTramGiam > 0 && row.PhanTramGiam <= 100)) fail('Phần trăm giảm trong khoảng (0; 100].');
      if (!row.NgayBatDau) fail('Nhập ngày bắt đầu.');
      if (row.NgayKetThuc && row.NgayKetThuc < row.NgayBatDau) fail('Ngày kết thúc phải sau ngày bắt đầu.');
      return id ? Object.assign(get('KhuyenMai', id), row) : insert('KhuyenMai', row);
    });
  }
  function doiTrangThaiKM(id) {
    return tx(() => { const k = get('KhuyenMai', id); k.TrangThai = k.TrangThai === 'Đang áp dụng' ? 'Ngừng áp dụng' : 'Đang áp dụng'; return k; });
  }
  function xoaKhuyenMai(id) {
    return tx(() => {
      if (T('HopDong').some(h => h.MaKM === +id)) fail('Khuyến mãi đã được dùng trong hợp đồng – chỉ có thể ngừng áp dụng.');
      remove('KhuyenMai', id);
    });
  }

  Object.assign(_, { luuMauHD, luuDichVu, doiTrangThaiDV, luuKhuyenMai, doiTrangThaiKM, xoaKhuyenMai });
})(window.__ancuDB);
