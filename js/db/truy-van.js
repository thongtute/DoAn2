/* =========================================================
   CSDL GIẢ – db/truy-van.js
   Các hàm ĐỌC dữ liệu (không sửa gì): tên dãy, tên phòng, trạng thái hợp đồng
   và hóa đơn tính theo ngày, người đang ở, dịch vụ đang áp dụng, khuyến mãi,
   chỉ số điện nước, tìm tài khoản / khách.
   ========================================================= */

// Tên dãy trọ, bỏ chữ "Nhà trọ " ở đầu
DB.tenDay = function (id) {
  const d = DB.get('DayTro', id);
  return d ? d.TenDayTro.replace(/^Nhà trọ\s+/i, '') : '–';
};

DB.diaChi = function (d) {
  if (!d) return '';
  let quan = '';
  if (d.QuanHuyen) quan = ', ' + d.QuanHuyen;
  return d.SoNha + ' ' + d.Duong + ', ' + d.PhuongXa + quan + ', ' + d.TinhThanhPho;
};

// Tiện nghi của phòng dưới dạng danh sách
DB.tienNghi = function (p) {
  if (!p || !p.TienNghi) return [];
  return p.TienNghi.split(/\s*,\s*/).filter(Boolean);
};

DB.tenPhong = function (id) {
  const p = DB.get('PhongTro', id);
  return p && p.TenPhong ? p.TenPhong : '–';
};

// Hàm so sánh để sắp xếp theo tên phòng: DB.T('PhongTro').sort(DB.byTen)
DB.byTen = function (a, b) {
  return a.TenPhong.localeCompare(b.TenPhong);
};

// Dịch vụ điện, nước (theo chỉ số)
DB.dvDien = function () {
  return DB.find('DichVu', function (d) { return d.LoaiDichVu === 'Theo chỉ số' && d.DonViTinh === 'kWh'; });
};
DB.dvNuoc = function () {
  return DB.find('DichVu', function (d) { return d.LoaiDichVu === 'Theo chỉ số' && d.DonViTinh === 'm³'; });
};

/* ---------- Hợp đồng: trạng thái tính theo ngày (không lưu cứng) ---------- */
DB.hdDangThue = function (hd) {
  return hd.TrangThai !== 'Đã thanh lý';
};

// Số ngày còn lại đến ngày kết thúc hợp đồng (âm = đã quá hạn)
DB.hdConLai = function (hd) {
  return DB.diffDays(hd.NgayKetThuc, DB.today());
};

// Trạng thái hiển thị của hợp đồng
DB.hdTrangThai = function (hd) {
  if (hd.TrangThai === 'Đã thanh lý') return 'Đã thanh lý';
  const conLai = DB.hdConLai(hd);
  if (conLai < 0) return 'Hết hạn';
  if (conLai <= 30) return 'Sắp hết hạn';
  return 'Còn hiệu lực';
};

// Hợp đồng còn hiệu lực đang thuê một phòng (hoặc null)
DB.hdCuaPhong = function (maPhong) {
  return DB.find('HopDong', function (h) { return h.MaPhong === +maPhong && DB.hdDangThue(h); });
};

// Những người đang ở trong hợp đồng vào ngày 'ngay' (mặc định: hôm nay)
DB.nguoiO = function (hd, ngay) {
  if (!ngay) ngay = DB.today();
  return DB.where('NguoiO', function (n) {
    return n.MaHopDong === hd.MaHopDong && (!n.NgayRa || n.NgayRa > ngay);
  });
};

// Khách này đang ở phòng nào khác (hợp đồng đang thuê)? Trả về hợp đồng hoặc null.
// boQuaHD: bỏ qua một hợp đồng (dùng khi sửa)
DB.ktDangO = function (maKT, boQuaHD) {
  const homNay = DB.today();
  const no = DB.find('NguoiO', function (n) {
    return n.MaKhachThue === +maKT && n.MaHopDong !== boQuaHD &&
      (!n.NgayRa || n.NgayRa > homNay) && DB.hdDangThue(DB.get('HopDong', n.MaHopDong));
  });
  return no ? DB.get('HopDong', no.MaHopDong) : null;
};

// Hợp đồng mà khách này đang đứng tên đại diện (hoặc null)
DB.hdDaiDien = function (maKT) {
  return DB.find('HopDong', function (h) { return h.MaDaiDien === +maKT && DB.hdDangThue(h); });
};

// Dịch vụ đăng ký của hợp đồng tại một ngày
DB.dvHopDong = function (hd, ngay) {
  if (!ngay) ngay = DB.maxDate(DB.today(), hd.NgayBatDau);
  return DB.where('PhongDichVu', function (x) {
    return x.MaHopDong === hd.MaHopDong && x.NgayBatDau <= ngay && (!x.NgayKetThuc || x.NgayKetThuc >= ngay);
  });
};

// Khuyến mãi áp dụng được cho hợp đồng có thời hạn 'thoiHan' tháng, sắp theo % giảm giảm dần
DB.kmHopLe = function (thoiHan, ngay) {
  if (!ngay) ngay = DB.today();
  const ds = DB.where('KhuyenMai', function (k) {
    return k.TrangThai === 'Đang áp dụng' && k.ThoiHanToiThieu <= thoiHan &&
      k.NgayBatDau <= ngay && (!k.NgayKetThuc || k.NgayKetThuc >= ngay);
  });
  ds.sort(function (a, b) { return b.PhanTramGiam - a.PhanTramGiam; });
  return ds;
};

// Mẫu hợp đồng mặc định (đang dùng và được đặt là mặc định, nếu không có thì mẫu đang dùng đầu tiên)
DB.mauMacDinh = function () {
  const dung = function (m) { return m.TrangThai === 'Đang sử dụng'; };
  return DB.find('MauHopDong', function (m) { return m.LaMacDinh && dung(m); }) || DB.find('MauHopDong', dung);
};

// Thông tin nhận tiền mới nhất (theo ngày cập nhật, cùng ngày thì lấy dòng tạo sau)
DB.ttntHienTai = function () {
  const ds = DB.T('ThongTinNhanTien').slice();
  ds.sort(function (a, b) {
    if (a.NgayCapNhat === b.NgayCapNhat) return b.MaTTNT - a.MaTTNT;
    return b.NgayCapNhat.localeCompare(a.NgayCapNhat);
  });
  return ds[0] || null;
};

// Các trường của mẫu hợp đồng (để điền vào điều khoản)
DB.giaTriMau = function (o) {
  // o: { phong, NgayBatDau, ThoiHanThang, GiaThue, TienCoc, NgayThanhToanHangThang }
  let ketThuc = '';
  if (o.NgayBatDau) ketThuc = DB.addMonths(o.NgayBatDau, +o.ThoiHanThang || 0);
  const p = o.phong;
  return {
    TenPhong: p ? p.TenPhong : '…',
    DienTich: p ? p.DienTich : '…',
    SoNguoiToiDa: p ? p.SoNguoiToiDa : '…',
    GiaThue: DB.fmtMoney(o.GiaThue),
    TienCoc: DB.fmtMoney(o.TienCoc),
    NgayBatDau: o.NgayBatDau ? DB.fmtDate(o.NgayBatDau) : '…',
    NgayKetThuc: ketThuc ? DB.fmtDate(ketThuc) : '…',
    ThoiHanThang: o.ThoiHanThang || '…',
    NgayThanhToanHangThang: o.NgayThanhToanHangThang || '…'
  };
};

// Điền giá trị vào chỗ {TenTruong} của mẫu. Không có giá trị thì giữ nguyên {TenTruong}.
DB.dienMau = function (text, vals) {
  return String(text || '').replace(/\{(\w+)\}/g, function (m, k) {
    return k in vals ? vals[k] : m;
  });
};

/* ---------- Chỉ số điện nước (theo hợp đồng) ---------- */
// Chỉ số của hợp đồng trong một kỳ (hoặc null)
DB.chiSo = function (maHD, t, n) {
  return DB.find('ChiSoDienNuoc', function (c) { return c.MaHopDong === +maHD && c.Thang === t && c.Nam === n; });
};

// Chỉ số kỳ trước gần nhất; nếu chưa có thì lấy chỉ số lúc nhận phòng
DB.chiSoTruoc = function (hd, t, n) {
  const ds = DB.where('ChiSoDienNuoc', function (c) {
    return c.MaHopDong === hd.MaHopDong && DB.kySo(c.Thang, c.Nam) < DB.kySo(t, n);
  });
  ds.sort(function (a, b) { return DB.kySo(b.Thang, b.Nam) - DB.kySo(a.Thang, a.Nam); });
  if (ds[0]) {
    return { dien: ds[0].ChiSoDienMoi, nuoc: ds[0].ChiSoNuocMoi, tu: DB.fmtKy(ds[0].Thang, ds[0].Nam) };
  }
  return { dien: hd.ChiSoDienBanDau || 0, nuoc: hd.ChiSoNuocBanDau || 0, tu: 'lúc nhận phòng' };
};

// Các hợp đồng cần ghi chỉ số / lập hóa đơn trong một kỳ (lọc theo dãy nếu có)
DB.hdTrongKy = function (t, n, maDay) {
  const cuoiKy = DB.kyCuoi(t, n);
  const ds = [];
  DB.T('HopDong').forEach(function (h) {
    if (!DB.hdDangThue(h) || h.NgayBatDau > cuoiKy) return;
    const phong = DB.get('PhongTro', h.MaPhong);
    if (maDay && phong.MaDayTro !== +maDay) return;
    ds.push({ hd: h, phong: phong });
  });
  ds.sort(function (a, b) { return DB.byTen(a.phong, b.phong); });
  return ds;
};

/* ---------- Hóa đơn: trạng thái tính từ các lần thanh toán ---------- */
DB.thanhToanCua = function (maHDN) {
  return DB.where('ThanhToan', function (x) { return x.MaHoaDon === +maHDN; });
};

// Số tiền đã thu được (giao dịch đã xác nhận)
DB.hdnDaTra = function (maHDN) {
  const ds = DB.thanhToanCua(maHDN).filter(function (x) { return x.TrangThai === 'Đã xác nhận'; });
  return DB.sum(ds, function (x) { return x.SoTien; });
};

// Số tiền đang chờ nhân viên xác nhận
DB.hdnChoXN = function (maHDN) {
  const ds = DB.thanhToanCua(maHDN).filter(function (x) { return x.TrangThai === 'Chờ xác nhận'; });
  return DB.sum(ds, function (x) { return x.SoTien; });
};

// Số tiền còn phải trả
DB.hdnConLai = function (h) {
  return Math.max(0, h.TongTien - DB.hdnDaTra(h.MaHoaDon));
};

DB.hdnTrangThai = function (h) {
  const tra = DB.hdnDaTra(h.MaHoaDon);
  if (tra >= h.TongTien) return 'Đã thanh toán';
  if (h.HanThanhToan < DB.today()) return 'Quá hạn';
  return tra > 0 ? 'Thanh toán một phần' : 'Chưa thanh toán';
};

// Cập nhật trạng thái hóa đơn (nhận đối tượng hóa đơn hoặc mã hóa đơn)
DB.capNhatHoaDon = function (h) {
  if (typeof h !== 'object') h = DB.get('HoaDon', h);
  if (h) h.TrangThai = DB.hdnTrangThai(h);
};

// Hóa đơn của hợp đồng, mới nhất trước
DB.hoaDonCuaHD = function (maHD) {
  const ds = DB.where('HoaDon', function (h) { return h.MaHopDong === +maHD; });
  ds.sort(function (a, b) { return DB.kySo(b.Thang, b.Nam) - DB.kySo(a.Thang, a.Nam); });
  return ds;
};

// Hạn thanh toán mặc định: ngày thanh toán hằng tháng của kỳ sau, không trước hôm nay
DB.hanMacDinh = function (hd, t, n) {
  const k = DB.kySau(t, n);
  const ngayTT = Math.min(hd.NgayThanhToanHangThang, DB.lastDay(k[0], k[1]));
  const d = k[1] + '-' + DB.pad(k[0]) + '-' + DB.pad(ngayTT);
  return DB.maxDate(d, DB.today());
};

// Sự cố khách phải chịu chi phí nhưng chưa được đưa vào hóa đơn
DB.suCoChuaThu = function (hd) {
  return DB.where('SuCo', function (s) {
    return s.MaPhong === hd.MaPhong && s.TrangThai === 'Đã xử lý' && s.BenChiuChiPhi === 'Khách thuê' &&
      s.ChiPhiSuaChua > 0 && !s.DaThuPhi && (s.NgayHoanThanh || '') >= hd.NgayBatDau;
  });
};

/* ---------- Tìm tài khoản / khách ---------- */
// Tìm tài khoản theo số điện thoại hoặc email
DB.timTaiKhoan = function (q) {
  q = String(q || '').trim().toLowerCase();
  if (!q) return null;
  const sdt = q.replace(/[\s.]/g, '');
  return DB.find('TaiKhoan', function (t) {
    return t.SoDienThoai === sdt || t.Email.toLowerCase() === q;
  });
};

// Tìm người theo CCCD hoặc số điện thoại.
// Trả về { kt: hồ sơ khách thuê, tk: tài khoản khách } hoặc null.
DB.timKhach = function (q) {
  q = String(q || '').replace(/[\s.]/g, '');
  const laSdt = /^0\d{9}$/.test(q);
  let kt = null;
  if (/^\d{12}$/.test(q)) kt = DB.find('KhachThue', function (k) { return k.CCCD === q; });
  if (!kt && laSdt) kt = DB.find('KhachThue', function (k) { return k.SoDienThoai === q; });
  let tk = null;
  if (kt && kt.MaTaiKhoan) tk = DB.get('TaiKhoan', kt.MaTaiKhoan);
  if (!tk && laSdt) {
    tk = DB.find('TaiKhoan', function (t) { return t.SoDienThoai === q && t.MaVaiTro === DB.ROLE.KHACH; });
  }
  if (!kt && tk) kt = DB.find('KhachThue', function (k) { return k.MaTaiKhoan === tk.MaTaiKhoan; });
  if (kt || tk) return { kt: kt, tk: tk };
  return null;
};
