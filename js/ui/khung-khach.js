/* =========================================================
   GIAO DIỆN – ui/khung-khach.js   (chạy khi data-area="public" hoặc "user")
   Khung đã có sẵn trong HTML (div.baoquat > header.tieudetrang, div.menu-trai, div.chan-trang).
   File này chỉ ĐIỀN DỮ LIỆU và ẨN/HIỆN theo trạng thái đăng nhập:

     [JS] .nut-dang-nhap, .nut-dang-ky     khách vãng lai: hiện; đã đăng nhập: thêm .an (ẩn)
     [JS] .avatar-khach, .ten-khach,
          .nut-ho-so, .nut-dang-xuat        đã đăng nhập: bỏ .an (hiện); chưa: thêm .an
                                          .nut-ho-so đổi đích: Nhân viên → trang quản trị,
                                          khách → thông tin cá nhân
     [JS] .chi-khach-thue                khách CHƯA đứng tên hợp đồng: bị xóa khỏi menu trái
     [JS] .chi-khach-chua-thue           khách ĐÃ thuê: bị xóa dòng gợi ý
     [JS] .so-dem[data-dem="hoa-don"]    số hóa đơn còn nợ cạnh mục Hóa đơn
     [JS] .thong-tin-chu-tro             chân trang: liên hệ chủ trọ và các dãy trọ
     [JS] .cot-doc                       body data-tenant="1" + chưa thuê: thay nội dung bằng thông báo chặn

   Thuộc tính trên <body> (đọc ở ui/trang.js): data-area, data-tenant="1" (chỉ khách đang thuê).
   Trang đăng nhập / đăng ký (data-area="auth") cũng dùng phần đầu trang này.
   ========================================================= */
(function () {
  const { trang, esc, initials, fmtPhone } = UI;
  const { area, root, title } = trang;
  if (trang.redirecting || (area !== 'public' && area !== 'user' && area !== 'auth')) return;

  const body = document.body;
  const $ = sel => document.querySelector(sel);

  /* ---------------- Đầu trang: khách vãng lai hay đã đăng nhập ---------------- */
  function fillHeader() {
    const s = DB.session();
    const hien = (sel, on) => document.querySelectorAll(sel).forEach(el => el.classList.toggle('an', !on));
    hien('.nut-dang-nhap, .nut-dang-ky', !s);
    hien('.avatar-khach, .ten-khach, .nut-ho-so, .nut-dang-xuat', !!s);
    if (!s) return;
    $('.avatar-khach').textContent = initials(s.tk.HoTen);
    $('.ten-khach').textContent = s.tk.HoTen;
    const hoso = $('.nut-ho-so');
    if (s.isStaff) {
      hoso.setAttribute('href', root + 'html/quan-tri/index.html');
      hoso.textContent = 'Trang quản trị';
    } else {
      hoso.setAttribute('href', root + 'html/khach/thong-tin-ca-nhan.html');
      hoso.textContent = 'Hồ sơ';
    }
  }

  /* ---------------- Menu trái: số hóa đơn còn nợ, mục chỉ dành cho khách đang thuê ---------------- */
  function fillMenuTrai() {
    const s = DB.session();
    const dangThue = !!(s && s.hd);
    if (s && s.hd) {
      const no = DB.hoaDonCuaHD(s.hd.MaHopDong).filter(h => DB.hdnConLai(h) > 0).length;
      const nut = $('.so-dem[data-dem="hoa-don"]');
      if (nut) {
        nut.textContent = no;
        nut.className = `so-dem huy-hieu bo-goc-tron huy-hieu-do${no ? '' : ' an'}`;
      }
    }
    if (dangThue) document.querySelectorAll('.chi-khach-chua-thue').forEach(el => el.remove());
    else document.querySelectorAll('.chi-khach-thue').forEach(el => el.remove());
  }

  /* ---------------- Chân trang: chủ trọ và các dãy trọ ---------------- */
  function fillChanTrang() {
    const el = $('.thong-tin-chu-tro');
    if (!el) return;
    const days = DB.all('DayTro');
    const chu = DB.find('TaiKhoan', t => t.MaVaiTro === DB.ROLE.CHU_TRO) || { HoTen: '', SoDienThoai: '', Email: '' };
    el.innerHTML = `
      <div><b>An Cư – Phòng trọ Hưng Yên</b> · Liên hệ chủ trọ: ${esc(chu.HoTen)} · <i class="ic ic-telephone"></i> ${esc(fmtPhone(chu.SoDienThoai))} · <i class="ic ic-envelope"></i> ${esc(chu.Email)}</div>
      <div>Dãy trọ: ${days.map(d => `${esc(DB.tenDay(d.MaDayTro))} (${esc(d.SoNha + ' ' + d.Duong + ', ' + d.PhuongXa)})`).join(' · ')}</div>`;
  }

  /* ---------------- Chưa đứng tên hợp đồng: chặn trang dành cho khách đang thuê ---------------- */
  function tenantOnly() {
    const s = DB.session();
    if (s && s.hd) return;
    if (body.dataset.tenant !== '1') return;
    trang.denied = true;
    $('.cot-doc').innerHTML = `
      <div class="o-khung bi-chan">
        <div class="icon-tron"><i class="ic ic-house-lock"></i></div>
        <h5 class="dam">Bạn chưa đứng tên hợp đồng nào</h5>
        <p class="chu-mo cach-duoi-trung">Mục “${esc(title)}” chỉ dành cho khách thuê đang đứng tên hợp đồng còn hiệu lực. Bạn vẫn có thể tìm phòng và gửi yêu cầu thuê.</p>
        <a class="nut nut-chinh" href="${root}index.html">Tìm phòng trống</a>
      </div>`;
  }

  /* ---------------- Chạy ---------------- */
  fillHeader();
  fillMenuTrai();
  fillChanTrang();
  tenantOnly();
  window.addEventListener('db:change', () => { fillHeader(); fillMenuTrai(); });
})();
