/* =========================================================
   CSDL GIẢ – db/du-lieu-mau.js
   Sinh dữ liệu mẫu theo NGÀY HIỆN TẠI của máy (kỳ hóa đơn đang làm = tháng trước):
   3 dãy, 42 phòng, khoảng 60 hợp đồng (có người thuê cũ đã thanh lý), khoảng 400 hóa đơn
   trong 13 tháng, chỉ số điện nước, thanh toán, yêu cầu thuê, sự cố.
   Dùng bộ số giả ngẫu nhiên có hạt giống cố định: cùng một ngày luôn ra cùng dữ liệu.
   Gọi khi mở lần đầu và khi bấm "Khôi phục dữ liệu mẫu" (xem db/index.js).
   Lưu ý: thứ tự các lệnh gọi số ngẫu nhiên KHÔNG được đổi, nếu không dữ liệu sẽ khác.
   ========================================================= */

DB.seed = function () {
  DB.clear();

  // Bộ số giả ngẫu nhiên có hạt giống 2026 (luôn ra cùng một dãy số)
  let hat = 2026;
  function rnd() {
    hat = (hat + 0x6D2B79F5) | 0;
    let x = Math.imul(hat ^ (hat >>> 15), 1 | hat);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }
  // Số nguyên ngẫu nhiên trong [a, b]
  function ri(a, b) {
    return a + Math.floor(rnd() * (b - a + 1));
  }

  const T0 = DB.today();
  const b0 = DB.parse(T0);
  const Y0 = b0.getFullYear();
  const M0 = b0.getMonth() + 1;
  // Ngày thứ d của tháng (cách tháng hiện tại k tháng)
  function mo(k, d) {
    const x = new Date(Y0, M0 - 1 + k, 1);
    const cuoi = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(d, cuoi));
    return DB.isoOf(x);
  }
  // Thời điểm cách hôm nay n ngày
  function ago(n, hh, mm) {
    if (hh === undefined) hh = 9;
    if (mm === undefined) mm = 0;
    return DB.addDays(T0, -n) + 'T' + DB.pad(hh) + ':' + DB.pad(mm);
  }
  const PW = DB.hash('123456');

  // Ảnh minh chứng chuyển khoản (ảnh minh họa, lần lượt 4 file ck-mau-1..4.jpg trong thư mục anh/)
  let demCK = 0;
  function anhCK() {
    demCK++;
    return 'anh/ck-mau-' + ((demCK % 4) + 1) + '.jpg';
  }

  /* ---------- Vai trò, tài khoản, nhân viên ---------- */
  ['Khách', 'Nhân viên', 'Chủ trọ'].forEach(function (n) { DB.insert('VaiTro', { TenVaiTro: n }); });

  function taiKhoan(HoTen, SoDienThoai, Email, MaVaiTro, NgayTao, TrangThai) {
    if (TrangThai === undefined) TrangThai = 'Hoạt động';
    return DB.insert('TaiKhoan', { MaVaiTro: MaVaiTro, HoTen: HoTen, SoDienThoai: SoDienThoai, Email: Email, MatKhau: PW, TrangThai: TrangThai, NgayTao: NgayTao });
  }
  const tkChu = taiKhoan('Nguyễn Trường Thông', '0912345678', 'thong.nt@ancu.vn', DB.ROLE.CHU_TRO, mo(-24, 1));
  const tkDuc = taiKhoan('Nguyễn Anh Đức', '0905112233', 'duc.na@ancu.vn', DB.ROLE.NHAN_VIEN, mo(-20, 1));
  const tkHoa = taiKhoan('Lê Thị Hoa', '0916223344', 'hoa.lt@ancu.vn', DB.ROLE.NHAN_VIEN, mo(-15, 15));
  const tkViet = taiKhoan('Trần Quốc Việt', '0934556677', 'viet.tq@ancu.vn', DB.ROLE.NHAN_VIEN, mo(-23, 10), 'Bị khóa');

  function nhanVien(tk, NgayVaoLam, TrangThai) {
    if (TrangThai === undefined) TrangThai = 'Đang làm';
    return DB.insert('NhanVien', { MaTaiKhoan: tk.MaTaiKhoan, HoTen: tk.HoTen, SoDienThoai: tk.SoDienThoai, Email: tk.Email, NgayVaoLam: NgayVaoLam, TrangThai: TrangThai });
  }
  const nvDuc = nhanVien(tkDuc, mo(-20, 1));
  const nvHoa = nhanVien(tkHoa, mo(-15, 15));
  const nvViet = nhanVien(tkViet, mo(-23, 10), 'Đã nghỉ');
  nhanVien(tkChu, mo(-24, 1)); // chủ trọ cũng lập hợp đồng → cần 1 dòng NhanVien

  /* ---------- Dãy trọ, loại phòng ---------- */
  const day = [
    ['Nhà trọ An Cư A', '25', 'Tô Hiệu', 'Phường Phố Hiến', 'Khóa vân tay cổng chính, giờ giấc tự do. Sân để xe có mái che, camera 24/7.'],
    ['Nhà trọ An Cư B', '112', 'Nguyễn Văn Linh', 'Phường Sơn Nam', 'Gần khu công nghiệp, ô tô vào tận cổng. Có sân phơi chung tầng thượng.'],
    ['Nhà trọ An Cư C', '8 ngõ 46', 'Điện Biên', 'Phường Hồng Châu', 'Ngõ yên tĩnh, gần chợ và trường học. Phù hợp gia đình nhỏ.']
  ];
  const dayRows = [];
  for (let i = 0; i < day.length; i++) {
    dayRows.push(DB.insert('DayTro', {
      TenDayTro: day[i][0], SoNha: day[i][1], Duong: day[i][2], PhuongXa: day[i][3], QuanHuyen: null,
      TinhThanhPho: 'Hưng Yên', MoTa: day[i][4], AnhDaiDien: 'anh/day-' + 'ABC'[i] + '.jpg'
    }));
  }

  const loaiPhong = [
    ['Phòng đơn', 'Khoảng 16–18 m², WC riêng, không gác', 1800000, 2],
    ['Phòng gác xép', 'Có gác lửng để ngủ, phù hợp 2–3 người', 2300000, 3],
    ['Phòng khép kín', 'Bếp + WC riêng trong phòng', 2600000, 3],
    ['Căn hộ mini', '1 phòng ngủ + phòng khách nhỏ, ban công', 4200000, 4],
    ['Phòng ở ghép', 'Phòng lớn cho 4–6 người ở ghép', 3000000, 6]
  ];
  for (let i = 0; i < loaiPhong.length; i++) {
    DB.insert('LoaiPhong', {
      TenLoaiPhong: loaiPhong[i][0], MoTa: loaiPhong[i][1], GiaThamKhao: loaiPhong[i][2],
      SoNguoiToiDaMacDinh: loaiPhong[i][3]
    });
  }

  // Mô tả chung theo loại phòng: d = đơn, g = gác xép, k = khép kín, m = căn hộ mini
  const MOTA = {
    d: 'Phòng đơn thoáng, có cửa sổ, phù hợp 1–2 người đi làm hoặc sinh viên.',
    g: 'Có gác lửng rộng để ngủ, tầng dưới làm chỗ sinh hoạt, nấu ăn.',
    k: 'Khép kín có bếp nấu và WC riêng trong phòng, giờ giấc tự do.',
    m: 'Căn hộ 1 phòng ngủ + phòng khách nhỏ, ban công phơi đồ, phù hợp gia đình.'
  };

  /* ---------- Phòng trọ ----------
     Mỗi dòng: tên, loại, tầng, m², giá, số người tối đa, trạng thái (T thuê / E trống / S sửa), tiện nghi */
  const ROOMS = `A101 d 1 18 1800000 2 T Nóng lạnh,WC riêng
A102 d 1 18 1800000 2 E Nóng lạnh,WC riêng,Giường tủ
A103 g 1 22 2300000 3 T Gác xép,Nóng lạnh,WC riêng
A104 g 1 22 2300000 3 T Gác xép,Điều hòa,WC riêng
A105 g 1 22 2300000 3 T Gác xép,Nóng lạnh
A106 d 1 16 1700000 2 T Nóng lạnh
A201 k 2 24 2600000 3 T Điều hòa,Nóng lạnh,WC riêng
A202 g 2 22 2300000 3 T Gác xép,Nóng lạnh,WC riêng
A203 g 2 22 2500000 3 T Gác xép,Điều hòa,Nóng lạnh,WC riêng
A204 k 2 25 2600000 3 T Điều hòa,Nóng lạnh,WC riêng,Ban công
A205 g 2 22 2300000 3 T Gác xép,Nóng lạnh
A206 k 2 24 2600000 3 S Điều hòa,Nóng lạnh,WC riêng
A301 k 3 25 2600000 3 T Điều hòa,Nóng lạnh,WC riêng
A302 k 3 25 2600000 3 T Điều hòa,Nóng lạnh,WC riêng
A303 g 3 22 2300000 3 T Gác xép,Nóng lạnh
A304 g 3 23 2400000 3 T Gác xép,Điều hòa,Ban công
A305 m 3 35 4300000 4 E Điều hòa,Máy giặt,Ban công,Tủ lạnh,WC riêng
A306 d 3 18 1800000 2 T Nóng lạnh,WC riêng
B101 d 1 16 1700000 2 T Nóng lạnh
B102 d 1 16 1700000 2 T Nóng lạnh
B103 g 1 22 2300000 3 T Gác xép,Nóng lạnh
B104 g 1 22 2300000 3 E Gác xép,Điều hòa,WC riêng
B105 g 1 22 2300000 3 T Gác xép,Nóng lạnh,WC riêng
B201 k 2 25 2600000 3 E Điều hòa,Nóng lạnh,Ban công,WC riêng
B202 k 2 25 2600000 3 T Điều hòa,Nóng lạnh,WC riêng
B203 k 2 24 2600000 3 T Điều hòa,Nóng lạnh,WC riêng
B204 g 2 22 2300000 3 T Gác xép,Nóng lạnh
B205 d 2 16 1700000 2 T Nóng lạnh
B206 d 2 16 1700000 2 E Nóng lạnh
B301 m 3 35 4200000 4 T Điều hòa,Máy giặt,Tủ lạnh,Ban công,WC riêng
B302 d 3 16 1700000 2 S Nóng lạnh
B303 k 3 25 2600000 3 T Điều hòa,Nóng lạnh,WC riêng
C101 k 1 24 2500000 3 E Điều hòa,Nóng lạnh,WC riêng,Giường tủ
C102 g 1 23 2400000 3 T Gác xép,Nóng lạnh
C103 g 1 23 2400000 3 T Gác xép,Nóng lạnh,WC riêng
C104 d 1 18 1800000 2 T Nóng lạnh,WC riêng
C105 d 1 18 1800000 2 T Nóng lạnh,WC riêng
C201 k 2 24 2500000 3 T Điều hòa,Nóng lạnh,WC riêng
C202 k 2 24 2500000 3 T Điều hòa,Nóng lạnh,WC riêng
C203 g 2 23 2400000 3 E Gác xép,Ban công
C204 m 2 35 4200000 4 T Điều hòa,Máy giặt,Ban công,WC riêng
C205 g 2 23 2400000 3 T Gác xép,Điều hòa`;

  const phong = {};
  const dongPhong = ROOMS.split('\n');
  for (let i = 0; i < dongPhong.length; i++) {
    const cot = dongPhong[i].trim().split(' ');
    const ten = cot[0], loai = cot[1], tang = cot[2], dt = cot[3], gia = cot[4], max = cot[5], st = cot[6];
    const tienNghi = cot.slice(7).join(' ');
    const maLoai = { d: 1, g: 2, k: 3, m: 4 }[loai];
    const trangThai = { T: 'Đã thuê', E: 'Trống', S: 'Đang sửa chữa' }[st];
    phong[ten] = DB.insert('PhongTro', {
      MaDayTro: dayRows[ten.charCodeAt(0) - 65].MaDayTro, MaLoaiPhong: maLoai, TenPhong: ten, Tang: +tang,
      DienTich: +dt, GiaThue: +gia, SoNguoiToiDa: +max, TienNghi: tienNghi.split(',').join(', '),
      MoTa: MOTA[loai], TrangThai: trangThai
    });
  }
  phong.C101.MoTa = 'Phòng tầng 1, cửa sổ thoáng, gần chợ và trường học. Khép kín có bếp nấu riêng, giờ giấc tự do, khóa vân tay cổng chính. Phù hợp gia đình nhỏ hoặc 2–3 bạn ở ghép.';

  // Ảnh của từng phòng:
  // - Phòng đã thuê: ảnh bìa anh/<tên phòng>.jpg + 4 ảnh phụ xoay vòng từ anh/phu-1..6.jpg
  // - 3 phòng trống có ảnh thật (A102, A206, A305): 6 ảnh thật, mỗi phòng một ảnh bìa khác nhau
  // - Các phòng trống còn lại: ảnh có sẵn anh/<tên phòng>.jpg
  const PHONG_ANH_THAT = ['A102', 'A206', 'A305'];
  const ANH_GOC_GIUONG = ['anh/phong-that-5.jpg', 'anh/phong-that-6.jpg', 'anh/phong-that-4.jpg'];
  const ANH_CHUNG = ['anh/phong-that-2.jpg', 'anh/phong-that-1.jpg', 'anh/phong-that-3.jpg'];
  const ANH_PHU = ['anh/phu-1.jpg', 'anh/phu-2.jpg', 'anh/phu-3.jpg', 'anh/phu-4.jpg', 'anh/phu-5.jpg', 'anh/phu-6.jpg'];
  let thuTuTrong = 0;
  let thuTuPhong = 0;
  for (const ten in phong) {
    const p = phong[ten];
    if (p.TrangThai === 'Đã thuê') {
      DB.insert('AnhPhong', { MaPhong: p.MaPhong, DuongDan: 'anh/' + p.TenPhong + '.jpg', MoTa: null });
      for (let j = 0; j < 4; j++) {
        DB.insert('AnhPhong', { MaPhong: p.MaPhong, DuongDan: ANH_PHU[(thuTuPhong + j) % ANH_PHU.length], MoTa: null });
      }
      thuTuPhong++;
    } else if (PHONG_ANH_THAT.includes(p.TenPhong)) {
      const bia = thuTuTrong % 3;
      const danhSach = [ANH_GOC_GIUONG[bia], ANH_GOC_GIUONG[(bia + 1) % 3], ANH_GOC_GIUONG[(bia + 2) % 3]].concat(ANH_CHUNG);
      for (let j = 0; j < danhSach.length; j++) {
        DB.insert('AnhPhong', { MaPhong: p.MaPhong, DuongDan: danhSach[j], MoTa: null });
      }
      thuTuTrong++;
    } else {
      DB.insert('AnhPhong', { MaPhong: p.MaPhong, DuongDan: 'anh/' + p.TenPhong + '.jpg', MoTa: null });
    }
  }

  /* ---------- Dịch vụ ---------- */
  const dien = DB.insert('DichVu', { TenDV: 'Điện', LoaiDichVu: 'Theo chỉ số', DonGia: 3500, DonViTinh: 'kWh', TrangThai: 'Đang áp dụng' });
  const nuoc = DB.insert('DichVu', { TenDV: 'Nước', LoaiDichVu: 'Theo chỉ số', DonGia: 20000, DonViTinh: 'm³', TrangThai: 'Đang áp dụng' });
  const wifi = DB.insert('DichVu', { TenDV: 'Wifi', LoaiDichVu: 'Cố định', DonGia: 100000, DonViTinh: 'phòng/tháng', TrangThai: 'Đang áp dụng' });
  const rac = DB.insert('DichVu', { TenDV: 'Rác, vệ sinh chung', LoaiDichVu: 'Cố định', DonGia: 30000, DonViTinh: 'người/tháng', TrangThai: 'Đang áp dụng' });
  const xe = DB.insert('DichVu', { TenDV: 'Gửi xe máy', LoaiDichVu: 'Cố định', DonGia: 100000, DonViTinh: 'xe/tháng', TrangThai: 'Đang áp dụng' });
  DB.insert('DichVu', { TenDV: 'Giặt sấy', LoaiDichVu: 'Cố định', DonGia: 50000, DonViTinh: 'phòng/tháng', TrangThai: 'Ngừng áp dụng' });

  /* ---------- Mẫu hợp đồng ---------- */
  // Các điều khoản có chỗ trống {TenTruong}, khi lập hợp đồng sẽ được điền giá trị thật
  const DK = `Điều 1. Bên A cho Bên B thuê phòng {TenPhong}, diện tích {DienTich} m², để ở. Số người ở tối đa: {SoNguoiToiDa} người.
Điều 2. Thời hạn thuê {ThoiHanThang} tháng, từ ngày {NgayBatDau} đến ngày {NgayKetThuc}.
Điều 3. Giá thuê {GiaThue}/tháng, thanh toán trước ngày {NgayThanhToanHangThang} hằng tháng. Điện, nước tính theo chỉ số thực tế và đơn giá hiện hành; dịch vụ tính theo đăng ký.
Điều 4. Bên B đặt cọc {TienCoc}. Tiền cọc được quyết toán khi kết thúc hợp đồng, sau khi trừ các khoản còn nợ và chi phí hư hỏng (nếu có).
Điều 5. Bên B giữ gìn tài sản trong phòng, không tự ý sửa chữa, cải tạo. Hư hỏng do Bên B gây ra thì Bên B chịu chi phí.
Điều 6. Trả phòng trước hạn khi đang hưởng khuyến mãi thì Bên B hoàn lại toàn bộ số tiền đã được giảm.
Điều 7. Mọi thay đổi sau khi ký được lập thành phụ lục hợp đồng.`;
  const mau2025 = DB.insert('MauHopDong', { TenMau: 'Mẫu hợp đồng 2025', NoiDungDieuKhoan: DK.split('\n').slice(0, 5).join('\n'), LaMacDinh: false, TrangThai: 'Ngừng sử dụng', NgayCapNhat: mo(-16, 20) });
  const mauChuan = DB.insert('MauHopDong', { TenMau: 'Mẫu hợp đồng chuẩn 2026', NoiDungDieuKhoan: DK, LaMacDinh: true, TrangThai: 'Đang sử dụng', NgayCapNhat: mo(-10, 5) });
  const dieu6 = 'Điều 6. Trả phòng trước hạn khi đang hưởng khuyến mãi thì Bên B hoàn lại toàn bộ số tiền đã được giảm.\n';
  const mauNgan = DB.insert('MauHopDong', {
    TenMau: 'Mẫu hợp đồng ngắn hạn',
    NoiDungDieuKhoan: DK.replace(dieu6, '').replace('Điều 7.', 'Điều 6.') + '\nĐiều 7. Hết hạn, hai bên có thể gia hạn bằng phụ lục; Bên B báo trước 15 ngày nếu không gia hạn.',
    LaMacDinh: false, TrangThai: 'Đang sử dụng', NgayCapNhat: mo(-8, 12)
  });

  /* ---------- Khuyến mãi ---------- */
  const km3 = DB.insert('KhuyenMai', { TenKM: 'Thuê từ 3 tháng', ThoiHanToiThieu: 3, PhanTramGiam: 5, NgayBatDau: mo(-24, 1), NgayKetThuc: null, TrangThai: 'Đang áp dụng' });
  const km6 = DB.insert('KhuyenMai', { TenKM: 'Thuê từ 6 tháng', ThoiHanToiThieu: 6, PhanTramGiam: 7, NgayBatDau: mo(-24, 1), NgayKetThuc: null, TrangThai: 'Đang áp dụng' });
  const km12 = DB.insert('KhuyenMai', { TenKM: 'Thuê dài hạn 12 tháng', ThoiHanToiThieu: 12, PhanTramGiam: 10, NgayBatDau: mo(-24, 1), NgayKetThuc: null, TrangThai: 'Đang áp dụng' });
  DB.insert('KhuyenMai', { TenKM: 'Ưu đãi sinh viên hè', ThoiHanToiThieu: 3, PhanTramGiam: 8, NgayBatDau: mo(-6, 1), NgayKetThuc: mo(-4, 31), TrangThai: 'Ngừng áp dụng' });

  /* ---------- Tài khoản nhận tiền ---------- */
  DB.insert('ThongTinNhanTien', { NganHang: 'Agribank', SoTaiKhoan: '3004205114410', ChuTaiKhoan: 'NGUYEN TRUONG THONG', AnhQR: null, NgayCapNhat: mo(-24, 1) });
  DB.insert('ThongTinNhanTien', { NganHang: 'Vietcombank', SoTaiKhoan: '0451000388123', ChuTaiKhoan: 'NGUYEN TRUONG THONG', AnhQR: null, NgayCapNhat: mo(-18, 5) });

  /* ---------- Khách thuê ngẫu nhiên ---------- */
  const HO = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô', 'Dương', 'Lý'];
  const DEM = { Nam: ['Văn', 'Minh', 'Đức', 'Quang', 'Thành'], Nữ: ['Thị', 'Thu', 'Ngọc', 'Thanh', 'Phương'] };
  const TEN = { Nam: ['Hải', 'Tùng', 'Phúc', 'Kiên', 'Lâm', 'Hiếu', 'Trung', 'Quân', 'Vinh', 'Nam'], Nữ: ['Mai', 'Hằng', 'Trang', 'Nhung', 'Thảo', 'Vân', 'Ly', 'Quỳnh', 'Hoa', 'Lan'] };
  const QUE = ['Xã Tiên Lữ, tỉnh Hưng Yên', 'Phường Mỹ Hào, tỉnh Hưng Yên', 'Xã Kim Động, tỉnh Hưng Yên', 'Tỉnh Thái Bình', 'Tỉnh Hải Dương', 'Tỉnh Nam Định', 'Thành phố Hà Nội'];
  const usedCCCD = [];

  // CCCD mới, không trùng CCCD đã dùng
  function cccdMoi(gioiTinh, nam) {
    let c;
    do {
      c = '0' + ri(30, 38) + (gioiTinh === 'Nữ' ? 3 : 2) + String(nam).slice(2) + DB.pad(ri(0, 999999), 6);
    } while (usedCCCD.includes(c));
    usedCCCD.push(c);
    return c;
  }
  // Bỏ dấu tiếng Việt để tạo email
  function khongDau(str) {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  }
  function emailCua(ten) {
    const p = khongDau(ten).split(' ');
    const viet = p.slice(0, -1).map(function (x) { return x[0]; }).join('');
    return p[p.length - 1] + '.' + viet + ri(10, 99) + '@gmail.com';
  }
  // Một khách ngẫu nhiên: tạo hồ sơ khách thuê và trả về hồ sơ đó
  function nguoiMoi() {
    const gt = rnd() < 0.5 ? 'Nam' : 'Nữ';
    const nam = ri(1985, 2005);
    const ho = HO[ri(0, HO.length - 1)];
    const dem = DEM[gt][ri(0, 4)];
    const ten = TEN[gt][ri(0, 9)];
    return DB.insert('KhachThue', {
      MaTaiKhoan: null, HoTen: ho + ' ' + dem + ' ' + ten,
      NgaySinh: nam + '-' + DB.pad(ri(1, 12)) + '-' + DB.pad(ri(1, 28)),
      GioiTinh: gt, CCCD: cccdMoi(gt, nam), SoDienThoai: '09' + DB.pad(ri(0, 99999999), 8),
      Email: null, QueQuan: QUE[ri(0, QUE.length - 1)], GhiChu: null
    });
  }

  // Khách có tên cụ thể (dùng cho các tình huống mẫu)
  const NAMED = [
    { p: 'A203', ten: 'Nguyễn Thu Hà', gt: 'Nữ', ns: '2003-05-14', cccd: '033303001234', que: 'Xã Tiên Lữ, tỉnh Hưng Yên', sdt: '0987654321', email: 'thuha.ng@gmail.com', tkNgay: mo(-9, 18), bd: [-8, 1], th: 12, tt: 10, xe: 0, them: 0 },
    { p: 'A105', ten: 'Lê Minh Tuấn', gt: 'Nam', ns: '1999-09-21', cccd: '036099002211', que: 'Xã Kim Động, tỉnh Hưng Yên', sdt: '0904888120', email: 'tuan.lm@gmail.com', bd: [-6, 15], th: 6, tt: 15, xe: 1, them: 1 },
    { p: 'B202', ten: 'Phạm Quang Huy', gt: 'Nam', ns: '2000-01-07', cccd: '033200005678', que: 'Phường Mỹ Hào, tỉnh Hưng Yên', sdt: '0912007345', email: 'huy.pq@outlook.com', bd: [-5, 1], th: 6, tt: 5, xe: 2, them: 2 },
    { p: 'C102', ten: 'Hoàng Ngọc Mai', gt: 'Nữ', ns: '1998-08-02', cccd: '034198003344', que: 'Tỉnh Thái Bình', sdt: '0983221456', email: 'mai.hn@gmail.com', bd: [-13, 20], th: 12, tt: 25, xe: 1, them: 1 },
    { p: 'A301', ten: 'Vũ Đức Anh', gt: 'Nam', ns: '2002-03-30', cccd: '033202008899', que: 'Xã Ân Thi, tỉnh Hưng Yên', sdt: '0975441002', email: 'ducanh.vu@gmail.com', bd: [-3, 1], th: 12, tt: 5, xe: 1, them: 0 },
    { p: 'B105', ten: 'Trịnh Văn Nam', gt: 'Nam', ns: '1997-11-19', cccd: '030197006677', que: 'Tỉnh Hải Dương', sdt: '0868123987', email: 'nam.tv@gmail.com', bd: [-2, 10], th: 6, tt: 10, xe: 1, them: 1 },
    { p: 'A102', ten: 'Bùi Thảo Vy', gt: 'Nữ', ns: '2001-12-11', cccd: '034301007788', que: 'Tỉnh Thái Bình', sdt: '0388902117', email: 'vy.bt@gmail.com', bd: [-14, 1], th: 12, tt: 5, xe: 1, them: 0, thanhLy: [-3, 28] },
    { p: 'B206', ten: 'Kiều Văn Thắng', gt: 'Nam', ns: '1995-06-23', cccd: '001095004321', que: 'Thành phố Hà Nội', sdt: '0977345120', email: null, bd: [-16, 1], th: 12, tt: 5, xe: 1, them: 0, thanhLy: [-4, 1] }
  ];
  for (let i = 0; i < NAMED.length; i++) usedCCCD.push(NAMED[i].cccd);

  // Khách sinh ngẫu nhiên cho các phòng còn lại
  const GEN = [['A101', 'Khúc Văn Toàn', 'Nam'], ['A103', 'Mai Thị Châu', 'Nữ'], ['A104', 'Giang Văn Huy', 'Nam'], ['A106', 'Quách Thị Nga', 'Nữ'],
    ['A201', 'Đỗ Minh Khôi', 'Nam'], ['A202', 'Hà Thị Yến', 'Nữ'], ['A204', 'Bùi Văn Sơn', 'Nam'], ['A205', 'Cao Thị Trang', 'Nữ'],
    ['A302', 'Nghiêm Văn Bảo', 'Nam'], ['A303', 'Lương Thị Hương', 'Nữ'], ['A304', 'Tạ Văn Dũng', 'Nam'], ['A306', 'Phan Thị Linh', 'Nữ'],
    ['B101', 'Đinh Văn Hùng', 'Nam'], ['B102', 'Vương Thị Thu', 'Nữ'], ['B103', 'Lò Văn Phong', 'Nam'], ['B203', 'Âu Thị Hạnh', 'Nữ'],
    ['B204', 'Mạc Văn Long', 'Nam'], ['B205', 'Triệu Thị Mến', 'Nữ'], ['B301', 'Đoàn Văn Khánh', 'Nam'], ['B303', 'Tống Thị Lụa', 'Nữ'],
    ['C103', 'Đinh Văn Hậu', 'Nam'], ['C104', 'Hồ Thị Thắm', 'Nữ'], ['C105', 'Lại Văn Cường', 'Nam'], ['C201', 'Kim Thị Ánh', 'Nữ'],
    ['C202', 'Ninh Văn Đạt', 'Nam'], ['C204', 'Hứa Thị Diệu', 'Nữ'], ['C205', 'Ông Văn Tài', 'Nam']];
  for (let i = 0; i < GEN.length; i++) {
    const p = GEN[i][0], ten = GEN[i][1], gt = GEN[i][2];
    const sk = -(1 + (i * 7) % 10);
    const th = sk >= -4 && i % 2 === 0 ? 6 : 12;
    const nam = ri(1988, 2004);
    const max = phong[p].SoNguoiToiDa;
    // Thứ tự các lệnh gọi số ngẫu nhiên trong từng dòng phải giữ nguyên
    const ns = nam + '-' + DB.pad(ri(1, 12)) + '-' + DB.pad(ri(1, 28));
    const cccd = cccdMoi(gt, nam);
    const sdt = '09' + DB.pad(ri(10000000, 99999999), 8);
    const email = i % 4 === 3 ? null : emailCua(ten);
    NAMED.push({
      p: p, ten: ten, gt: gt, ns: ns, cccd: cccd, que: QUE[i % QUE.length],
      sdt: sdt, email: email, coTK: i % 4 !== 3,
      bd: [sk, [1, 5, 10, 15][i % 4]], th: th, km: i % 9 === 4 ? null : undefined, tt: [5, 10][i % 2], xe: i % 3,
      them: Math.min(max - 1, max >= 4 ? 2 : [0, 1, 1, 2][i % 4])
    });

    // Người thuê trước của phòng (đã thanh lý) – để lịch sử doanh thu có khách đã rời phòng.
    // Chỉ sinh hóa đơn từ 13 tháng trước trở lại đây (billFrom).
    const gt2 = rnd() < 0.5 ? 'Nam' : 'Nữ';
    const nam2 = ri(1985, 2003);
    const ho2 = HO[ri(0, HO.length - 1)];
    const dem2 = DEM[gt2][ri(0, 4)];
    const ten2 = TEN[gt2][ri(0, 9)];
    const ns2 = nam2 + '-' + DB.pad(ri(1, 12)) + '-' + DB.pad(ri(1, 28));
    const cccd2 = cccdMoi(gt2, nam2);
    const sdt2 = '09' + DB.pad(ri(10000000, 99999999), 8);
    NAMED.push({
      p: p, ten: ho2 + ' ' + dem2 + ' ' + ten2, gt: gt2, ns: ns2, cccd: cccd2, que: QUE[(i + 3) % QUE.length],
      sdt: sdt2, email: null, coTK: false,
      bd: [sk - 12, [1, 5, 10, 15][i % 4]], th: 12, tt: 5, xe: (i + 1) % 2, them: 0,
      thanhLy: [sk, Math.max(1, [1, 5, 10, 15][i % 4] - 1)], billFrom: -13
    });
  }
  // Lập theo thứ tự thời gian để mã hợp đồng tăng dần theo ngày lập
  NAMED.sort(function (a, b) {
    if (a.bd[0] !== b.bd[0]) return a.bd[0] - b.bd[0];
    if (a.bd[1] !== b.bd[1]) return a.bd[1] - b.bd[1];
    return a.p.localeCompare(b.p);
  });

  /* ---------- Hợp đồng, người ở, phụ lục ---------- */
  const allHD = {}; // hợp đồng mới nhất của mỗi phòng
  const DS = [];    // tất cả hợp đồng mẫu
  NAMED.forEach(function (o) {
    const p = phong[o.p];
    const bd = mo(o.bd[0], o.bd[1]);
    let tkRow = null;
    if (o.email && o.coTK !== false) {
      const ngayTao = o.tkNgay || DB.addDays(bd, -ri(8, 20));
      tkRow = DB.insert('TaiKhoan', { MaVaiTro: DB.ROLE.KHACH, HoTen: o.ten, SoDienThoai: o.sdt, Email: o.email, MatKhau: PW, TrangThai: 'Hoạt động', NgayTao: ngayTao });
    }
    const kt = DB.insert('KhachThue', {
      MaTaiKhoan: tkRow ? tkRow.MaTaiKhoan : null, HoTen: o.ten, NgaySinh: o.ns, GioiTinh: o.gt, CCCD: o.cccd,
      SoDienThoai: o.sdt, Email: o.email, QueQuan: o.que, GhiChu: null
    });
    let km;
    if (o.km === null) km = null;
    else if (o.th >= 12) km = km12;
    else if (o.th >= 6) km = km6;
    else km = km3;
    const mau = o.bd[0] < -10 ? mau2025 : (o.th >= 12 ? mauChuan : mauNgan);
    const lap = DB.addDays(bd, -ri(2, 6));
    let maNV;
    if (o.bd[0] < -12) maNV = nvViet.MaNhanVien;
    else if (o.bd[0] % 2) maNV = nvDuc.MaNhanVien;
    else maNV = nvHoa.MaNhanVien;
    const hd = DB.insert('HopDong', {
      MaPhong: p.MaPhong, MaDaiDien: kt.MaKhachThue, MaMau: mau.MaMau, MaNhanVien: maNV,
      NgayLap: lap, NgayBatDau: bd, ThoiHanThang: o.th, NgayKetThuc: DB.addMonths(bd, o.th), GiaThue: p.GiaThue,
      MaKM: km ? km.MaKM : null, PhanTramGiam: km ? km.PhanTramGiam : 0, TienCoc: p.GiaThue, NgayThuCoc: lap,
      HinhThucThuCoc: ri(0, 1) ? 'Tiền mặt' : 'Chuyển khoản', NgayThanhToanHangThang: o.tt, DieuKhoan: '',
      TrangThai: 'Còn hiệu lực', TienCocHoan: null, ChiPhiHuHong: null, NgayThanhLy: null,
      ChiSoDienBanDau: ri(400, 2400), ChiSoNuocBanDau: ri(120, 480), MaYeuCau: null
    });
    hd.DieuKhoan = DB.dienMau(mau.NoiDungDieuKhoan, DB.giaTriMau(Object.assign({ phong: p }, hd)));

    // Người ở: người đại diện + những người ngẫu nhiên thêm vào
    const songCung = [];
    for (let k = 0; k < o.them; k++) songCung.push(nguoiMoi());
    DB.insert('NguoiO', { MaHopDong: hd.MaHopDong, MaKhachThue: kt.MaKhachThue, NgayVao: bd, NgayRa: null, GhiChu: null });
    songCung.forEach(function (x) {
      DB.insert('NguoiO', { MaHopDong: hd.MaHopDong, MaKhachThue: x.MaKhachThue, NgayVao: bd, NgayRa: null, GhiChu: null });
    });

    // Dịch vụ đăng ký của hợp đồng
    function pdv(dv, soLuong) {
      DB.insert('PhongDichVu', { MaPhong: p.MaPhong, MaDV: dv.MaDV, SoLuong: soLuong, NgayBatDau: bd, NgayKetThuc: null, GhiChu: null, MaHopDong: hd.MaHopDong });
    }
    pdv(dien, 1);
    pdv(nuoc, 1);
    pdv(wifi, 1);
    pdv(rac, 1 + o.them);
    if (o.xe) pdv(xe, o.xe);

    if (o.thanhLy) {
      const ngay = mo(o.thanhLy[0], o.thanhLy[1]);
      hd.TrangThai = 'Đã thanh lý';
      hd.NgayThanhLy = ngay;
      hd.TienCocHoan = hd.TienCoc;
      hd.ChiPhiHuHong = 0;
      DB.T('NguoiO').forEach(function (n) { if (n.MaHopDong === hd.MaHopDong) n.NgayRa = ngay; });
      DB.T('PhongDichVu').forEach(function (x) { if (x.MaHopDong === hd.MaHopDong) x.NgayKetThuc = ngay; });
    }
    const rec = { hd: hd, o: o, kt: kt, tk: tkRow };
    DS.push(rec);
    if (!o.thanhLy || !allHD[o.p] || allHD[o.p].o.thanhLy) allHD[o.p] = rec;
  });

  // Lịch sử phòng A203: PL-01 thêm người ở, PL-02 đăng ký gửi xe
  const ha = allHD.A203;
  const lan = DB.insert('KhachThue', {
    MaTaiKhoan: null, HoTen: 'Đỗ Thị Lan', NgaySinh: '2003-11-02', GioiTinh: 'Nữ', CCCD: '033201004567',
    SoDienThoai: '0961330885', Email: null, QueQuan: 'Xã Tiên Lữ, tỉnh Hưng Yên', GhiChu: 'Bạn học của Nguyễn Thu Hà'
  });
  DB.insert('NguoiO', { MaHopDong: ha.hd.MaHopDong, MaKhachThue: lan.MaKhachThue, NgayVao: mo(-6, 15), NgayRa: null, GhiChu: 'Theo PL-01' });
  const racHa = DB.find('PhongDichVu', function (x) { return x.MaHopDong === ha.hd.MaHopDong && x.MaDV === rac.MaDV; });
  racHa.NgayKetThuc = mo(-6, 14);
  DB.insert('PhongDichVu', { MaPhong: ha.hd.MaPhong, MaDV: rac.MaDV, SoLuong: 2, NgayBatDau: mo(-6, 15), NgayKetThuc: null, GhiChu: 'PL-01', MaHopDong: ha.hd.MaHopDong });
  DB.insert('PhongDichVu', { MaPhong: ha.hd.MaPhong, MaDV: xe.MaDV, SoLuong: 1, NgayBatDau: mo(-5, 1), NgayKetThuc: null, GhiChu: 'PL-02', MaHopDong: ha.hd.MaHopDong });
  DB.insert('PhuLucHopDong', { MaHopDong: ha.hd.MaHopDong, SoPhuLuc: 1, NgayLap: mo(-6, 15), NgayHieuLuc: mo(-6, 15), LoaiThayDoi: 'Thay đổi người ở', NoiDungCu: 'Nguyễn Thu Hà (1 người)', NoiDungMoi: 'Nguyễn Thu Hà, Đỗ Thị Lan (2 người)', LyDo: 'Bạn cùng phòng chuyển đến' });
  DB.insert('PhuLucHopDong', { MaHopDong: ha.hd.MaHopDong, SoPhuLuc: 2, NgayLap: mo(-6, 28), NgayHieuLuc: mo(-5, 1), LoaiThayDoi: 'Thay đổi dịch vụ', NoiDungCu: 'Wifi ×1, Rác, vệ sinh chung ×2', NoiDungMoi: 'Wifi ×1, Rác, vệ sinh chung ×2, Gửi xe máy ×1', LyDo: 'Khách mua xe máy' });

  /* ---------- Chỉ số điện nước, hóa đơn, thanh toán ---------- */
  const CHUA_GHI = ['A205', 'A304', 'A306', 'B103', 'B204', 'C102'];   // phòng chưa ghi chỉ số kỳ gần nhất
  const CHUA_LAP = ['A101', 'A103', 'A104', 'A106', 'A201', 'A202', 'A204', 'A302', 'A303', 'C103', 'C104']; // chưa lập hóa đơn kỳ trước
  const readings = [];
  DS.forEach(function (rec) {
    const hd = rec.hd, o = rec.o;
    const p = DB.get('PhongTro', hd.MaPhong);
    const big = p.SoNguoiToiDa >= 4;
    const endK = o.thanhLy ? o.thanhLy[0] : (CHUA_GHI.includes(o.p) ? -2 : -1);
    let d0 = hd.ChiSoDienBanDau, n0 = hd.ChiSoNuocBanDau;
    const batDau = o.billFrom === undefined ? -99 : o.billFrom;
    for (let k = Math.max(o.bd[0], batDau); k <= endK; k++) {
      const ky = DB.kyCua(mo(k, 1));
      const d1 = d0 + (big ? ri(140, 220) : ri(60, 130));
      const n1 = n0 + (big ? ri(9, 15) : ri(4, 10));
      const ngayGhi = o.thanhLy && k === endK ? mo(o.thanhLy[0], o.thanhLy[1]) : mo(k, 31);
      readings.push({
        k: k, p: o.p,
        row: { MaPhong: hd.MaPhong, Thang: ky[0], Nam: ky[1], ChiSoDienCu: d0, ChiSoDienMoi: d1, ChiSoNuocCu: n0, ChiSoNuocMoi: n1, NgayGhi: ngayGhi, MaHopDong: hd.MaHopDong }
      });
      d0 = d1;
      n0 = n1;
    }
  });
  readings.sort(function (a, b) {
    if (a.k !== b.k) return a.k - b.k;
    return a.p.localeCompare(b.p);
  });
  readings.forEach(function (r) { DB.insert('ChiSoDienNuoc', r.row); });

  const ttnt = DB.ttntHienTai();
  const hoaDons = [];
  let minK = Infinity;
  DS.forEach(function (rec) {
    const batDau = rec.o.billFrom === undefined ? -99 : rec.o.billFrom;
    minK = Math.min(minK, Math.max(rec.o.bd[0], batDau));
  });
  const theoPhong = DS.slice();
  theoPhong.sort(function (a, b) {
    if (a.o.p !== b.o.p) return a.o.p.localeCompare(b.o.p);
    return a.hd.MaHopDong - b.hd.MaHopDong;
  });
  for (let k = minK; k <= -1; k++) {
    const ky = DB.kyCua(mo(k, 1));
    const t = ky[0], n = ky[1];
    theoPhong.forEach(function (rec) {
      const hd = rec.hd, o = rec.o, ten = o.p;
      if (k < o.bd[0] || !DB.chiSo(hd.MaHopDong, t, n)) return;
      if (k === -1 && CHUA_LAP.includes(ten) && !o.thanhLy) return;
      const lines = DB.duThaoHoaDon(hd.MaHopDong, t, n).filter(function (l) { return !l.MaSuCo; });
      const ks = DB.kySau(t, n);
      const t2 = ks[0], n2 = ks[1];
      let ngayLap = DB.kyCuoi(t, n);
      if (o.thanhLy && k === o.thanhLy[0]) ngayLap = mo(o.thanhLy[0], o.thanhLy[1]);
      const han = n2 + '-' + DB.pad(t2) + '-' + DB.pad(Math.min(hd.NgayThanhToanHangThang, DB.lastDay(t2, n2)));
      const h = DB.ghiHoaDon(hd, t, n, lines, { NgayLap: ngayLap, HanThanhToan: han, MaTTNT: ttnt.MaTTNT });
      hoaDons.push({ h: h, ten: ten, k: k, hd: hd, o: o });
    });
  }

  // Thanh toán: khách trả đúng hạn, phần lớn chuyển khoản QR, một số trả tiền mặt
  const pays = [];
  function traDu(h, opt) {
    if (!opt) opt = {};
    const latest = DB.maxDate(DB.addDays(h.NgayLap, 1), DB.addDays(h.HanThanhToan > T0 ? T0 : h.HanThanhToan, -ri(0, 5)));
    const ngay = latest > T0 ? T0 : latest;
    let qr;
    if (opt.qr === undefined || opt.qr === null) qr = rnd() < 0.5;
    else qr = opt.qr;
    const gio = DB.pad(ri(7, 21)) + ':' + DB.pad(ri(0, 59));
    const soTien = opt.tien !== undefined && opt.tien !== null ? opt.tien : h.TongTien;
    const maNV = (rnd() < 0.5 ? nvDuc : nvHoa).MaNhanVien;
    pays.push({
      MaHoaDon: h.MaHoaDon, NgayThanhToan: ngay + 'T' + gio, SoTien: soTien,
      HinhThuc: qr ? 'Chuyển khoản QR' : 'Tiền mặt', GhiChu: opt.ghi || null, TrangThai: 'Đã xác nhận',
      AnhMinhChung: qr ? anhCK() : null, LyDoTuChoi: null, MaNhanVien: maNV
    });
  }
  let idx = 0;
  hoaDons.forEach(function (item) {
    const h = item.h, ten = item.ten, k = item.k, o = item.o;
    if (ten === 'C102' && k === -2) return; // quá hạn chưa trả
    if (k < -1 || o.thanhLy) {
      if (ten === 'A203' && k === -3) {
        pays.push({
          MaHoaDon: h.MaHoaDon, NgayThanhToan: DB.addDays(h.HanThanhToan, -6) + 'T20:15', SoTien: h.TongTien,
          HinhThuc: 'Chuyển khoản QR', GhiChu: null, TrangThai: 'Từ chối', AnhMinhChung: anhCK(),
          LyDoTuChoi: 'Ảnh minh chứng bị mờ, không đọc được số tiền. Vui lòng gửi lại.', MaNhanVien: nvDuc.MaNhanVien
        });
        traDu(h, { qr: true });
      } else {
        traDu(h);
      }
      return;
    }
    // Kỳ vừa rồi (tháng trước)
    if (ten === 'A203') {
      pays.push({ MaHoaDon: h.MaHoaDon, NgayThanhToan: ago(2, 18, 30), SoTien: 1500000, HinhThuc: 'Tiền mặt', GhiChu: 'Khách trả tại phòng quản lý', TrangThai: 'Đã xác nhận', AnhMinhChung: null, LyDoTuChoi: null, MaNhanVien: nvDuc.MaNhanVien });
      pays.push({ MaHoaDon: h.MaHoaDon, NgayThanhToan: ago(1, 6, 58), SoTien: h.TongTien - 1500000, HinhThuc: 'Chuyển khoản QR', GhiChu: 'Chuyển từ tài khoản MB Bank', TrangThai: 'Chờ xác nhận', AnhMinhChung: anhCK(), LyDoTuChoi: null, MaNhanVien: null });
    } else if (ten === 'B202') {
      pays.push({ MaHoaDon: h.MaHoaDon, NgayThanhToan: ago(1, 22, 14), SoTien: h.TongTien, HinhThuc: 'Chuyển khoản QR', GhiChu: null, TrangThai: 'Chờ xác nhận', AnhMinhChung: anhCK(), LyDoTuChoi: null, MaNhanVien: null });
    } else if (ten === 'A105' || ten === 'A301') {
      traDu(h);
    } else if (ten !== 'B105') {
      const m = idx % 5;
      idx++;
      if (m === 1) traDu(h, { tien: 1000000, qr: false, ghi: 'Trả trước một phần' });
      else if (m !== 0) traDu(h);
    }
  });
  pays.sort(function (a, b) { return a.NgayThanhToan.localeCompare(b.NgayThanhToan); });
  pays.forEach(function (x) { DB.insert('ThanhToan', x); });

  /* ---------- Yêu cầu thuê ---------- */
  function khachMau(ten, sdt, email, ngay, trangThai) {
    if (trangThai === undefined) trangThai = 'Hoạt động';
    return DB.insert('TaiKhoan', { MaVaiTro: DB.ROLE.KHACH, HoTen: ten, SoDienThoai: sdt, Email: email, MatKhau: PW, TrangThai: trangThai, NgayTao: ngay });
  }
  const tkNgoc = khachMau('Trần Thị Ngọc', '0978456123', 'ngoc.tt@gmail.com', DB.addDays(T0, -3));
  const tkPhuc = khachMau('Lê Hoàng Phúc', '0362778901', 'phuc.lh@gmail.com', DB.addDays(T0, -3));
  const tkKhoa = khachMau('Đặng Minh Khoa', '0915230447', 'khoa.dm@gmail.com', DB.addDays(T0, -2));
  const tkTam = khachMau('Ngô Thanh Tâm', '0399102563', 'tam.nt@gmail.com', DB.addDays(T0, -8));
  khachMau('Hồ Văn Lực', '0359001122', 'luc.hv@gmail.com', mo(-4, 2), 'Bị khóa');

  function yeuCau(tk, p, gui, vao, sl, xem, ghi, trangThai, ly) {
    if (trangThai === undefined) trangThai = 'Chờ duyệt';
    if (ly === undefined) ly = null;
    return DB.insert('YeuCauThue', {
      MaTaiKhoan: tk.MaTaiKhoan, MaPhong: phong[p].MaPhong, NgayGui: gui, NgayDuKienVao: vao, SoNguoiO: sl,
      ThoiGianXemPhong: xem, GhiChu: ghi, TrangThai: trangThai, LyDoTuChoi: ly
    });
  }
  yeuCau(ha.tk, 'A102', mo(-9, 18), mo(-8, 1), 1, null, null, 'Từ chối', 'Phòng đã được lập hợp đồng cho khách khác.');
  const ycHa = yeuCau(ha.tk, 'A203', mo(-9, 20), mo(-8, 1), 1, mo(-9, 22) + 'T17:00', 'Sinh viên, cần phòng gần trường.', 'Đã duyệt');
  ha.hd.MaYeuCau = ycHa.MaYeuCau;
  allHD.A301.hd.MaYeuCau = yeuCau(allHD.A301.tk, 'A301', mo(-4, 20), mo(-3, 1), 1, null, null, 'Đã duyệt').MaYeuCau;
  yeuCau(tkTam, 'B201', DB.addDays(T0, -6), DB.addDays(T0, 3), 2, ago(5, 17, 0), 'Đã xem phòng, đồng ý thuê 6 tháng.', 'Đã duyệt');
  yeuCau(tkNgoc, 'A102', DB.addDays(T0, -2), DB.addDays(T0, 12), 2, DB.addDays(T0, 1) + 'T17:30', 'Sinh viên năm 2, cần chỗ để xe.');
  yeuCau(tkPhuc, 'A102', DB.addDays(T0, -2), DB.addDays(T0, 28), 1, DB.addDays(T0, 2) + 'T09:00', null);
  yeuCau(tkKhoa, 'C101', DB.addDays(T0, -1), DB.addDays(T0, 7), 3, DB.addDays(T0, 1) + 'T18:00', 'Gia đình 2 vợ chồng + 1 bé.');
  yeuCau(ha.tk, 'C203', DB.addDays(T0, -1), DB.addMonths(ha.hd.NgayKetThuc, 0), 2, DB.addDays(T0, 6) + 'T10:00', 'Muốn chuyển sang phòng có gác khi hết hợp đồng hiện tại.');

  /* ---------- Sự cố ---------- */
  function ktP(ten) { return allHD[ten].kt.MaKhachThue; }
  // Tạo sự cố: giá trị mặc định rồi ghi đè bằng o
  function suCo(o) {
    const s = {
      MaPhong: null, MaKhachThue: null, MaNhanVien: null, MucDo: 'Thường', NguoiXuLy: null, SdtNguoiXuLy: null,
      NgayHenXuLy: null, KetQuaXuLy: null, NgayHoanThanh: null, ChiPhiSuaChua: null, BenChiuChiPhi: null,
      TrangThai: 'Chờ tiếp nhận', LyDoHuy: null, MaNhanVienGhi: null, ThoiGianTiepNhan: null, DaThuPhi: false
    };
    Object.assign(s, o);
    return DB.insert('SuCo', s);
  }
  // Sự cố đã xử lý: người xử lý, kết quả, chi phí, bên chịu chi phí
  function daXong(n, tg, ten, sdt, ketQua, chiPhi, benChiu, extra) {
    const s = {
      TrangThai: 'Đã xử lý', ThoiGianBao: tg, MaNhanVien: nvDuc.MaNhanVien,
      ThoiGianTiepNhan: DB.addDays(tg.slice(0, 10), +tg.slice(11, 13) >= 10 ? 1 : 0) + 'T10:30',
      NguoiXuLy: ten, SdtNguoiXuLy: sdt, NgayHenXuLy: DB.addDays(tg.slice(0, 10), 1), KetQuaXuLy: ketQua,
      NgayHoanThanh: DB.addDays(tg.slice(0, 10), n), ChiPhiSuaChua: chiPhi, BenChiuChiPhi: benChiu
    };
    if (extra) Object.assign(s, extra);
    return s;
  }
  const A = dayRows[0].MaDayTro, B = dayRows[1].MaDayTro, C = dayRows[2].MaDayTro;
  suCo(Object.assign({ MaDayTro: B, MaPhong: phong.B301.MaPhong, MaKhachThue: ktP('B301'), LoaiSuCo: 'Nước', TieuDe: 'Vòi sen bị gãy', MoTa: 'Vòi sen nhà tắm gãy tay cầm, nước phun ra ngoài.' },
    daXong(2, ago(110, 8, 40), 'Thợ điện nước Minh', '0987111222', 'Đã thay bộ vòi sen mới.', 420000, 'Chủ trọ')));
  suCo(Object.assign({ MaDayTro: A, MaPhong: phong.A104.MaPhong, MaKhachThue: ktP('A104'), LoaiSuCo: 'Thiết bị', TieuDe: 'Vỡ kính cửa sổ', MoTa: 'Đóng cửa mạnh làm nứt kính.' },
    daXong(2, ago(85, 19, 0), 'Thợ nhôm kính Hùng', '0906778899', 'Đã thay kính mới.', 60000, 'Khách thuê', { DaThuPhi: true })));
  suCo(Object.assign({ MaDayTro: A, LoaiSuCo: 'Nước', TieuDe: 'Thấm sân thượng xuống tầng 3', MoTa: 'Mưa lớn nước thấm qua sàn sân thượng.', MaNhanVienGhi: nvDuc.MaNhanVien },
    daXong(5, ago(80, 7, 30), 'Thợ xây Tuấn', '0912556778', 'Đã chống thấm lại toàn bộ sân thượng.', 2350000, 'Chủ trọ')));
  suCo(Object.assign({ MaDayTro: C, LoaiSuCo: 'Nước', TieuDe: 'Máy bơm tầng thượng không lên nước', MoTa: 'Bồn nước cạn, máy bơm chạy nhưng không đẩy nước.', MaNhanVienGhi: nvHoa.MaNhanVien, MucDo: 'Khẩn cấp' },
    daXong(1, ago(55, 6, 15), 'Thợ điện nước Minh', '0987111222', 'Thay phớt máy bơm, đã lên nước.', 640000, 'Chủ trọ')));
  suCo(Object.assign({ MaDayTro: B, LoaiSuCo: 'Điện', TieuDe: 'Nhảy aptomat tổng tầng 2', MoTa: 'Aptomat tổng tầng 2 nhảy liên tục buổi tối.', MaNhanVienGhi: nvHoa.MaNhanVien },
    daXong(1, ago(40, 20, 5), 'Thợ điện nước Minh', '0987111222', 'Thay aptomat tổng mới.', 450000, 'Chủ trọ')));
  suCo(Object.assign({ MaDayTro: A, MaPhong: phong.A203.MaPhong, MaKhachThue: ha.kt.MaKhachThue, LoaiSuCo: 'Nước', TieuDe: 'Vòi nước bồn rửa bị rò', MoTa: 'Vòi bồn rửa nhỏ giọt liên tục, đọng nước dưới bồn.' },
    daXong(3, ago(25, 18, 5), 'Thợ điện nước Minh', '0987111222', 'Đã thay vòi mới.', 80000, 'Chủ trọ')));
  const tac = suCo(Object.assign({ MaDayTro: C, MaPhong: phong.C103.MaPhong, MaKhachThue: ktP('C103'), LoaiSuCo: 'Nước', TieuDe: 'Tắc cống thoát sàn', MoTa: 'Nước nhà tắm thoát rất chậm, có mùi.' },
    daXong(1, ago(19, 7, 50), 'Thợ thông cống Bảo', '0933221144', 'Đã thông cống, vệ sinh hố ga.', 200000, 'Chủ trọ')));
  suCo({ MaDayTro: C, MaPhong: phong.C103.MaPhong, MaKhachThue: ktP('C103'), LoaiSuCo: 'Nước', TieuDe: 'Tắc cống thoát sàn', MoTa: 'Báo lại lần 2.', ThoiGianBao: ago(19, 8, 15), TrangThai: 'Đã hủy', LyDoHuy: 'Báo trùng ' + DB.ma.sc(tac.MaSuCo), ThoiGianHuy: ago(19, 9, 0) });
  suCo(Object.assign({ MaDayTro: A, MaPhong: phong.A301.MaPhong, MaKhachThue: allHD.A301.kt.MaKhachThue, LoaiSuCo: 'Thiết bị', TieuDe: 'Thay ổ khóa cửa (mất chìa)', MoTa: 'Khách làm mất chìa khóa phòng, cần thay ổ khóa.' },
    daXong(2, ago(16, 19, 30), 'Thợ khóa Long', '0915667788', 'Đã thay ổ khóa mới, giao 2 chìa.', 150000, 'Khách thuê')));
  suCo(Object.assign({ MaDayTro: A, MaPhong: phong.A104.MaPhong, MaKhachThue: ktP('A104'), LoaiSuCo: 'Điện', TieuDe: 'Bóng đèn nhà tắm bị vỡ', MoTa: 'Va vào bóng đèn khi phơi đồ.' },
    daXong(1, ago(10, 20, 0), 'Nhân viên tự thay', null, 'Đã thay bóng đèn mới.', 60000, 'Khách thuê')));
  suCo({ MaDayTro: A, MaPhong: phong.A206.MaPhong, LoaiSuCo: 'Nước', TieuDe: 'Thấm trần nhà vệ sinh', MoTa: 'Trần nhà vệ sinh phòng A206 bị thấm, bong sơn. Tạm dừng cho thuê để sửa.', MaNhanVienGhi: nvDuc.MaNhanVien, ThoiGianBao: ago(6, 16, 0), TrangThai: 'Đang xử lý', MaNhanVien: nvDuc.MaNhanVien, ThoiGianTiepNhan: ago(6, 16, 30), NguoiXuLy: 'Thợ xây Tuấn', SdtNguoiXuLy: '0912556778', NgayHenXuLy: DB.addDays(T0, 3) });
  suCo({ MaDayTro: A, MaPhong: phong.A203.MaPhong, MaKhachThue: ha.kt.MaKhachThue, LoaiSuCo: 'Thiết bị', TieuDe: 'Bình nóng lạnh không nóng', MoTa: 'Bật bình 30 phút vẫn không có nước nóng, đèn báo không sáng.', ThoiGianBao: ago(4, 7, 20), TrangThai: 'Đang xử lý', MaNhanVien: nvDuc.MaNhanVien, ThoiGianTiepNhan: ago(4, 9, 5), NguoiXuLy: 'Thợ điện nước Minh', SdtNguoiXuLy: '0987111222', NgayHenXuLy: DB.addDays(T0, 1) });
  suCo({ MaDayTro: A, MaPhong: phong.A203.MaPhong, MaKhachThue: ha.kt.MaKhachThue, LoaiSuCo: 'Internet', TieuDe: 'Wifi chập chờn buổi tối', MoTa: 'Từ khoảng 20h mạng rớt liên tục, các phòng bên cạnh cũng bị.', ThoiGianBao: ago(1, 21, 10) });
  suCo({ MaDayTro: B, LoaiSuCo: 'Điện', MucDo: 'Khẩn cấp', TieuDe: 'Mất điện hành lang tầng 2', MoTa: 'Toàn bộ đèn hành lang tầng 2 dãy B không sáng, cầu thang tối.', MaNhanVienGhi: nvHoa.MaNhanVien, ThoiGianBao: ago(0, 7, 45) });

  // Cập nhật trạng thái theo ngày hôm nay
  DB.T('HopDong').forEach(function (h) { h.TrangThai = DB.hdTrangThai(h); });
  DB.T('HoaDon').forEach(function (h) { DB.capNhatHoaDon(h); });
};
