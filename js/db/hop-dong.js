/* =========================================================
   CSDL GIẢ – db/hop-dong.js
   UC-11: lập / xóa hợp đồng, lập phụ lục, thanh lý (hóa đơn cuối + quyết toán cọc).
   Bảng: HopDong, NguoiO, PhongDichVu, PhuLucHopDong (+ HoaDon, ThanhToan khi thanh lý)
   Nạp sau khach-thue.js và hoa-don.js (dùng layHoacTaoKhach, ghiHoaDon).
   ========================================================= */
(function (_) {
  'use strict';
  const {
    ROLE, T, get, insert, remove, removeWhere, tx, fail, today, now, addDays, addMonths, maxDate,
    kyCua, kySo, kySau, fmtDate, fmtMoney, so, ma, sum,
    tenPhong, hdDangThue, hdTrangThai, hdDaiDien, ktDangO, nguoiO, dvHopDong, dvDien, dvNuoc, kmHopLe,
    chiSo, chiSoTruoc, hoaDonCuaHD, hdnConLai, capNhatHoaDon, suCoChuaThu, timTaiKhoan,
    ganTaiKhoan, taoTaiKhoanChoKhach, layHoacTaoKhach, ghiHoaDon
  } = _;

  /* ======================= LẬP / XÓA HỢP ĐỒNG ======================= */
  function lapHopDong(d, maNV) {
    return tx(() => {
      const p = get('PhongTro', d.MaPhong) || fail('Chưa chọn phòng.');
      if (p.TrangThai !== 'Trống') fail(`Phòng ${p.TenPhong} không còn trống.`);
      if (!d.NgayBatDau) fail('Nhập ngày bắt đầu.');
      const thang = +d.ThoiHanThang, gia = +d.GiaThue, ngayTT = +d.NgayThanhToanHangThang, coc = +d.TienCoc || 0;
      if (!(thang > 0)) fail('Thời hạn phải lớn hơn 0.');
      if (!(gia >= 0) || d.GiaThue === '') fail('Nhập giá thuê.');
      if (!(ngayTT >= 1 && ngayTT <= 31)) fail('Ngày thanh toán hằng tháng từ 1 đến 31.');
      if (coc < 0) fail('Tiền cọc không âm.');
      let km = null;
      if (d.MaKM) {
        km = get('KhuyenMai', d.MaKM);
        if (!km || !kmHopLe(thang).some(k => k.MaKM === km.MaKM)) fail('Khuyến mãi không áp dụng được cho thời hạn này.');
      }
      const yc = d.MaYeuCau ? get('YeuCauThue', d.MaYeuCau) : null;
      if (yc && yc.MaPhong !== p.MaPhong) fail('Yêu cầu thuê đã chọn không phải của phòng này.');

      const dd = layHoacTaoKhach(d.daiDien || {});
      const hdKhac = hdDaiDien(dd.MaKhachThue);
      if (hdKhac) fail(`${dd.HoTen} đang đứng tên ${ma.hd(hdKhac.MaHopDong)} (phòng ${tenPhong(hdKhac.MaPhong)}). Thanh lý hợp đồng đó trước.`);
      const o = [];
      if (d.daiDienO) o.push({ kt: dd, NgayVao: d.NgayBatDau });
      (d.nguoiO || []).forEach(x => o.push({ kt: layHoacTaoKhach(x), NgayVao: x.NgayVao || d.NgayBatDau }));
      const ids = o.map(x => x.kt.MaKhachThue);
      if (new Set(ids).size !== ids.length) fail('Danh sách người ở bị trùng (cùng CCCD).');
      if (!o.length) fail('Phòng phải có ít nhất 1 người ở.');
      if (o.length > p.SoNguoiToiDa) fail(`Phòng ${p.TenPhong} tối đa ${p.SoNguoiToiDa} người, đang khai ${o.length} người.`);
      o.forEach(x => {
        const h = ktDangO(x.kt.MaKhachThue);
        if (h) fail(`${x.kt.HoTen} đang ở phòng ${tenPhong(h.MaPhong)} (${ma.hd(h.MaHopDong)}).`);
        if (x.NgayVao < d.NgayBatDau) fail(`Ngày vào ở của ${x.kt.HoTen} không được trước ngày bắt đầu hợp đồng.`);
      });

      // Tài khoản cho người đại diện: nhập tay → từ yêu cầu thuê → hoặc tạo mới (đăng nhập bằng SĐT)
      if (d.TaiKhoanDaiDien) ganTaiKhoan(dd, d.TaiKhoanDaiDien);
      else if (!dd.MaTaiKhoan && yc && !T('KhachThue').some(k => k.MaTaiKhoan === yc.MaTaiKhoan)) dd.MaTaiKhoan = yc.MaTaiKhoan;
      const taiKhoan = !dd.MaTaiKhoan && d.TaoTaiKhoan ? taoTaiKhoanChoKhach(dd) : null;

      const nv = get('NhanVien', maNV) || fail('Tài khoản đang dùng chưa có hồ sơ nhân viên.');
      const hd = insert('HopDong', {
        MaPhong: p.MaPhong, MaDaiDien: dd.MaKhachThue, MaMau: d.MaMau ? +d.MaMau : null, MaNhanVien: nv.MaNhanVien,
        NgayLap: today(), NgayBatDau: d.NgayBatDau, ThoiHanThang: thang, NgayKetThuc: addMonths(d.NgayBatDau, thang),
        GiaThue: gia, MaKM: km ? km.MaKM : null, PhanTramGiam: km ? km.PhanTramGiam : 0,
        TienCoc: coc, NgayThuCoc: d.NgayThuCoc || null, HinhThucThuCoc: d.HinhThucThuCoc || null,
        NgayThanhToanHangThang: ngayTT, DieuKhoan: d.DieuKhoan || null, TrangThai: 'Còn hiệu lực',
        TienCocHoan: null, ChiPhiHuHong: null, NgayThanhLy: null,
        ChiSoDienBanDau: +d.ChiSoDienBanDau || 0, ChiSoNuocBanDau: +d.ChiSoNuocBanDau || 0, // [+] README mục 3
        MaYeuCau: yc ? yc.MaYeuCau : null // [+] README mục 15
      });
      hd.TrangThai = hdTrangThai(hd);
      o.forEach(x => insert('NguoiO', { MaHopDong: hd.MaHopDong, MaKhachThue: x.kt.MaKhachThue, NgayVao: x.NgayVao, NgayRa: null, GhiChu: null }));
      const dvRow = (dv, sl) => insert('PhongDichVu', { MaPhong: p.MaPhong, MaDV: dv.MaDV, SoLuong: sl, NgayBatDau: d.NgayBatDau, NgayKetThuc: null, GhiChu: null, MaHopDong: hd.MaHopDong });
      dvRow(dvDien(), 1); dvRow(dvNuoc(), 1);
      (d.dichVu || []).forEach(x => { const dv = get('DichVu', x.MaDV); if (dv && +x.SoLuong > 0) dvRow(dv, +x.SoLuong); });

      p.TrangThai = 'Đã thuê';
      if (yc) yc.TrangThai = 'Đã duyệt';
      T('YeuCauThue').forEach(y => {
        if (y.MaPhong === p.MaPhong && y.TrangThai === 'Chờ duyệt' && y !== yc) Object.assign(y, { TrangThai: 'Từ chối', LyDoTuChoi: 'Phòng đã được lập hợp đồng cho khách khác.' });
      });
      return { hd, taiKhoan }; // taiKhoan: { tk, matKhau, coSan } nếu vừa tạo / gắn tài khoản cho người đại diện
    });
  }
  // Xóa hợp đồng lập nhầm (chưa phát sinh hóa đơn, chỉ số, phụ lục)
  function xoaHopDong(id) {
    return tx(() => {
      const hd = get('HopDong', id) || fail('Không tìm thấy hợp đồng.');
      if (!hdDangThue(hd)) fail('Hợp đồng đã thanh lý – không xóa.');
      if (T('HoaDon').some(h => h.MaHopDong === hd.MaHopDong)) fail('Hợp đồng đã có hóa đơn – không xóa, hãy thanh lý.');
      if (T('ChiSoDienNuoc').some(c => c.MaHopDong === hd.MaHopDong)) fail('Hợp đồng đã ghi chỉ số – không xóa, hãy thanh lý.');
      if (T('PhuLucHopDong').some(x => x.MaHopDong === hd.MaHopDong)) fail('Hợp đồng đã có phụ lục – không xóa, hãy thanh lý.');
      removeWhere('NguoiO', n => n.MaHopDong === hd.MaHopDong);
      removeWhere('PhongDichVu', x => x.MaHopDong === hd.MaHopDong);
      get('PhongTro', hd.MaPhong).TrangThai = 'Trống';
      remove('HopDong', id);
    });
  }

  /* ======================= PHỤ LỤC ======================= */
  // Đổi số lượng 1 dịch vụ từ ngày hiệu lực: đóng dòng cũ, mở dòng mới (giữ lịch sử)
  function doiSoLuongDV(row, sl, ngay, ghiChu) {
    if (row.NgayBatDau >= ngay) {
      if (sl > 0) Object.assign(row, { SoLuong: sl, GhiChu: ghiChu || row.GhiChu }); else remove('PhongDichVu', row.MaPDV);
      return;
    }
    row.NgayKetThuc = addDays(ngay, -1);
    if (sl > 0) insert('PhongDichVu', { MaPhong: row.MaPhong, MaDV: row.MaDV, SoLuong: sl, NgayBatDau: ngay, NgayKetThuc: null, GhiChu: ghiChu || null, MaHopDong: row.MaHopDong });
  }
  function dongBoTheoNguoi(hd, soNguoi, ngay, ghiChu) {
    dvHopDong(hd, ngay).forEach(r => {
      const dv = get('DichVu', r.MaDV);
      if (dv.DonViTinh === 'người/tháng' && r.SoLuong !== soNguoi) doiSoLuongDV(r, soNguoi, ngay, ghiChu);
    });
  }

  // Lập phụ lục: trả về nội dung cũ / mới (tự sinh) và hàm áp dụng thay đổi.
  // Giao diện gọi hàm này để xem trước; lapPhuLuc() gọi lại để ghi thật.
  function phuLucDuKien(maHD, d) {
    const hd = get('HopDong', maHD) || fail('Không tìm thấy hợp đồng.');
    if (!hdDangThue(hd)) fail('Hợp đồng đã thanh lý – không lập phụ lục.');
    // Hợp đồng chưa tới ngày bắt đầu: thay đổi áp dụng từ ngày bắt đầu
    const ngay = maxDate(d.NgayHieuLuc || today(), hd.NgayBatDau);
    const p = get('PhongTro', hd.MaPhong);
    const r = { cu: '', moi: '', apply: null };
    const kmText = pct => (pct ? `khuyến mãi −${pct}%` : 'không khuyến mãi');
    switch (d.LoaiThayDoi) {
      case 'Gia hạn hợp đồng': {
        const n = +d.SoThangGiaHan;
        if (!(n > 0)) fail('Chọn số tháng gia hạn.');
        const tong = hd.ThoiHanThang + n, ketThuc = addMonths(hd.NgayKetThuc, n);
        const best = kmHopLe(tong)[0];
        const doiKM = best && best.PhanTramGiam > (hd.PhanTramGiam || 0);
        r.cu = `Thời hạn ${hd.ThoiHanThang} tháng, kết thúc ${fmtDate(hd.NgayKetThuc)}; ${kmText(hd.PhanTramGiam)}`;
        r.moi = `Thời hạn ${tong} tháng (gia hạn thêm ${n} tháng), kết thúc ${fmtDate(ketThuc)}; ` +
          (doiKM ? `đổi sang “${best.TenKM}” −${best.PhanTramGiam}% từ ${fmtDate(ngay)}` : kmText(hd.PhanTramGiam) + ' (giữ nguyên)');
        r.ketThucMoi = ketThuc; r.kmMoi = doiKM ? best : null;
        r.apply = () => { hd.ThoiHanThang = tong; hd.NgayKetThuc = ketThuc; if (doiKM) { hd.MaKM = best.MaKM; hd.PhanTramGiam = best.PhanTramGiam; } };
        break;
      }
      case 'Điều chỉnh giá thuê': {
        if (d.GiaThueMoi === '' || d.GiaThueMoi == null) fail('Nhập giá thuê mới.');
        const g = +d.GiaThueMoi;
        if (!(g >= 0)) fail('Giá thuê không hợp lệ.');
        if (g === hd.GiaThue) fail('Giá mới trùng giá hiện tại.');
        r.cu = `Giá thuê ${fmtMoney(hd.GiaThue)}/tháng`;
        r.moi = `Giá thuê ${fmtMoney(g)}/tháng`;
        r.apply = () => { hd.GiaThue = g; };
        break;
      }
      case 'Thay đổi người đại diện': {
        const cu = get('KhachThue', hd.MaDaiDien);
        let moi = null, taoMoi = null;
        if (d.MaDaiDienMoi === 'moi') {
          const cccd = (d.CCCDDaiDienMoi || '').trim();
          if (!(d.HoTenDaiDienMoi || '').trim()) fail('Nhập họ tên người đại diện mới.');
          if (!/^\d{12}$/.test(cccd)) fail('CCCD người đại diện mới gồm 12 chữ số.');
          moi = T('KhachThue').find(k => k.CCCD === cccd) || null;
          if (!moi) taoMoi = { HoTen: d.HoTenDaiDienMoi.trim(), CCCD: cccd };
        } else {
          moi = get('KhachThue', d.MaDaiDienMoi) || fail('Chọn người đại diện mới.');
        }
        if (moi && moi.MaKhachThue === hd.MaDaiDien) fail('Người này đang là đại diện.');
        if (moi) { const h2 = hdDaiDien(moi.MaKhachThue); if (h2 && h2 !== hd) fail(`${moi.HoTen} đang đứng tên ${ma.hd(h2.MaHopDong)}.`); }
        let tk = null;
        if ((d.TaiKhoanDaiDienMoi || '').trim()) {
          tk = timTaiKhoan(d.TaiKhoanDaiDienMoi) || fail('Không tìm thấy tài khoản “' + d.TaiKhoanDaiDienMoi + '”.');
          if (tk.MaVaiTro !== ROLE.KHACH) fail('Chỉ liên kết được tài khoản vai trò Khách.');
          const k2 = T('KhachThue').find(k => k.MaTaiKhoan === tk.MaTaiKhoan);
          if (k2 && k2 !== moi) fail(`Tài khoản này đã gắn với hồ sơ ${k2.HoTen}.`);
        }
        const ten = moi ? moi.HoTen : taoMoi.HoTen;
        r.cu = `Người đại diện: ${cu.HoTen} (CCCD ${cu.CCCD})`;
        r.moi = `Người đại diện: ${ten} (CCCD ${moi ? moi.CCCD : taoMoi.CCCD})` + (tk ? ` · tài khoản ${tk.SoDienThoai}` : '');
        r.apply = () => {
          if (!moi) moi = insert('KhachThue', { MaTaiKhoan: null, HoTen: taoMoi.HoTen, NgaySinh: null, GioiTinh: null, CCCD: taoMoi.CCCD, SoDienThoai: null, Email: null, QueQuan: null, GhiChu: null });
          if (tk && !moi.MaTaiKhoan) moi.MaTaiKhoan = tk.MaTaiKhoan;
          hd.MaDaiDien = moi.MaKhachThue;
        };
        break;
      }
      case 'Thay đổi người ở': {
        const dang = nguoiO(hd, ngay);
        const ds = dang.map(n => get('KhachThue', n.MaKhachThue));
        const moTa = arr => arr.map(x => x.HoTen).join(', ') + ` (${arr.length} người)`;
        r.cu = moTa(ds);
        if (d.KieuNguoiO === 'roi') {
          const no = get('NguoiO', d.MaNguoiORoi);
          if (!no || no.MaHopDong !== hd.MaHopDong || !dang.includes(no)) fail('Chọn người rời đi.');
          if (dang.length <= 1) fail('Phòng phải còn ít nhất 1 người. Nếu trả phòng, hãy thanh lý hợp đồng.');
          if (ngay < no.NgayVao) fail('Ngày rời không được trước ngày vào ở.');
          const conLai = ds.filter(k => k.MaKhachThue !== no.MaKhachThue);
          r.moi = moTa(conLai) + ` – ${get('KhachThue', no.MaKhachThue).HoTen} rời đi`;
          r.apply = so => { no.NgayRa = ngay; no.GhiChu = 'Rời đi theo ' + ma.pl(so); dongBoTheoNguoi(hd, conLai.length, ngay, ma.pl(so)); };
        } else {
          if (dang.length >= p.SoNguoiToiDa) fail(`Phòng đã đủ ${p.SoNguoiToiDa} người.`);
          const cccd = (d.CCCDNguoiO || '').trim();
          if (!/^\d{12}$/.test(cccd)) fail('Nhập CCCD người ở mới (12 chữ số) – gõ SĐT để tìm khách đã có hồ sơ / tài khoản.');
          let k = T('KhachThue').find(x => x.CCCD === cccd) || null;
          if (!k && !(d.HoTenNguoiO || '').trim()) fail('Nhập họ tên người ở mới.');
          if (k) {
            if (T('NguoiO').some(n => n.MaHopDong === hd.MaHopDong && n.MaKhachThue === k.MaKhachThue)) fail(`${k.HoTen} đã có tên trong hợp đồng này.`);
            const h2 = ktDangO(k.MaKhachThue);
            if (h2) fail(`${k.HoTen} đang ở phòng ${tenPhong(h2.MaPhong)}.`);
          }
          const ten = k ? k.HoTen : d.HoTenNguoiO.trim();
          r.moi = moTa([...ds, { HoTen: ten }]);
          r.apply = so => {
            if (!k) k = layHoacTaoKhach({ HoTen: ten, CCCD: cccd, SoDienThoai: d.SDTNguoiO });
            insert('NguoiO', { MaHopDong: hd.MaHopDong, MaKhachThue: k.MaKhachThue, NgayVao: ngay, NgayRa: null, GhiChu: 'Theo ' + ma.pl(so) });
            dongBoTheoNguoi(hd, ds.length + 1, ngay, ma.pl(so));
          };
        }
        break;
      }
      case 'Thay đổi dịch vụ': {
        const dvCo = T('DichVu').filter(x => x.LoaiDichVu === 'Cố định');
        const hien = dvHopDong(hd, ngay);
        const slHien = id => (hien.find(x => x.MaDV === id) || {}).SoLuong || 0;
        const moiSL = d.dichVu || {};
        const doi = dvCo.filter(x => (x.MaDV in moiSL) && moiSL[x.MaDV] !== '' && +moiSL[x.MaDV] !== slHien(x.MaDV));
        if (!doi.length) fail('Chưa thay đổi số lượng dịch vụ nào.');
        doi.forEach(x => {
          if (+moiSL[x.MaDV] < 0) fail('Số lượng không âm.');
          if (!slHien(x.MaDV) && x.TrangThai !== 'Đang áp dụng') fail(`Dịch vụ ${x.TenDV} đã ngừng áp dụng – không đăng ký mới.`);
        });
        const moTa = f => dvCo.map(x => [x, f(x)]).filter(([, n]) => n > 0).map(([x, n]) => `${x.TenDV} ×${n}`).join(', ') || '(không có)';
        r.cu = moTa(x => slHien(x.MaDV));
        r.moi = moTa(x => (doi.includes(x) ? +moiSL[x.MaDV] : slHien(x.MaDV)));
        r.apply = so => doi.forEach(x => {
          const row = hien.find(y => y.MaDV === x.MaDV), n = +moiSL[x.MaDV];
          if (row) doiSoLuongDV(row, n, ngay, ma.pl(so));
          else insert('PhongDichVu', { MaPhong: hd.MaPhong, MaDV: x.MaDV, SoLuong: n, NgayBatDau: ngay, NgayKetThuc: null, GhiChu: ma.pl(so), MaHopDong: hd.MaHopDong });
        });
        break;
      }
      case 'Thay đổi điều khoản': {
        const t = (d.DieuKhoanMoi || '').trim();
        if (!t) fail('Nhập nội dung điều khoản sửa đổi / bổ sung.');
        r.cu = '(điều khoản hiện hành của hợp đồng)';
        r.moi = t;
        r.apply = so => { hd.DieuKhoan = (hd.DieuKhoan || '') + `\n[${ma.pl(so)} – hiệu lực ${fmtDate(ngay)}] ${t}`; };
        break;
      }
      default: fail('Chọn loại thay đổi.');
    }
    return r;
  }
  function lapPhuLuc(maHD, d) {
    return tx(() => {
      if (!d.NgayHieuLuc) fail('Nhập ngày hiệu lực.');
      if (d.NgayHieuLuc < today()) fail('Ngày hiệu lực không được trước ngày lập phụ lục.');
      const plan = phuLucDuKien(maHD, d);
      const so = Math.max(0, ...T('PhuLucHopDong').filter(x => x.MaHopDong === +maHD).map(x => x.SoPhuLuc)) + 1;
      plan.apply(so);
      const hd = get('HopDong', maHD);
      hd.TrangThai = hdTrangThai(hd);
      return insert('PhuLucHopDong', { MaHopDong: +maHD, SoPhuLuc: so, NgayLap: today(), NgayHieuLuc: d.NgayHieuLuc, LoaiThayDoi: d.LoaiThayDoi, NoiDungCu: plan.cu, NoiDungMoi: plan.moi, LyDo: d.LyDo || null });
    });
  }

  /* ======================= THANH LÝ ======================= */
  // Thanh lý: tính hóa đơn cuối + quyết toán cọc. Giao diện gọi để xem trước khi gõ.
  function thanhLyDuKien(maHD, inp) {
    const hd = get('HopDong', maHD) || fail('Không tìm thấy hợp đồng.');
    if (!hdDangThue(hd)) fail('Hợp đồng đã thanh lý.');
    const ngay = inp.NgayThanhLy || today();
    let [t, n] = kyCua(ngay);
    if (kySo(t, n) < kySo(...kyCua(hd.NgayBatDau))) [t, n] = kyCua(hd.NgayBatDau);
    while (T('HoaDon').some(h => h.MaHopDong === hd.MaHopDong && h.Thang === t && h.Nam === n)) [t, n] = kySau(t, n);
    const cu = chiSoTruoc(hd, t, n);
    const dienMoi = inp.dienMoi === '' || inp.dienMoi == null ? cu.dien : +inp.dienMoi;
    const nuocMoi = inp.nuocMoi === '' || inp.nuocMoi == null ? cu.nuoc : +inp.nuocMoi;
    const loi = [];
    if (ngay < hd.NgayBatDau) loi.push('Ngày trả phòng không được trước ngày bắt đầu hợp đồng.');
    if (dienMoi < cu.dien) loi.push(`Chỉ số điện cuối phải ≥ ${so(cu.dien)}.`);
    if (nuocMoi < cu.nuoc) loi.push(`Chỉ số nước cuối phải ≥ ${so(cu.nuoc)}.`);
    const kwh = Math.max(0, dienMoi - cu.dien), m3 = Math.max(0, nuocMoi - cu.nuoc);
    const dien = dvDien(), nuoc = dvNuoc();
    const lines = [
      { LoaiKhoan: 'Điện', MaDichVu: dien.MaDV, NoiDung: `${so(cu.dien)} → ${so(dienMoi)} (chỉ số lúc trả phòng)`, SoLuong: kwh, DonGia: dien.DonGia, ThanhTien: kwh * dien.DonGia },
      { LoaiKhoan: 'Nước', MaDichVu: nuoc.MaDV, NoiDung: `${so(cu.nuoc)} → ${so(nuocMoi)} (chỉ số lúc trả phòng)`, SoLuong: m3, DonGia: nuoc.DonGia, ThanhTien: m3 * nuoc.DonGia }
    ];
    dvHopDong(hd, ngay < hd.NgayBatDau ? hd.NgayBatDau : ngay).forEach(r => {
      const dv = get('DichVu', r.MaDV);
      if (dv.LoaiDichVu === 'Cố định') lines.push({ LoaiKhoan: 'Dịch vụ', MaDichVu: dv.MaDV, NoiDung: dv.TenDV, SoLuong: r.SoLuong, DonGia: dv.DonGia, ThanhTien: r.SoLuong * dv.DonGia });
    });
    const ngayLe = +inp.ngayLe || 0;
    if (ngayLe > 0) lines.push({ LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: `Tiền phòng các ngày lẻ đến ${fmtDate(ngay)} (theo thỏa thuận)`, SoLuong: 1, DonGia: ngayLe, ThanhTien: ngayLe });
    const huHong = +inp.huHong || 0;
    if (huHong > 0) lines.push({ LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: 'Chi phí hư hỏng' + (inp.ghiChuHuHong ? ': ' + inp.ghiChuHuHong : ''), SoLuong: 1, DonGia: huHong, ThanhTien: huHong });
    const suCoChuaTinh = suCoChuaThu(hd);
    const chon = (inp.suCo || []).map(Number);
    const suCoChon = suCoChuaTinh.filter(s => chon.includes(s.MaSuCo));
    suCoChon.forEach(s => lines.push({ LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: `${ma.sc(s.MaSuCo)} · ${s.TieuDe} (khách chịu)`, SoLuong: 1, DonGia: s.ChiPhiSuaChua, ThanhTien: s.ChiPhiSuaChua, MaSuCo: s.MaSuCo }));
    // Thu hồi khuyến mãi khi trả phòng trước hạn
    const truocHan = ngay < hd.NgayKetThuc;
    const hdns = hoaDonCuaHD(hd.MaHopDong);
    const idHdn = new Set(hdns.map(h => h.MaHoaDon));
    const ct = T('ChiTietHoaDon').filter(c => idHdn.has(c.MaHoaDon));
    const kmChiTiet = ct.filter(c => c.LoaiKhoan === 'Khuyến mãi').map(c => ({
      h: get('HoaDon', c.MaHoaDon), giam: -c.ThanhTien,
      tienPhong: (ct.find(x => x.MaHoaDon === c.MaHoaDon && x.LoaiKhoan === 'Tiền phòng') || {}).ThanhTien || 0
    })).sort((a, b) => kySo(a.h.Thang, a.h.Nam) - kySo(b.h.Thang, b.h.Nam));
    const thuHoi = truocHan ? sum(kmChiTiet, x => x.giam) : 0;
    if (thuHoi > 0) lines.push({ LoaiKhoan: 'Phụ thu', MaDichVu: null, NoiDung: 'Thu hồi khuyến mãi do trả phòng trước hạn', SoLuong: 1, DonGia: thuHoi, ThanhTien: thuHoi });
    const tongCuoi = sum(lines, l => l.ThanhTien);
    const no = hdns.map(h => ({ h, conLai: hdnConLai(h) })).filter(x => x.conLai > 0);
    const noCu = sum(no, x => x.conLai);
    const hoan = hd.TienCoc - noCu - tongCuoi;
    return { hd, ngay, ky: [t, n], cu, dienMoi, nuocMoi, kwh, m3, lines, tongCuoi, no, noCu, coc: hd.TienCoc, truocHan, kmChiTiet, thuHoi, huHong, suCoChuaTinh, suCoChon, hoan, loi };
  }
  function thanhLy(maHD, inp, maNV) {
    return tx(() => {
      const k = thanhLyDuKien(maHD, inp);
      if (k.loi.length) fail(k.loi[0]);
      const hd = k.hd, [t, n] = k.ky;
      const cs = chiSo(hd.MaHopDong, t, n);
      const row = { ChiSoDienCu: k.cu.dien, ChiSoDienMoi: k.dienMoi, ChiSoNuocCu: k.cu.nuoc, ChiSoNuocMoi: k.nuocMoi, NgayGhi: k.ngay };
      if (cs) Object.assign(cs, row); else insert('ChiSoDienNuoc', Object.assign({ MaPhong: hd.MaPhong, Thang: t, Nam: n, MaHopDong: hd.MaHopDong }, row));
      const hdn = ghiHoaDon(hd, t, n, k.lines, { HanThanhToan: maxDate(today(), k.ngay), GhiChu: 'Hóa đơn cuối khi thanh lý ' + ma.hd(hd.MaHopDong) });
      // Trừ dần tiền cọc vào nợ cũ rồi tới hóa đơn cuối
      let coc = hd.TienCoc;
      [...k.no.map(x => x.h), hdn].forEach(h => {
        const tra = Math.min(hdnConLai(h), coc);
        if (tra > 0) {
          insert('ThanhToan', { MaHoaDon: h.MaHoaDon, NgayThanhToan: now(), SoTien: tra, HinhThuc: 'Tiền mặt', GhiChu: 'Trừ vào tiền cọc khi thanh lý ' + ma.hd(hd.MaHopDong), TrangThai: 'Đã xác nhận', AnhMinhChung: null, LyDoTuChoi: null, MaNhanVien: maNV || null });
          coc -= tra; capNhatHoaDon(h);
        }
      });
      Object.assign(hd, { TrangThai: 'Đã thanh lý', NgayThanhLy: k.ngay, TienCocHoan: coc, ChiPhiHuHong: k.huHong || 0 });
      T('NguoiO').forEach(x => { if (x.MaHopDong === hd.MaHopDong && (!x.NgayRa || x.NgayRa > k.ngay)) x.NgayRa = maxDate(k.ngay, x.NgayVao); });
      T('PhongDichVu').forEach(x => { if (x.MaHopDong === hd.MaHopDong && (!x.NgayKetThuc || x.NgayKetThuc > k.ngay)) x.NgayKetThuc = maxDate(k.ngay, x.NgayBatDau); });
      get('PhongTro', hd.MaPhong).TrangThai = 'Trống';
      return { hd, hdn, hoan: coc, thieu: hdnConLai(hdn) };
    });
  }

  Object.assign(_, { lapHopDong, xoaHopDong, phuLucDuKien, lapPhuLuc, thanhLyDuKien, thanhLy });
})(window.__ancuDB);
