/* =========================================================
   GIAO DIỆN – ui/dinh-dang.js (nạp đầu tiên trong nhóm ui/, sau db/)
   Tạo window.UI và các hàm định dạng / đoạn HTML nhỏ dùng chung cho mọi trang:
   tiền, số, ngày, số điện thoại, nhãn trạng thái, <option>, dòng "không có dữ liệu",
   đọc số tiền bằng chữ…  Không phụ thuộc khung trang.

   Thứ tự nạp nhóm ui/:
     dinh-dang → thanh-phan → anh-qr → trang → khung-quan-tri → khung-khach → khoi-dong
   ========================================================= */
(function () {
  const UI = window.UI = {};

  // localStorage có thể bị chặn nên luôn bọc try/catch
  const store = {
    get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } }
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- Số, tiền, ngày, chữ ---------------- */
  const num = n => DB.so(n);
  const money = n => DB.fmtMoney(n);
  const sign = n => (n < 0 ? '−' : '') + DB.so(Math.abs(n));
  const fmtPhone = s => (s && /^\d{10}$/.test(s) ? `${s.slice(0, 4)} ${s.slice(4, 7)} ${s.slice(7)}` : s || '');
  const daysText = n => (n < 0 ? `quá ${-n} ngày` : n === 0 ? 'hết hạn hôm nay' : `còn ${n} ngày`);
  const param = k => new URLSearchParams(location.search).get(k);
  const initials = name => { const p = String(name || '').trim().split(/\s+/); return ((p.length > 1 ? p[p.length - 2][0] : '') + (p[p.length - 1] || '?')[0]).toUpperCase(); };

  // "08:30 hôm nay", "hôm qua", hoặc ngày giờ đầy đủ
  function relTime(s) {
    if (!s) return '';
    const d = s.slice(0, 10), t = s.length > 10 ? s.slice(11, 16) : '';
    const diff = DB.diffDays(DB.today(), d);
    if (diff === 0) return (t ? t + ' ' : '') + 'hôm nay';
    if (diff === 1) return (t ? t + ' ' : '') + 'hôm qua';
    return DB.fmtDT(s);
  }

  /* ---------------- Nhãn trạng thái ---------------- */
  // Nhãn trạng thái dùng chung: xanh lá = tốt, xanh dương = đang diễn ra, cam = chờ, đỏ = quá hạn/từ chối, xám = kết thúc
  const TONE = {
    'Trống': 'xanh-la', 'Đã thuê': 'xanh-duong', 'Đang sửa chữa': 'vang',
    'Chờ duyệt': 'vang', 'Đã duyệt': 'xanh-la', 'Từ chối': 'do',
    'Còn hiệu lực': 'xanh-la', 'Sắp hết hạn': 'vang', 'Hết hạn': 'do', 'Đã thanh lý': 'xam',
    'Chưa thanh toán': 'xam', 'Thanh toán một phần': 'xanh-duong', 'Đã thanh toán': 'xanh-la', 'Quá hạn': 'do',
    'Chờ xác nhận': 'vang', 'Đã xác nhận': 'xanh-la',
    'Chờ tiếp nhận': 'vang', 'Đang xử lý': 'xanh-duong', 'Đã xử lý': 'xanh-la', 'Đã hủy': 'xam',
    'Hoạt động': 'xanh-la', 'Bị khóa': 'do', 'Đang làm': 'xanh-la', 'Đã nghỉ': 'xam',
    'Đang áp dụng': 'xanh-la', 'Ngừng áp dụng': 'xam', 'Đang sử dụng': 'xanh-la', 'Ngừng sử dụng': 'xam'
  };
  const st = (s, cls = '') => `<span class="trang-thai trang-thai-${TONE[s] || 'xam'} ${cls}">${esc(s)}</span>`;

  /* ---------------- Đoạn HTML nhỏ ---------------- */
  const options = (list, val, text, selected, first) =>
    (first != null ? `<option value="">${esc(first)}</option>` : '') +
    list.map(x => `<option value="${esc(val(x))}"${String(val(x)) === String(selected ?? '') ? ' selected' : ''}>${esc(text(x))}</option>`).join('');
  const emptyRow = (cols, text) => `<tr><td colspan="${cols}"><div class="empty dem-doc-lon"><i class="ic ic-inbox"></i><div>${esc(text || 'Không có dữ liệu phù hợp.')}</div></div></td></tr>`;

  /* ---------------- Đọc số tiền bằng chữ (in hóa đơn, phiếu thu) ---------------- */
  function docSo(n) {
    n = Math.round(Math.abs(+n || 0));
    if (!n) return 'Không đồng';
    const cs = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
    const doc3 = (x, full) => {
      const tr = Math.floor(x / 100), ch = Math.floor((x % 100) / 10), dv = x % 10, s = [];
      if (full || tr) s.push(cs[tr] + ' trăm');
      if (ch === 0 && dv && (full || tr)) s.push('linh');
      else if (ch === 1) s.push('mười');
      else if (ch > 1) s.push(cs[ch] + ' mươi');
      if (dv) s.push(ch > 1 && dv === 1 ? 'mốt' : ch >= 1 && dv === 5 ? 'lăm' : ch > 1 && dv === 4 ? 'tư' : cs[dv]);
      return s.join(' ');
    };
    const units = ['', ' nghìn', ' triệu', ' tỷ'];
    const g = [];
    while (n > 0) { g.push(n % 1000); n = Math.floor(n / 1000); }
    const parts = [];
    for (let i = g.length - 1; i >= 0; i--) if (g[i]) parts.push(doc3(g[i], i < g.length - 1) + units[i]);
    const s = parts.join(' ');
    return s.charAt(0).toUpperCase() + s.slice(1) + ' đồng';
  }

  Object.assign(UI, {
    store, esc, num, money, sign, fmtPhone, daysText, param, initials, relTime,
    st, tone: s => TONE[s] || 'xam',
    date: DB.fmtDate, dt: DB.fmtDT, ky: DB.fmtKy,
    options, emptyRow, docSo
  });
})();
