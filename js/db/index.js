/* =========================================================
   CSDL GIẢ – db/index.js (nạp cuối cùng trong nhóm db/)
   - Khởi động: mở kho dữ liệu. Lần đầu chưa có dữ liệu thì sinh dữ liệu mẫu;
     các lần sau thì cập nhật trạng thái theo ngày (hợp đồng sắp hết hạn, hóa đơn quá hạn).
   - "Khôi phục dữ liệu mẫu" = DB.reset().
   ========================================================= */

// Cập nhật trạng thái hợp đồng và hóa đơn theo ngày hôm nay; lưu lại nếu có thay đổi
DB.syncTrangThai = function () {
  let doi = false;
  DB.T('HopDong').forEach(function (h) {
    const s = DB.hdTrangThai(h);
    if (h.TrangThai !== s) {
      h.TrangThai = s;
      doi = true;
    }
  });
  DB.T('HoaDon').forEach(function (h) {
    const s = DB.hdnTrangThai(h);
    if (h.TrangThai !== s) {
      h.TrangThai = s;
      doi = true;
    }
  });
  if (doi) DB.persist();
};

// Xóa dữ liệu và tạo lại dữ liệu mẫu
DB.reset = function () {
  DB.seed();
  DB.persist();
  DB.fire();
};

if (DB.open()) {
  DB.syncTrangThai();
} else {
  DB.seed();
  DB.persist();
}
