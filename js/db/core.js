/* =========================================================
   CSDL GIẢ CHẠY TRONG TRÌNH DUYỆT – An Cư
   db/core.js – PHẦN LÕI (nạp đầu tiên)

   - Mọi hàm nghiệp vụ gắn vào biến chung DB (window.DB).
   - Dữ liệu lưu trong localStorage, khóa "ancu.db".
   - Hàm nghiệp vụ chạy trong tx(): lỗi giữa chừng thì không lưu gì.
   - Thứ tự nạp: core → truy-van → tai-khoan → yeu-cau-thue → nha-tro
     → khach-thue → danh-muc → hoa-don → hop-dong → su-co → du-lieu-mau → index
   ========================================================= */
window.DB = {};

DB.KEY = 'ancu.db';
DB.SESSION_KEY = 'ancu.session';
DB.VERSION = 10; // tăng số này khi đổi cấu trúc dữ liệu mẫu

// Khóa chính của từng bảng
DB.PK = {
  VaiTro: 'MaVaiTro', TaiKhoan: 'MaTaiKhoan', NhanVien: 'MaNhanVien', KhachThue: 'MaKhachThue',
  DayTro: 'MaDayTro', LoaiPhong: 'MaLoaiPhong', PhongTro: 'MaPhong', AnhPhong: 'MaAnh',
  YeuCauThue: 'MaYeuCau', DichVu: 'MaDV', PhongDichVu: 'MaPDV', ChiSoDienNuoc: 'MaChiSo',
  MauHopDong: 'MaMau', KhuyenMai: 'MaKM', HopDong: 'MaHopDong', PhuLucHopDong: 'MaPhuLuc',
  NguoiO: 'MaNguoiO', ThongTinNhanTien: 'MaTTNT', HoaDon: 'MaHoaDon', ChiTietHoaDon: 'MaCTHD',
  ThanhToan: 'MaThanhToan', SuCo: 'MaSuCo', AnhSuCo: 'MaAnh',
  MaXacNhan: 'MaXacNhan'
};

DB.ROLE = { KHACH: 1, NHAN_VIEN: 2, CHU_TRO: 3 };
DB.TIEN_NGHI = ['Điều hòa', 'Nóng lạnh', 'WC riêng', 'Gác xép', 'Ban công', 'Máy giặt', 'Tủ lạnh', 'Giường tủ'];
DB.LOAI_SU_CO = ['Điện', 'Nước', 'Thiết bị', 'Internet', 'Khác'];
DB.LOAI_PHU_LUC = ['Gia hạn hợp đồng', 'Điều chỉnh giá thuê', 'Thay đổi người đại diện', 'Thay đổi người ở', 'Thay đổi dịch vụ', 'Thay đổi điều khoản'];
DB.TRUONG_MAU = ['TenPhong', 'DienTich', 'SoNguoiToiDa', 'GiaThue', 'TienCoc', 'NgayBatDau', 'NgayKetThuc', 'ThoiHanThang', 'NgayThanhToanHangThang'];

/* ======================= LỖI VÀ TIỆN ÍCH ======================= */
DB.fail = function (msg) {
  throw new Error(msg);
};

// Cộng dồn: DB.sum(mang) hoặc DB.sum(mang, hamLayGiaTri)
DB.sum = function (arr, f) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) {
    s += f ? f(arr[i]) : arr[i];
  }
  return s;
};

/* ======================= NGÀY GIỜ (chuỗi ISO 'YYYY-MM-DD') ======================= */
DB.pad = function (n, w) {
  if (w === undefined) w = 2;
  return String(n).padStart(w, '0');
};

DB.isoOf = function (d) {
  return d.getFullYear() + '-' + DB.pad(d.getMonth() + 1) + '-' + DB.pad(d.getDate());
};

// Chuỗi ngày → đối tượng Date (lấy 10 ký tự đầu)
DB.parse = function (s) {
  const p = s.slice(0, 10).split('-');
  return new Date(+p[0], +p[1] - 1, +p[2]);
};

DB.today = function () {
  return DB.isoOf(new Date());
};

// Ngày + giờ phút hiện tại: '2026-12-22T09:30'
DB.now = function () {
  const d = new Date();
  return DB.isoOf(d) + 'T' + DB.pad(d.getHours()) + ':' + DB.pad(d.getMinutes());
};

DB.addDays = function (s, n) {
  const d = DB.parse(s);
  d.setDate(d.getDate() + n);
  return DB.isoOf(d);
};

// Cộng tháng, giữ ngày trong tháng (ví dụ 31/1 + 1 tháng = 28/2)
DB.addMonths = function (s, n) {
  const d = DB.parse(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const cuoiThang = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, cuoiThang));
  return DB.isoOf(d);
};

// Số ngày từ b đến a (a − b)
DB.diffDays = function (a, b) {
  return Math.round((DB.parse(a) - DB.parse(b)) / 86400000);
};

DB.lastDay = function (thang, nam) {
  return new Date(nam, thang, 0).getDate();
};

// Kỳ hóa đơn: tháng t, năm n
DB.kyDau = function (t, n) {
  return n + '-' + DB.pad(t) + '-01';
};
DB.kyCuoi = function (t, n) {
  return n + '-' + DB.pad(t) + '-' + DB.pad(DB.lastDay(t, n));
};
// Chuỗi ngày → [tháng, năm]
DB.kyCua = function (s) {
  return [+s.slice(5, 7), +s.slice(0, 4)];
};
DB.kyTruoc = function (t, n) {
  return t === 1 ? [12, n - 1] : [t - 1, n];
};
DB.kySau = function (t, n) {
  return t === 12 ? [1, n + 1] : [t + 1, n];
};
// Số thứ tự kỳ (để so sánh kỳ nào trước kỳ nào)
DB.kySo = function (t, n) {
  return n * 12 + t;
};
DB.kyHienTai = function () {
  return DB.kyCua(DB.today());
};
DB.maxDate = function (a, b) {
  return a > b ? a : b;
};

/* ======================= ĐỊNH DẠNG ======================= */
DB.fmtDate = function (s) {
  if (!s) return '';
  const p = s.slice(0, 10).split('-');
  return p[2] + '/' + p[1] + '/' + p[0];
};
// Ngày kèm giờ: '09:30 22/12/2026'
DB.fmtDT = function (s) {
  if (!s) return '';
  const gio = s.length > 10 ? s.slice(11, 16) + ' ' : '';
  return gio + DB.fmtDate(s);
};
DB.so = function (n) {
  return Math.round(+n || 0).toLocaleString('vi-VN');
};
DB.fmtMoney = function (n) {
  return DB.so(n) + ' đ';
};
DB.fmtKy = function (t, n) {
  return DB.pad(t) + '/' + n;
};

// Mã hiển thị, ví dụ DB.ma.hd(12) = 'HĐ-0012'
DB.ma = {
  hd: function (id) { return 'HĐ-' + DB.pad(id, 4); },
  hdn: function (id) { return 'HĐN-' + DB.pad(id, 4); },
  sc: function (id) { return 'SC-' + DB.pad(id, 4); },
  yc: function (id) { return 'YC-' + DB.pad(id, 4); },
  kt: function (id) { return 'KT-' + DB.pad(id, 4); },
  nv: function (id) { return 'NV-' + DB.pad(id); },
  dt: function (id) { return 'DT-' + DB.pad(id); },
  lp: function (id) { return 'LP-' + DB.pad(id); },
  pl: function (n) { return 'PL-' + DB.pad(n); },
  pt: function (id) { return 'PT-' + DB.pad(id, 4); }
};

// "Mã hóa" mật khẩu (mô phỏng; bản thật dùng thuật toán băm an toàn ở server)
DB.hash = function (s) {
  let h = 0x811c9dc5;
  const chars = Array.from('ancu|' + String(s));
  for (let i = 0; i < chars.length; i++) {
    h ^= chars[i].codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 'fnv$' + h.toString(16).padStart(8, '0');
};

/* ======================= LƯU TRỮ ======================= */
DB.data = null;       // toàn bộ dữ liệu đang chạy
DB.noStorage = false; // true nếu trình duyệt không cho lưu

// Đọc dữ liệu đã lưu; trả về null nếu không có hoặc khác phiên bản
DB.load = function () {
  try {
    const raw = localStorage.getItem(DB.KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && o.v === DB.VERSION && o.t) return o;
    }
  } catch (e) {
    // bỏ qua, coi như chưa có dữ liệu
  }
  return null;
};

DB.persist = function () {
  if (DB.noStorage) return true;
  try {
    localStorage.setItem(DB.KEY, JSON.stringify(DB.data));
    return true;
  } catch (e) {
    return false;
  }
};

// Báo cho các trang khác biết dữ liệu đã đổi
DB.fire = function () {
  window.dispatchEvent(new CustomEvent('db:change'));
};

// Lưu xuống máy; nếu đầy bộ nhớ thì báo lỗi
DB.commit = function () {
  if (!DB.persist()) {
    DB.data = DB.load() || DB.data;
    DB.fail('Bộ nhớ trình duyệt đã đầy (thường do ảnh quá nhiều). Hãy xóa bớt ảnh hoặc khôi phục dữ liệu mẫu.');
  }
  DB.fire();
};

// Chạy fn như một giao dịch: nếu lỗi thì trả dữ liệu về như cũ
DB.tx = function (fn) {
  const snap = JSON.stringify(DB.data);
  try {
    const r = fn();
    DB.commit();
    return r;
  } catch (e) {
    DB.data = JSON.parse(snap);
    throw e;
  }
};

// Xóa trắng: tạo đủ các bảng rỗng (trước khi sinh dữ liệu mẫu)
DB.clear = function () {
  DB.data = { v: DB.VERSION, taoLuc: DB.now(), seq: {}, t: {} };
  for (const k in DB.PK) {
    DB.data.t[k] = [];
    DB.data.seq[k] = 0;
  }
};

// Mở kho dữ liệu. Trả về false nếu chưa có dữ liệu (cần sinh dữ liệu mẫu).
DB.open = function () {
  try {
    localStorage.setItem('ancu.test', '1');
    localStorage.removeItem('ancu.test');
  } catch (e) {
    DB.noStorage = true;
  }
  DB.data = DB.load();
  // Tab khác đổi dữ liệu → tải lại
  window.addEventListener('storage', function (e) {
    if (e.key === DB.KEY) {
      const d = DB.load();
      if (d) {
        DB.data = d;
        DB.fire();
      }
    }
  });
  return !!DB.data;
};

DB.memoryOnly = function () {
  return DB.noStorage;
};
DB.taoLuc = function () {
  return DB.data.taoLuc;
};

/* ======================= ĐỌC / GHI BẢN GHI ======================= */
// Danh sách các dòng của một bảng
DB.T = function (name) {
  return DB.data.t[name];
};

// Một dòng theo khóa chính, không có thì null
DB.get = function (t, id) {
  if (id === null || id === undefined || id === '') return null;
  const k = DB.PK[t];
  const rows = DB.T(t);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][k] === +id) return rows[i];
  }
  return null;
};

// Thêm một dòng, tự tăng khóa chính
DB.insert = function (t, row) {
  const r = {};
  DB.data.seq[t] += 1;
  r[DB.PK[t]] = DB.data.seq[t];
  for (const k in row) r[k] = row[k];
  DB.T(t).push(r);
  return r;
};

// Xóa một dòng theo khóa chính
DB.remove = function (t, id) {
  const k = DB.PK[t];
  const rows = DB.T(t);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][k] === +id) {
      rows.splice(i, 1);
      return;
    }
  }
};

// Xóa mọi dòng thỏa điều kiện fn(dong)
DB.removeWhere = function (t, fn) {
  DB.data.t[t] = DB.T(t).filter(function (r) { return !fn(r); });
};

// Truy vấn đơn giản cho trang: tất cả dòng, dòng đầu tiên, các dòng thỏa điều kiện
DB.all = function (t) {
  return DB.T(t);
};
DB.find = function (t, fn) {
  const rows = DB.T(t);
  for (let i = 0; i < rows.length; i++) {
    if (fn(rows[i])) return rows[i];
  }
  return null;
};
DB.where = function (t, fn) {
  return DB.T(t).filter(fn);
};
