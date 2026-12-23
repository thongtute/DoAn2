/* =========================================================
   CSDL GIẢ – db/nha-tro.js
   Dãy trọ, loại phòng, phòng trọ (kèm ảnh phòng).
   Bảng: DayTro, LoaiPhong, PhongTro, AnhPhong
   ========================================================= */

/* ---------------- Dãy trọ ---------------- */

// Thêm hoặc sửa dãy trọ (id có giá trị = sửa)
DB.luuDayTro = function (d, id) {
  return DB.tx(function () {
    const batBuoc = ['TenDayTro', 'SoNha', 'Duong', 'PhuongXa', 'TinhThanhPho'];
    for (let i = 0; i < batBuoc.length; i++) {
      if (!(d[batBuoc[i]] || '').trim()) DB.fail('Nhập đủ các ô bắt buộc.');
    }
    const ten = d.TenDayTro.trim().toLowerCase();
    const trung = DB.find('DayTro', function (x) { return x.MaDayTro !== +id && x.TenDayTro.toLowerCase() === ten; });
    if (trung) DB.fail('Tên dãy trọ đã tồn tại.');
    const row = {
      TenDayTro: d.TenDayTro.trim(), SoNha: d.SoNha.trim(), Duong: d.Duong.trim(), PhuongXa: d.PhuongXa.trim(),
      QuanHuyen: (d.QuanHuyen || '').trim() || null, TinhThanhPho: d.TinhThanhPho.trim(), MoTa: d.MoTa || null
    };
    if (d.AnhDaiDien !== undefined) row.AnhDaiDien = d.AnhDaiDien;
    if (id) return Object.assign(DB.get('DayTro', id), row);
    return DB.insert('DayTro', Object.assign({ AnhDaiDien: null }, row));
  });
};

// Xem trước khi xóa dãy: có bao nhiêu phòng, phòng nào đã có hợp đồng (không xóa gì)
DB.xoaDayTroDuKien = function (id) {
  const phong = DB.where('PhongTro', function (p) { return p.MaDayTro === +id; });
  const maPhong = phong.map(function (p) { return p.MaPhong; });
  const coHopDong = phong.filter(function (p) {
    return DB.find('HopDong', function (h) { return h.MaPhong === p.MaPhong; });
  }).map(function (p) { return p.TenPhong; });
  coHopDong.sort();
  return {
    phong: phong.length,
    coHopDong: coHopDong,
    yeuCau: DB.where('YeuCauThue', function (y) { return maPhong.includes(y.MaPhong); }).length,
    suCo: DB.where('SuCo', function (s) { return s.MaDayTro === +id; }).length
  };
};

// Xóa dãy. Chỉ chặn khi có phòng đã từng có hợp đồng (phải giữ lịch sử hóa đơn).
DB.xoaDayTro = function (id) {
  return DB.tx(function () {
    const d = DB.get('DayTro', id) || DB.fail('Không tìm thấy dãy trọ.');
    const k = DB.xoaDayTroDuKien(id);
    if (k.coHopDong.length) {
      const ds = k.coHopDong.slice(0, 5).join(', ');
      const them = k.coHopDong.length > 5 ? '…' : '';
      DB.fail('Không xóa được: ' + k.coHopDong.length + ' phòng đã có hợp đồng (' + ds + them + ') – phải giữ lịch sử hợp đồng, hóa đơn.');
    }
    const cacPhong = DB.where('PhongTro', function (p) { return p.MaDayTro === d.MaDayTro; });
    cacPhong.forEach(function (p) { DB.xoaPhongKem(p.MaPhong); });
    const suCo = DB.where('SuCo', function (s) { return s.MaDayTro === d.MaDayTro; }).map(function (s) { return s.MaSuCo; });
    DB.removeWhere('AnhSuCo', function (a) { return suCo.includes(a.MaSuCo); });
    DB.removeWhere('SuCo', function (s) { return suCo.includes(s.MaSuCo); });
    DB.remove('DayTro', id);
    return k;
  });
};

/* ---------------- Loại phòng ---------------- */

// Thêm hoặc sửa loại phòng
DB.luuLoaiPhong = function (d, id) {
  return DB.tx(function () {
    const ten = (d.TenLoaiPhong || '').trim();
    if (!ten) DB.fail('Nhập tên loại phòng.');
    const trung = DB.find('LoaiPhong', function (x) {
      return x.MaLoaiPhong !== +id && x.TenLoaiPhong.toLowerCase() === ten.toLowerCase();
    });
    if (trung) DB.fail('Tên loại phòng đã tồn tại.');
    const row = {
      TenLoaiPhong: ten, MoTa: d.MoTa || null,
      GiaThamKhao: d.GiaThamKhao === '' ? null : +d.GiaThamKhao,
      SoNguoiToiDaMacDinh: d.SoNguoiToiDaMacDinh === '' ? null : +d.SoNguoiToiDaMacDinh
    };
    if (row.GiaThamKhao !== null && row.GiaThamKhao < 0) DB.fail('Giá tham khảo không âm.');
    if (row.SoNguoiToiDaMacDinh !== null && row.SoNguoiToiDaMacDinh < 1) DB.fail('Số người mặc định phải lớn hơn 0.');
    if (id) return Object.assign(DB.get('LoaiPhong', id), row);
    return DB.insert('LoaiPhong', row);
  });
};

// Chỉ xóa loại phòng khi không còn phòng nào thuộc loại đó
DB.xoaLoaiPhong = function (id) {
  return DB.tx(function () {
    const n = DB.where('PhongTro', function (p) { return p.MaLoaiPhong === +id; }).length;
    if (n) DB.fail('Không xóa được: còn ' + n + ' phòng thuộc loại này.');
    DB.remove('LoaiPhong', id);
  });
};

/* ---------------- Phòng trọ ---------------- */

// Thêm hoặc sửa phòng. anhMoi: ảnh thêm (chuỗi ảnh); anhXoa: mã ảnh cần xóa.
DB.luuPhong = function (d, id, anhMoi, anhXoa) {
  if (!anhMoi) anhMoi = [];
  if (!anhXoa) anhXoa = [];
  return DB.tx(function () {
    const ten = (d.TenPhong || '').trim().toUpperCase();
    if (!d.MaDayTro || !d.MaLoaiPhong || !ten) DB.fail('Nhập đủ dãy, loại phòng và tên phòng.');
    const trung = DB.find('PhongTro', function (p) {
      return p.MaPhong !== +id && p.MaDayTro === +d.MaDayTro && p.TenPhong.toUpperCase() === ten;
    });
    if (trung) DB.fail('Phòng ' + ten + ' đã có trong dãy này.');

    const row = {
      MaDayTro: +d.MaDayTro, MaLoaiPhong: +d.MaLoaiPhong, TenPhong: ten,
      Tang: d.Tang === '' ? null : +d.Tang,
      DienTich: +d.DienTich, GiaThue: +d.GiaThue, SoNguoiToiDa: +d.SoNguoiToiDa,
      TienNghi: (d.TienNghi || []).join(', ') || null, MoTa: d.MoTa || null
    };
    if (!(row.DienTich > 0)) DB.fail('Diện tích phải lớn hơn 0.');
    if (!(row.GiaThue >= 0)) DB.fail('Giá thuê không hợp lệ.');
    if (!(row.SoNguoiToiDa > 0)) DB.fail('Số người tối đa phải lớn hơn 0.');
    if (row.Tang !== null && row.Tang < 0) DB.fail('Tầng không âm.');

    let p;
    if (id) {
      p = DB.get('PhongTro', id);
      // Đang có người ở thì không giảm số người tối đa xuống dưới số người đang ở
      const hd = DB.hdCuaPhong(id);
      if (hd) {
        const soDangO = DB.nguoiO(hd).length;
        if (soDangO > row.SoNguoiToiDa) {
          DB.fail('Phòng đang có ' + soDangO + ' người ở – không giảm số người tối đa xuống ' + row.SoNguoiToiDa + '.');
        }
      }
      Object.assign(p, row);
    } else {
      row.TrangThai = 'Trống';
      p = DB.insert('PhongTro', row);
    }
    anhXoa.forEach(function (a) { DB.remove('AnhPhong', a); });
    anhMoi.forEach(function (src) {
      DB.insert('AnhPhong', { MaPhong: p.MaPhong, DuongDan: src, MoTa: null });
    });
    return p;
  });
};

// Đổi trạng thái tay: chỉ "Trống", "Đang sửa chữa" (Đã thuê do hệ thống đặt)
DB.doiTrangThaiPhong = function (id, tt) {
  return DB.tx(function () {
    const p = DB.get('PhongTro', id) || DB.fail('Không tìm thấy phòng.');
    if (tt === 'Đã thuê') DB.fail('“Đã thuê” do hệ thống đặt khi lập hợp đồng.');
    if (p.TrangThai === 'Đã thuê') DB.fail('Phòng đang cho thuê – không đổi trạng thái tay.');
    p.TrangThai = tt;
  });
};

// Xóa phòng và mọi thứ gắn với nó (phòng chưa từng có hợp đồng)
DB.xoaPhongKem = function (maPhong) {
  const suCo = DB.where('SuCo', function (s) { return s.MaPhong === maPhong; }).map(function (s) { return s.MaSuCo; });
  DB.removeWhere('AnhSuCo', function (a) { return suCo.includes(a.MaSuCo); });
  DB.removeWhere('SuCo', function (s) { return suCo.includes(s.MaSuCo); });
  DB.removeWhere('YeuCauThue', function (y) { return y.MaPhong === maPhong; });
  DB.removeWhere('AnhPhong', function (a) { return a.MaPhong === maPhong; });
  DB.remove('PhongTro', maPhong);
};

// Xóa phòng: không xóa được nếu đang cho thuê hoặc đã từng có hợp đồng
DB.xoaPhong = function (id) {
  return DB.tx(function () {
    const p = DB.get('PhongTro', id) || DB.fail('Không tìm thấy phòng.');
    if (p.TrangThai === 'Đã thuê') DB.fail('Không xóa phòng đang cho thuê.');
    const coHopDong = DB.find('HopDong', function (h) { return h.MaPhong === p.MaPhong; });
    if (coHopDong) {
      DB.fail('Phòng đã có lịch sử hợp đồng – không xóa được (phải giữ lịch sử hóa đơn). Có thể chuyển sang “Đang sửa chữa” để ẩn khỏi web.');
    }
    DB.xoaPhongKem(p.MaPhong);
  });
};
