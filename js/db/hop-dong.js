/* =========================================================
   CSDL GIẢ – db/hop-dong.js
   - Lập và xóa hợp đồng
   - Lập phụ lục: gia hạn, đổi giá, đổi người đại diện, đổi người ở, đổi dịch vụ, đổi điều khoản
   - Thanh lý: hóa đơn cuối, trừ tiền cọc, thu hồi khuyến mãi nếu trả phòng trước hạn
   Bảng: HopDong, NguoiO, PhongDichVu, PhuLucHopDong (+ HoaDon, ThanhToan khi thanh lý)
   ========================================================= */

/* ======================= LẬP / XÓA HỢP ĐỒNG ======================= */

// Lập hợp đồng mới. d: thông tin từ form. maNV: mã nhân viên lập.
DB.lapHopDong = function (d, maNV) {
  return DB.tx(function () {
    const p = DB.get('PhongTro', d.MaPhong) || DB.fail('Chưa chọn phòng.');
    if (p.TrangThai !== 'Trống') DB.fail('Phòng ' + p.TenPhong + ' không còn trống.');
    if (!d.NgayBatDau) DB.fail('Nhập ngày bắt đầu.');

    const thang = +d.ThoiHanThang;
    const gia = +d.GiaThue;
    const ngayTT = +d.NgayThanhToanHangThang;
    const coc = +d.TienCoc || 0;
    if (!(thang > 0)) DB.fail('Thời hạn phải lớn hơn 0.');
    if (!(gia >= 0) || d.GiaThue === '') DB.fail('Nhập giá thuê.');
    if (!(ngayTT >= 1 && ngayTT <= 31)) DB.fail('Ngày thanh toán hằng tháng từ 1 đến 31.');
    if (coc < 0) DB.fail('Tiền cọc không âm.');

    let km = null;
    if (d.MaKM) {
      km = DB.get('KhuyenMai', d.MaKM);
      const hopLe = DB.kmHopLe(thang).some(function (k) { return km && k.MaKM === km.MaKM; });
      if (!km || !hopLe) DB.fail('Khuyến mãi không áp dụng được cho thời hạn này.');
    }

    const yc = d.MaYeuCau ? DB.get('YeuCauThue', d.MaYeuCau) : null;
    if (yc && yc.MaPhong !== p.MaPhong) DB.fail('Yêu cầu thuê đã chọn không phải của phòng này.');

    // Người đại diện (khách mới hoặc đã có hồ sơ)
    const dd = DB.layHoacTaoKhach(d.daiDien || {});
    const hdKhac = DB.hdDaiDien(dd.MaKhachThue);
    if (hdKhac) {
      DB.fail(dd.HoTen + ' đang đứng tên ' + DB.ma.hd(hdKhac.MaHopDong) + ' (phòng ' +
        DB.tenPhong(hdKhac.MaPhong) + '). Thanh lý hợp đồng đó trước.');
    }

    // Danh sách người ở: đại diện (nếu tick) + những người khai thêm
    const o = [];
    if (d.daiDienO) o.push({ kt: dd, NgayVao: d.NgayBatDau });
    (d.nguoiO || []).forEach(function (x) {
      o.push({ kt: DB.layHoacTaoKhach(x), NgayVao: x.NgayVao || d.NgayBatDau });
    });
    const ids = o.map(function (x) { return x.kt.MaKhachThue; });
    for (let i = 0; i < ids.length; i++) {
      if (ids.indexOf(ids[i]) !== i) DB.fail('Danh sách người ở bị trùng (cùng CCCD).');
    }
    if (!o.length) DB.fail('Phòng phải có ít nhất 1 người ở.');
    if (o.length > p.SoNguoiToiDa) {
      DB.fail('Phòng ' + p.TenPhong + ' tối đa ' + p.SoNguoiToiDa + ' người, đang khai ' + o.length + ' người.');
    }
    o.forEach(function (x) {
      const dangO = DB.ktDangO(x.kt.MaKhachThue);
      if (dangO) {
        DB.fail(x.kt.HoTen + ' đang ở phòng ' + DB.tenPhong(dangO.MaPhong) + ' (' + DB.ma.hd(dangO.MaHopDong) + ').');
      }
      if (x.NgayVao < d.NgayBatDau) DB.fail('Ngày vào ở của ' + x.kt.HoTen + ' không được trước ngày bắt đầu hợp đồng.');
    });

    // Tài khoản cho người đại diện: nhập tay → từ yêu cầu thuê → tạo mới (đăng nhập bằng SĐT)
    if (d.TaiKhoanDaiDien) {
      DB.ganTaiKhoan(dd, d.TaiKhoanDaiDien);
    } else if (!dd.MaTaiKhoan && yc) {
      const daGan = DB.find('KhachThue', function (k) { return k.MaTaiKhoan === yc.MaTaiKhoan; });
      if (!daGan) dd.MaTaiKhoan = yc.MaTaiKhoan;
    }
    let taiKhoan = null;
    if (!dd.MaTaiKhoan && d.TaoTaiKhoan) taiKhoan = DB.taoTaiKhoanChoKhach(dd);

    const nv = DB.get('NhanVien', maNV) || DB.fail('Tài khoản đang dùng chưa có hồ sơ nhân viên.');
    const hd = DB.insert('HopDong', {
      MaPhong: p.MaPhong, MaDaiDien: dd.MaKhachThue, MaMau: d.MaMau ? +d.MaMau : null, MaNhanVien: nv.MaNhanVien,
      NgayLap: DB.today(), NgayBatDau: d.NgayBatDau, ThoiHanThang: thang,
      NgayKetThuc: DB.addMonths(d.NgayBatDau, thang),
      GiaThue: gia, MaKM: km ? km.MaKM : null, PhanTramGiam: km ? km.PhanTramGiam : 0,
      TienCoc: coc, NgayThuCoc: d.NgayThuCoc || null, HinhThucThuCoc: d.HinhThucThuCoc || null,
      NgayThanhToanHangThang: ngayTT, DieuKhoan: d.DieuKhoan || null, TrangThai: 'Còn hiệu lực',
      TienCocHoan: null, ChiPhiHuHong: null, NgayThanhLy: null,
      ChiSoDienBanDau: +d.ChiSoDienBanDau || 0, ChiSoNuocBanDau: +d.ChiSoNuocBanDau || 0,
      MaYeuCau: yc ? yc.MaYeuCau : null
    });
    hd.TrangThai = DB.hdTrangThai(hd);

    o.forEach(function (x) {
      DB.insert('NguoiO', { MaHopDong: hd.MaHopDong, MaKhachThue: x.kt.MaKhachThue, NgayVao: x.NgayVao, NgayRa: null, GhiChu: null });
    });

    // Dịch vụ đăng ký: điện, nước luôn có; thêm dịch vụ cố định nếu chọn
    function dangKyDV(dv, soLuong) {
      DB.insert('PhongDichVu', {
        MaPhong: p.MaPhong, MaDV: dv.MaDV, SoLuong: soLuong, NgayBatDau: d.NgayBatDau,
        NgayKetThuc: null, GhiChu: null, MaHopDong: hd.MaHopDong
      });
    }
    dangKyDV(DB.dvDien(), 1);
    dangKyDV(DB.dvNuoc(), 1);
    (d.dichVu || []).forEach(function (x) {
      const dv = DB.get('DichVu', x.MaDV);
      if (dv && +x.SoLuong > 0) dangKyDV(dv, +x.SoLuong);
    });

    p.TrangThai = 'Đã thuê';
    if (yc) yc.TrangThai = 'Đã duyệt';
    // Các yêu cầu khác của phòng này bị từ chối tự động
    DB.T('YeuCauThue').forEach(function (y) {
      if (y.MaPhong === p.MaPhong && y.TrangThai === 'Chờ duyệt' && y !== yc) {
        y.TrangThai = 'Từ chối';
        y.LyDoTuChoi = 'Phòng đã được lập hợp đồng cho khách khác.';
      }
    });
    return { hd: hd, taiKhoan: taiKhoan };
  });
};

// Xóa hợp đồng lập nhầm (chưa có hóa đơn, chỉ số, phụ lục)
DB.xoaHopDong = function (id) {
  return DB.tx(function () {
    const hd = DB.get('HopDong', id) || DB.fail('Không tìm thấy hợp đồng.');
    if (!DB.hdDangThue(hd)) DB.fail('Hợp đồng đã thanh lý – không xóa.');
    if (DB.find('HoaDon', function (h) { return h.MaHopDong === hd.MaHopDong; })) {
      DB.fail('Hợp đồng đã có hóa đơn – không xóa, hãy thanh lý.');
    }
    if (DB.find('ChiSoDienNuoc', function (c) { return c.MaHopDong === hd.MaHopDong; })) {
      DB.fail('Hợp đồng đã ghi chỉ số – không xóa, hãy thanh lý.');
    }
    if (DB.find('PhuLucHopDong', function (x) { return x.MaHopDong === hd.MaHopDong; })) {
      DB.fail('Hợp đồng đã có phụ lục – không xóa, hãy thanh lý.');
    }
    DB.removeWhere('NguoiO', function (n) { return n.MaHopDong === hd.MaHopDong; });
    DB.removeWhere('PhongDichVu', function (x) { return x.MaHopDong === hd.MaHopDong; });
    DB.get('PhongTro', hd.MaPhong).TrangThai = 'Trống';
    DB.remove('HopDong', id);
  });
};

/* ======================= PHỤ LỤC ======================= */

// Đổi số lượng một dịch vụ từ ngày hiệu lực: đóng dòng cũ, mở dòng mới (giữ lịch sử)
DB.doiSoLuongDV = function (row, soLuong, ngay, ghiChu) {
  if (row.NgayBatDau >= ngay) {
    if (soLuong > 0) {
      row.SoLuong = soLuong;
      row.GhiChu = ghiChu || row.GhiChu;
    } else {
      DB.remove('PhongDichVu', row.MaPDV);
    }
    return;
  }
  row.NgayKetThuc = DB.addDays(ngay, -1);
  if (soLuong > 0) {
    DB.insert('PhongDichVu', {
      MaPhong: row.MaPhong, MaDV: row.MaDV, SoLuong: soLuong, NgayBatDau: ngay,
      NgayKetThuc: null, GhiChu: ghiChu || null, MaHopDong: row.MaHopDong
    });
  }
};

// Dịch vụ tính theo người (rác, vệ sinh) phải khớp số người ở
DB.dongBoTheoNguoi = function (hd, soNguoi, ngay, ghiChu) {
  DB.dvHopDong(hd, ngay).forEach(function (r) {
    const dv = DB.get('DichVu', r.MaDV);
    if (dv.DonViTinh === 'người/tháng' && r.SoLuong !== soNguoi) {
      DB.doiSoLuongDV(r, soNguoi, ngay, ghiChu);
    }
  });
};

// Tính trước nội dung phụ lục (để giao diện xem trước).
// Trả về { cu, moi, apply }: cu/moi là chữ mô tả trước / sau; apply(soPhuLuc) ghi thay đổi thật.
DB.phuLucDuKien = function (maHD, d) {
  const hd = DB.get('HopDong', maHD) || DB.fail('Không tìm thấy hợp đồng.');
  if (!DB.hdDangThue(hd)) DB.fail('Hợp đồng đã thanh lý – không lập phụ lục.');
  // Thay đổi áp dụng từ ngày hiệu lực, nhưng không trước ngày bắt đầu hợp đồng
  const ngay = DB.maxDate(d.NgayHieuLuc || DB.today(), hd.NgayBatDau);
  const p = DB.get('PhongTro', hd.MaPhong);
  const r = { cu: '', moi: '', apply: null };

  function kmText(pct) {
    return pct ? 'khuyến mãi −' + pct + '%' : 'không khuyến mãi';
  }

  if (d.LoaiThayDoi === 'Gia hạn hợp đồng') {
    const n = +d.SoThangGiaHan;
    if (!(n > 0)) DB.fail('Chọn số tháng gia hạn.');
    const tong = hd.ThoiHanThang + n;
    const ketThuc = DB.addMonths(hd.NgayKetThuc, n);
    const best = DB.kmHopLe(tong)[0];
    const doiKM = best && best.PhanTramGiam > (hd.PhanTramGiam || 0);
    r.cu = 'Thời hạn ' + hd.ThoiHanThang + ' tháng, kết thúc ' + DB.fmtDate(hd.NgayKetThuc) + '; ' + kmText(hd.PhanTramGiam);
    let moiKM;
    if (doiKM) moiKM = 'đổi sang “' + best.TenKM + '” −' + best.PhanTramGiam + '% từ ' + DB.fmtDate(ngay);
    else moiKM = kmText(hd.PhanTramGiam) + ' (giữ nguyên)';
    r.moi = 'Thời hạn ' + tong + ' tháng (gia hạn thêm ' + n + ' tháng), kết thúc ' + DB.fmtDate(ketThuc) + '; ' + moiKM;
    r.ketThucMoi = ketThuc;
    r.kmMoi = doiKM ? best : null;
    r.apply = function () {
      hd.ThoiHanThang = tong;
      hd.NgayKetThuc = ketThuc;
      if (doiKM) {
        hd.MaKM = best.MaKM;
        hd.PhanTramGiam = best.PhanTramGiam;
      }
    };
  } else if (d.LoaiThayDoi === 'Điều chỉnh giá thuê') {
    if (d.GiaThueMoi === '' || d.GiaThueMoi === null || d.GiaThueMoi === undefined) DB.fail('Nhập giá thuê mới.');
    const g = +d.GiaThueMoi;
    if (!(g >= 0)) DB.fail('Giá thuê không hợp lệ.');
    if (g === hd.GiaThue) DB.fail('Giá mới trùng giá hiện tại.');
    r.cu = 'Giá thuê ' + DB.fmtMoney(hd.GiaThue) + '/tháng';
    r.moi = 'Giá thuê ' + DB.fmtMoney(g) + '/tháng';
    r.apply = function () { hd.GiaThue = g; };
  } else if (d.LoaiThayDoi === 'Thay đổi người đại diện') {
    const cu = DB.get('KhachThue', hd.MaDaiDien);
    let moi = null;
    let taoMoi = null;
    if (d.MaDaiDienMoi === 'moi') {
      const cccd = (d.CCCDDaiDienMoi || '').trim();
      if (!(d.HoTenDaiDienMoi || '').trim()) DB.fail('Nhập họ tên người đại diện mới.');
      if (!/^\d{12}$/.test(cccd)) DB.fail('CCCD người đại diện mới gồm 12 chữ số.');
      moi = DB.find('KhachThue', function (k) { return k.CCCD === cccd; });
      if (!moi) taoMoi = { HoTen: d.HoTenDaiDienMoi.trim(), CCCD: cccd };
    } else {
      moi = DB.get('KhachThue', d.MaDaiDienMoi) || DB.fail('Chọn người đại diện mới.');
    }
    if (moi && moi.MaKhachThue === hd.MaDaiDien) DB.fail('Người này đang là đại diện.');
    if (moi) {
      const hd2 = DB.hdDaiDien(moi.MaKhachThue);
      if (hd2 && hd2 !== hd) DB.fail(moi.HoTen + ' đang đứng tên ' + DB.ma.hd(hd2.MaHopDong) + '.');
    }
    let tk = null;
    if ((d.TaiKhoanDaiDienMoi || '').trim()) {
      tk = DB.timTaiKhoan(d.TaiKhoanDaiDienMoi);
      if (!tk) DB.fail('Không tìm thấy tài khoản “' + d.TaiKhoanDaiDienMoi + '”.');
      if (tk.MaVaiTro !== DB.ROLE.KHACH) DB.fail('Chỉ liên kết được tài khoản vai trò Khách.');
      const k2 = DB.find('KhachThue', function (k) { return k.MaTaiKhoan === tk.MaTaiKhoan; });
      if (k2 && k2 !== moi) DB.fail('Tài khoản này đã gắn với hồ sơ ' + k2.HoTen + '.');
    }
    const ten = moi ? moi.HoTen : taoMoi.HoTen;
    const cccdMoi = moi ? moi.CCCD : taoMoi.CCCD;
    r.cu = 'Người đại diện: ' + cu.HoTen + ' (CCCD ' + cu.CCCD + ')';
    r.moi = 'Người đại diện: ' + ten + ' (CCCD ' + cccdMoi + ')' + (tk ? ' · tài khoản ' + tk.SoDienThoai : '');
    r.apply = function () {
      if (!moi) {
        moi = DB.insert('KhachThue', {
          MaTaiKhoan: null, HoTen: taoMoi.HoTen, NgaySinh: null, GioiTinh: null, CCCD: taoMoi.CCCD,
          SoDienThoai: null, Email: null, QueQuan: null, GhiChu: null
        });
      }
      if (tk && !moi.MaTaiKhoan) moi.MaTaiKhoan = tk.MaTaiKhoan;
      hd.MaDaiDien = moi.MaKhachThue;
    };
  } else if (d.LoaiThayDoi === 'Thay đổi người ở') {
    const dang = DB.nguoiO(hd, ngay);
    const ds = dang.map(function (n) { return DB.get('KhachThue', n.MaKhachThue); });
    function moTa(arr) { return arr.map(function (x) { return x.HoTen; }).join(', ') + ' (' + arr.length + ' người)'; }
    r.cu = moTa(ds);
    if (d.KieuNguoiO === 'roi') {
      // Một người rời đi
      const no = DB.get('NguoiO', d.MaNguoiORoi);
      if (!no || no.MaHopDong !== hd.MaHopDong || !dang.includes(no)) DB.fail('Chọn người rời đi.');
      if (dang.length <= 1) DB.fail('Phòng phải còn ít nhất 1 người. Nếu trả phòng, hãy thanh lý hợp đồng.');
      if (ngay < no.NgayVao) DB.fail('Ngày rời không được trước ngày vào ở.');
      const conLai = ds.filter(function (k) { return k.MaKhachThue !== no.MaKhachThue; });
      r.moi = moTa(conLai) + ' – ' + DB.get('KhachThue', no.MaKhachThue).HoTen + ' rời đi';
      r.apply = function (soPL) {
        no.NgayRa = ngay;
        no.GhiChu = 'Rời đi theo ' + DB.ma.pl(soPL);
        DB.dongBoTheoNguoi(hd, conLai.length, ngay, DB.ma.pl(soPL));
      };
    } else {
      // Thêm một người ở
      if (dang.length >= p.SoNguoiToiDa) DB.fail('Phòng đã đủ ' + p.SoNguoiToiDa + ' người.');
      const cccd = (d.CCCDNguoiO || '').trim();
      if (!/^\d{12}$/.test(cccd)) {
        DB.fail('Nhập CCCD người ở mới (12 chữ số) – gõ SĐT để tìm khách đã có hồ sơ / tài khoản.');
      }
      let k = DB.find('KhachThue', function (x) { return x.CCCD === cccd; });
      if (!k && !(d.HoTenNguoiO || '').trim()) DB.fail('Nhập họ tên người ở mới.');
      if (k) {
        const daCo = DB.find('NguoiO', function (n) {
          return n.MaHopDong === hd.MaHopDong && n.MaKhachThue === k.MaKhachThue;
        });
        if (daCo) DB.fail(k.HoTen + ' đã có tên trong hợp đồng này.');
        const dangO = DB.ktDangO(k.MaKhachThue);
        if (dangO) DB.fail(k.HoTen + ' đang ở phòng ' + DB.tenPhong(dangO.MaPhong) + '.');
      }
      const ten = k ? k.HoTen : d.HoTenNguoiO.trim();
      r.moi = moTa(ds.concat([{ HoTen: ten }]));
      r.apply = function (soPL) {
        if (!k) {
          k = DB.layHoacTaoKhach({ HoTen: ten, CCCD: cccd, SoDienThoai: d.SDTNguoiO });
        }
        DB.insert('NguoiO', {
          MaHopDong: hd.MaHopDong, MaKhachThue: k.MaKhachThue, NgayVao: ngay, NgayRa: null,
          GhiChu: 'Theo ' + DB.ma.pl(soPL)
        });
        DB.dongBoTheoNguoi(hd, ds.length + 1, ngay, DB.ma.pl(soPL));
      };
    }
  } else if (d.LoaiThayDoi === 'Thay đổi dịch vụ') {
    const dvCo = DB.where('DichVu', function (x) { return x.LoaiDichVu === 'Cố định'; });
    const hien = DB.dvHopDong(hd, ngay);
    function slHien(id) {
      const row = hien.find(function (x) { return x.MaDV === id; });
      return row ? row.SoLuong : 0;
    }
    const moiSL = d.dichVu || {};
    const doi = dvCo.filter(function (x) {
      return (x.MaDV in moiSL) && moiSL[x.MaDV] !== '' && +moiSL[x.MaDV] !== slHien(x.MaDV);
    });
    if (!doi.length) DB.fail('Chưa thay đổi số lượng dịch vụ nào.');
    doi.forEach(function (x) {
      if (+moiSL[x.MaDV] < 0) DB.fail('Số lượng không âm.');
      if (!slHien(x.MaDV) && x.TrangThai !== 'Đang áp dụng') {
        DB.fail('Dịch vụ ' + x.TenDV + ' đã ngừng áp dụng – không đăng ký mới.');
      }
    });
    function moTaDV(f) {
      const parts = [];
      dvCo.forEach(function (x) {
        const n = f(x);
        if (n > 0) parts.push(x.TenDV + ' ×' + n);
      });
      return parts.length ? parts.join(', ') : '(không có)';
    }
    r.cu = moTaDV(function (x) { return slHien(x.MaDV); });
    r.moi = moTaDV(function (x) { return doi.includes(x) ? +moiSL[x.MaDV] : slHien(x.MaDV); });
    r.apply = function (soPL) {
      doi.forEach(function (x) {
        const row = hien.find(function (y) { return y.MaDV === x.MaDV; });
        const n = +moiSL[x.MaDV];
        if (row) {
          DB.doiSoLuongDV(row, n, ngay, DB.ma.pl(soPL));
        } else {
          DB.insert('PhongDichVu', {
            MaPhong: hd.MaPhong, MaDV: x.MaDV, SoLuong: n, NgayBatDau: ngay, NgayKetThuc: null,
            GhiChu: DB.ma.pl(soPL), MaHopDong: hd.MaHopDong
          });
        }
      });
    };
  } else if (d.LoaiThayDoi === 'Thay đổi điều khoản') {
    const t = (d.DieuKhoanMoi || '').trim();
    if (!t) DB.fail('Nhập nội dung điều khoản sửa đổi / bổ sung.');
    r.cu = '(điều khoản hiện hành của hợp đồng)';
    r.moi = t;
    r.apply = function (soPL) {
      hd.DieuKhoan = (hd.DieuKhoan || '') + '\n[' + DB.ma.pl(soPL) + ' – hiệu lực ' + DB.fmtDate(ngay) + '] ' + t;
    };
  } else {
    DB.fail('Chọn loại thay đổi.');
  }
  return r;
};

// Ghi phụ lục thật: tự đánh số, áp dụng thay đổi, cập nhật trạng thái hợp đồng
DB.lapPhuLuc = function (maHD, d) {
  return DB.tx(function () {
    if (!d.NgayHieuLuc) DB.fail('Nhập ngày hiệu lực.');
    if (d.NgayHieuLuc < DB.today()) DB.fail('Ngày hiệu lực không được trước ngày lập phụ lục.');
    const plan = DB.phuLucDuKien(maHD, d);
    let soMax = 0;
    DB.T('PhuLucHopDong').forEach(function (x) {
      if (x.MaHopDong === +maHD && x.SoPhuLuc > soMax) soMax = x.SoPhuLuc;
    });
    const so = soMax + 1;
    plan.apply(so);
    const hd = DB.get('HopDong', maHD);
    hd.TrangThai = DB.hdTrangThai(hd);
    return DB.insert('PhuLucHopDong', {
      MaHopDong: +maHD, SoPhuLuc: so, NgayLap: DB.today(), NgayHieuLuc: d.NgayHieuLuc,
      LoaiThayDoi: d.LoaiThayDoi, NoiDungCu: plan.cu, NoiDungMoi: plan.moi, LyDo: d.LyDo || null
    });
  });
};

/* ======================= THANH LÝ ======================= */

// Tính trước hóa đơn cuối và quyết toán cọc (để xem trước khi nhân viên nhập xong)
DB.thanhLyDuKien = function (maHD, inp) {
  const hd = DB.get('HopDong', maHD) || DB.fail('Không tìm thấy hợp đồng.');
  if (!DB.hdDangThue(hd)) DB.fail('Hợp đồng đã thanh lý.');

  // Kỳ hóa đơn cuối: kỳ của ngày trả phòng, nhưng không trước kỳ bắt đầu, và không trùng hóa đơn đã có
  const ngay = inp.NgayThanhLy || DB.today();
  const kyNgay = DB.kyCua(ngay);
  let t = kyNgay[0];
  let n = kyNgay[1];
  const kyBatDau = DB.kyCua(hd.NgayBatDau);
  if (DB.kySo(t, n) < DB.kySo(kyBatDau[0], kyBatDau[1])) {
    t = kyBatDau[0];
    n = kyBatDau[1];
  }
  while (DB.find('HoaDon', function (h) { return h.MaHopDong === hd.MaHopDong && h.Thang === t && h.Nam === n; })) {
    const ks = DB.kySau(t, n);
    t = ks[0];
    n = ks[1];
  }

  const cu = DB.chiSoTruoc(hd, t, n);
  const dienMoi = inp.dienMoi === '' || inp.dienMoi === null || inp.dienMoi === undefined ? cu.dien : +inp.dienMoi;
  const nuocMoi = inp.nuocMoi === '' || inp.nuocMoi === null || inp.nuocMoi === undefined ? cu.nuoc : +inp.nuocMoi;

  const loi = [];
  if (ngay < hd.NgayBatDau) loi.push('Ngày trả phòng không được trước ngày bắt đầu hợp đồng.');
  if (dienMoi < cu.dien) loi.push('Chỉ số điện cuối phải ≥ ' + DB.so(cu.dien) + '.');
  if (nuocMoi < cu.nuoc) loi.push('Chỉ số nước cuối phải ≥ ' + DB.so(cu.nuoc) + '.');

  const kwh = Math.max(0, dienMoi - cu.dien);
  const m3 = Math.max(0, nuocMoi - cu.nuoc);
  const dien = DB.dvDien();
  const nuoc = DB.dvNuoc();
  const lines = [
    {
      LoaiKhoan: 'Điện', MaDichVu: dien.MaDV,
      NoiDung: DB.so(cu.dien) + ' → ' + DB.so(dienMoi) + ' (chỉ số lúc trả phòng)',
      SoLuong: kwh, DonGia: dien.DonGia, ThanhTien: kwh * dien.DonGia
    },
    {
      LoaiKhoan: 'Nước', MaDichVu: nuoc.MaDV,
      NoiDung: DB.so(cu.nuoc) + ' → ' + DB.so(nuocMoi) + ' (chỉ số lúc trả phòng)',
      SoLuong: m3, DonGia: nuoc.DonGia, ThanhTien: m3 * nuoc.DonGia
    }
  ];
  const ngayDV = ngay < hd.NgayBatDau ? hd.NgayBatDau : ngay;
  DB.dvHopDong(hd, ngayDV).forEach(function (r) {
    const dv = DB.get('DichVu', r.MaDV);
    if (dv.LoaiDichVu === 'Cố định') {
      lines.push({
        LoaiKhoan: 'Dịch vụ', MaDichVu: dv.MaDV, NoiDung: dv.TenDV,
        SoLuong: r.SoLuong, DonGia: dv.DonGia, ThanhTien: r.SoLuong * dv.DonGia
      });
    }
  });

  const ngayLe = +inp.ngayLe || 0;
  if (ngayLe > 0) {
    lines.push({
      LoaiKhoan: 'Phụ thu', MaDichVu: null,
      NoiDung: 'Tiền phòng các ngày lẻ đến ' + DB.fmtDate(ngay) + ' (theo thỏa thuận)',
      SoLuong: 1, DonGia: ngayLe, ThanhTien: ngayLe
    });
  }
  const huHong = +inp.huHong || 0;
  if (huHong > 0) {
    const ghiChu = inp.ghiChuHuHong ? ': ' + inp.ghiChuHuHong : '';
    lines.push({
      LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: 'Chi phí hư hỏng' + ghiChu,
      SoLuong: 1, DonGia: huHong, ThanhTien: huHong
    });
  }

  // Sự cố khách phải chịu (nhân viên chọn những sự cố muốn tính)
  const suCoChuaTinh = DB.suCoChuaThu(hd);
  const chon = (inp.suCo || []).map(Number);
  const suCoChon = suCoChuaTinh.filter(function (s) { return chon.includes(s.MaSuCo); });
  suCoChon.forEach(function (s) {
    lines.push({
      LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: DB.ma.sc(s.MaSuCo) + ' · ' + s.TieuDe + ' (khách chịu)',
      SoLuong: 1, DonGia: s.ChiPhiSuaChua, ThanhTien: s.ChiPhiSuaChua, MaSuCo: s.MaSuCo
    });
  });

  // Trả phòng trước hạn khi đang hưởng khuyến mãi: thu hồi số tiền đã giảm
  const truocHan = ngay < hd.NgayKetThuc;
  const hdns = DB.hoaDonCuaHD(hd.MaHopDong);
  const idHdn = hdns.map(function (h) { return h.MaHoaDon; });
  const ct = DB.where('ChiTietHoaDon', function (c) { return idHdn.includes(c.MaHoaDon); });
  const kmChiTiet = ct.filter(function (c) { return c.LoaiKhoan === 'Khuyến mãi'; }).map(function (c) {
    const tienPhongDong = ct.find(function (x) { return x.MaHoaDon === c.MaHoaDon && x.LoaiKhoan === 'Tiền phòng'; });
    return {
      h: DB.get('HoaDon', c.MaHoaDon),
      giam: -c.ThanhTien,
      tienPhong: tienPhongDong ? tienPhongDong.ThanhTien : 0
    };
  });
  kmChiTiet.sort(function (a, b) { return DB.kySo(a.h.Thang, a.h.Nam) - DB.kySo(b.h.Thang, b.h.Nam); });
  const thuHoi = truocHan ? DB.sum(kmChiTiet, function (x) { return x.giam; }) : 0;
  if (thuHoi > 0) {
    lines.push({
      LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: 'Thu hồi khuyến mãi do trả phòng trước hạn',
      SoLuong: 1, DonGia: thuHoi, ThanhTien: thuHoi
    });
  }

  const tongCuoi = DB.sum(lines, function (l) { return l.ThanhTien; });
  const no = [];
  hdns.forEach(function (h) {
    const conLai = DB.hdnConLai(h);
    if (conLai > 0) no.push({ h: h, conLai: conLai });
  });
  const noCu = DB.sum(no, function (x) { return x.conLai; });
  const hoan = hd.TienCoc - noCu - tongCuoi;
  return {
    hd: hd, ngay: ngay, ky: [t, n], cu: cu, dienMoi: dienMoi, nuocMoi: nuocMoi, kwh: kwh, m3: m3,
    lines: lines, tongCuoi: tongCuoi, no: no, noCu: noCu, coc: hd.TienCoc, truocHan: truocHan,
    kmChiTiet: kmChiTiet, thuHoi: thuHoi, huHong: huHong, suCoChuaTinh: suCoChuaTinh, suCoChon: suCoChon,
    hoan: hoan, loi: loi
  };
};

// Thanh lý hợp đồng: ghi chỉ số cuối, lập hóa đơn cuối, trừ tiền cọc vào nợ, trả phòng
DB.thanhLy = function (maHD, inp, maNV) {
  return DB.tx(function () {
    const k = DB.thanhLyDuKien(maHD, inp);
    if (k.loi.length) DB.fail(k.loi[0]);
    const hd = k.hd;
    const t = k.ky[0];
    const n = k.ky[1];

    const cs = DB.chiSo(hd.MaHopDong, t, n);
    const row = {
      ChiSoDienCu: k.cu.dien, ChiSoDienMoi: k.dienMoi, ChiSoNuocCu: k.cu.nuoc, ChiSoNuocMoi: k.nuocMoi,
      NgayGhi: k.ngay
    };
    if (cs) {
      Object.assign(cs, row);
    } else {
      DB.insert('ChiSoDienNuoc', Object.assign({ MaPhong: hd.MaPhong, Thang: t, Nam: n, MaHopDong: hd.MaHopDong }, row));
    }

    const hanCuoi = DB.maxDate(DB.today(), k.ngay);
    const hdn = DB.ghiHoaDon(hd, t, n, k.lines, {
      HanThanhToan: hanCuoi, GhiChu: 'Hóa đơn cuối khi thanh lý ' + DB.ma.hd(hd.MaHopDong)
    });

    // Trừ dần tiền cọc vào các hóa đơn còn nợ, rồi tới hóa đơn cuối
    let coc = hd.TienCoc;
    const danhSach = k.no.map(function (x) { return x.h; });
    danhSach.push(hdn);
    danhSach.forEach(function (h) {
      const tra = Math.min(DB.hdnConLai(h), coc);
      if (tra > 0) {
        DB.insert('ThanhToan', {
          MaHoaDon: h.MaHoaDon, NgayThanhToan: DB.now(), SoTien: tra, HinhThuc: 'Tiền mặt',
          GhiChu: 'Trừ vào tiền cọc khi thanh lý ' + DB.ma.hd(hd.MaHopDong),
          TrangThai: 'Đã xác nhận', AnhMinhChung: null, LyDoTuChoi: null, MaNhanVien: maNV || null
        });
        coc -= tra;
        DB.capNhatHoaDon(h);
      }
    });

    hd.TrangThai = 'Đã thanh lý';
    hd.NgayThanhLy = k.ngay;
    hd.TienCocHoan = coc;
    hd.ChiPhiHuHong = k.huHong || 0;

    // Người ở và dịch vụ kết thúc từ ngày trả phòng
    DB.T('NguoiO').forEach(function (x) {
      if (x.MaHopDong === hd.MaHopDong && (!x.NgayRa || x.NgayRa > k.ngay)) {
        x.NgayRa = DB.maxDate(k.ngay, x.NgayVao);
      }
    });
    DB.T('PhongDichVu').forEach(function (x) {
      if (x.MaHopDong === hd.MaHopDong && (!x.NgayKetThuc || x.NgayKetThuc > k.ngay)) {
        x.NgayKetThuc = DB.maxDate(k.ngay, x.NgayBatDau);
      }
    });
    DB.get('PhongTro', hd.MaPhong).TrangThai = 'Trống';
    return { hd: hd, hdn: hdn, hoan: coc, thieu: DB.hdnConLai(hdn) };
  });
};
