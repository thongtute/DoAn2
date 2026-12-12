/* =========================================================
   GIAO DIỆN – ui/trang.js
   Thông tin trang hiện tại + kiểm tra đăng nhập & phân quyền theo phiên (DB.session()).
   Chưa đăng nhập / sai vai trò → ẩn trang và chuyển hướng ngay.
   Khi làm thật (ASP.NET MVC): phân quyền dùng [Authorize] phía server.

   Thuộc tính trên <body>:
     data-area   = public | user | admin | auth | print
     data-menu   = khóa mục menu đang chọn
     data-title  = tiêu đề trang
     data-root   = đường dẫn về thư mục gốc ("" ở gốc, "../" ở thư mục con)
     data-owner  = "1" nếu trang chỉ dành cho Chủ trọ          (xử lý ở khung-quan-tri.js)
     data-tenant = "1" nếu trang chỉ dành cho Khách thuê
                   (đang đứng tên hợp đồng)                   (xử lý ở khung-khach.js)

   Kết quả: UI.trang = { area, menu, title, root, redirecting, denied }, UI.me, UI.root, UI.blocked()
   ========================================================= */
(function () {
  const body = document.body;
  const trang = {
    area: body.dataset.area || 'public',
    menu: body.dataset.menu || '',
    title: body.dataset.title || '',
    root: body.dataset.root ?? '../',
    redirecting: false, // đang chuyển sang trang khác (chưa đăng nhập / sai vai trò)
    denied: false       // ở lại trang nhưng không được xem nội dung (khung-*.js đặt khi thiếu quyền)
  };
  const { area, root } = trang;
  const me = DB.session();

  // Đường dẫn trang hiện tại tính từ thư mục html/ (vd "html/quan-tri/index.html?x=1") để ghi vào ?next=
  function herePath() {
    const parts = location.pathname.split('/');
    const i = parts.lastIndexOf('html');
    const file = parts.pop() || 'index.html';
    const duong = i >= 0 ? parts.slice(i).join('/') + '/' : '';
    return duong + file + location.search;
  }
  function redirect(url) {
    trang.redirecting = true;
    document.documentElement.style.visibility = 'hidden';
    location.replace(url);
  }
  if (area === 'admin' || area === 'user' || area === 'print') {
    if (!me) redirect(root + 'html/cong-khai/dang-nhap.html?next=' + encodeURIComponent(herePath()));
    else if (area === 'admin' && me.isKhach) redirect(root + 'html/khach/' + (me.isTenant ? 'phong-dang-thue.html' : 'yeu-cau-thue.html'));
    else if (area === 'user' && me.isStaff) redirect(root + 'html/quan-tri/index.html');
  }

  Object.assign(UI, {
    trang, me, root,
    blocked: () => trang.redirecting || trang.denied
  });
})();
