/* =========================================================
   CSDL GIẢ – db/hoa-don.js
   - Ghi chỉ số điện nước theo kỳ
   - Lập hóa đơn, thu tiền mặt, khách gửi thanh toán QR, xác nhận / từ chối
   - Thông tin nhận tiền (tài khoản ngân hàng để khách chuyển khoản)
   Bảng: ChiSoDienNuoc, HoaDon, ChiTietHoaDon, ThanhToan, ThongTinNhanTien
   ========================================================= */

/* ======================= GHI CHỈ SỐ ĐIỆN NƯỚC ======================= */

// rows: [{ MaHopDong, dien, nuoc }]. Ghi chỉ số cho từng hợp đồng trong kỳ t/n.
// Trả về số dòng đã ghi.
DB.ghiChiSo = function (rows, t, n, ngayGhi) {
  return DB.tx(function () {
    const hienTai = DB.kyHienTai();
    if (DB.kySo(t, n) > DB.kySo(hienTai[0], hienTai[1])) DB.fail('Chưa đến kỳ ' + DB.fmtKy(t, n) + '.');
    let dem = 0;
    rows.forEach(function (x) {
      const hd = DB.get('HopDong', x.MaHopDong);
      const p = DB.get('PhongTro', hd.MaPhong);
      if (!DB.hdDangThue(hd)) DB.fail(p.TenPhong + ': hợp đồng đã thanh lý.');
      const batDau = DB.kyCua(hd.NgayBatDau);
      if (DB.kySo(t, n) < DB.kySo(batDau[0], batDau[1])) DB.fail(p.TenPhong + ': hợp đồng bắt đầu sau kỳ này.');
      const daLapHD = DB.find('HoaDon', function (h) { return h.MaHopDong === hd.MaHopDong && h.Thang === t && h.Nam === n; });
      if (daLapHD) DB.fail(p.TenPhong + ': kỳ ' + DB.fmtKy(t, n) + ' đã lập hóa đơn – không sửa chỉ số.');
      const kySau = DB.find('ChiSoDienNuoc', function (c) {
        return c.MaHopDong === hd.MaHopDong && DB.kySo(c.Thang, c.Nam) > DB.kySo(t, n);
      });
      if (kySau) DB.fail(p.TenPhong + ': đã có chỉ số kỳ sau – không sửa kỳ này.');

      const cu = DB.chiSoTruoc(hd, t, n);
      const dien = +x.dien;
      const nuoc = +x.nuoc;
      if (!(dien >= cu.dien)) DB.fail(p.TenPhong + ': chỉ số điện mới (' + DB.so(dien) + ') nhỏ hơn chỉ số cũ (' + DB.so(cu.dien) + ').');
      if (!(nuoc >= cu.nuoc)) DB.fail(p.TenPhong + ': chỉ số nước mới (' + DB.so(nuoc) + ') nhỏ hơn chỉ số cũ (' + DB.so(cu.nuoc) + ').');

      const row = {
        ChiSoDienCu: cu.dien, ChiSoDienMoi: dien, ChiSoNuocCu: cu.nuoc, ChiSoNuocMoi: nuoc,
        NgayGhi: ngayGhi || DB.today()
      };
      const cs = DB.chiSo(hd.MaHopDong, t, n);
      if (cs) {
        Object.assign(cs, row);
      } else {
        DB.insert('ChiSoDienNuoc', Object.assign({ MaPhong: hd.MaPhong, Thang: t, Nam: n, MaHopDong: hd.MaHopDong }, row));
      }
      dem++;
    });
    return dem;
  });
};

/* ======================= LẬP HÓA ĐƠN ======================= */

// Bảng nháp các khoản của hóa đơn: tiền phòng − khuyến mãi + điện + nước + dịch vụ + phụ thu sự cố
DB.duThaoHoaDon = function (maHD, t, n) {
  const hd = DB.get('HopDong', maHD);
  const cs = DB.chiSo(maHD, t, n);
  if (!hd || !cs) return null;

  const lines = [{
    LoaiKhoan: 'Tiền phòng', MaDichVu: null, NoiDung: 'Tiền phòng tháng ' + DB.fmtKy(t, n),
    SoLuong: 1, DonGia: hd.GiaThue, ThanhTien: hd.GiaThue
  }];
  if (hd.PhanTramGiam > 0) {
    const km = DB.get('KhuyenMai', hd.MaKM);
    const giam = Math.round(hd.GiaThue * hd.PhanTramGiam / 100);
    const tenKM = km ? km.TenKM : 'Khuyến mãi';
    lines.push({
      LoaiKhoan: 'Khuyến mãi', MaDichVu: null, NoiDung: tenKM + ' (−' + hd.PhanTramGiam + '%)',
      SoLuong: 1, DonGia: -giam, ThanhTien: -giam
    });
  }

  const dien = DB.dvDien();
  const nuoc = DB.dvNuoc();
  const kwh = cs.ChiSoDienMoi - cs.ChiSoDienCu;
  const m3 = cs.ChiSoNuocMoi - cs.ChiSoNuocCu;
  lines.push({
    LoaiKhoan: 'Điện', MaDichVu: dien.MaDV, NoiDung: DB.so(cs.ChiSoDienCu) + ' → ' + DB.so(cs.ChiSoDienMoi),
    SoLuong: kwh, DonGia: dien.DonGia, ThanhTien: kwh * dien.DonGia
  });
  lines.push({
    LoaiKhoan: 'Nước', MaDichVu: nuoc.MaDV, NoiDung: DB.so(cs.ChiSoNuocCu) + ' → ' + DB.so(cs.ChiSoNuocMoi),
    SoLuong: m3, DonGia: nuoc.DonGia, ThanhTien: m3 * nuoc.DonGia
  });

  // Dịch vụ cố định đăng ký (điện, nước đã tính ở trên)
  DB.dvHopDong(hd, DB.kyCuoi(t, n)).forEach(function (r) {
    const dv = DB.get('DichVu', r.MaDV);
    if (dv.LoaiDichVu === 'Cố định') {
      lines.push({
        LoaiKhoan: 'Dịch vụ', MaDichVu: dv.MaDV, NoiDung: dv.TenDV,
        SoLuong: r.SoLuong, DonGia: dv.DonGia, ThanhTien: r.SoLuong * dv.DonGia
      });
    }
  });

  // Sự cố khách phải chịu chi phí
  DB.suCoChuaThu(hd).forEach(function (s) {
    lines.push({
      LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: DB.ma.sc(s.MaSuCo) + ' · ' + s.TieuDe + ' (khách chịu)',
      SoLuong: 1, DonGia: s.ChiPhiSuaChua, ThanhTien: s.ChiPhiSuaChua, MaSuCo: s.MaSuCo
    });
  });
  return lines;
};

// Ghi một hóa đơn và các dòng chi tiết. Không mở giao dịch riêng:
// hàm này được gọi bên trong DB.tx của lapHoaDon, thanhLy và dữ liệu mẫu.
DB.ghiHoaDon = function (hd, t, n, lines, opt) {
  if (!opt) opt = {};
  const daCo = DB.find('HoaDon', function (h) { return h.MaHopDong === hd.MaHopDong && h.Thang === t && h.Nam === n; });
  if (daCo) DB.fail(DB.tenPhong(hd.MaPhong) + ': kỳ ' + DB.fmtKy(t, n) + ' đã có hóa đơn.');

  const tong = DB.sum(lines, function (l) { return l.ThanhTien; });
  if (tong < 0) DB.fail(DB.tenPhong(hd.MaPhong) + ': tổng hóa đơn không được âm (giảm trừ quá lớn).');

  const ngayLap = opt.NgayLap || DB.today();
  const han = opt.HanThanhToan || DB.hanMacDinh(hd, t, n);
  if (han < ngayLap) DB.fail('Hạn thanh toán phải từ ngày lập trở đi.');

  let ttnt = opt.MaTTNT;
  if (!ttnt) {
    const tt = DB.ttntHienTai();
    if (!tt) DB.fail('Chủ trọ chưa thiết lập thông tin nhận tiền.');
    ttnt = tt.MaTTNT;
  }

  const h = DB.insert('HoaDon', {
    MaHopDong: hd.MaHopDong, MaTTNT: ttnt, Thang: t, Nam: n, NgayLap: ngayLap, HanThanhToan: han,
    TongTien: tong, TrangThai: 'Chưa thanh toán', GhiChu: opt.GhiChu || null
  });
  lines.forEach(function (l) {
    const maDV = l.MaDichVu === undefined || l.MaDichVu === null ? null : l.MaDichVu;
    const soLuong = l.SoLuong === undefined || l.SoLuong === null ? 1 : l.SoLuong;
    const maSuCo = l.MaSuCo === undefined || l.MaSuCo === null ? null : l.MaSuCo;
    DB.insert('ChiTietHoaDon', {
      MaHoaDon: h.MaHoaDon, MaDichVu: maDV, LoaiKhoan: l.LoaiKhoan, NoiDung: l.NoiDung,
      SoLuong: soLuong, DonGia: l.DonGia, ThanhTien: l.ThanhTien, MaSuCo: maSuCo
    });
    // Sự cố đã đưa vào hóa đơn thì đánh dấu đã thu phí
    if (maSuCo) {
      const s = DB.get('SuCo', maSuCo);
      if (s) s.DaThuPhi = true;
    }
  });
  DB.capNhatHoaDon(h);
  return h;
};

// ds: [{ MaHopDong, them: [khoản phụ thu / giảm trừ], boSuCo: [mã sự cố không tính], HanThanhToan }]
// Lập hóa đơn cho nhiều hợp đồng trong một kỳ.
DB.lapHoaDon = function (ds, t, n) {
  return DB.tx(function () {
    if (!ds.length) DB.fail('Chưa chọn phòng nào.');
    const ketQua = [];
    ds.forEach(function (x) {
      const hd = DB.get('HopDong', x.MaHopDong);
      if (!DB.hdDangThue(hd)) DB.fail(DB.tenPhong(hd.MaPhong) + ': hợp đồng đã thanh lý.');
      const nhap = DB.duThaoHoaDon(hd.MaHopDong, t, n);
      if (!nhap) DB.fail(DB.tenPhong(hd.MaPhong) + ': chưa ghi chỉ số kỳ ' + DB.fmtKy(t, n) + '.');

      // Bỏ các sự cố người lập hóa đơn không muốn tính
      const boSuCo = x.boSuCo || [];
      const lines = nhap.filter(function (l) { return !(l.MaSuCo && boSuCo.includes(l.MaSuCo)); });

      // Thêm các khoản phụ thu / giảm trừ nhập tay
      (x.them || []).forEach(function (l) {
        const tien = Math.abs(+l.SoTien || 0);
        if (!tien || !(l.NoiDung || '').trim()) DB.fail('Khoản phụ thu / giảm trừ cần nội dung và số tiền.');
        const v = l.LoaiKhoan === 'Giảm trừ' ? -tien : tien;
        lines.push({ LoaiKhoan: l.LoaiKhoan, MaDichVu: null, NoiDung: l.NoiDung.trim(), SoLuong: 1, DonGia: v, ThanhTien: v });
      });
      ketQua.push(DB.ghiHoaDon(hd, t, n, lines, { HanThanhToan: x.HanThanhToan || null }));
    });
    return ketQua;
  });
};

// Xóa hóa đơn (chưa có giao dịch được xác nhận)
DB.xoaHoaDon = function (id) {
  return DB.tx(function () {
    const h = DB.get('HoaDon', id) || DB.fail('Không tìm thấy hóa đơn.');
    const daTra = DB.thanhToanCua(id).some(function (x) { return x.TrangThai === 'Đã xác nhận'; });
    if (daTra) DB.fail('Hóa đơn đã có giao dịch được xác nhận – không xóa được.');
    // Trả lại trạng thái "chưa thu phí" cho các sự cố trong hóa đơn
    DB.T('ChiTietHoaDon').forEach(function (c) {
      if (c.MaHoaDon === h.MaHoaDon && c.MaSuCo) {
        const s = DB.get('SuCo', c.MaSuCo);
        if (s) s.DaThuPhi = false;
      }
    });
    DB.removeWhere('ChiTietHoaDon', function (c) { return c.MaHoaDon === h.MaHoaDon; });
    DB.removeWhere('ThanhToan', function (x) { return x.MaHoaDon === h.MaHoaDon; });
    DB.remove('HoaDon', id);
    return h;
  });
};

/* ======================= THANH TOÁN ======================= */

// Nhân viên ghi nhận khách trả tiền mặt
DB.thuTienMat = function (maHDN, d, maNV) {
  return DB.tx(function () {
    const h = DB.get('HoaDon', maHDN) || DB.fail('Không tìm thấy hóa đơn.');
    const tien = +d.SoTien;
    const con = DB.hdnConLai(h);
    if (!(tien > 0)) DB.fail('Số tiền phải lớn hơn 0.');
    if (con <= 0) DB.fail('Hóa đơn đã thanh toán đủ.');
    if (tien > con) DB.fail('Số tiền vượt quá số còn phải trả (' + DB.fmtMoney(con) + ').');
    // Nếu nhân viên chọn ngày khác hôm nay thì giữ giờ hiện tại
    const ngay = d.NgayThanhToan ? d.NgayThanhToan + DB.now().slice(10) : DB.now();
    const tt = DB.insert('ThanhToan', {
      MaHoaDon: h.MaHoaDon, NgayThanhToan: ngay, SoTien: tien, HinhThuc: 'Tiền mặt', GhiChu: d.GhiChu || null,
      TrangThai: 'Đã xác nhận', AnhMinhChung: null, LyDoTuChoi: null, MaNhanVien: maNV || null
    });
    DB.capNhatHoaDon(h);
    return tt;
  });
};

// Khách chuyển khoản QR rồi gửi ảnh minh chứng; nhân viên sẽ xác nhận sau
DB.guiThanhToanQR = function (maHDN, d, maTK) {
  return DB.tx(function () {
    const h = DB.get('HoaDon', maHDN) || DB.fail('Không tìm thấy hóa đơn.');
    const s = DB.session();
    const dungHD = s && s.hd && s.hd.MaHopDong === h.MaHopDong;
    if (!s || s.tk.MaTaiKhoan !== +maTK || !dungHD) {
      DB.fail('Bạn chỉ thanh toán được hóa đơn của hợp đồng mình đứng tên.');
    }
    const tien = +d.SoTien;
    if (!(tien > 0)) DB.fail('Số tiền phải lớn hơn 0.');
    if (DB.hdnConLai(h) <= 0) DB.fail('Hóa đơn đã thanh toán đủ.');
    if (!d.AnhMinhChung) DB.fail('Cần ảnh minh chứng chuyển khoản.');
    return DB.insert('ThanhToan', {
      MaHoaDon: h.MaHoaDon, NgayThanhToan: DB.now(), SoTien: tien, HinhThuc: 'Chuyển khoản QR',
      GhiChu: d.GhiChu || null, TrangThai: 'Chờ xác nhận', AnhMinhChung: d.AnhMinhChung,
      LyDoTuChoi: null, MaNhanVien: null
    });
  });
};

// Nhân viên xác nhận khoản chuyển khoản
DB.xacNhanThanhToan = function (id, maNV) {
  return DB.tx(function () {
    const x = DB.get('ThanhToan', id) || DB.fail('Không tìm thấy giao dịch.');
    if (x.TrangThai !== 'Chờ xác nhận') DB.fail('Giao dịch đã được xử lý.');
    x.TrangThai = 'Đã xác nhận';
    x.MaNhanVien = maNV || null;
    DB.capNhatHoaDon(x.MaHoaDon);
    return x;
  });
};

// Nhân viên từ chối khoản chuyển khoản (bắt buộc có lý do)
DB.tuChoiThanhToan = function (id, lyDo, maNV) {
  return DB.tx(function () {
    const x = DB.get('ThanhToan', id) || DB.fail('Không tìm thấy giao dịch.');
    if (x.TrangThai !== 'Chờ xác nhận') DB.fail('Giao dịch đã được xử lý.');
    if (!(lyDo || '').trim()) DB.fail('Bắt buộc nhập lý do từ chối.');
    x.TrangThai = 'Từ chối';
    x.LyDoTuChoi = lyDo.trim();
    x.MaNhanVien = maNV || null;
  });
};

/* ======================= THÔNG TIN NHẬN TIỀN ======================= */

// Đổi tài khoản nhận tiền = thêm dòng mới (hóa đơn cũ vẫn giữ tài khoản cũ)
DB.luuThongTinNhanTien = function (d) {
  return DB.tx(function () {
    const stk = (d.SoTaiKhoan || '').replace(/\s/g, '');
    if (!d.NganHang || !stk || !(d.ChuTaiKhoan || '').trim()) DB.fail('Nhập đủ ngân hàng, số tài khoản, chủ tài khoản.');
    if (!/^\d{6,20}$/.test(stk)) DB.fail('Số tài khoản chỉ gồm 6–20 chữ số.');
    const cu = DB.ttntHienTai();
    let anh = d.AnhQR;
    if (anh === undefined) {
      // Không chọn ảnh mới: giữ ảnh QR cũ nếu vẫn là cùng số tài khoản
      anh = cu && cu.SoTaiKhoan === stk ? cu.AnhQR : null;
    }
    return DB.insert('ThongTinNhanTien', {
      NganHang: d.NganHang, SoTaiKhoan: stk, ChuTaiKhoan: d.ChuTaiKhoan.trim().toUpperCase(),
      AnhQR: anh, NgayCapNhat: DB.today()
    });
  });
};
