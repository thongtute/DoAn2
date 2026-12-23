/* =========================================================
   GIAO DIỆN – ui/anh-qr.js
   Ảnh và mã QR:
   - Khối ảnh: có ảnh thật (data URL) thì hiện ảnh, không thì hiện khối màu giả lập
   - Đọc ảnh người dùng chọn → thu nhỏ → data URL (lưu vào CSDL giả)
   - Mã QR giả (minh họa bố cục) hoặc ảnh QR thật chủ trọ đã tải lên
   ========================================================= */
(function () {
  const { esc } = UI;

  /* ---------------- Khối ảnh ---------------- */
  const hue = id => 150 + ((+id || 0) * 37) % 130;
  const isImg = src => typeof src === 'string' && /^(data:image|https?:|\.\.?\/)/.test(src);
  // Ảnh tĩnh trong thư mục anh/ được lưu dạng "anh/ten.jpg": thêm tiền tố đúng với độ sâu của trang đang mở
  const anhTinh = src => typeof src === 'string' && /^anh\//.test(src);
  const tienToAnh = () => { const i = location.pathname.lastIndexOf('/html/'); return i < 0 ? './' : '../'.repeat(location.pathname.slice(i + 6).split('/').length); };
  const urlAnh = src => (anhTinh(src) ? tienToAnh() + src : src);
  const ph = (src, id, style = '', icon = 'image', cls = '') =>
    `<div class="ph ${cls}" style="--h:${hue(id)};${style}">${isImg(src) || anhTinh(src) ? `<img class="ph-img" src="${esc(urlAnh(src))}" alt="" onerror="this.remove()">` : ``}</div>`;

  /* ---------------- Đọc ảnh tải lên ---------------- */
  function readImage(file, max = 1000, q = 0.75) {
    return new Promise((res, rej) => {
      if (!file) return res(null);
      if (!/^image\//.test(file.type)) return rej(new Error('Chỉ nhận tệp ảnh.'));
      const fr = new FileReader();
      fr.onerror = () => rej(new Error('Không đọc được tệp ảnh.'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => rej(new Error('Không đọc được tệp ảnh.'));
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', q));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  const readImages = (files, max, q) => Promise.all([...(files || [])].map(f => readImage(f, max, q)));

  /* ---------------- Mã QR ---------------- */
  // Vẽ mã QR giả (chỉ để minh họa bố cục)
  function drawQr(cv) {
    const n = 29, s = 8;
    cv.width = cv.height = n * s;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, n * s, n * s);
    let seed = [...(cv.dataset.seed || 'ancu')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const inFinder = (x, y) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
    g.fillStyle = '#111827';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inFinder(x, y) && rnd() < 0.5) g.fillRect(x * s, y * s, s, s);
    [[0, 0], [n - 7, 0], [0, n - 7]].forEach(([x, y]) => {
      g.fillStyle = '#111827'; g.fillRect(x * s, y * s, 7 * s, 7 * s);
      g.fillStyle = '#fff'; g.fillRect((x + 1) * s, (y + 1) * s, 5 * s, 5 * s);
      g.fillStyle = '#111827'; g.fillRect((x + 2) * s, (y + 2) * s, 3 * s, 3 * s);
    });
  }
  // Ảnh QR của tài khoản nhận tiền: ảnh thật nếu chủ trọ đã tải lên, không thì QR giả
  const qrHtml = (ttnt, seed, size = '') => (ttnt && isImg(ttnt.AnhQR)
    ? `<img src="${esc(ttnt.AnhQR)}" alt="Mã QR" style="width:${size || '232px'};max-width:100%;display:block">`
    : `<canvas class="qr-fake" data-seed="${esc(seed)}" ${size ? `style="width:${size};height:${size}"` : ''}></canvas>`);
  const drawAllQr = (el = document) => el.querySelectorAll('canvas.qr-fake').forEach(drawQr);

  Object.assign(UI, { hue, isImg, ph, readImage, readImages, drawQr, drawAllQr, qrHtml });
})();
