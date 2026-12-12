/* =========================================================
   CSDL GIẢ – db/du-lieu-mau.js
   Sinh dữ liệu mẫu theo NGÀY HIỆN TẠI của máy (kỳ hóa đơn đang làm = tháng trước):
   3 dãy, 42 phòng, ~60 hợp đồng (cả người thuê cũ đã thanh lý), ~400 hóa đơn
   trong 13 tháng, chỉ số điện nước, thanh toán, yêu cầu thuê, sự cố…
   Dùng bộ sinh số ngẫu nhiên có hạt giống cố định → cùng một ngày luôn ra cùng dữ liệu.
   Gọi khi mở lần đầu và khi bấm "Khôi phục dữ liệu mẫu" (xem db/index.js).
   ========================================================= */
(function (_) {
  'use strict';
  const {
    ROLE, T, get, insert, clear, hash, ma, pad, isoOf, parse, today, addDays, addMonths, maxDate,
    lastDay, kyCuoi, kyCua, kySau, kySo, dienMau, giaTriMau, hdTrangThai, chiSo, ttntHienTai,
    capNhatHoaDon, duThaoHoaDon, ghiHoaDon
  } = _;

  function seed() {
    clear();
    let s = 2026;
    const rnd = () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const T0 = today(), b0 = parse(T0), Y0 = b0.getFullYear(), M0 = b0.getMonth() + 1;
    const mo = (k, d) => { const x = new Date(Y0, M0 - 1 + k, 1); x.setDate(Math.min(d, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return isoOf(x); };
    const kOf = (t, n) => kySo(t, n) - kySo(M0, Y0);
    const ago = (n, hh = 9, mm = 0) => addDays(T0, -n) + 'T' + pad(hh) + ':' + pad(mm);
    const PW = hash('123456');

    ['Khách', 'Nhân viên', 'Chủ trọ'].forEach(n => insert('VaiTro', { TenVaiTro: n }));
    const tk = (HoTen, SoDienThoai, Email, MaVaiTro, NgayTao, TrangThai = 'Hoạt động') => insert('TaiKhoan', { MaVaiTro, HoTen, SoDienThoai, Email, MatKhau: PW, TrangThai, NgayTao });
    const tkChu = tk('Nguyễn Trường Thông', '0912345678', 'thong.nt@ancu.vn', ROLE.CHU_TRO, mo(-24, 1));
    const tkDuc = tk('Nguyễn Anh Đức', '0905112233', 'duc.na@ancu.vn', ROLE.NHAN_VIEN, mo(-20, 1));
    const tkHoa = tk('Lê Thị Hoa', '0916223344', 'hoa.lt@ancu.vn', ROLE.NHAN_VIEN, mo(-15, 15));
    const tkViet = tk('Trần Quốc Việt', '0934556677', 'viet.tq@ancu.vn', ROLE.NHAN_VIEN, mo(-23, 10), 'Bị khóa');
    const nv = (t, NgayVaoLam, TrangThai = 'Đang làm') => insert('NhanVien', { MaTaiKhoan: t.MaTaiKhoan, HoTen: t.HoTen, SoDienThoai: t.SoDienThoai, Email: t.Email, NgayVaoLam, TrangThai });
    const nvDuc = nv(tkDuc, mo(-20, 1)), nvHoa = nv(tkHoa, mo(-15, 15)), nvViet = nv(tkViet, mo(-23, 10), 'Đã nghỉ');
    nv(tkChu, mo(-24, 1)); // chủ trọ cũng lập hợp đồng → cần 1 dòng NhanVien (HopDong.MaNhanVien NOT NULL)

    const day = [
      ['Nhà trọ An Cư A', '25', 'Tô Hiệu', 'Phường Phố Hiến', 'Khóa vân tay cổng chính, giờ giấc tự do. Sân để xe có mái che, camera 24/7.'],
      ['Nhà trọ An Cư B', '112', 'Nguyễn Văn Linh', 'Phường Sơn Nam', 'Gần khu công nghiệp, ô tô vào tận cổng. Có sân phơi chung tầng thượng.'],
      ['Nhà trọ An Cư C', '8 ngõ 46', 'Điện Biên', 'Phường Hồng Châu', 'Ngõ yên tĩnh, gần chợ và trường học. Phù hợp gia đình nhỏ.']
    ].map(([TenDayTro, SoNha, Duong, PhuongXa, MoTa]) => insert('DayTro', { TenDayTro, SoNha, Duong, PhuongXa, QuanHuyen: null, TinhThanhPho: 'Hưng Yên', MoTa, AnhDaiDien: null }));

    [['Phòng đơn', 'Khoảng 16–18 m², WC riêng, không gác', 1800000, 2], ['Phòng gác xép', 'Có gác lửng để ngủ, phù hợp 2–3 người', 2300000, 3],
      ['Phòng khép kín', 'Bếp + WC riêng trong phòng', 2600000, 3], ['Căn hộ mini', '1 phòng ngủ + phòng khách nhỏ, ban công', 4200000, 4],
      ['Phòng ở ghép', 'Phòng lớn cho 4–6 người ở ghép', 3000000, 6]]
      .forEach(([TenLoaiPhong, MoTa, GiaThamKhao, SoNguoiToiDaMacDinh]) => insert('LoaiPhong', { TenLoaiPhong, MoTa, GiaThamKhao, SoNguoiToiDaMacDinh }));

    const MOTA = {
      d: 'Phòng đơn thoáng, có cửa sổ, phù hợp 1–2 người đi làm hoặc sinh viên.',
      g: 'Có gác lửng rộng để ngủ, tầng dưới làm chỗ sinh hoạt, nấu ăn.',
      k: 'Khép kín có bếp nấu và WC riêng trong phòng, giờ giấc tự do.',
      m: 'Căn hộ 1 phòng ngủ + phòng khách nhỏ, ban công phơi đồ, phù hợp gia đình.'
    };
    // tên loại tầng m² giá người trạng-thái(T thuê/E trống/S sửa) tiện-nghi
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
    ROOMS.split('\n').forEach(line => {
      const [ten, loai, tang, dt, gia, max, st, ...rest] = line.trim().split(' ');
      phong[ten] = insert('PhongTro', {
        MaDayTro: day[ten.charCodeAt(0) - 65].MaDayTro, MaLoaiPhong: { d: 1, g: 2, k: 3, m: 4 }[loai], TenPhong: ten, Tang: +tang,
        DienTich: +dt, GiaThue: +gia, SoNguoiToiDa: +max, TienNghi: rest.join(' ').split(',').join(', '), MoTa: MOTA[loai],
        TrangThai: { T: 'Đã thuê', E: 'Trống', S: 'Đang sửa chữa' }[st]
      });
    });
    phong.C101.MoTa = 'Phòng tầng 1, cửa sổ thoáng, gần chợ và trường học. Khép kín có bếp nấu riêng, giờ giấc tự do, khóa vân tay cổng chính. Phù hợp gia đình nhỏ hoặc 2–3 bạn ở ghép.';

    const dien = insert('DichVu', { TenDV: 'Điện', LoaiDichVu: 'Theo chỉ số', DonGia: 3500, DonViTinh: 'kWh', TrangThai: 'Đang áp dụng' });
    const nuoc = insert('DichVu', { TenDV: 'Nước', LoaiDichVu: 'Theo chỉ số', DonGia: 20000, DonViTinh: 'm³', TrangThai: 'Đang áp dụng' });
    const wifi = insert('DichVu', { TenDV: 'Wifi', LoaiDichVu: 'Cố định', DonGia: 100000, DonViTinh: 'phòng/tháng', TrangThai: 'Đang áp dụng' });
    const rac = insert('DichVu', { TenDV: 'Rác, vệ sinh chung', LoaiDichVu: 'Cố định', DonGia: 30000, DonViTinh: 'người/tháng', TrangThai: 'Đang áp dụng' });
    const xe = insert('DichVu', { TenDV: 'Gửi xe máy', LoaiDichVu: 'Cố định', DonGia: 100000, DonViTinh: 'xe/tháng', TrangThai: 'Đang áp dụng' });
    insert('DichVu', { TenDV: 'Giặt sấy', LoaiDichVu: 'Cố định', DonGia: 50000, DonViTinh: 'phòng/tháng', TrangThai: 'Ngừng áp dụng' });

    const DK = `Điều 1. Bên A cho Bên B thuê phòng {TenPhong}, diện tích {DienTich} m², để ở. Số người ở tối đa: {SoNguoiToiDa} người.
Điều 2. Thời hạn thuê {ThoiHanThang} tháng, từ ngày {NgayBatDau} đến ngày {NgayKetThuc}.
Điều 3. Giá thuê {GiaThue}/tháng, thanh toán trước ngày {NgayThanhToanHangThang} hằng tháng. Điện, nước tính theo chỉ số thực tế và đơn giá hiện hành; dịch vụ tính theo đăng ký.
Điều 4. Bên B đặt cọc {TienCoc}. Tiền cọc được quyết toán khi kết thúc hợp đồng, sau khi trừ các khoản còn nợ và chi phí hư hỏng (nếu có).
Điều 5. Bên B giữ gìn tài sản trong phòng, không tự ý sửa chữa, cải tạo. Hư hỏng do Bên B gây ra thì Bên B chịu chi phí.
Điều 6. Trả phòng trước hạn khi đang hưởng khuyến mãi thì Bên B hoàn lại toàn bộ số tiền đã được giảm.
Điều 7. Mọi thay đổi sau khi ký được lập thành phụ lục hợp đồng.`;
    const mau2025 = insert('MauHopDong', { TenMau: 'Mẫu hợp đồng 2025', NoiDungDieuKhoan: DK.split('\n').slice(0, 5).join('\n'), LaMacDinh: false, TrangThai: 'Ngừng sử dụng', NgayCapNhat: mo(-16, 20) });
    const mauChuan = insert('MauHopDong', { TenMau: 'Mẫu hợp đồng chuẩn 2026', NoiDungDieuKhoan: DK, LaMacDinh: true, TrangThai: 'Đang sử dụng', NgayCapNhat: mo(-10, 5) });
    const mauNgan = insert('MauHopDong', { TenMau: 'Mẫu hợp đồng ngắn hạn', NoiDungDieuKhoan: DK.replace('Điều 6. Trả phòng trước hạn khi đang hưởng khuyến mãi thì Bên B hoàn lại toàn bộ số tiền đã được giảm.\n', '').replace('Điều 7.', 'Điều 6.') + '\nĐiều 7. Hết hạn, hai bên có thể gia hạn bằng phụ lục; Bên B báo trước 15 ngày nếu không gia hạn.', LaMacDinh: false, TrangThai: 'Đang sử dụng', NgayCapNhat: mo(-8, 12) });

    const km3 = insert('KhuyenMai', { TenKM: 'Thuê từ 3 tháng', ThoiHanToiThieu: 3, PhanTramGiam: 5, NgayBatDau: mo(-24, 1), NgayKetThuc: null, TrangThai: 'Đang áp dụng' });
    const km6 = insert('KhuyenMai', { TenKM: 'Thuê từ 6 tháng', ThoiHanToiThieu: 6, PhanTramGiam: 7, NgayBatDau: mo(-24, 1), NgayKetThuc: null, TrangThai: 'Đang áp dụng' });
    const km12 = insert('KhuyenMai', { TenKM: 'Thuê dài hạn 12 tháng', ThoiHanToiThieu: 12, PhanTramGiam: 10, NgayBatDau: mo(-24, 1), NgayKetThuc: null, TrangThai: 'Đang áp dụng' });
    insert('KhuyenMai', { TenKM: 'Ưu đãi sinh viên hè', ThoiHanToiThieu: 3, PhanTramGiam: 8, NgayBatDau: mo(-6, 1), NgayKetThuc: mo(-4, 31), TrangThai: 'Ngừng áp dụng' });

    insert('ThongTinNhanTien', { NganHang: 'Agribank', SoTaiKhoan: '3004205114410', ChuTaiKhoan: 'NGUYEN TRUONG THONG', AnhQR: null, NgayCapNhat: mo(-24, 1) });
    insert('ThongTinNhanTien', { NganHang: 'Vietcombank', SoTaiKhoan: '0451000388123', ChuTaiKhoan: 'NGUYEN TRUONG THONG', AnhQR: null, NgayCapNhat: mo(-18, 5) });

    // ---------- Khách thuê + hợp đồng ----------
    const HO = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô', 'Dương', 'Lý'];
    const DEM = { Nam: ['Văn', 'Minh', 'Đức', 'Quang', 'Thành'], Nữ: ['Thị', 'Thu', 'Ngọc', 'Thanh', 'Phương'] };
    const TEN = { Nam: ['Hải', 'Tùng', 'Phúc', 'Kiên', 'Lâm', 'Hiếu', 'Trung', 'Quân', 'Vinh', 'Nam'], Nữ: ['Mai', 'Hằng', 'Trang', 'Nhung', 'Thảo', 'Vân', 'Ly', 'Quỳnh', 'Hoa', 'Lan'] };
    const QUE = ['Xã Tiên Lữ, tỉnh Hưng Yên', 'Phường Mỹ Hào, tỉnh Hưng Yên', 'Xã Kim Động, tỉnh Hưng Yên', 'Tỉnh Thái Bình', 'Tỉnh Hải Dương', 'Tỉnh Nam Định', 'Thành phố Hà Nội'];
    const usedCCCD = new Set();
    const cccdMoi = (gt, nam) => { let c; do { c = `0${ri(30, 38)}${gt === 'Nữ' ? 3 : 2}${String(nam).slice(2)}${pad(ri(0, 999999), 6)}`; } while (usedCCCD.has(c)); usedCCCD.add(c); return c; };
    const khongDau = str => str.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    const emailCua = ten => { const p = khongDau(ten).split(' '); return `${p[p.length - 1]}.${p.slice(0, -1).map(x => x[0]).join('')}${ri(10, 99)}@gmail.com`; };
    const nguoiMoi = () => {
      const gt = rnd() < .5 ? 'Nam' : 'Nữ', nam = ri(1985, 2005);
      return insert('KhachThue', { MaTaiKhoan: null, HoTen: `${HO[ri(0, HO.length - 1)]} ${DEM[gt][ri(0, 4)]} ${TEN[gt][ri(0, 9)]}`, NgaySinh: `${nam}-${pad(ri(1, 12))}-${pad(ri(1, 28))}`, GioiTinh: gt, CCCD: cccdMoi(gt, nam), SoDienThoai: '09' + pad(ri(0, 99999999), 8), Email: null, QueQuan: QUE[ri(0, QUE.length - 1)], GhiChu: null });
    };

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
    NAMED.forEach(o => usedCCCD.add(o.cccd));
    const GEN = [['A101', 'Khúc Văn Toàn', 'Nam'], ['A103', 'Mai Thị Châu', 'Nữ'], ['A104', 'Giang Văn Huy', 'Nam'], ['A106', 'Quách Thị Nga', 'Nữ'],
      ['A201', 'Đỗ Minh Khôi', 'Nam'], ['A202', 'Hà Thị Yến', 'Nữ'], ['A204', 'Bùi Văn Sơn', 'Nam'], ['A205', 'Cao Thị Trang', 'Nữ'],
      ['A302', 'Nghiêm Văn Bảo', 'Nam'], ['A303', 'Lương Thị Hương', 'Nữ'], ['A304', 'Tạ Văn Dũng', 'Nam'], ['A306', 'Phan Thị Linh', 'Nữ'],
      ['B101', 'Đinh Văn Hùng', 'Nam'], ['B102', 'Vương Thị Thu', 'Nữ'], ['B103', 'Lò Văn Phong', 'Nam'], ['B203', 'Âu Thị Hạnh', 'Nữ'],
      ['B204', 'Mạc Văn Long', 'Nam'], ['B205', 'Triệu Thị Mến', 'Nữ'], ['B301', 'Đoàn Văn Khánh', 'Nam'], ['B303', 'Tống Thị Lụa', 'Nữ'],
      ['C103', 'Đinh Văn Hậu', 'Nam'], ['C104', 'Hồ Thị Thắm', 'Nữ'], ['C105', 'Lại Văn Cường', 'Nam'], ['C201', 'Kim Thị Ánh', 'Nữ'],
      ['C202', 'Ninh Văn Đạt', 'Nam'], ['C204', 'Hứa Thị Diệu', 'Nữ'], ['C205', 'Ông Văn Tài', 'Nam']];
    GEN.forEach(([p, ten, gt], i) => {
      const sk = -(1 + (i * 7) % 10), th = sk >= -4 && i % 2 === 0 ? 6 : 12, nam = ri(1988, 2004);
      const max = phong[p].SoNguoiToiDa;
      NAMED.push({
        p, ten, gt, ns: `${nam}-${pad(ri(1, 12))}-${pad(ri(1, 28))}`, cccd: cccdMoi(gt, nam), que: QUE[i % QUE.length],
        sdt: '09' + pad(ri(10000000, 99999999), 8), email: i % 4 === 3 ? null : emailCua(ten), coTK: i % 4 !== 3,
        bd: [sk, [1, 5, 10, 15][i % 4]], th, km: i % 9 === 4 ? null : undefined, tt: [5, 10][i % 2], xe: i % 3,
        them: Math.min(max - 1, max >= 4 ? 2 : [0, 1, 1, 2][i % 4])
      });
      // Người thuê trước của phòng (đã thanh lý) – để lịch sử doanh thu, khách đã rời phòng giống thật.
      // Chỉ sinh hóa đơn từ 13 tháng trước trở lại đây (billFrom).
      const gt2 = rnd() < .5 ? 'Nam' : 'Nữ', nam2 = ri(1985, 2003);
      NAMED.push({
        p, ten: `${HO[ri(0, HO.length - 1)]} ${DEM[gt2][ri(0, 4)]} ${TEN[gt2][ri(0, 9)]}`, gt: gt2, ns: `${nam2}-${pad(ri(1, 12))}-${pad(ri(1, 28))}`,
        cccd: cccdMoi(gt2, nam2), que: QUE[(i + 3) % QUE.length], sdt: '09' + pad(ri(10000000, 99999999), 8), email: null, coTK: false,
        bd: [sk - 12, [1, 5, 10, 15][i % 4]], th: 12, tt: 5, xe: (i + 1) % 2, them: 0,
        thanhLy: [sk, Math.max(1, [1, 5, 10, 15][i % 4] - 1)], billFrom: -13
      });
    });
    // Lập theo thứ tự thời gian để mã hợp đồng tăng dần theo ngày lập
    NAMED.sort((a, b) => a.bd[0] - b.bd[0] || a.bd[1] - b.bd[1] || a.p.localeCompare(b.p));

    const allHD = {}; // hợp đồng mới nhất của mỗi phòng
    const DS = [];    // tất cả hợp đồng mẫu
    NAMED.forEach(o => {
      const p = phong[o.p];
      const bd = mo(o.bd[0], o.bd[1]);
      const tkRow = o.email && o.coTK !== false ? insert('TaiKhoan', { MaVaiTro: ROLE.KHACH, HoTen: o.ten, SoDienThoai: o.sdt, Email: o.email, MatKhau: PW, TrangThai: 'Hoạt động', NgayTao: o.tkNgay || addDays(bd, -ri(8, 20)) }) : null;
      const kt = insert('KhachThue', { MaTaiKhoan: tkRow ? tkRow.MaTaiKhoan : null, HoTen: o.ten, NgaySinh: o.ns, GioiTinh: o.gt, CCCD: o.cccd, SoDienThoai: o.sdt, Email: o.email, QueQuan: o.que, GhiChu: null });
      const km = o.km === null ? null : o.th >= 12 ? km12 : o.th >= 6 ? km6 : km3;
      const mau = o.bd[0] < -10 ? mau2025 : o.th >= 12 ? mauChuan : mauNgan;
      const lap = addDays(bd, -ri(2, 6));
      const hd = insert('HopDong', {
        MaPhong: p.MaPhong, MaDaiDien: kt.MaKhachThue, MaMau: mau.MaMau, MaNhanVien: (o.bd[0] < -12 ? nvViet : o.bd[0] % 2 ? nvDuc : nvHoa).MaNhanVien,
        NgayLap: lap, NgayBatDau: bd, ThoiHanThang: o.th, NgayKetThuc: addMonths(bd, o.th), GiaThue: p.GiaThue,
        MaKM: km ? km.MaKM : null, PhanTramGiam: km ? km.PhanTramGiam : 0, TienCoc: p.GiaThue, NgayThuCoc: lap,
        HinhThucThuCoc: ri(0, 1) ? 'Tiền mặt' : 'Chuyển khoản', NgayThanhToanHangThang: o.tt, DieuKhoan: '', TrangThai: 'Còn hiệu lực',
        TienCocHoan: null, ChiPhiHuHong: null, NgayThanhLy: null, ChiSoDienBanDau: ri(400, 2400), ChiSoNuocBanDau: ri(120, 480), MaYeuCau: null
      });
      hd.DieuKhoan = dienMau(mau.NoiDungDieuKhoan, giaTriMau({ phong: p, ...hd }));
      const songCung = [];
      for (let k = 0; k < o.them; k++) songCung.push(nguoiMoi());
      insert('NguoiO', { MaHopDong: hd.MaHopDong, MaKhachThue: kt.MaKhachThue, NgayVao: bd, NgayRa: null, GhiChu: null });
      songCung.forEach(x => insert('NguoiO', { MaHopDong: hd.MaHopDong, MaKhachThue: x.MaKhachThue, NgayVao: bd, NgayRa: null, GhiChu: null }));
      const pdv = (dv, sl, tu = bd, ghi = null) => insert('PhongDichVu', { MaPhong: p.MaPhong, MaDV: dv.MaDV, SoLuong: sl, NgayBatDau: tu, NgayKetThuc: null, GhiChu: ghi, MaHopDong: hd.MaHopDong });
      pdv(dien, 1); pdv(nuoc, 1); pdv(wifi, 1);
      pdv(rac, 1 + o.them);
      if (o.xe) pdv(xe, o.xe);
      if (o.thanhLy) {
        const ngay = mo(o.thanhLy[0], o.thanhLy[1]);
        Object.assign(hd, { TrangThai: 'Đã thanh lý', NgayThanhLy: ngay, TienCocHoan: hd.TienCoc, ChiPhiHuHong: 0 });
        T('NguoiO').forEach(n => { if (n.MaHopDong === hd.MaHopDong) n.NgayRa = ngay; });
        T('PhongDichVu').forEach(x => { if (x.MaHopDong === hd.MaHopDong) x.NgayKetThuc = ngay; });
      }
      const rec = { hd, o, kt, tk: tkRow };
      DS.push(rec);
      if (!o.thanhLy || !allHD[o.p] || allHD[o.p].o.thanhLy) allHD[o.p] = rec;
    });

    // Lịch sử phòng A203: PL-01 thêm người ở, PL-02 đăng ký gửi xe
    const ha = allHD.A203;
    const lan = insert('KhachThue', { MaTaiKhoan: null, HoTen: 'Đỗ Thị Lan', NgaySinh: '2003-11-02', GioiTinh: 'Nữ', CCCD: '033201004567', SoDienThoai: '0961330885', Email: null, QueQuan: 'Xã Tiên Lữ, tỉnh Hưng Yên', GhiChu: 'Bạn học của Nguyễn Thu Hà' });
    insert('NguoiO', { MaHopDong: ha.hd.MaHopDong, MaKhachThue: lan.MaKhachThue, NgayVao: mo(-6, 15), NgayRa: null, GhiChu: 'Theo PL-01' });
    const racHa = T('PhongDichVu').find(x => x.MaHopDong === ha.hd.MaHopDong && x.MaDV === rac.MaDV);
    racHa.NgayKetThuc = mo(-6, 14);
    insert('PhongDichVu', { MaPhong: ha.hd.MaPhong, MaDV: rac.MaDV, SoLuong: 2, NgayBatDau: mo(-6, 15), NgayKetThuc: null, GhiChu: 'PL-01', MaHopDong: ha.hd.MaHopDong });
    insert('PhongDichVu', { MaPhong: ha.hd.MaPhong, MaDV: xe.MaDV, SoLuong: 1, NgayBatDau: mo(-5, 1), NgayKetThuc: null, GhiChu: 'PL-02', MaHopDong: ha.hd.MaHopDong });
    insert('PhuLucHopDong', { MaHopDong: ha.hd.MaHopDong, SoPhuLuc: 1, NgayLap: mo(-6, 15), NgayHieuLuc: mo(-6, 15), LoaiThayDoi: 'Thay đổi người ở', NoiDungCu: 'Nguyễn Thu Hà (1 người)', NoiDungMoi: 'Nguyễn Thu Hà, Đỗ Thị Lan (2 người)', LyDo: 'Bạn cùng phòng chuyển đến' });
    insert('PhuLucHopDong', { MaHopDong: ha.hd.MaHopDong, SoPhuLuc: 2, NgayLap: mo(-6, 28), NgayHieuLuc: mo(-5, 1), LoaiThayDoi: 'Thay đổi dịch vụ', NoiDungCu: 'Wifi ×1, Rác, vệ sinh chung ×2', NoiDungMoi: 'Wifi ×1, Rác, vệ sinh chung ×2, Gửi xe máy ×1', LyDo: 'Khách mua xe máy' });

    // ---------- Chỉ số điện nước + hóa đơn + thanh toán ----------
    const CHUA_GHI = new Set(['A205', 'A304', 'A306', 'B103', 'B204', 'C102']);
    const CHUA_LAP = new Set(['A101', 'A103', 'A104', 'A106', 'A201', 'A202', 'A204', 'A302', 'A303', 'C103', 'C104']);
    const readings = [];
    DS.forEach(({ hd, o }) => {
      const p = get('PhongTro', hd.MaPhong);
      const big = p.SoNguoiToiDa >= 4;
      const endK = o.thanhLy ? o.thanhLy[0] : CHUA_GHI.has(o.p) ? -2 : -1;
      let d0 = hd.ChiSoDienBanDau, n0 = hd.ChiSoNuocBanDau;
      for (let k = Math.max(o.bd[0], o.billFrom ?? -99); k <= endK; k++) {
        const [t, n] = kyCua(mo(k, 1));
        const d1 = d0 + (big ? ri(140, 220) : ri(60, 130)), n1 = n0 + (big ? ri(9, 15) : ri(4, 10));
        readings.push({ k, p: o.p, row: { MaPhong: hd.MaPhong, Thang: t, Nam: n, ChiSoDienCu: d0, ChiSoDienMoi: d1, ChiSoNuocCu: n0, ChiSoNuocMoi: n1, NgayGhi: o.thanhLy && k === endK ? mo(o.thanhLy[0], o.thanhLy[1]) : mo(k, 31), MaHopDong: hd.MaHopDong } });
        d0 = d1; n0 = n1;
      }
    });
    readings.sort((a, b) => a.k - b.k || a.p.localeCompare(b.p)).forEach(r => insert('ChiSoDienNuoc', r.row));

    const ttnt = ttntHienTai();
    const hoaDons = [];
    const minK = Math.min(...DS.map(x => Math.max(x.o.bd[0], x.o.billFrom ?? -99)));
    const theoPhong = [...DS].sort((a, b) => a.o.p.localeCompare(b.o.p) || a.hd.MaHopDong - b.hd.MaHopDong);
    for (let k = minK; k <= -1; k++) {
      const [t, n] = kyCua(mo(k, 1));
      theoPhong.forEach(rec => {
        const { hd, o } = rec, ten = o.p;
        if (k < o.bd[0] || !chiSo(hd.MaHopDong, t, n)) return;
        if (k === -1 && CHUA_LAP.has(ten) && !o.thanhLy) return;
        const lines = duThaoHoaDon(hd.MaHopDong, t, n).filter(l => !l.MaSuCo);
        const [t2, n2] = kySau(t, n);
        const h = ghiHoaDon(hd, t, n, lines, { NgayLap: o.thanhLy && k === o.thanhLy[0] ? mo(o.thanhLy[0], o.thanhLy[1]) : kyCuoi(t, n), HanThanhToan: `${n2}-${pad(t2)}-${pad(Math.min(hd.NgayThanhToanHangThang, lastDay(t2, n2)))}`, MaTTNT: ttnt.MaTTNT });
        hoaDons.push({ h, ten, k, hd, o });
      });
    }
    const pays = [];
    const traDu = (h, opt = {}) => {
      const latest = maxDate(addDays(h.NgayLap, 1), addDays(h.HanThanhToan > T0 ? T0 : h.HanThanhToan, -ri(0, 5)));
      const ngay = latest > T0 ? T0 : latest;
      const qr = opt.qr ?? rnd() < .5;
      pays.push({ MaHoaDon: h.MaHoaDon, NgayThanhToan: `${ngay}T${pad(ri(7, 21))}:${pad(ri(0, 59))}`, SoTien: opt.tien ?? h.TongTien, HinhThuc: qr ? 'Chuyển khoản QR' : 'Tiền mặt', GhiChu: opt.ghi || null, TrangThai: 'Đã xác nhận', AnhMinhChung: qr ? 'mau' : null, LyDoTuChoi: null, MaNhanVien: (rnd() < .5 ? nvDuc : nvHoa).MaNhanVien });
    };
    let idx = 0;
    hoaDons.forEach(({ h, ten, k, o }) => {
      if (ten === 'C102' && k === -2) return; // quá hạn chưa trả
      if (k < -1 || o.thanhLy) {
        if (ten === 'A203' && k === -3) {
          pays.push({ MaHoaDon: h.MaHoaDon, NgayThanhToan: addDays(h.HanThanhToan, -6) + 'T20:15', SoTien: h.TongTien, HinhThuc: 'Chuyển khoản QR', GhiChu: null, TrangThai: 'Từ chối', AnhMinhChung: 'mau', LyDoTuChoi: 'Ảnh minh chứng bị mờ, không đọc được số tiền. Vui lòng gửi lại.', MaNhanVien: nvDuc.MaNhanVien });
          traDu(h, { qr: true });
        } else traDu(h);
        return;
      }
      // kỳ vừa rồi (tháng trước)
      if (ten === 'A203') {
        pays.push({ MaHoaDon: h.MaHoaDon, NgayThanhToan: ago(2, 18, 30), SoTien: 1500000, HinhThuc: 'Tiền mặt', GhiChu: 'Khách trả tại phòng quản lý', TrangThai: 'Đã xác nhận', AnhMinhChung: null, LyDoTuChoi: null, MaNhanVien: nvDuc.MaNhanVien });
        pays.push({ MaHoaDon: h.MaHoaDon, NgayThanhToan: ago(1, 6, 58), SoTien: h.TongTien - 1500000, HinhThuc: 'Chuyển khoản QR', GhiChu: 'Chuyển từ tài khoản MB Bank', TrangThai: 'Chờ xác nhận', AnhMinhChung: 'mau', LyDoTuChoi: null, MaNhanVien: null });
      } else if (ten === 'B202') {
        pays.push({ MaHoaDon: h.MaHoaDon, NgayThanhToan: ago(1, 22, 14), SoTien: h.TongTien, HinhThuc: 'Chuyển khoản QR', GhiChu: null, TrangThai: 'Chờ xác nhận', AnhMinhChung: 'mau', LyDoTuChoi: null, MaNhanVien: null });
      } else if (ten === 'A105' || ten === 'A301') traDu(h);
      else if (ten !== 'B105') {
        const m = idx++ % 5;
        if (m === 1) traDu(h, { tien: 1000000, qr: false, ghi: 'Trả trước một phần' });
        else if (m !== 0) traDu(h);
      }
    });
    pays.sort((a, b) => a.NgayThanhToan.localeCompare(b.NgayThanhToan)).forEach(x => insert('ThanhToan', x));

    // ---------- Yêu cầu thuê ----------
    const guest = (ten, sdt, email, ngay, tt = 'Hoạt động') => insert('TaiKhoan', { MaVaiTro: ROLE.KHACH, HoTen: ten, SoDienThoai: sdt, Email: email, MatKhau: PW, TrangThai: tt, NgayTao: ngay });
    const tkNgoc = guest('Trần Thị Ngọc', '0978456123', 'ngoc.tt@gmail.com', addDays(T0, -3));
    const tkPhuc = guest('Lê Hoàng Phúc', '0362778901', 'phuc.lh@gmail.com', addDays(T0, -3));
    const tkKhoa = guest('Đặng Minh Khoa', '0915230447', 'khoa.dm@gmail.com', addDays(T0, -2));
    const tkTam = guest('Ngô Thanh Tâm', '0399102563', 'tam.nt@gmail.com', addDays(T0, -8));
    guest('Hồ Văn Lực', '0359001122', 'luc.hv@gmail.com', mo(-4, 2), 'Bị khóa');
    const yc = (t, p, gui, vao, sl, xem, ghi, tt = 'Chờ duyệt', ly = null) => insert('YeuCauThue', { MaTaiKhoan: t.MaTaiKhoan, MaPhong: phong[p].MaPhong, NgayGui: gui, NgayDuKienVao: vao, SoNguoiO: sl, ThoiGianXemPhong: xem, GhiChu: ghi, TrangThai: tt, LyDoTuChoi: ly });
    yc(ha.tk, 'A102', mo(-9, 18), mo(-8, 1), 1, null, null, 'Từ chối', 'Phòng đã được lập hợp đồng cho khách khác.');
    const ycHa = yc(ha.tk, 'A203', mo(-9, 20), mo(-8, 1), 1, mo(-9, 22) + 'T17:00', 'Sinh viên, cần phòng gần trường.', 'Đã duyệt');
    ha.hd.MaYeuCau = ycHa.MaYeuCau;
    allHD.A301.hd.MaYeuCau = yc(allHD.A301.tk, 'A301', mo(-4, 20), mo(-3, 1), 1, null, null, 'Đã duyệt').MaYeuCau;
    yc(tkTam, 'B201', addDays(T0, -6), addDays(T0, 3), 2, ago(5, 17, 0), 'Đã xem phòng, đồng ý thuê 6 tháng.', 'Đã duyệt');
    yc(tkNgoc, 'A102', addDays(T0, -2), addDays(T0, 12), 2, addDays(T0, 1) + 'T17:30', 'Sinh viên năm 2, cần chỗ để xe.');
    yc(tkPhuc, 'A102', addDays(T0, -2), addDays(T0, 28), 1, addDays(T0, 2) + 'T09:00', null);
    yc(tkKhoa, 'C101', addDays(T0, -1), addDays(T0, 7), 3, addDays(T0, 1) + 'T18:00', 'Gia đình 2 vợ chồng + 1 bé.');
    yc(ha.tk, 'C203', addDays(T0, -1), addMonths(ha.hd.NgayKetThuc, 0), 2, addDays(T0, 6) + 'T10:00', 'Muốn chuyển sang phòng có gác khi hết hợp đồng hiện tại.');

    // ---------- Sự cố ----------
    const ktP = ten => allHD[ten].kt.MaKhachThue;
    const sc = o => insert('SuCo', Object.assign({
      MaPhong: null, MaKhachThue: null, MaNhanVien: null, MucDo: 'Thường', NguoiXuLy: null, SdtNguoiXuLy: null, NgayHenXuLy: null,
      KetQuaXuLy: null, NgayHoanThanh: null, ChiPhiSuaChua: null, BenChiuChiPhi: null, TrangThai: 'Chờ tiếp nhận', LyDoHuy: null,
      MaNhanVienGhi: null, ThoiGianTiepNhan: null, DaThuPhi: false
    }, o));
    const xong = (n, tg, ten, sdt, kq, cp, ben, extra = {}) => ({ TrangThai: 'Đã xử lý', ThoiGianBao: tg, MaNhanVien: nvDuc.MaNhanVien, ThoiGianTiepNhan: addDays(tg.slice(0, 10), +tg.slice(11, 13) >= 10 ? 1 : 0) + 'T10:30', NguoiXuLy: ten, SdtNguoiXuLy: sdt, NgayHenXuLy: addDays(tg.slice(0, 10), 1), KetQuaXuLy: kq, NgayHoanThanh: addDays(tg.slice(0, 10), n), ChiPhiSuaChua: cp, BenChiuChiPhi: ben, ...extra });
    const A = day[0].MaDayTro, B = day[1].MaDayTro, C = day[2].MaDayTro;
    sc({ MaDayTro: B, MaPhong: phong.B301.MaPhong, MaKhachThue: ktP('B301'), LoaiSuCo: 'Nước', TieuDe: 'Vòi sen bị gãy', MoTa: 'Vòi sen nhà tắm gãy tay cầm, nước phun ra ngoài.', ...xong(2, ago(110, 8, 40), 'Thợ điện nước Minh', '0987111222', 'Đã thay bộ vòi sen mới.', 420000, 'Chủ trọ') });
    sc({ MaDayTro: A, MaPhong: phong.A104.MaPhong, MaKhachThue: ktP('A104'), LoaiSuCo: 'Thiết bị', TieuDe: 'Vỡ kính cửa sổ', MoTa: 'Đóng cửa mạnh làm nứt kính.', ...xong(2, ago(85, 19, 0), 'Thợ nhôm kính Hùng', '0906778899', 'Đã thay kính mới.', 60000, 'Khách thuê', { DaThuPhi: true }) });
    sc({ MaDayTro: A, LoaiSuCo: 'Nước', TieuDe: 'Thấm sân thượng xuống tầng 3', MoTa: 'Mưa lớn nước thấm qua sàn sân thượng.', MaNhanVienGhi: nvDuc.MaNhanVien, ...xong(5, ago(80, 7, 30), 'Thợ xây Tuấn', '0912556778', 'Đã chống thấm lại toàn bộ sân thượng.', 2350000, 'Chủ trọ') });
    sc({ MaDayTro: C, LoaiSuCo: 'Nước', TieuDe: 'Máy bơm tầng thượng không lên nước', MoTa: 'Bồn nước cạn, máy bơm chạy nhưng không đẩy nước.', MaNhanVienGhi: nvHoa.MaNhanVien, MucDo: 'Khẩn cấp', ...xong(1, ago(55, 6, 15), 'Thợ điện nước Minh', '0987111222', 'Thay phớt máy bơm, đã lên nước.', 640000, 'Chủ trọ') });
    sc({ MaDayTro: B, LoaiSuCo: 'Điện', TieuDe: 'Nhảy aptomat tổng tầng 2', MoTa: 'Aptomat tổng tầng 2 nhảy liên tục buổi tối.', MaNhanVienGhi: nvHoa.MaNhanVien, ...xong(1, ago(40, 20, 5), 'Thợ điện nước Minh', '0987111222', 'Thay aptomat tổng mới.', 450000, 'Chủ trọ') });
    sc({ MaDayTro: A, MaPhong: phong.A203.MaPhong, MaKhachThue: ha.kt.MaKhachThue, LoaiSuCo: 'Nước', TieuDe: 'Vòi nước bồn rửa bị rò', MoTa: 'Vòi bồn rửa nhỏ giọt liên tục, đọng nước dưới bồn.', ...xong(3, ago(25, 18, 5), 'Thợ điện nước Minh', '0987111222', 'Đã thay vòi mới.', 80000, 'Chủ trọ') });
    const tac = sc({ MaDayTro: C, MaPhong: phong.C103.MaPhong, MaKhachThue: ktP('C103'), LoaiSuCo: 'Nước', TieuDe: 'Tắc cống thoát sàn', MoTa: 'Nước nhà tắm thoát rất chậm, có mùi.', ...xong(1, ago(19, 7, 50), 'Thợ thông cống Bảo', '0933221144', 'Đã thông cống, vệ sinh hố ga.', 200000, 'Chủ trọ') });
    sc({ MaDayTro: C, MaPhong: phong.C103.MaPhong, MaKhachThue: ktP('C103'), LoaiSuCo: 'Nước', TieuDe: 'Tắc cống thoát sàn', MoTa: 'Báo lại lần 2.', ThoiGianBao: ago(19, 8, 15), TrangThai: 'Đã hủy', LyDoHuy: 'Báo trùng ' + ma.sc(tac.MaSuCo), ThoiGianHuy: ago(19, 9, 0) });
    sc({ MaDayTro: A, MaPhong: phong.A301.MaPhong, MaKhachThue: allHD.A301.kt.MaKhachThue, LoaiSuCo: 'Thiết bị', TieuDe: 'Thay ổ khóa cửa (mất chìa)', MoTa: 'Khách làm mất chìa khóa phòng, cần thay ổ khóa.', ...xong(2, ago(16, 19, 30), 'Thợ khóa Long', '0915667788', 'Đã thay ổ khóa mới, giao 2 chìa.', 150000, 'Khách thuê') });
    sc({ MaDayTro: A, MaPhong: phong.A104.MaPhong, MaKhachThue: ktP('A104'), LoaiSuCo: 'Điện', TieuDe: 'Bóng đèn nhà tắm bị vỡ', MoTa: 'Va vào bóng đèn khi phơi đồ.', ...xong(1, ago(10, 20, 0), 'Nhân viên tự thay', null, 'Đã thay bóng đèn mới.', 60000, 'Khách thuê') });
    sc({ MaDayTro: A, MaPhong: phong.A206.MaPhong, LoaiSuCo: 'Nước', TieuDe: 'Thấm trần nhà vệ sinh', MoTa: 'Trần nhà vệ sinh phòng A206 bị thấm, bong sơn. Tạm dừng cho thuê để sửa.', MaNhanVienGhi: nvDuc.MaNhanVien, ThoiGianBao: ago(6, 16, 0), TrangThai: 'Đang xử lý', MaNhanVien: nvDuc.MaNhanVien, ThoiGianTiepNhan: ago(6, 16, 30), NguoiXuLy: 'Thợ xây Tuấn', SdtNguoiXuLy: '0912556778', NgayHenXuLy: addDays(T0, 3) });
    sc({ MaDayTro: A, MaPhong: phong.A203.MaPhong, MaKhachThue: ha.kt.MaKhachThue, LoaiSuCo: 'Thiết bị', TieuDe: 'Bình nóng lạnh không nóng', MoTa: 'Bật bình 30 phút vẫn không có nước nóng, đèn báo không sáng.', ThoiGianBao: ago(4, 7, 20), TrangThai: 'Đang xử lý', MaNhanVien: nvDuc.MaNhanVien, ThoiGianTiepNhan: ago(4, 9, 5), NguoiXuLy: 'Thợ điện nước Minh', SdtNguoiXuLy: '0987111222', NgayHenXuLy: addDays(T0, 1) });
    sc({ MaDayTro: A, MaPhong: phong.A203.MaPhong, MaKhachThue: ha.kt.MaKhachThue, LoaiSuCo: 'Internet', TieuDe: 'Wifi chập chờn buổi tối', MoTa: 'Từ khoảng 20h mạng rớt liên tục, các phòng bên cạnh cũng bị.', ThoiGianBao: ago(1, 21, 10) });
    sc({ MaDayTro: B, LoaiSuCo: 'Điện', MucDo: 'Khẩn cấp', TieuDe: 'Mất điện hành lang tầng 2', MoTa: 'Toàn bộ đèn hành lang tầng 2 dãy B không sáng, cầu thang tối.', MaNhanVienGhi: nvHoa.MaNhanVien, ThoiGianBao: ago(0, 7, 45) });

    T('HopDong').forEach(h => { h.TrangThai = hdTrangThai(h); });
    T('HoaDon').forEach(capNhatHoaDon);
  }

  Object.assign(_, { seed });
})(window.__ancuDB);
