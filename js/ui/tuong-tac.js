/* =========================================================
   GIAO DIỆN – ui/tuong-tac.js   (nạp ĐẦU TIÊN, trước db/*.js)
   Các thành phần có tương tác, viết bằng JavaScript thuần (không dùng thư viện):
     hộp thoại      hop-thoai       hộp thoại giữa màn hình      (css: thanh-phan/hop-thoai.css)
     ngăn kéo       ngan-keo        ngăn kéo trượt từ cạnh màn hình (css: thanh-phan/hop-thoai.css)
     menu thả       menu-tha        menu thả xuống              (css: thanh-phan/menu-tha.css)
     tab            tab-thanh       chuyển tab nội dung         (css: thanh-phan/dieu-huong.css)
     thu gọn        thu-gon         khối thu gọn / mở rộng
     thông báo nhanh thong-bao-nhanh thông báo nổi góc màn hình

   Khai báo trong HTML (không cần viết JS):
     <button data-mo="hop-thoai" data-dich=".md-them">        mở hộp thoại .md-them
     <button data-dong="hop-thoai">                           đóng hộp thoại chứa nút
     <button data-mo="ngan-keo" data-dich=".oc-loc">          mở ngăn kéo
     <button data-dong="ngan-keo">                            đóng ngăn kéo chứa nút
     <button data-mo="menu-tha"> + <ul class="menu-tha-noi-dung"> ngay sau nút (cùng cha)
     <button data-mo="tab" data-dich=".tab-a">                trong .tab-thanh; .tab-a là .tab-khung trong .tab-noi-dung
     <button data-mo="thu-gon" data-dich=".khoi">             ẩn / hiện .khoi (.thu-gon)
     Tùy chọn trên hộp thoại / ngăn kéo: data-nen="tinh" (bấm nền không đóng), data-esc="khong" (Esc không đóng)
   Gọi từ JS:
     TuongTac.modal(elHoacSelector).show(nutDaBam?) / .hide()     (UI.modal(sel) gọi hàm này)
     TuongTac.offcanvas(elHoacSelector).show() / .hide()          (UI.offcanvas(sel))
     TuongTac.toast(el, soMiliGiay).show()
   Sự kiện phát ra trên phần tử (dùng addEventListener):
     hop-thoai-mo (e.relatedTarget = nút đã bấm mở), hop-thoai-da-mo, hop-thoai-dang-dong, hop-thoai-dong,
     ngan-keo-mo, ngan-keo-da-mo, ngan-keo-dang-dong, ngan-keo-dong,
     tab-da-chon, thong-bao-an
   ========================================================= */
(function () {
  'use strict';

  // data-dich nhận selector đầy đủ: ".md-them" (lớp) hoặc "#neo" (id neo)
  const $ = sel => (typeof sel === 'string' ? document.querySelector(sel) : sel);
  const reflow = el => el.offsetHeight; // ép trình duyệt vẽ lại để hiệu ứng chuyển cảnh chạy

  // Thời gian hiệu ứng (ms) đọc từ CSS transition của phần tử
  function transitionMs(el) {
    const s = getComputedStyle(el);
    const d = s.transitionDuration.split(',').map(parseFloat);
    const w = s.transitionDelay.split(',').map(parseFloat);
    return Math.max(0, ...d.map((x, i) => (x + (w[i] || 0)) * 1000));
  }
  // Gọi fn khi hiệu ứng của el chạy xong (có hẹn giờ dự phòng nếu không có transitionend)
  function afterTransition(el, fn) {
    const ms = transitionMs(el);
    if (!ms) { fn(); return; }
    let done = false;
    const end = e => {
      if (done || (e && e.target !== el)) return;
      done = true;
      el.removeEventListener('transitionend', end);
      fn();
    };
    el.addEventListener('transitionend', end);
    setTimeout(end, ms + 60);
  }
  // Phát sự kiện; trả về false nếu có nơi gọi e.preventDefault()
  function emit(el, name, related) {
    const ev = new Event(name, { bubbles: true, cancelable: true });
    if (related) Object.defineProperty(ev, 'relatedTarget', { value: related });
    el.dispatchEvent(ev);
    return !ev.defaultPrevented;
  }

  /* ---------------- Lớp nổi đang mở + khóa cuộn trang ---------------- */
  const layers = []; // [{ el, api }] theo thứ tự mở; phần tử cuối là lớp trên cùng
  function pushLayer(el, api) {
    layers.push({ el, api });
    const body = document.body;
    if (layers.length === 1) {
      const sw = window.innerWidth - document.documentElement.clientWidth; // bề rộng thanh cuộn
      body.classList.add('khoa-cuon');
      if (sw > 0) body.style.paddingRight = sw + 'px';
    }
  }
  function popLayer(el) {
    const i = layers.findIndex(l => l.el === el);
    if (i >= 0) layers.splice(i, 1);
    if (!layers.length) {
      document.body.classList.remove('khoa-cuon');
      document.body.style.paddingRight = '';
    }
  }
  // Lớp nền tối phía sau hộp thoại / ngăn kéo
  function backdrop(cls, onClick) {
    const el = document.createElement('div');
    el.className = cls + ' mo-dan';
    document.body.appendChild(el);
    reflow(el);
    el.classList.add('hien');
    if (onClick) el.addEventListener('click', onClick);
    return () => { el.classList.remove('hien'); afterTransition(el, () => el.remove()); };
  }

  /* ---------------- Hộp thoại (.hop-thoai) ---------------- */
  const modals = new WeakMap();
  function modal(target) {
    const el = $(target);
    if (!el) return null;
    if (modals.has(el)) return modals.get(el);
    const dialog = () => el.querySelector('.hop-thoai-khung') || el;
    let open = false, busy = false, removeBackdrop = null, opener = null;

    const api = {
      get isOpen() { return open; },
      show(related) {
        if (open || busy) return;
        if (!emit(el, 'hop-thoai-mo', related)) return;
        open = true; busy = true;
        opener = related || document.activeElement;
        pushLayer(el, api);
        removeBackdrop = backdrop('hop-thoai-nen');
        el.style.display = 'block';
        el.removeAttribute('aria-hidden');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('role', 'dialog');
        el.scrollTop = 0;
        reflow(el);
        el.classList.add('hien');
        afterTransition(dialog(), () => {
          busy = false;
          const f = el.querySelector('[autofocus]');
          (f || el).focus({ preventScroll: true });
          emit(el, 'hop-thoai-da-mo', related);
        });
      },
      hide() {
        if (!open || busy) return;
        if (!emit(el, 'hop-thoai-dang-dong')) return;
        open = false; busy = true;
        el.classList.remove('hien');
        removeBackdrop();
        afterTransition(dialog(), () => {
          el.style.display = 'none';
          el.setAttribute('aria-hidden', 'true');
          el.removeAttribute('aria-modal');
          el.removeAttribute('role');
          popLayer(el);
          busy = false;
          if (opener && opener.focus && document.body.contains(opener)) opener.focus({ preventScroll: true });
          emit(el, 'hop-thoai-dong');
        });
      },
      toggle(related) { if (open) api.hide(); else api.show(related); }
    };
    // Bấm vào vùng ngoài hộp (phần lề của .hop-thoai) → đóng; phải nhấn và thả chuột cùng ở ngoài
    let downOutside = false;
    el.addEventListener('mousedown', e => { downOutside = e.target === el; });
    el.addEventListener('click', e => { if (e.target === el && downOutside && el.dataset.nen !== 'tinh') api.hide(); });
    modals.set(el, api);
    return api;
  }

  /* ---------------- Ngăn kéo (.ngan-keo) ---------------- */
  const drawers = new WeakMap();
  function offcanvas(target) {
    const el = $(target);
    if (!el) return null;
    if (drawers.has(el)) return drawers.get(el);
    let open = false, busy = false, removeBackdrop = null, opener = null;

    const api = {
      get isOpen() { return open; },
      show(related) {
        if (open || busy) return;
        if (!emit(el, 'ngan-keo-mo', related)) return;
        open = true; busy = true;
        opener = related || document.activeElement;
        pushLayer(el, api);
        removeBackdrop = backdrop('ngan-keo-nen', () => api.hide());
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('role', 'dialog');
        el.classList.add('dang-hien');
        afterTransition(el, () => {
          el.classList.add('hien');
          el.classList.remove('dang-hien');
          busy = false;
          el.focus({ preventScroll: true });
          emit(el, 'ngan-keo-da-mo', related);
        });
      },
      hide() {
        if (!open || busy) return;
        if (!emit(el, 'ngan-keo-dang-dong')) return;
        open = false; busy = true;
        el.classList.add('dang-an');
        removeBackdrop();
        afterTransition(el, () => {
          el.classList.remove('hien', 'dang-an');
          el.removeAttribute('aria-modal');
          el.removeAttribute('role');
          popLayer(el);
          busy = false;
          if (opener && opener.focus && document.body.contains(opener)) opener.focus({ preventScroll: true });
          emit(el, 'ngan-keo-dong');
        });
      },
      toggle(related) { if (open) api.hide(); else api.show(related); }
    };
    // Ngăn kéo .ngan-keo-lg: kéo cửa sổ rộng ra ≥ 992px thì nó thành khối thường → đóng lại
    if (el.classList.contains('ngan-keo-lg')) {
      window.matchMedia('(min-width: 992px)').addEventListener('change', m => { if (m.matches && open) api.hide(); });
    }
    drawers.set(el, api);
    return api;
  }

  /* ---------------- Menu thả xuống (.menu-tha) ---------------- */
  let current = null; // { toggle, menu } đang mở
  const menuOf = toggle => [...toggle.parentElement.children].find(c => c.classList.contains('menu-tha-noi-dung'));

  // Đặt menu (position: fixed) ngay dưới nút, canh trái hoặc phải (.menu-tha-phai);
  // thiếu chỗ bên dưới thì lật lên trên. Dùng fixed nên không bị bảng cuộn ngang (.bang-cuon) cắt mất.
  function place({ toggle, menu }) {
    const r = toggle.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const w = menu.offsetWidth, h = menu.offsetHeight;
    let left = menu.classList.contains('menu-tha-phai') ? r.right - w : r.left;
    left = Math.max(4, Math.min(left, vw - w - 4));
    let top = r.bottom + 2;
    if (top + h > vh - 4 && r.top - h - 2 > 4) top = r.top - h - 2;
    Object.assign(menu.style, { position: 'fixed', margin: '0', right: 'auto', left: left + 'px', top: top + 'px' });
    // Phần tử cha có transform / backdrop-filter (vd topbar) làm "fixed" tính theo cha → bù độ lệch
    const m = menu.getBoundingClientRect();
    if (Math.abs(m.left - left) > .5 || Math.abs(m.top - top) > .5) {
      menu.style.left = (2 * left - m.left) + 'px';
      menu.style.top = (2 * top - m.top) + 'px';
    }
  }
  function openDropdown(toggle) {
    closeDropdown();
    const menu = menuOf(toggle);
    if (!menu) return;
    menu.classList.add('hien');
    toggle.classList.add('hien');
    toggle.setAttribute('aria-expanded', 'true');
    current = { toggle, menu };
    place(current);
  }
  function closeDropdown(focusToggle) {
    if (!current) return;
    const { toggle, menu } = current;
    current = null;
    menu.classList.remove('hien');
    toggle.classList.remove('hien');
    toggle.setAttribute('aria-expanded', 'false');
    ['position', 'margin', 'right', 'left', 'top'].forEach(k => { menu.style[k] = ''; });
    if (focusToggle) toggle.focus();
  }
  window.addEventListener('resize', () => { if (current) place(current); });
  window.addEventListener('scroll', () => { if (current) place(current); }, true);

  /* ---------------- Tab (.tab-thanh / .tab-khung) ---------------- */
  function showTab(btn) {
    const pane = $(btn.dataset.dich || btn.getAttribute('href'));
    if (!pane || btn.classList.contains('active')) return;
    const nav = btn.closest('.tab-thanh, [role="tablist"]') || btn.parentElement;
    nav.querySelectorAll('[data-mo="tab"]').forEach(b => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
    });
    [...pane.parentElement.children].forEach(p => { if (p !== pane) p.classList.remove('active', 'hien'); });
    pane.classList.add('active');
    if (pane.classList.contains('mo-dan')) reflow(pane);
    pane.classList.add('hien');
    emit(btn, 'tab-da-chon');
  }

  /* ---------------- Thông báo nổi (.thong-bao-nhanh) ---------------- */
  function toast(el, delay = 5000) {
    let timer = null;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(api.hide, delay); };
    const api = {
      show() {
        el.classList.add('mo-dan', 'hien', 'dang-hien'); // .dang-hien = trong suốt
        reflow(el);
        setTimeout(() => { el.classList.remove('dang-hien'); schedule(); }, 20); // mờ dần hiện ra
      },
      hide() {
        clearTimeout(timer);
        if (!el.classList.contains('hien')) return;
        el.classList.add('dang-hien');
        afterTransition(el, () => { el.classList.remove('hien', 'dang-hien'); emit(el, 'thong-bao-an'); });
      }
    };
    // Rê chuột vào thì giữ lại, rời ra mới đếm giờ tắt
    el.addEventListener('mouseenter', () => clearTimeout(timer));
    el.addEventListener('mouseleave', schedule);
    el._toast = api;
    return api;
  }

  /* ---------------- Gắn sự kiện theo thuộc tính data-* ---------------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-mo], [data-dong]');

    // Menu thả: bấm nút → mở / đóng; bấm ra ngoài hoặc bấm một mục trong menu → đóng
    if (t && t.dataset.mo === 'menu-tha') {
      e.preventDefault();
      if (current && current.toggle === t) closeDropdown(); else openDropdown(t);
      return;
    }
    if (current) {
      const inMenu = current.menu.contains(e.target);
      if (!inMenu || !/^(INPUT|SELECT|OPTION|TEXTAREA|LABEL)$/.test(e.target.tagName)) closeDropdown();
    }
    if (!t) return;

    if (t.tagName === 'A') e.preventDefault();
    const sel = t.dataset.dich || (t.tagName === 'A' && t.getAttribute('href') !== '#' ? t.getAttribute('href') : null);

    if (t.dataset.dong) {
      const kind = t.dataset.dong;
      if (kind === 'thong-bao') {
        const box = t.closest('.thong-bao-nhanh');
        if (box) (box._toast || toast(box)).hide();
        return;
      }
      const box = (t.dataset.dich && $(t.dataset.dich)) || t.closest('.' + kind);
      if (!box) return;
      if (kind === 'hop-thoai') modal(box).hide();
      else if (kind === 'ngan-keo') offcanvas(box).hide();
      return;
    }
    switch (t.dataset.mo) {
      case 'hop-thoai': { const m = modal(sel); if (m) m.show(t); break; }
      case 'ngan-keo': { const o = offcanvas(sel); if (o) o.toggle(t); break; }
      case 'tab': showTab(t); break;
      case 'thu-gon': {
        const box = $(sel);
        if (box) { const on = box.classList.toggle('hien'); t.setAttribute('aria-expanded', on ? 'true' : 'false'); }
        break;
      }
    }
  });

  // Phím Esc: đóng menu thả, hoặc lớp nổi trên cùng
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (current) { closeDropdown(true); return; }
    const top = layers[layers.length - 1];
    if (top && top.el.dataset.esc !== 'khong') top.api.hide();
  });

  // Giữ tiêu điểm bàn phím (Tab) trong lớp nổi trên cùng
  document.addEventListener('focusin', e => {
    const top = layers[layers.length - 1];
    if (top && !top.el.contains(e.target)) top.el.focus({ preventScroll: true });
  });

  window.TuongTac = { modal, offcanvas, toast, showTab, closeDropdown };
})();
