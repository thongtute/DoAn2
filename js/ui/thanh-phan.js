/* =========================================================
   GIAO DIỆN – ui/thanh-phan.js
   Thành phần giao diện dùng chung (phần bật / tắt hộp thoại nằm ở ui/tuong-tac.js):
   thông báo (toast), modal, offcanvas, form (đọc / điền / kiểm tra / gửi), chạy thao tác có báo lỗi,
   phân trang, tab có số đếm, danh sách link menu bên trái.
   ========================================================= */
(function () {
  const { esc } = UI;

  /* ---------------- Thông báo ---------------- */
  function toast(msg, tone) {
    let box = document.querySelector('.khung-thong-bao');
    if (!box) {
      box = document.createElement('div');
      box.className = 'khung-thong-bao toast-container position-fixed bottom-0 end-0 p-3';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = `toast align-items-center border-0 text-bg-${tone || 'success'}`;
    el.setAttribute('role', tone === 'danger' ? 'alert' : 'status');
    el.innerHTML = '<div class="d-flex"><div class="toast-body"></div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-dismiss="toast"></button></div>';
    el.querySelector('.toast-body').textContent = msg;
    box.appendChild(el);
    TuongTac.toast(el, tone === 'danger' ? 5000 : 3000).show();
    el.addEventListener('hidden.toast', () => el.remove());
  }

  // Hộp thoại / ngăn kéo theo selector (vd ".md-them") hoặc phần tử → { show(), hide(), toggle() }
  const byId = sel => (typeof sel === 'string' ? document.querySelector(sel) : sel);
  const modal = id => TuongTac.modal(byId(id));
  const offcanvas = id => TuongTac.offcanvas(byId(id));
  const go = (url, ms = 600) => setTimeout(() => { location.href = url; }, ms);

  /* ---------------- Form ---------------- */
  // Đọc dữ liệu form theo name (checkbox có value → mảng các giá trị được chọn; không có value → true/false)
  function formData(f) {
    const o = {};
    [...f.elements].forEach(el => {
      if (!el.name || el.disabled) return;
      if (el.type === 'checkbox') {
        if (el.hasAttribute('value')) { (o[el.name] = o[el.name] || []); if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked;
      } else if (el.type === 'radio') {
        if (el.checked) o[el.name] = el.value; else if (!(el.name in o)) o[el.name] = '';
      } else if (el.type === 'file') o[el.name] = el.files;
      else o[el.name] = typeof el.value === 'string' ? el.value.trim() : el.value;
    });
    return o;
  }
  function fill(f, obj) {
    [...f.elements].forEach(el => {
      if (!el.name || !(el.name in obj)) return;
      const v = obj[el.name];
      if (el.type === 'checkbox') el.checked = Array.isArray(v) ? v.includes(el.value) : !!v;
      else if (el.type === 'radio') el.checked = String(v) === el.value;
      else if (el.type !== 'file') el.value = v ?? '';
    });
  }
  function resetForm(f) {
    f.reset();
    f.classList.remove('was-validated');
    f.querySelectorAll('.dz-files').forEach(x => { x.textContent = ''; });
  }
  // Gắn xử lý submit: kiểm tra HTML5 → gọi handler(data) → lỗi thì báo, thành công thì đóng modal + báo
  function form(f, handler) {
    f.setAttribute('novalidate', '');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!f.checkValidity()) {
        f.classList.add('was-validated');
        const bad = f.querySelector('input:invalid, select:invalid, textarea:invalid');
        let ten = '';
        if (bad) {
          bad.focus();
          const box = bad.closest('[class*="col-"], .mb-3, .mb-4, td');
          const lbl = box && box.querySelector('.form-label');
          ten = (lbl ? lbl.textContent : bad.getAttribute('aria-label') || bad.placeholder || '').replace('*', '').trim();
        }
        toast(ten ? `Vui lòng kiểm tra ô “${ten}”.` : 'Vui lòng kiểm tra các ô được đánh dấu.', 'warning');
        return;
      }
      const btn = e.submitter;
      if (btn) btn.disabled = true;
      try {
        const msg = await handler(formData(f), f);
        if (msg === false) return;
        f.classList.remove('was-validated');
        const md = f.closest('.modal');
        if (md) modal(md).hide();
        if (typeof msg === 'string') toast(msg);
      } catch (err) {
        toast(err.message || String(err), 'danger');
      } finally { if (btn) btn.disabled = false; }
    });
  }
  // Chạy thao tác có thể lỗi (nút bấm) → báo kết quả
  function run(fn, okMsg) {
    try { const r = fn(); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); return r; } catch (err) { toast(err.message || String(err), "danger"); return undefined; }
  }

  /* ---------------- Phân trang, tab, menu ---------------- */
  // Phân trang: trả về mảng con của trang hiện tại, vẽ thanh phân trang vào el
  function pager(el, list, page, size, onGo, label = 'dòng') {
    const total = list.length, pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, page), pages);
    const from = total ? (page - 1) * size + 1 : 0, to = Math.min(total, page * size);
    let nums = '';
    for (let i = 1; i <= pages; i++) {
      if (pages > 7 && i > 1 && i < pages && Math.abs(i - page) > 1) { if (!nums.endsWith('…</span></li>')) nums += '<li class="page-item disabled"><span class="page-link">…</span></li>'; continue; }
      nums += i === page ? `<li class="page-item active"><span class="page-link">${i}</span></li>` : `<li class="page-item"><a class="page-link" href="#" data-page="${i}">${i}</a></li>`;
    }
    el.innerHTML = `<span>Hiển thị ${from}–${to} trong ${total} ${label}</span>` + (pages > 1 ? `<ul class="pagination pagination-sm">
      <li class="page-item ${page === 1 ? 'disabled' : ''}"><a class="page-link" href="#" data-page="${page - 1}">‹</a></li>${nums}
      <li class="page-item ${page === pages ? 'disabled' : ''}"><a class="page-link" href="#" data-page="${page + 1}">›</a></li></ul>` : '');
    el.querySelectorAll('[data-page]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); onGo(+a.dataset.page); }));
    return list.slice((page - 1) * size, page * size);
  }
  // Tab có số đếm: items = [[khóa, nhãn, số]]
  function tabs(ul, items, active, onChange) {
    ul.innerHTML = items.map(([k, label, n]) => `<li class="nav-item"><a class="nav-link${k === active ? ' active' : ''}" href="#" data-tab="${k}">${label}${n != null ? `<span class="count">${n}</span>` : ''}</a></li>`).join('');
    ul.querySelectorAll('[data-tab]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); onChange(a.dataset.tab); }));
  }

  Object.assign(UI, { toast, modal, offcanvas, go, formData, fill, resetForm, form, run, pager, tabs });
})();
