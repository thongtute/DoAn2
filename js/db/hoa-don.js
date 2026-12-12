/* =========================================================
   CSDL GIẢ – db/hoa-don.js
   UC-14: ghi chỉ số điện nước
   UC-15, 16: lập hóa đơn, thu tiền mặt, khách gửi thanh toán QR, xác nhận / từ chối
   UC-17: thông tin nhận tiền
   Bảng: ChiSoDienNuoc, HoaDon, ChiTietHoaDon, ThanhToan, ThongTinNhanTien
   ========================================================= */
(function (_) {
  'use strict';
  const {
    T, get, insert, remove, removeWhere, tx, fail, today, now, kySo, kyHienTai, kyCua, kyCuoi,
    fmtKy, fmtMoney, so, ma, sum, hdDangThue, chiSo, chiSoTruoc, dvDien, dvNuoc, dvHopDong,
    suCoChuaThu, tenPhong, hanMacDinh, ttntHienTai, capNhatHoaDon, thanhToanCua, hdnConLai, session
  } = _;

  /* ======================= UC-14: CHỈ SỐ ĐIỆN NƯỚC ======================= */
  function ghiChiSo(rows, t, n, ngayGhi) {
    return tx(() => {
      if (kySo(t, n) > kySo(...kyHienTai())) fail('Chưa đến kỳ ' + fmtKy(t, n) + '.');
      let dem = 0;
      rows.forEach(x => {
        const hd = get('HopDong', x.MaHopDong);
        const p = get('PhongTro', hd.MaPhong);
        if (!hdDangThue(hd)) fail(`${p.TenPhong}: hợp đồng đã thanh lý.`);
        if (kySo(t, n) < kySo(...kyCua(hd.NgayBatDau))) fail(`${p.TenPhong}: hợp đồng bắt đầu sau kỳ này.`);
        if (T('HoaDon').some(h => h.MaHopDong === hd.MaHopDong && h.Thang === t && h.Nam === n)) fail(`${p.TenPhong}: kỳ ${fmtKy(t, n)} đã lập hóa đơn – không sửa chỉ số.`);
        if (T('ChiSoDienNuoc').some(c => c.MaHopDong === hd.MaHopDong && kySo(c.Thang, c.Nam) > kySo(t, n))) fail(`${p.TenPhong}: đã có chỉ số kỳ sau – không sửa kỳ này.`);
        const cu = chiSoTruoc(hd, t, n);
        const dien = +x.dien, nuoc = +x.nuoc;
        if (!(dien >= cu.dien)) fail(`${p.TenPhong}: chỉ số điện mới (${so(dien)}) nhỏ hơn chỉ số cũ (${so(cu.dien)}).`);
        if (!(nuoc >= cu.nuoc)) fail(`${p.TenPhong}: chỉ số nước mới (${so(nuoc)}) nhỏ hơn chỉ số cũ (${so(cu.nuoc)}).`);
        const cs = chiSo(hd.MaHopDong, t, n);
        const row = { ChiSoDienCu: cu.dien, ChiSoDienMoi: dien, ChiSoNuocCu: cu.nuoc, ChiSoNuocMoi: nuoc, NgayGhi: ngayGhi || today() };
        if (cs) Object.assign(cs, row); else insert('ChiSoDienNuoc', Object.assign({ MaPhong: hd.MaPhong, Thang: t, Nam: n, MaHopDong: hd.MaHopDong }, row));
        dem++;
      });
      return dem;
    });
  }

  /* ======================= UC-15, 16: HÓA ĐƠN – THANH TOÁN ======================= */
  // Các khoản dự kiến: tiền phòng − KM + điện + nước + dịch vụ + phụ thu sự cố khách chịu
  function duThaoHoaDon(maHD, t, n) {
    const hd = get('HopDong', maHD);
    const cs = chiSo(maHD, t, n);
    if (!hd || !cs) return null;
    const lines = [{ LoaiKhoan: 'Tiền phòng', MaDichVu: null, NoiDung: `Tiền phòng tháng ${fmtKy(t, n)}`, SoLuong: 1, DonGia: hd.GiaThue, ThanhTien: hd.GiaThue }];
    if (hd.PhanTramGiam > 0) {
      const km = get('KhuyenMai', hd.MaKM);
      const g = Math.round(hd.GiaThue * hd.PhanTramGiam / 100);
      lines.push({ LoaiKhoan: 'Khuyến mãi', MaDichVu: null, NoiDung: `${km ? km.TenKM : 'Khuyến mãi'} (−${hd.PhanTramGiam}%)`, SoLuong: 1, DonGia: -g, ThanhTien: -g });
    }
    const dien = dvDien(), nuoc = dvNuoc();
    const kwh = cs.ChiSoDienMoi - cs.ChiSoDienCu, m3 = cs.ChiSoNuocMoi - cs.ChiSoNuocCu;
    lines.push({ LoaiKhoan: 'Điện', MaDichVu: dien.MaDV, NoiDung: `${so(cs.ChiSoDienCu)} → ${so(cs.ChiSoDienMoi)}`, SoLuong: kwh, DonGia: dien.DonGia, ThanhTien: kwh * dien.DonGia });
    lines.push({ LoaiKhoan: 'Nước', MaDichVu: nuoc.MaDV, NoiDung: `${so(cs.ChiSoNuocCu)} → ${so(cs.ChiSoNuocMoi)}`, SoLuong: m3, DonGia: nuoc.DonGia, ThanhTien: m3 * nuoc.DonGia });
    dvHopDong(hd, kyCuoi(t, n)).forEach(r => {
      const dv = get('DichVu', r.MaDV);
      if (dv.LoaiDichVu === 'Cố định') lines.push({ LoaiKhoan: 'Dịch vụ', MaDichVu: dv.MaDV, NoiDung: dv.TenDV, SoLuong: r.SoLuong, DonGia: dv.DonGia, ThanhTien: r.SoLuong * dv.DonGia });
    });
    suCoChuaThu(hd).forEach(s => lines.push({ LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: `${ma.sc(s.MaSuCo)} · ${s.TieuDe} (khách chịu)`, SoLuong: 1, DonGia: s.ChiPhiSuaChua, ThanhTien: s.ChiPhiSuaChua, MaSuCo: s.MaSuCo }));
    return lines;
  }
  // Ghi một hóa đơn + chi tiết (không tự mở giao dịch – gọi bên trong tx của lapHoaDon / thanhLy / dữ liệu mẫu)
  function ghiHoaDon(hd, t, n, lines, opt = {}) {
    if (T('HoaDon').some(h => h.MaHopDong === hd.MaHopDong && h.Thang === t && h.Nam === n)) fail(`${tenPhong(hd.MaPhong)}: kỳ ${fmtKy(t, n)} đã có hóa đơn.`);
    const tong = sum(lines, l => l.ThanhTien);
    if (tong < 0) fail(`${tenPhong(hd.MaPhong)}: tổng hóa đơn không được âm (giảm trừ quá lớn).`);
    const ngayLap = opt.NgayLap || today();
    const han = opt.HanThanhToan || hanMacDinh(hd, t, n);
    if (han < ngayLap) fail('Hạn thanh toán phải từ ngày lập trở đi.');
    const ttnt = opt.MaTTNT || (ttntHienTai() || fail('Chủ trọ chưa thiết lập thông tin nhận tiền.')).MaTTNT;
    const h = insert('HoaDon', { MaHopDong: hd.MaHopDong, MaTTNT: ttnt, Thang: t, Nam: n, NgayLap: ngayLap, HanThanhToan: han, TongTien: tong, TrangThai: 'Chưa thanh toán', GhiChu: opt.GhiChu || null });
    lines.forEach(l => {
      insert('ChiTietHoaDon', { MaHoaDon: h.MaHoaDon, MaDichVu: l.MaDichVu ?? null, LoaiKhoan: l.LoaiKhoan, NoiDung: l.NoiDung, SoLuong: l.SoLuong ?? 1, DonGia: l.DonGia, ThanhTien: l.ThanhTien, MaSuCo: l.MaSuCo ?? null }); // [+] MaSuCo
      if (l.MaSuCo) { const s = get('SuCo', l.MaSuCo); if (s) s.DaThuPhi = true; }
    });
    capNhatHoaDon(h);
    return h;
  }
  // ds: [{ MaHopDong, them: [khoản phụ thu / giảm trừ], boSuCo: [MaSuCo không tính], HanThanhToan }]
  function lapHoaDon(ds, t, n) {
    return tx(() => {
      if (!ds.length) fail('Chưa chọn phòng nào.');
      return ds.map(x => {
        const hd = get('HopDong', x.MaHopDong);
        if (!hdDangThue(hd)) fail(`${tenPhong(hd.MaPhong)}: hợp đồng đã thanh lý.`);
        const nhap = duThaoHoaDon(hd.MaHopDong, t, n) || fail(`${tenPhong(hd.MaPhong)}: chưa ghi chỉ số kỳ ${fmtKy(t, n)}.`);
        const lines = nhap.filter(l => !(l.MaSuCo && (x.boSuCo || []).includes(l.MaSuCo))).concat((x.them || []).map(l => {
          const tien = Math.abs(+l.SoTien || 0);
          if (!tien || !(l.NoiDung || '').trim()) fail('Khoản phụ thu / giảm trừ cần nội dung và số tiền.');
          const v = l.LoaiKhoan === 'Giảm trừ' ? -tien : tien;
          return { LoaiKhoan: l.LoaiKhoan, MaDichVu: null, NoiDung: l.NoiDung.trim(), SoLuong: 1, DonGia: v, ThanhTien: v };
        }));
        return ghiHoaDon(hd, t, n, lines, { HanThanhToan: x.HanThanhToan || null });
      });
    });
  }
  function xoaHoaDon(id) {
    return tx(() => {
      const h = get('HoaDon', id) || fail('Không tìm thấy hóa đơn.');
      if (thanhToanCua(id).some(x => x.TrangThai === 'Đã xác nhận')) fail('Hóa đơn đã có giao dịch được xác nhận – không xóa được.');
      T('ChiTietHoaDon').forEach(c => { if (c.MaHoaDon === h.MaHoaDon && c.MaSuCo) { const s = get('SuCo', c.MaSuCo); if (s) s.DaThuPhi = false; } });
      removeWhere('ChiTietHoaDon', c => c.MaHoaDon === h.MaHoaDon);
      removeWhere('ThanhToan', x => x.MaHoaDon === h.MaHoaDon);
      remove('HoaDon', id);
      return h;
    });
  }
  function thuTienMat(maHDN, d, maNV) {
    return tx(() => {
      const h = get('HoaDon', maHDN) || fail('Không tìm thấy hóa đơn.');
      const tien = +d.SoTien, con = hdnConLai(h);
      if (!(tien > 0)) fail('Số tiền phải lớn hơn 0.');
      if (con <= 0) fail('Hóa đơn đã thanh toán đủ.');
      if (tien > con) fail(`Số tiền vượt quá số còn phải trả (${fmtMoney(con)}).`);
      const ngay = d.NgayThanhToan ? d.NgayThanhToan + now().slice(10) : now();
      const tt = insert('ThanhToan', { MaHoaDon: h.MaHoaDon, NgayThanhToan: ngay, SoTien: tien, HinhThuc: 'Tiền mặt', GhiChu: d.GhiChu || null, TrangThai: 'Đã xác nhận', AnhMinhChung: null, LyDoTuChoi: null, MaNhanVien: maNV || null });
      capNhatHoaDon(h);
      return tt;
    });
  }
  function guiThanhToanQR(maHDN, d, maTK) {
    return tx(() => {
      const h = get('HoaDon', maHDN) || fail('Không tìm thấy hóa đơn.');
      const s = session();
      if (!s || s.tk.MaTaiKhoan !== +maTK || !s.hd || s.hd.MaHopDong !== h.MaHopDong) fail('Bạn chỉ thanh toán được hóa đơn của hợp đồng mình đứng tên.');
      const tien = +d.SoTien;
      if (!(tien > 0)) fail('Số tiền phải lớn hơn 0.');
      if (hdnConLai(h) <= 0) fail('Hóa đơn đã thanh toán đủ.');
      if (!d.AnhMinhChung) fail('Cần ảnh minh chứng chuyển khoản.');
      return insert('ThanhToan', { MaHoaDon: h.MaHoaDon, NgayThanhToan: now(), SoTien: tien, HinhThuc: 'Chuyển khoản QR', GhiChu: d.GhiChu || null, TrangThai: 'Chờ xác nhận', AnhMinhChung: d.AnhMinhChung, LyDoTuChoi: null, MaNhanVien: null });
    });
  }
  function xacNhanThanhToan(id, maNV) {
    return tx(() => {
      const x = get('ThanhToan', id) || fail('Không tìm thấy giao dịch.');
      if (x.TrangThai !== 'Chờ xác nhận') fail('Giao dịch đã được xử lý.');
      Object.assign(x, { TrangThai: 'Đã xác nhận', MaNhanVien: maNV || null });
      capNhatHoaDon(x.MaHoaDon);
      return x;
    });
  }
  function tuChoiThanhToan(id, lyDo, maNV) {
    return tx(() => {
      const x = get('ThanhToan', id) || fail('Không tìm thấy giao dịch.');
      if (x.TrangThai !== 'Chờ xác nhận') fail('Giao dịch đã được xử lý.');
      if (!(lyDo || '').trim()) fail('Bắt buộc nhập lý do từ chối.');
      Object.assign(x, { TrangThai: 'Từ chối', LyDoTuChoi: lyDo.trim(), MaNhanVien: maNV || null });
    });
  }

  /* ======================= UC-17: THÔNG TIN NHẬN TIỀN ======================= */
  // Đổi tài khoản nhận tiền = thêm dòng mới (hóa đơn cũ vẫn giữ MaTTNT cũ)
  function luuThongTinNhanTien(d) {
    return tx(() => {
      const stk = (d.SoTaiKhoan || '').replace(/\s/g, '');
      if (!d.NganHang || !stk || !(d.ChuTaiKhoan || '').trim()) fail('Nhập đủ ngân hàng, số tài khoản, chủ tài khoản.');
      if (!/^\d{6,20}$/.test(stk)) fail('Số tài khoản chỉ gồm 6–20 chữ số.');
      const cu = ttntHienTai();
      const anh = d.AnhQR === undefined ? (cu && cu.SoTaiKhoan === stk ? cu.AnhQR : null) : d.AnhQR;
      return insert('ThongTinNhanTien', { NganHang: d.NganHang, SoTaiKhoan: stk, ChuTaiKhoan: d.ChuTaiKhoan.trim().toUpperCase(), AnhQR: anh, NgayCapNhat: today() });
    });
  }

  Object.assign(_, {
    ghiChiSo, duThaoHoaDon, lapHoaDon, xoaHoaDon, thuTienMat, guiThanhToanQR, xacNhanThanhToan, tuChoiThanhToan,
    luuThongTinNhanTien,
    ghiHoaDon // nội bộ: dùng ở hop-dong.js (thanh lý) và du-lieu-mau.js
  });
})(window.__ancuDB);
