/* =========================================================
   CSDL GIẢ – db/khach-thue.js
   Hồ sơ khách thuê. Mỗi người là một hồ sơ, định danh bằng CCCD.
   Bảng: KhachThue (liên kết với TaiKhoan qua ganTaiKhoan)
   ========================================================= */

// Thêm hoặc sửa hồ sơ khách. Có thể gắn tài khoản hoặc tạo tài khoản đăng nhập.
DB.luuKhachThue = function (d, id) {
  return DB.tx(function () {
    const cccd = (d.CCCD || '').trim();
    if (!(d.HoTen || '').trim()) DB.fail('Nhập họ tên.');
    if (!/^\d{12}$/.test(cccd)) DB.fail('CCCD gồm 12 chữ số.');
    const trung = DB.find('KhachThue', function (k) { return k.MaKhachThue !== +id && k.CCCD === cccd; });
    if (trung) DB.fail('CCCD đã có trong hồ sơ khách khác.');
    const row = {
      HoTen: d.HoTen.trim(), GioiTinh: d.GioiTinh || null, NgaySinh: d.NgaySinh || null, CCCD: cccd,
      SoDienThoai: (d.SoDienThoai || '').replace(/[\s.]/g, '') || null,
      Email: d.Email || null, QueQuan: d.QueQuan || null, GhiChu: d.GhiChu || null
    };
    let kt;
    if (id) {
      kt = Object.assign(DB.get('KhachThue', id), row);
    } else {
      row.MaTaiKhoan = null;
      kt = DB.insert('KhachThue', row);
    }
    const q = (d.TaiKhoanLienKet || '').trim();
    if (q || !d.TaoTaiKhoan) DB.ganTaiKhoan(kt, q);
    let taiKhoan = null;
    if (!kt.MaTaiKhoan && d.TaoTaiKhoan) taiKhoan = DB.taoTaiKhoanChoKhach(kt);
    return { kt: kt, taiKhoan: taiKhoan };
  });
};

// Tìm hồ sơ theo CCCD (duy nhất). Chưa có thì tạo mới.
// Hồ sơ mới tự gắn với tài khoản khách nếu trùng số điện thoại.
// info: { MaKhachThue?, HoTen, CCCD, SoDienThoai, NgaySinh, GioiTinh, Email, QueQuan }
DB.layHoacTaoKhach = function (info) {
  if (info.MaKhachThue) return DB.get('KhachThue', info.MaKhachThue) || DB.fail('Không tìm thấy hồ sơ khách.');

  const cccd = (info.CCCD || '').trim();
  const sdt = String(info.SoDienThoai || '').replace(/[\s.]/g, '') || null;
  if (!/^\d{12}$/.test(cccd)) {
    const ten = info.HoTen || 'khách';
    DB.fail('CCCD của ' + ten + ' phải gồm 12 chữ số (bắt buộc để đăng ký tạm trú).');
  }

  // Cùng CCCD = cùng một người → dùng lại hồ sơ cũ
  const cu = DB.find('KhachThue', function (k) { return k.CCCD === cccd; });
  if (cu) {
    if (!cu.SoDienThoai && sdt) cu.SoDienThoai = sdt;
    return cu;
  }

  if (!(info.HoTen || '').trim()) DB.fail('Thiếu họ tên khách (CCCD ' + cccd + ').');

  // Tài khoản khách đã đăng ký với số này và chưa gắn hồ sơ nào thì gắn luôn
  let tk = null;
  if (sdt) {
    tk = DB.find('TaiKhoan', function (t) {
      if (t.SoDienThoai !== sdt || t.MaVaiTro !== DB.ROLE.KHACH) return false;
      return !DB.find('KhachThue', function (k) { return k.MaTaiKhoan === t.MaTaiKhoan; });
    });
  }
  let email = info.Email || null;
  if (!email && tk) email = tk.Email;
  return DB.insert('KhachThue', {
    MaTaiKhoan: tk ? tk.MaTaiKhoan : null, HoTen: info.HoTen.trim(), NgaySinh: info.NgaySinh || null,
    GioiTinh: info.GioiTinh || null, CCCD: cccd, SoDienThoai: sdt, Email: email,
    QueQuan: info.QueQuan || null, GhiChu: null
  });
};
