/* =========================================================
   CSDL GIẢ – db/truy-van.js
   Truy vấn dùng chung (chỉ đọc), dùng ở nhiều trang và nhiều hàm nghiệp vụ:
   tên dãy / phòng, trạng thái hợp đồng – hóa đơn tính theo ngày, người ở,
   dịch vụ đang áp dụng, khuyến mãi hợp lệ, chỉ số kỳ trước, tìm tài khoản…
   Tương ứng các view / truy vấn phía server.
   ========================================================= */
(function (_) {
  'use strict';
  const {
    ROLE, T, get, today, diffDays, maxDate, addMonths, lastDay, kyCuoi, kySau, kySo,
    pad, fmtDate, fmtMoney, fmtKy, sum
  } = _;

  const tenDay = id => { const d = get('DayTro', id); return d ? d.TenDayTro.replace(/^Nhà trọ\s+/i, '') : '–'; };
  const diaChi = d => (d ? `${d.SoNha} ${d.Duong}, ${d.PhuongXa}${d.QuanHuyen ? ', ' + d.QuanHuyen : ''}, ${d.TinhThanhPho}` : '');
  const tienNghi = p => (p && p.TienNghi ? p.TienNghi.split(/\s*,\s*/).filter(Boolean) : []);
  const tenPhong = id => (get('PhongTro', id) || {}).TenPhong || '–';
  const byTen = (a, b) => a.TenPhong.localeCompare(b.TenPhong);
  const dvDien = () => T('DichVu').find(d => d.LoaiDichVu === 'Theo chỉ số' && d.DonViTinh === 'kWh');
  const dvNuoc = () => T('DichVu').find(d => d.LoaiDichVu === 'Theo chỉ số' && d.DonViTinh === 'm³');

  /* ---- Hợp đồng: trạng thái tính theo ngày (README mục 12: không lưu cứng) ---- */
  const hdDangThue = hd => hd.TrangThai !== 'Đã thanh lý';
  const hdConLai = hd => diffDays(hd.NgayKetThuc, today());
  function hdTrangThai(hd) {
    if (hd.TrangThai === 'Đã thanh lý') return 'Đã thanh lý';
    const left = hdConLai(hd);
    if (left < 0) return 'Hết hạn';
    if (left <= 30) return 'Sắp hết hạn';
    return 'Còn hiệu lực';
  }
  const hdCuaPhong = maPhong => T('HopDong').find(h => h.MaPhong === +maPhong && hdDangThue(h)) || null;
  const nguoiO = (hd, ngay = today()) => T('NguoiO').filter(n => n.MaHopDong === hd.MaHopDong && (!n.NgayRa || n.NgayRa > ngay));
  function ktDangO(maKT, boQuaHD) {
    const no = T('NguoiO').find(n => n.MaKhachThue === +maKT && n.MaHopDong !== boQuaHD && (!n.NgayRa || n.NgayRa > today()) && hdDangThue(get('HopDong', n.MaHopDong)));
    return no ? get('HopDong', no.MaHopDong) : null;
  }
  const hdDaiDien = maKT => T('HopDong').find(h => h.MaDaiDien === +maKT && hdDangThue(h)) || null;
  // Dịch vụ của hợp đồng đang áp dụng tại một ngày
  function dvHopDong(hd, ngay) {
    ngay = ngay || maxDate(today(), hd.NgayBatDau);
    return T('PhongDichVu').filter(x => x.MaHopDong === hd.MaHopDong && x.NgayBatDau <= ngay && (!x.NgayKetThuc || x.NgayKetThuc >= ngay));
  }
  function kmHopLe(thoiHan, ngay = today()) {
    return T('KhuyenMai').filter(k => k.TrangThai === 'Đang áp dụng' && k.ThoiHanToiThieu <= thoiHan && k.NgayBatDau <= ngay && (!k.NgayKetThuc || k.NgayKetThuc >= ngay))
      .sort((a, b) => b.PhanTramGiam - a.PhanTramGiam);
  }
  const mauMacDinh = () => T('MauHopDong').find(m => m.LaMacDinh && m.TrangThai === 'Đang sử dụng') || T('MauHopDong').find(m => m.TrangThai === 'Đang sử dụng');
  const ttntHienTai = () => [...T('ThongTinNhanTien')].sort((a, b) => (a.NgayCapNhat === b.NgayCapNhat ? b.MaTTNT - a.MaTTNT : b.NgayCapNhat.localeCompare(a.NgayCapNhat)))[0] || null;

  function giaTriMau(o) {
    // o: { phong, NgayBatDau, ThoiHanThang, GiaThue, TienCoc, NgayThanhToanHangThang }
    const kt = o.NgayBatDau ? addMonths(o.NgayBatDau, +o.ThoiHanThang || 0) : '';
    return {
      TenPhong: o.phong ? o.phong.TenPhong : '…', DienTich: o.phong ? o.phong.DienTich : '…',
      SoNguoiToiDa: o.phong ? o.phong.SoNguoiToiDa : '…', GiaThue: fmtMoney(o.GiaThue), TienCoc: fmtMoney(o.TienCoc),
      NgayBatDau: o.NgayBatDau ? fmtDate(o.NgayBatDau) : '…', NgayKetThuc: kt ? fmtDate(kt) : '…',
      ThoiHanThang: o.ThoiHanThang || '…', NgayThanhToanHangThang: o.NgayThanhToanHangThang || '…'
    };
  }
  const dienMau = (text, vals) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => (k in vals ? vals[k] : m));

  /* ---- Chỉ số điện nước (theo hợp đồng – README mục 3) ---- */
  const chiSo = (maHD, t, n) => T('ChiSoDienNuoc').find(c => c.MaHopDong === +maHD && c.Thang === t && c.Nam === n) || null;
  function chiSoTruoc(hd, t, n) {
    const list = T('ChiSoDienNuoc').filter(c => c.MaHopDong === hd.MaHopDong && kySo(c.Thang, c.Nam) < kySo(t, n))
      .sort((a, b) => kySo(b.Thang, b.Nam) - kySo(a.Thang, a.Nam));
    if (list[0]) return { dien: list[0].ChiSoDienMoi, nuoc: list[0].ChiSoNuocMoi, tu: fmtKy(list[0].Thang, list[0].Nam) };
    return { dien: hd.ChiSoDienBanDau || 0, nuoc: hd.ChiSoNuocBanDau || 0, tu: 'lúc nhận phòng' };
  }
  // Hợp đồng cần ghi chỉ số / lập hóa đơn của một kỳ
  function hdTrongKy(t, n, maDay) {
    return T('HopDong').filter(h => hdDangThue(h) && h.NgayBatDau <= kyCuoi(t, n))
      .map(h => ({ hd: h, phong: get('PhongTro', h.MaPhong) }))
      .filter(x => !maDay || x.phong.MaDayTro === +maDay)
      .sort((a, b) => byTen(a.phong, b.phong));
  }

  /* ---- Hóa đơn: trạng thái tính từ các lần thanh toán ---- */
  const thanhToanCua = maHDN => T('ThanhToan').filter(x => x.MaHoaDon === +maHDN);
  const hdnDaTra = maHDN => sum(thanhToanCua(maHDN).filter(x => x.TrangThai === 'Đã xác nhận'), x => x.SoTien);
  const hdnChoXN = maHDN => sum(thanhToanCua(maHDN).filter(x => x.TrangThai === 'Chờ xác nhận'), x => x.SoTien);
  const hdnConLai = h => Math.max(0, h.TongTien - hdnDaTra(h.MaHoaDon));
  function hdnTrangThai(h) {
    const tra = hdnDaTra(h.MaHoaDon);
    if (tra >= h.TongTien) return 'Đã thanh toán';
    if (h.HanThanhToan < today()) return 'Quá hạn';
    return tra > 0 ? 'Thanh toán một phần' : 'Chưa thanh toán';
  }
  function capNhatHoaDon(h) { h = typeof h === 'object' ? h : get('HoaDon', h); if (h) h.TrangThai = hdnTrangThai(h); }
  const hoaDonCuaHD = maHD => T('HoaDon').filter(h => h.MaHopDong === +maHD).sort((a, b) => kySo(b.Thang, b.Nam) - kySo(a.Thang, a.Nam));
  function hanMacDinh(hd, t, n) {
    const [t2, n2] = kySau(t, n);
    const d = `${n2}-${pad(t2)}-${pad(Math.min(hd.NgayThanhToanHangThang, lastDay(t2, n2)))}`;
    return maxDate(d, today());
  }
  const suCoChuaThu = hd => T('SuCo').filter(s => s.MaPhong === hd.MaPhong && s.TrangThai === 'Đã xử lý' && s.BenChiuChiPhi === 'Khách thuê' &&
    s.ChiPhiSuaChua > 0 && !s.DaThuPhi && (s.NgayHoanThanh || '') >= hd.NgayBatDau);

  /* ---- Tìm tài khoản / khách ---- */
  function timTaiKhoan(q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return null;
    const sdt = q.replace(/[\s.]/g, '');
    return T('TaiKhoan').find(t => t.SoDienThoai === sdt || t.Email.toLowerCase() === q) || null;
  }
  // Tìm một người theo CCCD hoặc SĐT: trả về hồ sơ khách thuê (nếu có) và tài khoản khách đã đăng ký (nếu có)
  function timKhach(q) {
    q = String(q || '').replace(/[\s.]/g, '');
    const laSdt = /^0\d{9}$/.test(q);
    let kt = /^\d{12}$/.test(q) ? T('KhachThue').find(k => k.CCCD === q) || null : null;
    if (!kt && laSdt) kt = T('KhachThue').find(k => k.SoDienThoai === q) || null;
    let tk = kt && kt.MaTaiKhoan ? get('TaiKhoan', kt.MaTaiKhoan) : null;
    if (!tk && laSdt) tk = T('TaiKhoan').find(t => t.SoDienThoai === q && t.MaVaiTro === ROLE.KHACH) || null;
    if (!kt && tk) kt = T('KhachThue').find(k => k.MaTaiKhoan === tk.MaTaiKhoan) || null;
    return kt || tk ? { kt, tk } : null;
  }

  Object.assign(_, {
    tenDay, diaChi, tienNghi, tenPhong, byTen, dvDien, dvNuoc,
    hdDangThue, hdConLai, hdTrangThai, hdCuaPhong, nguoiO, ktDangO, hdDaiDien, dvHopDong, kmHopLe,
    mauMacDinh, ttntHienTai, giaTriMau, dienMau, chiSo, chiSoTruoc, hdTrongKy,
    thanhToanCua, hdnDaTra, hdnChoXN, hdnConLai, hdnTrangThai, capNhatHoaDon, hoaDonCuaHD, hanMacDinh, suCoChuaThu,
    timTaiKhoan, timKhach
  });
})(window.__ancuDB);
