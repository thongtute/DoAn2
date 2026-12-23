/* =========================================================
   CSDL GIẢ – db/tai-khoan.js
   - Phiên đăng nhập: session, login, logout
   - Đăng ký, đổi mật khẩu, quên mật khẩu, thông tin cá nhân
   - Liên kết tài khoản với hồ sơ khách thuê
   - Nhân viên và quản lý tài khoản
   Bảng: TaiKhoan, NhanVien, KhachThue, MaXacNhan
   ========================================================= */

/* ======================= PHIÊN ĐĂNG NHẬP ======================= */

// Ai đang đăng nhập? Trả về null nếu chưa đăng nhập.
DB.session = function () {
  let id = null;
  try {
    id = sessionStorage.getItem(DB.SESSION_KEY) || localStorage.getItem(DB.SESSION_KEY);
  } catch (e) {
    id = window.__ancuSession || null;
  }
  const tk = id ? DB.get('TaiKhoan', +id) : null;
  if (!tk || tk.TrangThai !== 'Hoạt động') return null;

  const nv = DB.find('NhanVien', function (n) { return n.MaTaiKhoan === tk.MaTaiKhoan; });
  const kt = DB.find('KhachThue', function (k) { return k.MaTaiKhoan === tk.MaTaiKhoan; });
  // Khách thuê = đang đứng tên đại diện của hợp đồng chưa thanh lý
  const hd = kt ? DB.hdDaiDien(kt.MaKhachThue) : null;
  return {
    tk: tk,
    nv: nv,
    kt: kt,
    hd: hd,
    role: tk.MaVaiTro,
    isOwner: tk.MaVaiTro === DB.ROLE.CHU_TRO,
    isStaff: tk.MaVaiTro === DB.ROLE.NHAN_VIEN || tk.MaVaiTro === DB.ROLE.CHU_TRO,
    isKhach: tk.MaVaiTro === DB.ROLE.KHACH,
    isTenant: !!hd
  };
};

// Ghi nhớ phiên: remember = true thì lưu lâu dài, false thì chỉ trong tab này
DB.setSession = function (id, remember) {
  try {
    localStorage.removeItem(DB.SESSION_KEY);
    sessionStorage.removeItem(DB.SESSION_KEY);
    const kho = remember ? localStorage : sessionStorage;
    kho.setItem(DB.SESSION_KEY, String(id));
  } catch (e) {
    window.__ancuSession = id;
  }
};

DB.logout = function () {
  try {
    localStorage.removeItem(DB.SESSION_KEY);
    sessionStorage.removeItem(DB.SESSION_KEY);
  } catch (e) {
    window.__ancuSession = null;
  }
};

// Đăng nhập: sai tài khoản/mật khẩu hoặc bị khóa thì báo lỗi
DB.login = function (user, pw, remember) {
  const tk = DB.timTaiKhoan(user);
  if (!tk || tk.MatKhau !== DB.hash(pw)) DB.fail('Tài khoản hoặc mật khẩu không đúng.');
  if (tk.TrangThai !== 'Hoạt động') DB.fail('Tài khoản đã bị khóa. Vui lòng liên hệ chủ trọ.');
  DB.setSession(tk.MaTaiKhoan, remember);
  return tk;
};

/* ======================= TÀI KHOẢN KHÁCH ======================= */

// Kiểm tra số điện thoại và email có hợp lệ, có bị trùng không (boQua = mã tài khoản đang sửa)
DB.kiemTraTrung = function (sdt, email, boQua) {
  if (!/^0\d{9}$/.test(sdt)) DB.fail('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) DB.fail('Email không hợp lệ.');
  const dsTK = DB.T('TaiKhoan');
  for (let i = 0; i < dsTK.length; i++) {
    if (dsTK[i].MaTaiKhoan !== boQua && dsTK[i].SoDienThoai === sdt) DB.fail('Số điện thoại đã được dùng cho tài khoản khác.');
  }
  for (let i = 0; i < dsTK.length; i++) {
    if (dsTK[i].MaTaiKhoan !== boQua && dsTK[i].Email.toLowerCase() === email.toLowerCase()) DB.fail('Email đã được dùng cho tài khoản khác.');
  }
};

// Khách tự đăng ký tài khoản
DB.dangKy = function (d) {
  return DB.tx(function () {
    const sdt = (d.SoDienThoai || '').replace(/[\s.]/g, '');
    const email = (d.Email || '').trim();
    if (!d.HoTen) DB.fail('Nhập họ tên.');
    DB.kiemTraTrung(sdt, email);
    if ((d.MatKhau || '').length < 6) DB.fail('Mật khẩu tối thiểu 6 ký tự.');
    if (d.MatKhau !== d.XacNhanMatKhau) DB.fail('Hai lần nhập mật khẩu không khớp.');
    const tk = DB.insert('TaiKhoan', {
      MaVaiTro: DB.ROLE.KHACH, HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email,
      MatKhau: DB.hash(d.MatKhau), TrangThai: 'Hoạt động', NgayTao: DB.today()
    });
    // Khách có thể nhập CCCD ngay khi đăng ký (không bắt buộc)
    DB.ganHoSoChoTaiKhoan(tk, d);
    return tk;
  });
};

// Khách nhập CCCD → tạo hồ sơ khách thuê gắn với tài khoản.
// Nếu CCCD đã có hồ sơ do nhân viên tạo (chưa có tài khoản) thì chỉ gắn khi khớp số điện thoại.
DB.ganHoSoChoTaiKhoan = function (tk, d) {
  const cccd = String(d.CCCD || '').trim();
  if (!cccd) return null;
  if (!/^\d{12}$/.test(cccd)) DB.fail('CCCD gồm 12 chữ số.');
  const cu = DB.find('KhachThue', function (k) { return k.CCCD === cccd; });
  if (cu) {
    if (cu.MaTaiKhoan === tk.MaTaiKhoan) return cu;
    if (!cu.MaTaiKhoan && cu.SoDienThoai === tk.SoDienThoai) {
      cu.MaTaiKhoan = tk.MaTaiKhoan;
      return cu;
    }
    DB.fail('CCCD này đã có trong hồ sơ của người khác. Vui lòng liên hệ nhân viên để đối chiếu giấy tờ và liên kết.');
  }
  return DB.insert('KhachThue', {
    MaTaiKhoan: tk.MaTaiKhoan, HoTen: tk.HoTen, NgaySinh: d.NgaySinh || null, GioiTinh: d.GioiTinh || null,
    CCCD: cccd, SoDienThoai: tk.SoDienThoai, Email: tk.Email, QueQuan: d.QueQuan || null, GhiChu: null
  });
};

// Gắn hồ sơ khách thuê với tài khoản khách đã đăng ký.
// q = số điện thoại hoặc email; q rỗng = bỏ liên kết.
DB.ganTaiKhoan = function (kt, q) {
  if (!q) {
    kt.MaTaiKhoan = null;
    return;
  }
  const tk = DB.timTaiKhoan(q);
  if (!tk) DB.fail('Không tìm thấy tài khoản “' + q + '”. Khách cần tự đăng ký trước.');
  if (tk.MaVaiTro !== DB.ROLE.KHACH) DB.fail('Chỉ liên kết được tài khoản vai trò Khách.');
  const k2 = DB.find('KhachThue', function (k) { return k.MaTaiKhoan === tk.MaTaiKhoan && k !== kt; });
  if (k2) DB.fail('Tài khoản này đã gắn với hồ sơ ' + k2.HoTen + ' (' + DB.ma.kt(k2.MaKhachThue) + ').');
  kt.MaTaiKhoan = tk.MaTaiKhoan;
};

// Nhân viên nhập hồ sơ khách → tạo luôn tài khoản đăng nhập bằng SĐT.
// Mật khẩu ban đầu = 6 số cuối CCCD. Không có email thì dùng địa chỉ tạm.
DB.taoTaiKhoanChoKhach = function (kt) {
  if (kt.MaTaiKhoan) return null;
  const sdt = String(kt.SoDienThoai || '').replace(/[\s.]/g, '');
  if (!/^0\d{9}$/.test(sdt)) DB.fail('Cần số điện thoại 10 chữ số của ' + kt.HoTen + ' để tạo tài khoản đăng nhập.');
  if (DB.find('TaiKhoan', function (t) { return t.SoDienThoai === sdt; })) {
    DB.ganTaiKhoan(kt, sdt);
    return { tk: DB.get('TaiKhoan', kt.MaTaiKhoan), coSan: true };
  }
  let email = String(kt.Email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) DB.fail('Email không hợp lệ.');
  if (email && DB.find('TaiKhoan', function (t) { return t.Email.toLowerCase() === email.toLowerCase(); })) {
    DB.fail('Email ' + email + ' đã được dùng cho tài khoản khác.');
  }
  if (!email) email = sdt + '@khach.ancu.vn';
  const matKhau = kt.CCCD.slice(-6);
  const tk = DB.insert('TaiKhoan', {
    MaVaiTro: DB.ROLE.KHACH, HoTen: kt.HoTen, SoDienThoai: sdt, Email: email,
    MatKhau: DB.hash(matKhau), TrangThai: 'Hoạt động', NgayTao: DB.today()
  });
  kt.MaTaiKhoan = tk.MaTaiKhoan;
  kt.SoDienThoai = sdt;
  return { tk: tk, matKhau: matKhau, coSan: false };
};

// Đổi mật khẩu khi đã đăng nhập
DB.doiMatKhau = function (maTK, cu, moi, xacNhan) {
  return DB.tx(function () {
    const tk = DB.get('TaiKhoan', maTK) || DB.fail('Phiên đăng nhập đã hết.');
    if (tk.MatKhau !== DB.hash(cu)) DB.fail('Mật khẩu hiện tại không đúng.');
    if ((moi || '').length < 6) DB.fail('Mật khẩu mới tối thiểu 6 ký tự.');
    if (moi !== xacNhan) DB.fail('Hai lần nhập mật khẩu mới không khớp.');
    if (moi === cu) DB.fail('Mật khẩu mới phải khác mật khẩu hiện tại.');
    tk.MatKhau = DB.hash(moi);
  });
};

// Quên mật khẩu: gửi mã 6 số, dùng một lần, hết hạn sau 5 phút
DB.guiMaXacNhan = function (email) {
  return DB.tx(function () {
    const want = String(email || '').trim().toLowerCase();
    const tk = DB.find('TaiKhoan', function (t) { return t.Email.toLowerCase() === want; });
    if (!tk) DB.fail('Email này chưa được đăng ký.');
    if (tk.TrangThai !== 'Hoạt động') DB.fail('Tài khoản đã bị khóa. Vui lòng liên hệ chủ trọ.');
    // Mã cũ của tài khoản này không dùng được nữa
    DB.T('MaXacNhan').forEach(function (m) {
      if (m.MaTaiKhoan === tk.MaTaiKhoan) m.DaDung = true;
    });
    const code = String(Math.floor(100000 + Math.random() * 900000));
    DB.insert('MaXacNhan', { MaTaiKhoan: tk.MaTaiKhoan, Ma: code, HetHan: Date.now() + 5 * 60 * 1000, DaDung: false });
    return { code: code, email: tk.Email };
  });
};

// Đặt mật khẩu mới bằng mã xác nhận
DB.datLaiMatKhau = function (email, code, moi, xacNhan) {
  return DB.tx(function () {
    const want = String(email || '').trim().toLowerCase();
    const tk = DB.find('TaiKhoan', function (t) { return t.Email.toLowerCase() === want; });
    if (!tk) DB.fail('Email không tồn tại.');
    // Lấy mã mới nhất của tài khoản còn dùng được
    const ds = DB.where('MaXacNhan', function (x) { return x.MaTaiKhoan === tk.MaTaiKhoan && !x.DaDung; });
    const m = ds[ds.length - 1];
    if (!m || m.Ma !== String(code).trim()) DB.fail('Mã xác nhận không đúng.');
    if (Date.now() > m.HetHan) DB.fail('Mã xác nhận đã hết hạn – bấm “Gửi lại”.');
    if ((moi || '').length < 6) DB.fail('Mật khẩu mới tối thiểu 6 ký tự.');
    if (moi !== xacNhan) DB.fail('Hai lần nhập mật khẩu không khớp.');
    tk.MatKhau = DB.hash(moi);
    m.DaDung = true;
  });
};

// Khách sửa thông tin cá nhân; các cột trùng ở hồ sơ khách và nhân viên được cập nhật theo
DB.capNhatCaNhan = function (maTK, d) {
  return DB.tx(function () {
    const tk = DB.get('TaiKhoan', maTK) || DB.fail('Phiên đăng nhập đã hết.');
    const sdt = (d.SoDienThoai || '').replace(/[\s.]/g, '');
    const email = (d.Email || '').trim();
    if (!d.HoTen) DB.fail('Nhập họ tên.');
    DB.kiemTraTrung(sdt, email, tk.MaTaiKhoan);
    tk.HoTen = d.HoTen.trim();
    tk.SoDienThoai = sdt;
    tk.Email = email;

    let kt = DB.find('KhachThue', function (k) { return k.MaTaiKhoan === tk.MaTaiKhoan; });
    if (!kt) kt = DB.ganHoSoChoTaiKhoan(tk, d);
    if (kt) {
      kt.HoTen = tk.HoTen;
      kt.SoDienThoai = sdt;
      kt.Email = email;
      kt.NgaySinh = d.NgaySinh || kt.NgaySinh;
      kt.GioiTinh = d.GioiTinh || kt.GioiTinh;
      kt.QueQuan = d.QueQuan !== undefined && d.QueQuan !== null ? d.QueQuan : kt.QueQuan;
    }
    const nv = DB.find('NhanVien', function (n) { return n.MaTaiKhoan === tk.MaTaiKhoan; });
    if (nv) {
      nv.HoTen = tk.HoTen;
      nv.SoDienThoai = sdt;
      nv.Email = email;
    }
  });
};

/* ======================= NHÂN VIÊN VÀ TÀI KHOẢN (chủ trọ) ======================= */

// Thêm / sửa nhân viên. Thêm mới: có thể gắn tài khoản có sẵn hoặc tạo tài khoản mới.
DB.luuNhanVien = function (d, id) {
  return DB.tx(function () {
    const sdt = (d.SoDienThoai || '').replace(/[\s.]/g, '');
    const email = (d.Email || '').trim();
    if (!(d.HoTen || '').trim() || !d.NgayVaoLam) DB.fail('Nhập họ tên và ngày vào làm.');

    if (id) {
      const nv = DB.get('NhanVien', id);
      const tk = DB.get('TaiKhoan', nv.MaTaiKhoan);
      DB.kiemTraTrung(sdt, email || tk.Email, tk.MaTaiKhoan);
      nv.HoTen = d.HoTen.trim();
      nv.SoDienThoai = sdt;
      nv.Email = email || null;
      nv.NgayVaoLam = d.NgayVaoLam;
      tk.HoTen = nv.HoTen;
      tk.SoDienThoai = sdt;
      tk.Email = email || tk.Email;
      return nv;
    }

    let tk;
    if (d.KieuTK === 'co') {
      // Gắn một tài khoản có sẵn (phải là khách, chưa gắn hồ sơ nhân viên / khách thuê)
      tk = DB.timTaiKhoan(d.TaiKhoanCo);
      if (!tk) DB.fail('Không tìm thấy tài khoản “' + (d.TaiKhoanCo || '') + '”.');
      if (tk.MaVaiTro === DB.ROLE.CHU_TRO) DB.fail('Không gắn tài khoản chủ trọ.');
      if (DB.find('NhanVien', function (n) { return n.MaTaiKhoan === tk.MaTaiKhoan; })) DB.fail('Tài khoản đã gắn với nhân viên khác.');
      if (DB.find('KhachThue', function (k) { return k.MaTaiKhoan === tk.MaTaiKhoan; })) {
        DB.fail('Tài khoản đang gắn hồ sơ khách thuê – tạo tài khoản mới cho nhân viên.');
      }
      tk.MaVaiTro = DB.ROLE.NHAN_VIEN;
    } else {
      if (!email) DB.fail('Nhập email để tạo tài khoản đăng nhập.');
      DB.kiemTraTrung(sdt, email);
      if ((d.MatKhau || '').length < 6) DB.fail('Mật khẩu ban đầu tối thiểu 6 ký tự.');
      tk = DB.insert('TaiKhoan', {
        MaVaiTro: DB.ROLE.NHAN_VIEN, HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email,
        MatKhau: DB.hash(d.MatKhau), TrangThai: 'Hoạt động', NgayTao: DB.today()
      });
    }
    return DB.insert('NhanVien', {
      MaTaiKhoan: tk.MaTaiKhoan, HoTen: d.HoTen.trim(), SoDienThoai: sdt || tk.SoDienThoai,
      Email: email || tk.Email, NgayVaoLam: d.NgayVaoLam, TrangThai: 'Đang làm'
    });
  });
};

// Cho nhân viên nghỉ việc hoặc đi làm lại (nghỉ việc thì khóa tài khoản)
DB.doiTrangThaiNV = function (id) {
  return DB.tx(function () {
    const nv = DB.get('NhanVien', id);
    const tk = DB.get('TaiKhoan', nv.MaTaiKhoan);
    if (tk.MaVaiTro === DB.ROLE.CHU_TRO) DB.fail('Không áp dụng cho chủ trọ.');
    if (nv.TrangThai === 'Đang làm') {
      nv.TrangThai = 'Đã nghỉ';
      tk.TrangThai = 'Bị khóa';
    } else {
      nv.TrangThai = 'Đang làm';
      tk.TrangThai = 'Hoạt động';
    }
    return nv;
  });
};

// Thêm / sửa tài khoản. Thêm mới vai trò nhân viên thì tạo luôn hồ sơ nhân viên.
DB.luuTaiKhoan = function (d, id) {
  return DB.tx(function () {
    const sdt = (d.SoDienThoai || '').replace(/[\s.]/g, '');
    const email = (d.Email || '').trim();
    if (!(d.HoTen || '').trim()) DB.fail('Nhập họ tên.');
    DB.kiemTraTrung(sdt, email, id ? +id : undefined);

    if (id) {
      const tk = DB.get('TaiKhoan', id);
      tk.HoTen = d.HoTen.trim();
      tk.SoDienThoai = sdt;
      tk.Email = email;
      if (d.MatKhau) {
        if (d.MatKhau.length < 6) DB.fail('Mật khẩu tối thiểu 6 ký tự.');
        tk.MatKhau = DB.hash(d.MatKhau);
      }
      const nv = DB.find('NhanVien', function (n) { return n.MaTaiKhoan === tk.MaTaiKhoan; });
      if (nv) {
        nv.HoTen = tk.HoTen;
        nv.SoDienThoai = sdt;
        nv.Email = email;
      }
      const kt = DB.find('KhachThue', function (k) { return k.MaTaiKhoan === tk.MaTaiKhoan; });
      if (kt) {
        kt.HoTen = tk.HoTen;
        kt.SoDienThoai = sdt;
        kt.Email = email;
      }
      return tk;
    }

    if ((d.MatKhau || '').length < 6) DB.fail('Mật khẩu ban đầu tối thiểu 6 ký tự.');
    const vaiTro = +d.MaVaiTro === DB.ROLE.NHAN_VIEN ? DB.ROLE.NHAN_VIEN : DB.ROLE.KHACH;
    const tk = DB.insert('TaiKhoan', {
      MaVaiTro: vaiTro, HoTen: d.HoTen.trim(), SoDienThoai: sdt, Email: email,
      MatKhau: DB.hash(d.MatKhau), TrangThai: 'Hoạt động', NgayTao: DB.today()
    });
    // Tài khoản nhân viên phải có hồ sơ nhân viên đi kèm
    if (vaiTro === DB.ROLE.NHAN_VIEN) {
      DB.insert('NhanVien', {
        MaTaiKhoan: tk.MaTaiKhoan, HoTen: tk.HoTen, SoDienThoai: sdt, Email: email,
        NgayVaoLam: DB.today(), TrangThai: 'Đang làm'
      });
    }
    return tk;
  });
};

// Khóa / mở khóa tài khoản. Không khóa chủ trọ hoặc chính mình.
DB.khoaTaiKhoan = function (id, maTKDangDung) {
  return DB.tx(function () {
    const tk = DB.get('TaiKhoan', id);
    if (tk.MaVaiTro === DB.ROLE.CHU_TRO) DB.fail('Không khóa tài khoản chủ trọ.');
    if (tk.MaTaiKhoan === +maTKDangDung) DB.fail('Không tự khóa tài khoản đang dùng.');
    tk.TrangThai = tk.TrangThai === 'Hoạt động' ? 'Bị khóa' : 'Hoạt động';
    const nv = DB.find('NhanVien', function (n) { return n.MaTaiKhoan === tk.MaTaiKhoan; });
    if (nv && tk.TrangThai === 'Hoạt động' && nv.TrangThai === 'Đã nghỉ') {
      DB.fail('Nhân viên đã nghỉ – vào trang Nhân viên để cho đi làm lại.');
    }
    return tk;
  });
};
