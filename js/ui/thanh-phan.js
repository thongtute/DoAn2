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
      box.className = 'khung-thong-bao thong-bao-nhom vi-tri-co-dinh sat-duoi sat-phai dem-trung';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = `thong-bao-nhanh can-giua-doc vien-khong huy-hieu-${tone || 'xanh-la'}`;
    el.setAttribute('role', tone === 'do' ? 'alert' : 'status');
    el.innerHTML = '<div class="xep-hang"><div class="thong-bao-noi-dung"></div><button type="button" class="nut-dong nut-dong-trang cach-phai-vua cach-tu-dong" data-dong="thong-bao"></button></div>';
    el.querySelector('.thong-bao-noi-dung').textContent = msg;
    box.appendChild(el);
    TuongTac.toast(el, tone === 'do' ? 5000 : 3000).show();
    el.addEventListener('thong-bao-an', () => el.remove());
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
    f.classList.remove('da-kiem-tra');
    f.querySelectorAll('.dz-files').forEach(x => { x.textContent = ''; });
  }
  // Gắn xử lý submit: kiểm tra HTML5 → gọi handler(data) → lỗi thì báo, thành công thì đóng modal + báo
  function form(f, handler) {
    f.setAttribute('novalidate', '');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!f.checkValidity()) {
        f.classList.add('da-kiem-tra');
        const bad = f.querySelector('input:invalid, select:invalid, textarea:invalid');
        let ten = '';
        if (bad) {
          bad.focus();
          const box = bad.closest('[class*="cot-"], [class*="cach-duoi"], td');
          const lbl = box && box.querySelector('.nhan-o');
          ten = (lbl ? lbl.textContent : bad.getAttribute('aria-label') || bad.placeholder || '').replace('*', '').trim();
        }
        toast(ten ? `Vui lòng kiểm tra ô “${ten}”.` : 'Vui lòng kiểm tra các ô được đánh dấu.', 'vang');
        return;
      }
      const btn = e.submitter;
      if (btn) btn.disabled = true;
      try {
        const msg = await handler(formData(f), f);
        if (msg === false) return;
        f.classList.remove('da-kiem-tra');
        const md = f.closest('.hop-thoai');
        if (md) modal(md).hide();
        if (typeof msg === 'string') toast(msg);
      } catch (err) {
        toast(err.message || String(err), 'do');
      } finally { if (btn) btn.disabled = false; }
    });
  }
  // Chạy thao tác có thể lỗi (nút bấm) → báo kết quả
  function run(fn, okMsg) {
    try { const r = fn(); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); return r; } catch (err) { toast(err.message || String(err), "do"); return undefined; }
  }

  /* ---------------- Phân trang, tab, menu ---------------- */
  // Phân trang: trả về mảng con của trang hiện tại, vẽ thanh phân trang vào el
  function pager(el, list, page, size, onGo, label = 'dòng') {
    const total = list.length, pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, page), pages);
    const from = total ? (page - 1) * size + 1 : 0, to = Math.min(total, page * size);
    let nums = '';
    for (let i = 1; i <= pages; i++) {
      if (pages > 7 && i > 1 && i < pages && Math.abs(i - page) > 1) { if (!nums.endsWith('…</span></li>')) nums += '<li class="trang-muc disabled"><span class="trang-lien">…</span></li>'; continue; }
      nums += i === page ? `<li class="trang-muc active"><span class="trang-lien">${i}</span></li>` : `<li class="trang-muc"><a class="trang-lien" href="#" data-page="${i}">${i}</a></li>`;
    }
    el.innerHTML = `<span>Hiển thị ${from}–${to} trong ${total} ${label}</span>` + (pages > 1 ? `<ul class="phan-trang phan-trang-nho">
      <li class="trang-muc ${page === 1 ? 'disabled' : ''}"><a class="trang-lien" href="#" data-page="${page - 1}">‹</a></li>${nums}
      <li class="trang-muc ${page === pages ? 'disabled' : ''}"><a class="trang-lien" href="#" data-page="${page + 1}">›</a></li></ul>` : '');
    el.querySelectorAll('[data-page]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); onGo(+a.dataset.page); }));
    return list.slice((page - 1) * size, page * size);
  }
  // Tab có số đếm: items = [[khóa, nhãn, số]]
  function tabs(ul, items, active, onChange) {
    ul.innerHTML = items.map(([k, label, n]) => `<li class="tab-muc"><a class="tab-nut${k === active ? ' active' : ''}" href="#" data-tab="${k}">${label}${n != null ? `<span class="count">${n}</span>` : ''}</a></li>`).join('');
    ul.querySelectorAll('[data-tab]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); onChange(a.dataset.tab); }));
  }

  /* ---------------- Thẻ số liệu, mục việc (icon Font Awesome: truyền tên sau fa-, vd 'receipt') ---------------- */
  // Thẻ số liệu: icon, tông màu ('' | green | amber | red | gray), giá trị, nhãn
  function statCard(icon, tone, value, label, cot = 'cot-1-2-sm cot-1-4-xl') {
    return `
      <div class="${cot}">
        <div class="the">
          <div class="so-lieu-the">
            <div class="so-lieu-bieu-tuong ${tone}">
              <i class="fa-solid fa-${icon}"></i>
            </div>
            <div>
              <div class="so-lieu-gia-tri">${value}</div>
              <div class="so-lieu-nhan">${label}</div>
            </div>
          </div>
        </div>
      </div>`;
  }
  // Mục việc cần làm: icon có thể bỏ trống
  function todoItem(href, icon, tone, t, d) {
    return `
      <a class="todo" href="${href}">
        <span class="so-lieu-bieu-tuong ${tone}">
          ${icon ? `<i class="fa-solid fa-${icon}"></i>` : ''}
        </span>
        <div>
          <div class="t">${t}</div>
          <div class="d">${d}</div>
        </div>
      </a>`;
  }

  Object.assign(UI, { toast, modal, offcanvas, go, formData, fill, resetForm, form, run, pager, tabs, statCard, todoItem });
})();
