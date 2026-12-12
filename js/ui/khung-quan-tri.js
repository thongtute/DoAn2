/* =========================================================
   GIAO DIỆN – ui/khung-quan-tri.js   (chỉ chạy khi data-area="admin")
   Khung trang quản trị ĐÃ CÓ SẴN trong HTML (div.baoquat > header.tieudetrang,
   div.bo-cuc-sidebar > div.menu-trai). File này chỉ ĐIỀN DỮ LIỆU vào khung:

     [JS] .avatar-khach, .ten-khach      tên và chữ viết tắt của người đăng nhập
     [JS] .so-dem[data-dem]              số đếm cạnh mục menu:
                                           data-dem="yeu-cau-thue" | "xac-nhan" | "su-co"
     [JS] .chuong-thong-bao              nút chuông "Việc cần xử lý" (có .dot khi có việc mới)
     [JS] .danh-sach-thong-bao           danh sách việc trong menu chuông
     [JS] .chi-chu-tro                   Nhân viên: bị xóa khỏi trang (mục menu Chủ trọ…)
     [JS] .cot-doc                       body data-owner="1" + Nhân viên: thay nội dung bằng thông báo chặn

   Thuộc tính trên <body> (đọc ở ui/trang.js): data-area="admin", data-owner="1" (chỉ Chủ trọ).
   ========================================================= */
(function () {
  const { trang, me, esc, initials, relTime } = UI;
  if (trang.area !== 'admin' || trang.redirecting) return;

  const body = document.body;
  const { title } = trang;
  const $ = sel => document.querySelector(sel);

  /* ---------------- Tên người đăng nhập ---------------- */
  function fillUser() {
    $('.avatar-khach').textContent = initials(me.tk.HoTen);
    $('.ten-khach').textContent = me.tk.HoTen;
  }

  /* ---------------- Số đếm trên menu, tính lại mỗi khi dữ liệu đổi ---------------- */
  function fillBadges() {
    const urgent = DB.where('SuCo', x => x.TrangThai === 'Chờ tiếp nhận' && x.MucDo === 'Khẩn cấp').length;
    const dem = {
      'yeu-cau-thue': [DB.where('YeuCauThue', y => y.TrangThai === 'Chờ duyệt').length, ''],
      'xac-nhan': [DB.where('ThanhToan', x => x.TrangThai === 'Chờ xác nhận').length, 'vang'],
      'su-co': [DB.where('SuCo', x => x.TrangThai === 'Chờ tiếp nhận').length, urgent ? 'do' : 'xanh']
    };
    document.querySelectorAll('.so-dem[data-dem]').forEach(el => {
      const [n, tone] = dem[el.dataset.dem] || [0, ''];
      el.textContent = n;
      el.className = `so-dem huy-hieu bo-goc-tron huy-hieu-${tone || 'xanh'}${n ? '' : ' an'}`;
    });
  }

  /* ---------------- Chuông "Việc cần xử lý" ---------------- */
  function notifItems() {
    const list = [];
    DB.where('SuCo', s => s.TrangThai === 'Chờ tiếp nhận').forEach(s => list.push({
      at: s.ThoiGianBao, href: 'su-co.html', icon: s.MucDo === 'Khẩn cấp' ? 'exclamation-octagon chu-do' : 'tools',
      html: `Sự cố${s.MucDo === 'Khẩn cấp' ? ' <b>khẩn cấp</b>' : ''}: ${esc(s.TieuDe)} – ${esc(s.MaPhong ? DB.tenPhong(s.MaPhong) : 'khu vực chung ' + DB.tenDay(s.MaDayTro))}`
    }));
    DB.where('ThanhToan', x => x.TrangThai === 'Chờ xác nhận').forEach(x => {
      const hd = DB.get('HopDong', DB.get('HoaDon', x.MaHoaDon).MaHopDong);
      list.push({ at: x.NgayThanhToan, href: 'xac-nhan-thanh-toan.html', icon: 'qr-code', html: `${esc(DB.get('KhachThue', hd.MaDaiDien).HoTen)} gửi minh chứng chuyển khoản ${DB.fmtMoney(x.SoTien)}` });
    });
    DB.where('YeuCauThue', y => y.TrangThai === 'Chờ duyệt').forEach(y => list.push({
      at: y.NgayGui, href: 'yeu-cau-thue.html', icon: 'inbox', html: `Yêu cầu thuê mới cho phòng <b>${esc(DB.tenPhong(y.MaPhong))}</b>`
    }));
    return list.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  }
  function fillNotif() {
    const nut = $('.chuong-thong-bao');
    if (!nut) return;
    const items = notifItems();
    nut.querySelector('.dot').classList.toggle('an', !items.length);
    $('.danh-sach-thong-bao').innerHTML = items.length
      ? items.map(n => `<a class="menu-tha-muc muc-thong-bao dem-doc-vua" href="${n.href}"><i class="ic ic-${n.icon} cach-phai-nho"></i>${n.html}<small>${relTime(n.at)}</small></a>`).join('')
      : '<div class="dem-ngang-trung dem-doc-trung co-nho chu-mo">Không có việc mới.</div>';
  }

  /* ---------------- Nhân viên: bỏ mục của Chủ trọ; mở trang Chủ trọ thì chặn ---------------- */
  function ownerOnly() {
    if (me.isOwner) return;
    document.querySelectorAll('.chi-chu-tro').forEach(el => el.remove());
    if (body.dataset.owner === '1') {
      trang.denied = true;
      $('.cot-doc').innerHTML = `
        <div class="o-khung bi-chan">
          <div class="icon-tron"><i class="ic ic-shield-lock"></i></div>
          <h5 class="dam">Chức năng dành cho Chủ trọ</h5>
          <p class="chu-mo cach-duoi-trung">Tài khoản Nhân viên không có quyền dùng trang “${esc(title)}”. Trên thanh menu, nhóm <b>Chủ trọ</b> cũng được ẩn đi.</p>
          <a class="nut nut-chinh" href="index.html">Về bảng điều khiển</a>
        </div>`;
    }
  }

  /* ---------------- Chạy ---------------- */
  fillUser();
  ownerOnly();
  fillBadges();
  fillNotif();
  window.addEventListener('db:change', () => { fillBadges(); fillNotif(); });
})();
