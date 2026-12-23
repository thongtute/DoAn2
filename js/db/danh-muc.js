/* =========================================================
   CSDL GIẢ – db/danh-muc.js
   Mẫu hợp đồng, dịch vụ và đơn giá, khuyến mãi.
   Bảng: MauHopDong, DichVu, KhuyenMai
   ========================================================= */

/* ---------------- Mẫu hợp đồng ---------------- */

// Thêm hoặc sửa mẫu. Chỉ có một mẫu mặc định tại một thời điểm.
DB.luuMauHD = function (d, id) {
  return DB.tx(function () {
    if (!(d.TenMau || '').trim()) DB.fail('Nhập tên mẫu.');
    if (!(d.NoiDungDieuKhoan || '').trim()) DB.fail('Nhập nội dung điều khoản.');
    const laMacDinh = !!d.LaMacDinh;
    if (laMacDinh && d.TrangThai === 'Ngừng sử dụng') DB.fail('Mẫu mặc định phải ở trạng thái Đang sử dụng.');
    if (laMacDinh) {
      DB.T('MauHopDong').forEach(function (m) { m.LaMacDinh = false; });
    }
    const row = {
      TenMau: d.TenMau.trim(), NoiDungDieuKhoan: d.NoiDungDieuKhoan, LaMacDinh: laMacDinh,
      TrangThai: d.TrangThai || 'Đang sử dụng', NgayCapNhat: DB.today()
    };
    if (id) return Object.assign(DB.get('MauHopDong', id), row);
    return DB.insert('MauHopDong', row);
  });
};

/* ---------------- Dịch vụ ---------------- */

// Thêm hoặc sửa dịch vụ. Điện và nước là dịch vụ theo chỉ số, không thêm mới được.
DB.luuDichVu = function (d, id) {
  return DB.tx(function () {
    const ten = (d.TenDV || '').trim();
    if (!ten) DB.fail('Nhập tên dịch vụ.');
    const trung = DB.find('DichVu', function (x) { return x.MaDV !== +id && x.TenDV.toLowerCase() === ten.toLowerCase(); });
    if (trung) DB.fail('Tên dịch vụ đã tồn tại.');
    if (d.DonGia === '' || !(+d.DonGia >= 0)) DB.fail('Đơn giá không hợp lệ.');
    const row = {
      TenDV: ten, LoaiDichVu: d.LoaiDichVu, DonGia: +d.DonGia, DonViTinh: d.DonViTinh,
      TrangThai: d.TrangThai || 'Đang áp dụng'
    };
    if (id) {
      const cu = DB.get('DichVu', id);
      if (cu.LoaiDichVu === 'Theo chỉ số' && (row.LoaiDichVu !== cu.LoaiDichVu || row.DonViTinh !== cu.DonViTinh)) {
        DB.fail('Không đổi loại / đơn vị của dịch vụ điện, nước.');
      }
      if (cu.LoaiDichVu === 'Theo chỉ số' && row.TrangThai !== 'Đang áp dụng') DB.fail('Điện, nước luôn áp dụng.');
      return Object.assign(cu, row);
    }
    if (row.LoaiDichVu === 'Theo chỉ số') DB.fail('Hệ thống chỉ có 2 dịch vụ theo chỉ số là điện và nước.');
    return DB.insert('DichVu', row);
  });
};

// Bật / tắt dịch vụ cố định (điện, nước luôn bật)
DB.doiTrangThaiDV = function (id) {
  return DB.tx(function () {
    const dv = DB.get('DichVu', id) || DB.fail('Không tìm thấy dịch vụ.');
    if (dv.LoaiDichVu === 'Theo chỉ số') DB.fail('Điện, nước luôn áp dụng.');
    dv.TrangThai = dv.TrangThai === 'Đang áp dụng' ? 'Ngừng áp dụng' : 'Đang áp dụng';
    return dv;
  });
};

/* ---------------- Khuyến mãi ---------------- */

DB.luuKhuyenMai = function (d, id) {
  return DB.tx(function () {
    if (!(d.TenKM || '').trim()) DB.fail('Nhập tên khuyến mãi.');
    const row = {
      TenKM: d.TenKM.trim(), ThoiHanToiThieu: +d.ThoiHanToiThieu, PhanTramGiam: +d.PhanTramGiam,
      NgayBatDau: d.NgayBatDau, NgayKetThuc: d.NgayKetThuc || null, TrangThai: d.TrangThai || 'Đang áp dụng'
    };
    if (!(row.ThoiHanToiThieu > 0)) DB.fail('Thời hạn tối thiểu phải lớn hơn 0.');
    if (!(row.PhanTramGiam > 0 && row.PhanTramGiam <= 100)) DB.fail('Phần trăm giảm trong khoảng (0; 100].');
    if (!row.NgayBatDau) DB.fail('Nhập ngày bắt đầu.');
    if (row.NgayKetThuc && row.NgayKetThuc < row.NgayBatDau) DB.fail('Ngày kết thúc phải sau ngày bắt đầu.');
    if (id) return Object.assign(DB.get('KhuyenMai', id), row);
    return DB.insert('KhuyenMai', row);
  });
};

DB.doiTrangThaiKM = function (id) {
  return DB.tx(function () {
    const k = DB.get('KhuyenMai', id);
    k.TrangThai = k.TrangThai === 'Đang áp dụng' ? 'Ngừng áp dụng' : 'Đang áp dụng';
    return k;
  });
};

// Khuyến mãi đã dùng trong hợp đồng thì không xóa được, chỉ ngừng áp dụng
DB.xoaKhuyenMai = function (id) {
  return DB.tx(function () {
    const dung = DB.find('HopDong', function (h) { return h.MaKM === +id; });
    if (dung) DB.fail('Khuyến mãi đã được dùng trong hợp đồng – chỉ có thể ngừng áp dụng.');
    DB.remove('KhuyenMai', id);
  });
};
