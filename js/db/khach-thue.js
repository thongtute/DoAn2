/* =========================================================
   CSDL GIẢ – db/khach-thue.js
   UC-10: hồ sơ khách thuê. Mỗi người = một hồ sơ KhachThue, định danh bằng CCCD.
   Bảng: KhachThue (liên kết TaiKhoan – xem ganTaiKhoan ở tai-khoan.js)
   ========================================================= */
(function (_) {
  'use strict';
  const { ROLE, T, get, insert, tx, fail, ganTaiKhoan, taoTaiKhoanChoKhach } = _;

  function luuKhachThue(d, id) {
    return tx(() => {
      const cccd = (d.CCCD || '').trim();
      if (!(d.HoTen || '').trim()) fail('Nhập họ tên.');
      if (!/^\d{12}$/.test(cccd)) fail('CCCD gồm 12 chữ số.');
      if (T('KhachThue').some(k => k.MaKhachThue !== +id && k.CCCD === cccd)) fail('CCCD đã có trong hồ sơ khách khác.');
      const row = { HoTen: d.HoTen.trim(), GioiTinh: d.GioiTinh || null, NgaySinh: d.NgaySinh || null, CCCD: cccd, SoDienThoai: (d.SoDienThoai || '').replace(/[\s.]/g, '') || null, Email: d.Email || null, QueQuan: d.QueQuan || null, GhiChu: d.GhiChu || null };
      const kt = id ? Object.assign(get('KhachThue', id), row) : insert('KhachThue', Object.assign(row, { MaTaiKhoan: null }));
      const q = (d.TaiKhoanLienKet || '').trim();
      if (q || !d.TaoTaiKhoan) ganTaiKhoan(kt, q);
      const taiKhoan = !kt.MaTaiKhoan && d.TaoTaiKhoan ? taoTaiKhoanChoKhach(kt) : null;
      return { kt, taiKhoan };
    });
  }
  // Tìm hồ sơ theo CCCD (định danh duy nhất); chưa có thì tạo mới.
  // Hồ sơ mới tự gắn với tài khoản khách đã đăng ký nếu trùng số điện thoại.
  function layHoacTaoKhach(info) {
    if (info.MaKhachThue) return get('KhachThue', info.MaKhachThue) || fail('Không tìm thấy hồ sơ khách.');
    const cccd = (info.CCCD || '').trim();
    const sdt = String(info.SoDienThoai || '').replace(/[\s.]/g, '') || null;
    if (!/^\d{12}$/.test(cccd)) fail(`CCCD của ${info.HoTen || 'khách'} phải gồm 12 chữ số (bắt buộc để đăng ký tạm trú).`);
    const cu = T('KhachThue').find(k => k.CCCD === cccd);
    if (cu) { if (!cu.SoDienThoai && sdt) cu.SoDienThoai = sdt; return cu; } // trùng CCCD = cùng một người → dùng lại hồ sơ cũ
    if (!(info.HoTen || '').trim()) fail('Thiếu họ tên khách (CCCD ' + cccd + ').');
    const tk = sdt ? T('TaiKhoan').find(t => t.SoDienThoai === sdt && t.MaVaiTro === ROLE.KHACH && !T('KhachThue').some(k => k.MaTaiKhoan === t.MaTaiKhoan)) : null;
    return insert('KhachThue', {
      MaTaiKhoan: tk ? tk.MaTaiKhoan : null, HoTen: info.HoTen.trim(), NgaySinh: info.NgaySinh || null, GioiTinh: info.GioiTinh || null, CCCD: cccd,
      SoDienThoai: sdt, Email: info.Email || (tk ? tk.Email : null), QueQuan: info.QueQuan || null, GhiChu: null
    });
  }

  Object.assign(_, {
    luuKhachThue,
    layHoacTaoKhach // nội bộ: dùng ở hop-dong.js
  });
})(window.__ancuDB);
