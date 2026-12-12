/* =========================================================
   GIAO DIỆN – ui/tuong-tac.js   (nạp ĐẦU TIÊN, trước db/*.js)
   Các thành phần có tương tác, viết bằng JavaScript thuần (không dùng thư viện):
     modal      hộp thoại giữa màn hình             (css: thanh-phan/hop-thoai.css)
     offcanvas  ngăn kéo trượt từ cạnh màn hình      (css: thanh-phan/hop-thoai.css)
     dropdown   menu thả xuống                       (css: thanh-phan/menu-tha.css)
     tab        chuyển tab nội dung                  (css: thanh-phan/dieu-huong.css)
     collapse   khối thu gọn / mở rộng
     toast      thông báo nổi góc màn hình

   Khai báo trong HTML (không cần viết JS):
     <button data-toggle="modal" data-target=".md-them">        mở hộp thoại .md-them
     <button data-dismiss="modal">                             đóng hộp thoại chứa nút
     <button data-toggle="offcanvas" data-target=".oc-loc">     mở ngăn kéo
     <button data-dismiss="offcanvas" [data-target=".oc-loc"]>  đóng ngăn kéo
     <button data-toggle="dropdown"> + <ul class="dropdown-menu"> ngay sau nút (cùng cha)
     <button data-toggle="tab" data-target=".tab-a">            trong .nav; .tab-a là .tab-pane trong .tab-content
     <button data-toggle="collapse" data-target=".khoi">       ẩn / hiện .khoi (.collapse)
   Gọi từ JS:
     TuongTac.modal(elHoacId).show(nutDaBam?) / .hide()     (UI.modal(id) gọi hàm này)
     TuongTac.offcanvas(elHoacId).show() / .hide()          (UI.offcanvas(id))
     TuongTac.toast(el, soMiliGiay).show()
   Sự kiện phát ra trên phần tử (dùng addEventListener):
     show.modal (e.relatedTarget = nút đã bấm mở), shown.modal, hide.modal, hidden.modal,
     show.offcanvas, shown.offcanvas, hidden.offcanvas, hidden.toast, shown.tab
   ========================================================= */
(function () {
  'use strict';

  // data-target nhận selector đầy đủ: ".md-them" (lớp) hoặc "#neo" (id neo)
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
    el.className = cls + ' fade';
    document.body.appendChild(el);
    reflow(el);
    el.classList.add('show');
    if (onClick) el.addEventListener('click', onClick);
    return () => { el.classList.remove('show'); afterTransition(el, () => el.remove()); };
  }

  /* ---------------- Hộp thoại (modal) ---------------- */
  const modals = new WeakMap();
  function modal(target) {
    const el = $(target);
    if (!el) return null;
    if (modals.has(el)) return modals.get(el);
    const dialog = () => el.querySelector('.modal-dialog') || el;
    let open = false, busy = false, removeBackdrop = null, opener = null;

    const api = {
      get isOpen() { return open; },
      show(related) {
        if (open || busy) return;
        if (!emit(el, 'show.modal', related)) return;
        open = true; busy = true;
        opener = related || document.activeElement;
        pushLayer(el, api);
        removeBackdrop = backdrop('modal-backdrop');
        el.style.display = 'block';
        el.removeAttribute('aria-hidden');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('role', 'dialog');
        el.scrollTop = 0;
        reflow(el);
        el.classList.add('show');
        afterTransition(dialog(), () => {
          busy = false;
          const f = el.querySelector('[autofocus]');
          (f || el).focus({ preventScroll: true });
          emit(el, 'shown.modal', related);
        });
      },
      hide() {
        if (!open || busy) return;
        if (!emit(el, 'hide.modal')) return;
        open = false; busy = true;
        el.classList.remove('show');
        removeBackdrop();
        afterTransition(dialog(), () => {
          el.style.display = 'none';
          el.setAttribute('aria-hidden', 'true');
          el.removeAttribute('aria-modal');
          el.removeAttribute('role');
          popLayer(el);
          busy = false;
          if (opener && opener.focus && document.body.contains(opener)) opener.focus({ preventScroll: true });
          emit(el, 'hidden.modal');
        });
      },
      toggle(related) { if (open) api.hide(); else api.show(related); }
    };
    // Bấm vào vùng ngoài hộp (phần lề của .modal) → đóng; phải nhấn và thả chuột cùng ở ngoài
    let downOutside = false;
    el.addEventListener('mousedown', e => { downOutside = e.target === el; });
    el.addEventListener('click', e => { if (e.target === el && downOutside && el.dataset.backdrop !== 'static') api.hide(); });
    modals.set(el, api);
    return api;
  }

  /* ---------------- Ngăn kéo (offcanvas) ---------------- */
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
        if (!emit(el, 'show.offcanvas', related)) return;
        open = true; busy = true;
        opener = related || document.activeElement;
        pushLayer(el, api);
        removeBackdrop = backdrop('offcanvas-backdrop', () => api.hide());
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('role', 'dialog');
        el.classList.add('showing');
        afterTransition(el, () => {
          el.classList.add('show');
          el.classList.remove('showing');
          busy = false;
          el.focus({ preventScroll: true });
          emit(el, 'shown.offcanvas', related);
        });
      },
      hide() {
        if (!open || busy) return;
        if (!emit(el, 'hide.offcanvas')) return;
        open = false; busy = true;
        el.classList.add('hiding');
        removeBackdrop();
        afterTransition(el, () => {
          el.classList.remove('show', 'hiding');
          el.removeAttribute('aria-modal');
          el.removeAttribute('role');
          popLayer(el);
          busy = false;
          if (opener && opener.focus && document.body.contains(opener)) opener.focus({ preventScroll: true });
          emit(el, 'hidden.offcanvas');
        });
      },
      toggle(related) { if (open) api.hide(); else api.show(related); }
    };
    // Ngăn kéo .offcanvas-lg: kéo cửa sổ rộng ra ≥ 992px thì nó thành khối thường → đóng lại
    if (el.classList.contains('offcanvas-lg')) {
      window.matchMedia('(min-width: 992px)').addEventListener('change', m => { if (m.matches && open) api.hide(); });
    }
    drawers.set(el, api);
    return api;
  }

  /* ---------------- Menu thả xuống (dropdown) ---------------- */
  let current = null; // { toggle, menu } đang mở
  const menuOf = toggle => [...toggle.parentElement.children].find(c => c.classList.contains('dropdown-menu'));

  // Đặt menu (position: fixed) ngay dưới nút, canh trái hoặc phải (.dropdown-menu-end);
  // thiếu chỗ bên dưới thì lật lên trên. Dùng fixed nên không bị bảng cuộn ngang (.table-responsive) cắt mất.
  function place({ toggle, menu }) {
    const r = toggle.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const w = menu.offsetWidth, h = menu.offsetHeight;
    let left = menu.classList.contains('dropdown-menu-end') ? r.right - w : r.left;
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
    menu.classList.add('show');
    toggle.classList.add('show');
    toggle.setAttribute('aria-expanded', 'true');
    current = { toggle, menu };
    place(current);
  }
  function closeDropdown(focusToggle) {
    if (!current) return;
    const { toggle, menu } = current;
    current = null;
    menu.classList.remove('show');
    toggle.classList.remove('show');
    toggle.setAttribute('aria-expanded', 'false');
    ['position', 'margin', 'right', 'left', 'top'].forEach(k => { menu.style[k] = ''; });
    if (focusToggle) toggle.focus();
  }
  window.addEventListener('resize', () => { if (current) place(current); });
  window.addEventListener('scroll', () => { if (current) place(current); }, true);

  /* ---------------- Tab ---------------- */
  function showTab(btn) {
    const pane = $(btn.dataset.target || btn.getAttribute('href'));
    if (!pane || btn.classList.contains('active')) return;
    const nav = btn.closest('.nav, [role="tablist"]') || btn.parentElement;
    nav.querySelectorAll('[data-toggle="tab"]').forEach(b => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
    });
    [...pane.parentElement.children].forEach(p => { if (p !== pane) p.classList.remove('active', 'show'); });
    pane.classList.add('active');
    if (pane.classList.contains('fade')) reflow(pane);
    pane.classList.add('show');
    emit(btn, 'shown.tab');
  }

  /* ---------------- Thông báo nổi (toast) ---------------- */
  function toast(el, delay = 5000) {
    let timer = null;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(api.hide, delay); };
    const api = {
      show() {
        el.classList.add('fade', 'show', 'showing'); // .showing = trong suốt
        reflow(el);
        setTimeout(() => { el.classList.remove('showing'); schedule(); }, 20); // mờ dần hiện ra
      },
      hide() {
        clearTimeout(timer);
        if (!el.classList.contains('show')) return;
        el.classList.add('showing');
        afterTransition(el, () => { el.classList.remove('show', 'showing'); emit(el, 'hidden.toast'); });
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
    const t = e.target.closest('[data-toggle], [data-dismiss]');

    // Menu thả: bấm nút → mở / đóng; bấm ra ngoài hoặc bấm một mục trong menu → đóng
    if (t && t.dataset.toggle === 'dropdown') {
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
    const sel = t.dataset.target || (t.tagName === 'A' && t.getAttribute('href') !== '#' ? t.getAttribute('href') : null);

    if (t.dataset.dismiss) {
      const kind = t.dataset.dismiss;
      const box = (t.dataset.target && $(t.dataset.target)) || t.closest('.' + kind);
      if (!box) return;
      if (kind === 'modal') modal(box).hide();
      else if (kind === 'offcanvas') offcanvas(box).hide();
      else if (kind === 'toast') (box._toast || toast(box)).hide();
      return;
    }
    switch (t.dataset.toggle) {
      case 'modal': { const m = modal(sel); if (m) m.show(t); break; }
      case 'offcanvas': { const o = offcanvas(sel); if (o) o.toggle(t); break; }
      case 'tab': showTab(t); break;
      case 'collapse': {
        const box = $(sel);
        if (box) { const on = box.classList.toggle('show'); t.setAttribute('aria-expanded', on ? 'true' : 'false'); }
        break;
      }
    }
  });

  // Phím Esc: đóng menu thả, hoặc lớp nổi trên cùng
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (current) { closeDropdown(true); return; }
    const top = layers[layers.length - 1];
    if (top && top.el.dataset.keyboard !== 'false') top.api.hide();
  });

  // Giữ tiêu điểm bàn phím (Tab) trong lớp nổi trên cùng
  document.addEventListener('focusin', e => {
    const top = layers[layers.length - 1];
    if (top && !top.el.contains(e.target)) top.el.focus({ preventScroll: true });
  });

  window.TuongTac = { modal, offcanvas, toast, showTab, closeDropdown };
})();
