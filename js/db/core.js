/* =========================================================
   CSDL GIẢ CHẠY TRONG TRÌNH DUYỆT – Hệ thống quản lý phòng trọ "An Cư"
   db/core.js – PHẦN LÕI (nạp đầu tiên)

   - Mô phỏng 23 bảng của QuanLyPhongTro.sql. Tên bảng, tên cột giữ nguyên
     để khi làm backend (ASP.NET MVC + SQL Server) chỉ cần thay lớp này.
   - Dữ liệu lưu trong localStorage (khóa "ancu.db"), dùng chung cho mọi trang
     và mọi tab. Mở 2 tab (khách + nhân viên) sẽ thấy dữ liệu đổi theo nhau.
   - Lần đầu mở, hệ thống tự sinh dữ liệu mẫu theo NGÀY HIỆN TẠI của máy
     (kỳ hóa đơn đang làm = tháng trước). "Khôi phục dữ liệu mẫu" = DB.reset().
   - Các hàm nghiệp vụ (lập hợp đồng, lập hóa đơn, thanh lý, phụ lục…) nằm ở
     các file db/*.js theo nhóm use case, tương ứng các phương thức lớp điều
     khiển / dịch vụ phía server. Mỗi hàm chạy trong một "giao dịch" (tx):
     lỗi giữa chừng thì không lưu gì.
   - Cột / bảng đánh dấu [+] là phần bổ sung so với file SQL – đúng những chỗ
     README đã góp ý CSDL còn thiếu.

   File này gồm: hằng số, ngày giờ, định dạng, lưu trữ, giao dịch và các thao
   tác đọc / ghi bản ghi cơ bản (get, insert, remove…).

   Các file db/*.js dùng chung một "kho nội bộ" window.__ancuDB: mỗi file lấy
   hàm cần dùng ở đầu file rồi bổ sung hàm của mình vào kho. db/index.js chọn
   ra các hàm công khai thành window.DB rồi xóa kho, nên mã của trang không gọi
   được hàm nội bộ (T, insert, tx…).
   Thứ tự nạp (file sau dùng hàm của file trước):
     core → truy-van → tai-khoan → yeu-cau-thue → nha-tro → khach-thue
     → danh-muc → hoa-don → hop-dong → su-co → du-lieu-mau → index
   ========================================================= */
(function () {
  'use strict';

  const KEY = 'ancu.db';
  const SESSION_KEY = 'ancu.session';
  const VERSION = 5; // tăng số này khi đổi cấu trúc dữ liệu mẫu → trình duyệt tự sinh lại

  // Khóa chính của từng bảng (IDENTITY)
  const PK = {
    VaiTro: 'MaVaiTro', TaiKhoan: 'MaTaiKhoan', NhanVien: 'MaNhanVien', KhachThue: 'MaKhachThue',
    DayTro: 'MaDayTro', LoaiPhong: 'MaLoaiPhong', PhongTro: 'MaPhong', AnhPhong: 'MaAnh',
    YeuCauThue: 'MaYeuCau', DichVu: 'MaDV', PhongDichVu: 'MaPDV', ChiSoDienNuoc: 'MaChiSo',
    MauHopDong: 'MaMau', KhuyenMai: 'MaKM', HopDong: 'MaHopDong', PhuLucHopDong: 'MaPhuLuc',
    NguoiO: 'MaNguoiO', ThongTinNhanTien: 'MaTTNT', HoaDon: 'MaHoaDon', ChiTietHoaDon: 'MaCTHD',
    ThanhToan: 'MaThanhToan', SuCo: 'MaSuCo', AnhSuCo: 'MaAnh',
    MaXacNhan: 'MaXacNhan' // [+] mã xác nhận quên mật khẩu (README mục 5)
  };

  const ROLE = { KHACH: 1, NHAN_VIEN: 2, CHU_TRO: 3 };
  const TIEN_NGHI = ['Điều hòa', 'Nóng lạnh', 'WC riêng', 'Gác xép', 'Ban công', 'Máy giặt', 'Tủ lạnh', 'Giường tủ'];
  const LOAI_SU_CO = ['Điện', 'Nước', 'Thiết bị', 'Internet', 'Khác'];
  const LOAI_PHU_LUC = ['Gia hạn hợp đồng', 'Điều chỉnh giá thuê', 'Thay đổi người đại diện', 'Thay đổi người ở', 'Thay đổi dịch vụ', 'Thay đổi điều khoản'];
  const TRUONG_MAU = ['TenPhong', 'DienTich', 'SoNguoiToiDa', 'GiaThue', 'TienCoc', 'NgayBatDau', 'NgayKetThuc', 'ThoiHanThang', 'NgayThanhToanHangThang'];

  /* ======================= NGÀY GIỜ (chuỗi ISO theo giờ máy) ======================= */
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => isoOf(new Date());
  const now = () => { const d = new Date(); return `${isoOf(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return isoOf(d); };
  const addMonths = (s, n) => {
    const d = parse(s); const day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return isoOf(d);
  };
  const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000); // a − b (ngày)
  const lastDay = (t, n) => new Date(n, t, 0).getDate();
  const kyDau = (t, n) => `${n}-${pad(t)}-01`;
  const kyCuoi = (t, n) => `${n}-${pad(t)}-${pad(lastDay(t, n))}`;
  const kyCua = s => [+s.slice(5, 7), +s.slice(0, 4)];
  const kyTruoc = (t, n) => (t === 1 ? [12, n - 1] : [t - 1, n]);
  const kySau = (t, n) => (t === 12 ? [1, n + 1] : [t + 1, n]);
  const kySo = (t, n) => n * 12 + t;
  const kyHienTai = () => kyCua(today());
  const maxDate = (a, b) => (a > b ? a : b);

  /* ======================= ĐỊNH DẠNG ======================= */
  const fmtDate = s => { if (!s) return ''; const [y, m, d] = s.slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
  const fmtDT = s => (s ? (s.length > 10 ? s.slice(11, 16) + ' ' : '') + fmtDate(s) : '');
  const so = n => Math.round(+n || 0).toLocaleString('vi-VN');
  const fmtMoney = n => so(n) + ' đ';
  const fmtKy = (t, n) => `${pad(t)}/${n}`;

  // Mã hiển thị = định dạng của khóa IDENTITY (không phải cột riêng)
  const ma = {
    hd: id => 'HĐ-' + pad(id, 4), hdn: id => 'HĐN-' + pad(id, 4), sc: id => 'SC-' + pad(id, 4),
    yc: id => 'YC-' + pad(id, 4), kt: id => 'KT-' + pad(id, 4), nv: id => 'NV-' + pad(id),
    dt: id => 'DT-' + pad(id), lp: id => 'LP-' + pad(id), pl: n => 'PL-' + pad(n), pt: id => 'PT-' + pad(id, 4)
  };

  // "Mã hóa" mật khẩu (mô phỏng – bản thật dùng thuật toán băm an toàn phía server)
  function hash(s) {
    let h = 0x811c9dc5;
    for (const ch of 'ancu|' + String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return 'fnv$' + h.toString(16).padStart(8, '0');
  }

  const fail = msg => { throw new Error(msg); };
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);

  /* ======================= LƯU TRỮ ======================= */
  let data = null;
  let memoryOnly = false;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const o = JSON.parse(raw); if (o && o.v === VERSION && o.t) return o; }
    } catch (e) { /* bỏ qua */ }
    return null;
  }
  function persist() {
    if (memoryOnly) return true;
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
  }
  function fire() { window.dispatchEvent(new CustomEvent('db:change')); }
  function commit() {
    if (!persist()) {
      data = load() || data;
      fail('Bộ nhớ trình duyệt đã đầy (thường do ảnh quá nhiều). Hãy xóa bớt ảnh hoặc khôi phục dữ liệu mẫu.');
    }
    fire();
  }
  // Chạy fn như một giao dịch: lỗi → trả dữ liệu về như cũ
  function tx(fn) {
    const snap = JSON.stringify(data);
    try { const r = fn(); commit(); return r; } catch (e) { data = JSON.parse(snap); throw e; }
  }
  // Xóa trắng: tạo đủ các bảng rỗng (dùng trước khi sinh dữ liệu mẫu)
  function clear() {
    data = { v: VERSION, taoLuc: now(), seq: {}, t: {} };
    Object.keys(PK).forEach(k => { data.t[k] = []; data.seq[k] = 0; });
  }
  // Mở kho: thử localStorage, đọc dữ liệu đã lưu, theo dõi thay đổi từ tab khác.
  // Trả về false nếu chưa có dữ liệu (cần sinh dữ liệu mẫu).
  function open() {
    try { localStorage.setItem('ancu.test', '1'); localStorage.removeItem('ancu.test'); } catch (e) { memoryOnly = true; }
    data = load();
    window.addEventListener('storage', e => {
      if (e.key === KEY) { const d = load(); if (d) { data = d; fire(); } }
    });
    return !!data;
  }

  /* ======================= ĐỌC / GHI BẢN GHI ======================= */
  const T = name => data.t[name];
  function get(t, id) { if (id == null || id === '') return null; const k = PK[t]; return T(t).find(r => r[k] === +id) || null; }
  function insert(t, row) { const r = Object.assign({ [PK[t]]: ++data.seq[t] }, row); T(t).push(r); return r; }
  function remove(t, id) { const k = PK[t]; const i = T(t).findIndex(r => r[k] === +id); if (i >= 0) T(t).splice(i, 1); }
  function removeWhere(t, fn) { data.t[t] = T(t).filter(r => !fn(r)); }

  window.__ancuDB = {
    // hằng số
    SESSION_KEY, PK, ROLE, TIEN_NGHI, LOAI_SU_CO, LOAI_PHU_LUC, TRUONG_MAU,
    // ngày giờ, định dạng, mã
    pad, isoOf, parse, today, now, addDays, addMonths, diffDays, lastDay,
    kyDau, kyCuoi, kyCua, kyTruoc, kySau, kySo, kyHienTai, maxDate,
    fmtDate, fmtDT, so, fmtMoney, fmtKy, ma, hash, fail, sum,
    // lưu trữ
    persist, fire, tx, clear, open,
    memoryOnly: () => memoryOnly, taoLuc: () => data.taoLuc,
    // bản ghi
    T, get, insert, remove, removeWhere
  };
})();
