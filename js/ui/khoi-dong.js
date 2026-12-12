/* =========================================================
   GIAO DIỆN – ui/khoi-dong.js (nạp cuối cùng, ngay trước <script> riêng của trang)
   - Modal "Đổi mật khẩu" dùng chung (khi đã đăng nhập) – lớp .md-doi-mat-khau;
     nút mở modal trong khung có data-target=".md-doi-mat-khau"  [JS] .btn-hoso
   - Xử lý sự kiện dùng chung cho mọi trang:
       data-logout     : nút đăng xuất
       data-reset      : nút khôi phục dữ liệu mẫu
       data-copy="..." : nút sao chép văn bản
       data-toast="..."  : nút chỉ hiện thông báo
       ô chọn tệp trong .dropzone → hiện tên tệp
       nút mở modal có data-title → đổi tiêu đề modal (dùng chung cho Thêm / Sửa)
   - Vẽ mã QR giả
   - UI.page(fn) / UI.onChange(fn): chạy mã của trang khi được phép xem
   ========================================================= */
(function () {
  const { trang, me, toast, form, drawAllQr } = UI;
  const { area, root } = trang;
  const blocked = UI.blocked;

  /* ---------------- Modal đổi mật khẩu (dùng chung) ---------------- */
  function injectPasswordModal() {
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal fade md-doi-mat-khau" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog">
          <form class="modal-content" novalidate>
            <div class="modal-header"><h5 class="modal-title">Đổi mật khẩu</h5><button type="button" class="btn-close" data-dismiss="modal"></button></div>
            <div class="modal-body">
              <div class="mb-3"><label class="form-label">Mật khẩu hiện tại <span class="req">*</span></label><input type="password" class="form-control" name="MatKhauCu" required autocomplete="current-password"></div>
              <div class="mb-3"><label class="form-label">Mật khẩu mới <span class="req">*</span></label><input type="password" class="form-control" name="MatKhauMoi" minlength="6" required autocomplete="new-password"><div class="form-text">Tối thiểu 6 ký tự (BR-01).</div></div>
              <div><label class="form-label">Nhập lại mật khẩu mới <span class="req">*</span></label><input type="password" class="form-control" name="XacNhanMatKhau" minlength="6" required autocomplete="new-password"></div>
            </div>
            <div class="modal-footer"><button type="button" class="btn btn-light" data-dismiss="modal">Hủy</button><button class="btn btn-primary">Lưu mật khẩu</button></div>
          </form>
        </div>
      </div>`;
    const md = wrap.firstElementChild;
    document.body.appendChild(md);
    form(md.querySelector('form'), d => {
      DB.doiMatKhau(me.tk.MaTaiKhoan, d.MatKhauCu, d.MatKhauMoi, d.XacNhanMatKhau);
      md.querySelector('form').reset();
      return 'Đã đổi mật khẩu';
    });
  }
  if (!trang.redirecting && me && (area === 'admin' || area === 'user' || area === 'public')) injectPasswordModal();

  if (DB.memoryOnly()) setTimeout(() => toast('Trình duyệt đang chặn lưu trữ – dữ liệu sẽ mất khi tải lại trang.', 'warning'), 400);

  /* ---------------- Sự kiện dùng chung ---------------- */
  document.addEventListener('click', e => {
    const lo = e.target.closest('[data-logout]');
    if (lo) {
      e.preventDefault(); DB.logout();
      if (area === 'auth') location.reload(); else location.href = root + (area === 'admin' ? 'html/cong-khai/dang-nhap.html' : 'index.html');
      return;
    }
    const rs = e.target.closest('[data-reset]');
    if (rs) {
      e.preventDefault();
      if (window.confirm('Khôi phục toàn bộ dữ liệu mẫu? Mọi thay đổi bạn đã làm (phòng, hợp đồng, hóa đơn…) sẽ bị xóa.')) {
        DB.reset(); toast('Đã khôi phục dữ liệu mẫu'); setTimeout(() => location.reload(), 600);
      }
      return;
    }
    const cp = e.target.closest('[data-copy]');
    if (cp) {
      e.preventDefault();
      const done = () => toast('Đã sao chép: ' + cp.dataset.copy);
      if (navigator.clipboard) navigator.clipboard.writeText(cp.dataset.copy).then(done, done); else done();
      return;
    }
    const t = e.target.closest('[data-toast]');
    if (t) { e.preventDefault(); toast(t.dataset.toast); }
  });

  // Hiện tên tệp đã chọn trong ô kéo-thả
  document.addEventListener('change', e => {
    const inp = e.target;
    if (inp.type !== 'file') return;
    const dz = inp.closest('.dropzone');
    if (!dz) return;
    let lbl = dz.querySelector('.dz-files');
    if (!lbl) { lbl = document.createElement('div'); lbl.className = 'dz-files fs-xs mt-1 text-body fw-600'; dz.appendChild(lbl); }
    lbl.textContent = inp.files.length ? [...inp.files].map(f => f.name).join(', ') : '';
  });

  // Modal dùng chung cho Thêm/Sửa: nút mở có data-title thì đổi tiêu đề modal
  document.addEventListener('show.modal', e => {
    const btn = e.relatedTarget;
    const h = e.target.querySelector('.modal-title');
    if (btn && btn.dataset.title && h) h.textContent = btn.dataset.title;
  });

  drawAllQr();

  /* ---------------- Chạy mã của trang ---------------- */
  Object.assign(UI, {
    // chạy mã của trang khi được phép xem (không bị chặn quyền / chuyển hướng)
    page(fn) { if (blocked()) return; try { fn(); } catch (err) { console.error(err); toast('Lỗi hiển thị: ' + err.message, 'danger'); } },
    onChange(fn) { window.addEventListener('db:change', () => { if (!blocked()) fn(); }); },
    session: () => DB.session()
  });
})();
