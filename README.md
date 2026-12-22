# Gia Phả

Phần mềm Windows để lập, lưu giữ, tra cứu và in gia phả của một dòng họ. Dữ liệu nằm trên máy của bạn, dùng được khi không có mạng và không phải đăng ký tài khoản.

![Phả đồ của phả mẫu, đang mở hồ sơ một người](docs/pha-do.png)

## Tải về

[Tải GiaPha-Setup.exe](https://github.com/TMH611205/gia-pha/releases/latest/download/GiaPha-Setup.exe) (khoảng 114 MB, cho Windows 10 và 11 bản 64-bit).

Bấm đúp tệp vừa tải. Phần mềm tự cài trong khoảng 10 giây rồi mở ra, không hỏi thêm gì và không cần quyền quản trị.

Bộ cài chưa có chữ ký số nên lần đầu chạy, Windows có thể hiện bảng "Windows protected your PC". Bấm **More info** (Thông tin thêm), rồi bấm **Run anyway** (Vẫn chạy).

## Làm được gì

- Vẽ phả đồ dọc hoặc ngang, xem con cháu hoặc tổ tiên của bất kỳ ai, gập từng nhánh, tô màu theo nam nữ hoặc theo chi.
- Ghi hồ sơ từng người: tên húy, tên tự, tên hiệu, tên thụy, ngày sinh và ngày mất theo dương lịch hoặc âm lịch, nhiều vợ hoặc chồng, con nuôi, nơi an táng, tiểu sử, ảnh.
- Tính ngày giỗ theo âm lịch Việt Nam, kể cả tháng nhuận. Phần mềm báo trước trên Windows và xuất được lịch giỗ sang Google Calendar, Outlook hoặc điện thoại.
- Tra cách xưng hô: chọn hai người để biết ai gọi ai là gì theo lối miền Bắc hoặc miền Nam, kèm đường họ hàng nối hai người.
- Soạn phả ký và tộc ước, ghi việc họ, xem ai sắp mừng thọ, thống kê theo đời và theo chi.
- In phả đồ trên một trang khổ lớn hoặc ghép từ nhiều tờ A4, A3. In được cả cuốn sách gia phả, cuối sách có danh sách ngày giỗ trong năm và bảng tra tên.
- Nhập dữ liệu từ Excel và GEDCOM. Xuất ra hai loại tệp đó, và xuất phả đồ thành PNG, SVG hoặc PDF.
- Tự lưu sau mỗi thay đổi, hoàn tác được 100 bước.

Mới dùng lần đầu thì bấm **Xem phả mẫu** để thử trên một dòng họ hư cấu 59 người.

![Ngày giỗ và lịch âm dương](docs/ngay-gio.png)

## Dữ liệu và sao lưu

Mỗi cuốn phả là một thư mục trong `%APPDATA%\GiaPha\library`. Ngày nào có sửa đổi, phần mềm giữ lại một bản sao, tối đa 30 bản. Muốn quay về bản cũ, mở **Cài đặt**, mục **Sao lưu**.

Cũng ở mục đó, bạn chọn được một thư mục Google Drive, OneDrive hoặc USB. Phần mềm chép phả sang đấy mỗi giờ và khi thoát, nên hỏng máy vẫn còn phả.

Để đưa phả cho người khác hoặc chuyển sang máy mới, xuất tệp `.giapha` (có cả ảnh). Máy kia cài phần mềm rồi bấm đúp tệp đó là mở được.

Gỡ phần mềm không xóa dữ liệu gia phả.

## Cập nhật

Phần mềm tìm bản mới khi mở và cứ 3 giờ một lần, rồi tự tải về. Tải xong, thanh tiêu đề hiện nút **Cập nhật lên** kèm số phiên bản. Bấm nút thì phần mềm khởi động lại với bản mới. Nếu không bấm, bản mới được cài khi bạn thoát.

## Dành cho người phát triển

Cần Node.js 24 trên Windows.

```powershell
npm install
npm run dev        # chạy thử, sửa mã là thấy ngay
npm test           # kiểm tra lịch âm, xưng hô, bố cục cây, nhập xuất
npm run build      # dựng mã, cần có trước khi chạy test:app
npm run test:app   # mở cửa sổ thật và bấm như người dùng
npm run dist       # tạo dist\GiaPha-Setup.exe
```

| Thư mục        | Nội dung                                                                         |
| -------------- | -------------------------------------------------------------------------------- |
| `src/core`     | Âm lịch, xưng hô, bố cục cây, GEDCOM, Excel, sách in. Không phụ thuộc giao diện. |
| `src/main`     | Tiến trình chính của Electron: lưu tệp, sao lưu, nhắc giỗ, cập nhật.             |
| `src/renderer` | Giao diện React.                                                                 |
| `e2e`          | Bài thử chạy trên ứng dụng thật.                                                 |

### Phát hành bản mới

```powershell
git add -A
git commit -m "Mô tả thay đổi"
npm version patch
```

Lệnh cuối tăng số phiên bản (1.0.0 thành 1.0.1) rồi đẩy mã cùng thẻ `v1.0.1` lên GitHub. GitHub Actions chạy hết các bài thử, dựng bộ cài và tạo bản phát hành, mất vài phút. Các máy đã cài tự cập nhật trong lần kiểm tra kế tiếp.

Thay đổi lớn hơn thì dùng `npm version minor` (1.1.0) hoặc `npm version major` (2.0.0). Tạo bản phát hành trên trang GitHub với thẻ dạng `v1.0.1` cũng được: bộ cài sẽ được gắn vào sau vài phút.
