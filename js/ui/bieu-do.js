/* =========================================================
   GIAO DIỆN – ui/bieu-do.js   (chỉ admin/bao-cao.html nạp)
   Biểu đồ cột chồng vẽ bằng SVG, JavaScript thuần (không dùng thư viện biểu đồ).

   BieuDo.cotChong(khung, {
     nhan:  ['T11/25', 'T12/25', …],                       nhãn trục ngang
     chuoi: [{ ten: 'Đã thu', mau: '#2a78d6', so: [85.1, …] },  chuỗi dưới cùng vẽ trước
             { ten: 'Còn nợ', mau: '#eb6834', so: [0, …] }],
     donVi: 'tr',                                            hậu tố nhãn trục dọc (120 tr)
     dinhDang: v => '85,1 triệu',                            cách ghi số trong khung chú thích
     tieuDeTong: 'Tổng'
   })
   - khung: phần tử có chiều cao cố định (vd .chart-box 290px); bề rộng co giãn theo trang.
   - Gọi lại với dữ liệu mới thì vẽ lại; tự vẽ lại khi khung đổi kích thước.
   - Rê chuột vào một cột: hiện khung chú thích (từng chuỗi + tổng).
   ========================================================= */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const CHU = '#6a7389', LUOI = '#eef0f4', TRUC = '#d9dfea';
  const make = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Bước chia trục tròn trịa: 1, 2, 5 × 10^n (vd 20 → 0, 20, 40 … 120)
  function buocChia(max, soVach) {
    const tho = max / soVach;
    const mu = Math.pow(10, Math.floor(Math.log10(tho)));
    const f = tho / mu;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mu;
  }
  // Đo bề rộng chữ để chừa chỗ cho nhãn trục dọc
  const doChu = (() => {
    const ctx = document.createElement('canvas').getContext('2d');
    return (text, font) => { ctx.font = font; return ctx.measureText(text).width; };
  })();
  // Hình chữ nhật bo 2 góc trên (đầu cột)
  function cotBoGoc(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    return `M${x} ${y + h}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h}Z`;
  }

  function ve(khung) {
    const st = khung._bieuDo, o = st.opt;
    const W = khung.clientWidth, H = khung.clientHeight;
    if (!W || !H) return;
    const svg = st.svg;
    svg.textContent = '';
    make('rect', { width: W, height: H, fill: 'transparent' }, svg);
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

    const font = `11px ${getComputedStyle(khung).fontFamily}`;
    const n = o.nhan.length;
    const tong = o.nhan.map((_, i) => o.chuoi.reduce((s, c) => s + (+c.so[i] || 0), 0));
    const lonNhat = Math.max(1e-9, ...tong);
    const buoc = buocChia(lonNhat, Math.max(3, Math.min(10, Math.floor((H - 30) / 40))));
    const dinh = Math.ceil(lonNhat / buoc - 1e-9) * buoc;
    const vach = []; for (let v = 0; v <= dinh + buoc / 2; v += buoc) vach.push(+v.toFixed(6));
    const nhanDoc = v => `${v.toLocaleString('vi-VN')} ${o.donVi || ''}`.trim();

    // Vùng vẽ
    const trai = Math.ceil(Math.max(...vach.map(v => doChu(nhanDoc(v), font)))) + 10;
    const tren = 8, duoi = 24, phai = 4;
    const rong = W - trai - phai, cao = H - tren - duoi;
    const y = v => tren + cao * (1 - v / dinh);

    // Lưới ngang + nhãn trục dọc
    vach.forEach(v => {
      const yy = Math.round(y(v)) + .5;
      make('line', { x1: trai, x2: W - phai, y1: yy, y2: yy, stroke: v === 0 ? TRUC : LUOI }, svg);
      const t = make('text', { x: trai - 8, y: yy, 'text-anchor': 'end', 'dominant-baseline': 'middle', fill: CHU, 'font-size': 11 }, svg);
      t.textContent = nhanDoc(v);
    });

    // Cột: mỗi kỳ một cột, các chuỗi chồng lên nhau; cột rộng tối đa 26px
    const o_ = rong / Math.max(n, 1);
    const wCot = Math.max(2, Math.min(26, o_ * .72));
    const nhanNgang = o.nhan.map(s => doChu(s, font));
    const buocNhan = Math.max(1, Math.ceil((Math.max(0, ...nhanNgang) + 8) / o_)); // thưa nhãn khi chật
    st.cot = [];
    o.nhan.forEach((nh, i) => {
      const cx = trai + o_ * (i + .5), x = cx - wCot / 2;
      let cong = 0;
      const doan = [];
      o.chuoi.forEach(c => { const v = +c.so[i] || 0; if (v > 0) { doan.push({ c, tu: cong, den: cong + v }); cong += v; } });
      doan.forEach((d, k) => {
        const laDinh = k === doan.length - 1;
        const y1 = y(d.den), y0 = y(d.tu);
        const hCot = Math.max(0, y0 - y1 - (laDinh ? 0 : 2)); // khe trắng 2px giữa 2 đoạn
        const yDau = laDinh ? y1 : y1 + 2;
        if (hCot <= 0) return;
        make('path', { d: laDinh ? cotBoGoc(x, yDau, wCot, hCot, 4) : `M${x} ${yDau}h${wCot}v${hCot}h${-wCot}z`, fill: d.c.mau }, svg);
      });
      if (i % buocNhan === 0) {
        const t = make('text', { x: cx, y: tren + cao + 16, 'text-anchor': 'middle', fill: CHU, 'font-size': 11 }, svg);
        t.textContent = nh;
      }
      // Vùng rê chuột: cả cột dọc của kỳ đó
      const vung = make('rect', { x: trai + o_ * i, y: tren, width: o_, height: cao, fill: 'transparent' }, svg);
      const dinhCot = doan.length ? y(cong) : y(0);
      vung.addEventListener('mouseenter', () => hienChuThich(khung, i, cx, wCot, dinhCot));
      vung.addEventListener('mouseleave', () => { st.tip.style.display = 'none'; });
    });
  }

  function hienChuThich(khung, i, cx, wCot, yDinh) {
    const st = khung._bieuDo, o = st.opt, tip = st.tip;
    const fmt = o.dinhDang || (v => String(v));
    const tong = o.chuoi.reduce((s, c) => s + (+c.so[i] || 0), 0);
    tip.innerHTML = `<b>${esc(o.nhan[i])}</b>` +
      o.chuoi.map(c => `<div><i style="background:${esc(c.mau)}"></i>${esc(c.ten)}: ${esc(fmt(+c.so[i] || 0))}</div>`).join('') +
      `<div class="bd-tong">${esc(o.tieuDeTong || 'Tổng')}: ${esc(fmt(tong))}</div>`;
    tip.style.display = 'block';
    const W = khung.clientWidth, H = khung.clientHeight, w = tip.offsetWidth, h = tip.offsetHeight;
    let left = cx + wCot / 2 + 8;
    if (left + w > W) left = cx - wCot / 2 - 8 - w;
    const top = Math.max(0, Math.min(H - h, yDinh - h / 2));
    tip.style.left = Math.max(0, left) + 'px';
    tip.style.top = top + 'px';
  }

  function cotChong(khung, opt) {
    if (!khung) return;
    if (!khung._bieuDo) {
      khung.classList.add('bieu-do');
      khung.textContent = '';
      const svg = make('svg', { 'aria-hidden': 'true' }, khung);
      const tip = document.createElement('div');
      tip.className = 'bd-tip';
      khung.appendChild(tip);
      khung._bieuDo = { svg, tip, opt };
      if (window.ResizeObserver) new ResizeObserver(() => ve(khung)).observe(khung);
      else window.addEventListener('resize', () => ve(khung));
    }
    khung._bieuDo.opt = opt;
    khung._bieuDo.tip.style.display = 'none';
    ve(khung);
  }

  window.BieuDo = { cotChong };
})();
