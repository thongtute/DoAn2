/* =========================================================
   CSDL GIẢ – db/tai-khoan.js
   - Phiên đăng nhập (session, login, logout)
   - UC-01, 02, 03: đăng nhập, đăng ký, đổi / quên mật khẩu, thông tin cá nhân
   - Liên kết tài khoản ↔ hồ sơ khách thuê (dùng ở khách thuê, hợp đồng)
   - UC-21, 22: nhân viên, quản lý tài khoản
   Bảng: TaiKhoan, NhanVien, KhachThue, MaXacNhan [+]
   ========================================================= */
(function (_) {
  'use strict';
  const { SESSION_KEY, ROLE, T, get, insert, tx, fail, hash, today, ma, timTaiKhoan, hdDaiDien } = _;

  /* ======================= PHIÊN ĐĂNG NHẬP ======================= */
  function session() {
    let id = null;
    try { id = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY); } catch (e) { id = window.__ancuSession || null; }
    const tk = id && get('TaiKhoan', +id);
    if (!tk || tk.TrangThai !== 'Hoạt động') return null;
    const nv = T('NhanVien').find(n => n.MaTaiKhoan === tk.MaTaiKhoan) || null;
    const kt = T('KhachThue').find(k => k.MaTaiKhoan === tk.MaTaiKhoan) || null;
    // Quyền "khách thuê" suy ra từ hợp đồng: đang là người đại diện của HĐ chưa thanh lý (README mục 2)
    const hd = kt ? hdDaiDien(kt.MaKhachThue) : null;
    return {
      tk, nv, kt, hd, role: tk.MaVaiTro,
      isOwner: tk.MaVaiTro === ROLE.CHU_TRO,
      isStaff: tk.MaVaiTro === ROLE.NHAN_VIEN || tk.MaVaiTro === ROLE.CHU_TRO,
      isKhach: tk.MaVaiTro === ROLE.KHACH,
      isTenant: !!hd
    };
  }
  function setSession(id, remember) {
    try {
      localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY);
      (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, String(id));
    } catch (e) { window.__ancuSession = id; }
  }
  function logout() { try { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY); } catch (e) { window.__ancuSession = null; } }

  /* ======================= UC-01, 02, 03: TÀI KHOẢN ======================= */
  function login(user, pw, remember) {
    const tk = timTaiKhoan(user);
    if (!tk || tk.MatKhau !== hash(pw)) fail('Tài khoản hoặc mật khẩu không đúng.');
    if (tk.TrangThai !== 'Hoạt động') fail('Tài khoản đã bị khóa. Vui lòng liên hệ chủ trọ.');
    setSession(tk.MaTaiKhoan, remember);
    return tk;
  }
  function kiemTraTrung(sdt, email, boQua) {
    if (!/^0\d{9}$/.test(sdt)) fail('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Email không hợp lệ.');
    if (T('TaiKhoan').some(t => t.MaTaiKhoan !== boQua && t.SoDienThoai === sdt)) fail('Số điện thoại đã được dùng cho tài khoản khác.');
    if (T('TaiKhoan').some(t => t.MaTaiKhoan !== boQua && t.Email.toLowerCase() === email.toLowerCase())) fail('Email đã được dùng cho tài khoản khác.');
  }
  function dangKy(d) {
    return tx(() => {
      const sdt = (d.SoDienThoai || '').replace(/[\s.]/g, ''), email = (d.Email || '').trim();
      if (!d.HoTen) fail('Nhập họ tên.');
      kiemTraTrung(sdt, email);
      if ((d.MatKhau || '').length < 6) fail('Mật khẩu tối thiểu 6 ký tự.');
      if (d.MatKhau !== d.XacNhanMatKhau) fail('Hai lần nhập mật khẩu không khớp.');
      const tk = insert('TaiKhoan', { MaVaiTro: ROLE.KHACH, HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email, MatKhau: hash(d.MatKhau), TrangThai: 'Hoạt động', NgayTao: today() });
      ganHoSoChoTaiKhoan(tk, d); // khách nhập CCCD ngay khi đăng ký (không bắt buộc)
      return tk;
    });
  }
  // Khách tự nhập CCCD → tạo hồ sơ KhachThue gắn với tài khoản, để nhân viên tìm thấy khi lập hợp đồng / thêm người ở.
  // Nếu CCCD đã có hồ sơ (do nhân viên tạo, chưa có tài khoản) thì chỉ tự nhận khi khớp số điện thoại.
  function ganHoSoChoTaiKhoan(tk, d) {
    const cccd = String(d.CCCD || '').trim();
    if (!cccd) return null;
    if (!/^\d{12}$/.test(cccd)) fail('CCCD gồm 12 chữ số.');
    const cu = T('KhachThue').find(k => k.CCCD === cccd);
    if (cu) {
      if (cu.MaTaiKhoan === tk.MaTaiKhoan) return cu;
      if (!cu.MaTaiKhoan && cu.SoDienThoai === tk.SoDienThoai) { cu.MaTaiKhoan = tk.MaTaiKhoan; return cu; }
      fail('CCCD này đã có trong hồ sơ của người khác. Vui lòng liên hệ nhân viên để đối chiếu giấy tờ và liên kết.');
    }
    return insert('KhachThue', {
      MaTaiKhoan: tk.MaTaiKhoan, HoTen: tk.HoTen, NgaySinh: d.NgaySinh || null, GioiTinh: d.GioiTinh || null, CCCD: cccd,
      SoDienThoai: tk.SoDienThoai, Email: tk.Email, QueQuan: d.QueQuan || null, GhiChu: null
    });
  }
  // Gắn hồ sơ khách thuê với tài khoản khách đã đăng ký (q = SĐT hoặc email; rỗng = bỏ liên kết)
  function ganTaiKhoan(kt, q) {
    if (!q) { kt.MaTaiKhoan = null; return; }
    const tk = timTaiKhoan(q) || fail('Không tìm thấy tài khoản “' + q + '”. Khách cần tự đăng ký trước.');
    if (tk.MaVaiTro !== ROLE.KHACH) fail('Chỉ liên kết được tài khoản vai trò Khách.');
    const k2 = T('KhachThue').find(k => k.MaTaiKhoan === tk.MaTaiKhoan && k !== kt);
    if (k2) fail(`Tài khoản này đã gắn với hồ sơ ${k2.HoTen} (${ma.kt(k2.MaKhachThue)}).`);
    kt.MaTaiKhoan = tk.MaTaiKhoan;
  }
  // Nhân viên nhập hồ sơ trực tiếp → tạo luôn tài khoản: đăng nhập bằng SĐT, mật khẩu ban đầu = 6 số cuối CCCD.
  // TaiKhoan.Email NOT NULL: khách chưa có email thì dùng tạm địa chỉ nội bộ, khách tự đổi sau ở "Thông tin cá nhân".
  function taoTaiKhoanChoKhach(kt) {
    if (kt.MaTaiKhoan) return null;
    const sdt = String(kt.SoDienThoai || '').replace(/[\s.]/g, '');
    if (!/^0\d{9}$/.test(sdt)) fail(`Cần số điện thoại 10 chữ số của ${kt.HoTen} để tạo tài khoản đăng nhập.`);
    if (T('TaiKhoan').some(t => t.SoDienThoai === sdt)) { ganTaiKhoan(kt, sdt); return { tk: get('TaiKhoan', kt.MaTaiKhoan), coSan: true }; }
    let email = String(kt.Email || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Email không hợp lệ.');
    if (email && T('TaiKhoan').some(t => t.Email.toLowerCase() === email.toLowerCase())) fail(`Email ${email} đã được dùng cho tài khoản khác.`);
    if (!email) email = `${sdt}@khach.ancu.vn`;
    const matKhau = kt.CCCD.slice(-6);
    const tk = insert('TaiKhoan', { MaVaiTro: ROLE.KHACH, HoTen: kt.HoTen, SoDienThoai: sdt, Email: email, MatKhau: hash(matKhau), TrangThai: 'Hoạt động', NgayTao: today() });
    Object.assign(kt, { MaTaiKhoan: tk.MaTaiKhoan, SoDienThoai: sdt });
    return { tk, matKhau, coSan: false };
  }
  function doiMatKhau(maTK, cu, moi, xacNhan) {
    return tx(() => {
      const tk = get('TaiKhoan', maTK) || fail('Phiên đăng nhập đã hết.');
      if (tk.MatKhau !== hash(cu)) fail('Mật khẩu hiện tại không đúng.');
      if ((moi || '').length < 6) fail('Mật khẩu mới tối thiểu 6 ký tự.');
      if (moi !== xacNhan) fail('Hai lần nhập mật khẩu mới không khớp.');
      if (moi === cu) fail('Mật khẩu mới phải khác mật khẩu hiện tại.');
      tk.MatKhau = hash(moi);
    });
  }
  // BR-02: mã 6 số, dùng 1 lần, hết hạn sau 5 phút
  function guiMaXacNhan(email) {
    return tx(() => {
      const tk = T('TaiKhoan').find(t => t.Email.toLowerCase() === String(email || '').trim().toLowerCase()) || fail('Email này chưa được đăng ký.');
      if (tk.TrangThai !== 'Hoạt động') fail('Tài khoản đã bị khóa. Vui lòng liên hệ chủ trọ.');
      T('MaXacNhan').forEach(m => { if (m.MaTaiKhoan === tk.MaTaiKhoan) m.DaDung = true; });
      const code = String(Math.floor(100000 + Math.random() * 900000));
      insert('MaXacNhan', { MaTaiKhoan: tk.MaTaiKhoan, Ma: code, HetHan: Date.now() + 5 * 60 * 1000, DaDung: false });
      return { code, email: tk.Email };
    });
  }
  function datLaiMatKhau(email, code, moi, xacNhan) {
    return tx(() => {
      const tk = T('TaiKhoan').find(t => t.Email.toLowerCase() === String(email || '').trim().toLowerCase()) || fail('Email không tồn tại.');
      const m = [...T('MaXacNhan')].reverse().find(x => x.MaTaiKhoan === tk.MaTaiKhoan && !x.DaDung);
      if (!m || m.Ma !== String(code).trim()) fail('Mã xác nhận không đúng.');
      if (Date.now() > m.HetHan) fail('Mã xác nhận đã hết hạn – bấm “Gửi lại”.');
      if ((moi || '').length < 6) fail('Mật khẩu mới tối thiểu 6 ký tự.');
      if (moi !== xacNhan) fail('Hai lần nhập mật khẩu không khớp.');
      tk.MatKhau = hash(moi); m.DaDung = true;
    });
  }
  function capNhatCaNhan(maTK, d) {
    return tx(() => {
      const tk = get('TaiKhoan', maTK) || fail('Phiên đăng nhập đã hết.');
      const sdt = (d.SoDienThoai || '').replace(/[\s.]/g, ''), email = (d.Email || '').trim();
      if (!d.HoTen) fail('Nhập họ tên.');
      kiemTraTrung(sdt, email, tk.MaTaiKhoan);
      Object.assign(tk, { HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email });
      // Đồng bộ các cột trùng ở KhachThue / NhanVien (README mục 13)
      const kt = T('KhachThue').find(k => k.MaTaiKhoan === tk.MaTaiKhoan) || ganHoSoChoTaiKhoan(tk, d);
      if (kt) Object.assign(kt, { HoTen: tk.HoTen, SoDienThoai: sdt, Email: email, NgaySinh: d.NgaySinh || kt.NgaySinh, GioiTinh: d.GioiTinh || kt.GioiTinh, QueQuan: d.QueQuan ?? kt.QueQuan });
      const nv = T('NhanVien').find(n => n.MaTaiKhoan === tk.MaTaiKhoan);
      if (nv) Object.assign(nv, { HoTen: tk.HoTen, SoDienThoai: sdt, Email: email });
    });
  }

  /* ======================= UC-21, 22: NHÂN VIÊN, TÀI KHOẢN ======================= */
  function luuNhanVien(d, id) {
    return tx(() => {
      const sdt = (d.SoDienThoai || '').replace(/[\s.]/g, ''), email = (d.Email || '').trim();
      if (!(d.HoTen || '').trim() || !d.NgayVaoLam) fail('Nhập họ tên và ngày vào làm.');
      if (id) {
        const nv = get('NhanVien', id);
        const tk = get('TaiKhoan', nv.MaTaiKhoan);
        kiemTraTrung(sdt, email || tk.Email, tk.MaTaiKhoan);
        Object.assign(nv, { HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email || null, NgayVaoLam: d.NgayVaoLam });
        Object.assign(tk, { HoTen: nv.HoTen, SoDienThoai: sdt, Email: email || tk.Email });
        return nv;
      }
      let tk;
      if (d.KieuTK === 'co') {
        tk = timTaiKhoan(d.TaiKhoanCo) || fail('Không tìm thấy tài khoản “' + (d.TaiKhoanCo || '') + '”.');
        if (tk.MaVaiTro === ROLE.CHU_TRO) fail('Không gắn tài khoản chủ trọ.');
        if (T('NhanVien').some(n => n.MaTaiKhoan === tk.MaTaiKhoan)) fail('Tài khoản đã gắn với nhân viên khác.');
        if (T('KhachThue').some(k => k.MaTaiKhoan === tk.MaTaiKhoan)) fail('Tài khoản đang gắn hồ sơ khách thuê – tạo tài khoản mới cho nhân viên.');
        tk.MaVaiTro = ROLE.NHAN_VIEN;
      } else {
        if (!email) fail('Nhập email để tạo tài khoản đăng nhập.');
        kiemTraTrung(sdt, email);
        if ((d.MatKhau || '').length < 6) fail('Mật khẩu ban đầu tối thiểu 6 ký tự.');
        tk = insert('TaiKhoan', { MaVaiTro: ROLE.NHAN_VIEN, HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email, MatKhau: hash(d.MatKhau), TrangThai: 'Hoạt động', NgayTao: today() });
      }
      return insert('NhanVien', { MaTaiKhoan: tk.MaTaiKhoan, HoTen: d.HoTen.trim(), SoDienThoai: sdt || tk.SoDienThoai, Email: email || tk.Email, NgayVaoLam: d.NgayVaoLam, TrangThai: 'Đang làm' });
    });
  }
  function doiTrangThaiNV(id) {
    return tx(() => {
      const nv = get('NhanVien', id);
      const tk = get('TaiKhoan', nv.MaTaiKhoan);
      if (tk.MaVaiTro === ROLE.CHU_TRO) fail('Không áp dụng cho chủ trọ.');
      if (nv.TrangThai === 'Đang làm') { nv.TrangThai = 'Đã nghỉ'; tk.TrangThai = 'Bị khóa'; } else { nv.TrangThai = 'Đang làm'; tk.TrangThai = 'Hoạt động'; }
      return nv;
    });
  }
  function luuTaiKhoan(d, id) {
    return tx(() => {
      const sdt = (d.SoDienThoai || '').replace(/[\s.]/g, ''), email = (d.Email || '').trim();
      if (!(d.HoTen || '').trim()) fail('Nhập họ tên.');
      kiemTraTrung(sdt, email, id ? +id : undefined);
      if (id) {
        const tk = get('TaiKhoan', id);
        Object.assign(tk, { HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email });
        if (d.MatKhau) { if (d.MatKhau.length < 6) fail('Mật khẩu tối thiểu 6 ký tự.'); tk.MatKhau = hash(d.MatKhau); }
        const nv = T('NhanVien').find(n => n.MaTaiKhoan === tk.MaTaiKhoan);
        if (nv) Object.assign(nv, { HoTen: tk.HoTen, SoDienThoai: sdt, Email: email });
        const kt = T('KhachThue').find(k => k.MaTaiKhoan === tk.MaTaiKhoan);
        if (kt) Object.assign(kt, { HoTen: tk.HoTen, SoDienThoai: sdt, Email: email });
        return tk;
      }
      if ((d.MatKhau || '').length < 6) fail('Mật khẩu ban đầu tối thiểu 6 ký tự.');
      const role = +d.MaVaiTro === ROLE.NHAN_VIEN ? ROLE.NHAN_VIEN : ROLE.KHACH;
      const tk = insert('TaiKhoan', { MaVaiTro: role, HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email, MatKhau: hash(d.MatKhau), TrangThai: 'Hoạt động', NgayTao: today() });
      // NhanVien.MaTaiKhoan NOT NULL → tài khoản nhân viên đi kèm hồ sơ nhân viên (README mục 14)
      if (role === ROLE.NHAN_VIEN) insert('NhanVien', { MaTaiKhoan: tk.MaTaiKhoan, HoTen: tk.HoTen, SoDienThoai: sdt, Email: email, NgayVaoLam: today(), TrangThai: 'Đang làm' });
      return tk;
    });
  }
  function khoaTaiKhoan(id, maTKDangDung) {
    return tx(() => {
      const tk = get('TaiKhoan', id);
      if (tk.MaVaiTro === ROLE.CHU_TRO) fail('Không khóa tài khoản chủ trọ.');
      if (tk.MaTaiKhoan === +maTKDangDung) fail('Không tự khóa tài khoản đang dùng.');
      tk.TrangThai = tk.TrangThai === 'Hoạt động' ? 'Bị khóa' : 'Hoạt động';
      const nv = T('NhanVien').find(n => n.MaTaiKhoan === tk.MaTaiKhoan);
      if (nv && tk.TrangThai === 'Hoạt động' && nv.TrangThai === 'Đã nghỉ') fail('Nhân viên đã nghỉ – vào trang Nhân viên để cho đi làm lại.');
      return tk;
    });
  }

  Object.assign(_, {
    session, login, logout,
    dangKy, doiMatKhau, guiMaXacNhan, datLaiMatKhau, capNhatCaNhan,
    ganTaiKhoan, taoTaiKhoanChoKhach, // nội bộ: dùng ở khach-thue.js, hop-dong.js
    luuNhanVien, doiTrangThaiNV, luuTaiKhoan, khoaTaiKhoan
  });
})(window.__ancuDB);
