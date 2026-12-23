# Gia Phả

Phần mềm Windows để lập, lưu giữ, tra cứu và in gia phả của một dòng họ. Dữ liệu nằm trên máy của bạn, dùng được khi không có mạng và không phải đăng ký tài khoản. Con cháu ở xa xem gia phả trên điện thoại bằng một tệp bạn gửi qua Zalo hoặc email.

![Phả đồ kiểu cổ truyền, bên phải là hồ sơ cụ khởi tổ](docs/pha-do.jpg)

## Tải về và cài đặt

[Tải GiaPha-Setup.exe](https://github.com/TMH611205/gia-pha/releases/latest/download/GiaPha-Setup.exe) (khoảng 115 MB, cho Windows 10 và 11 bản 64-bit).

Bấm đúp tệp vừa tải. Phần mềm tự cài trong khoảng 10 giây rồi mở ra, không hỏi thêm gì và không cần quyền quản trị.

Bộ cài chưa có chữ ký số nên bạn có thể gặp hai cảnh báo:

- Lúc tải, trình duyệt chặn tệp vì ít người tải. Chọn **Giữ lại** (Keep).
- Lúc mở, Windows hiện bảng "Windows protected your PC". Bấm **More info** (Thông tin thêm), rồi bấm **Run anyway** (Vẫn chạy).

Mới dùng lần đầu thì bấm **Xem phả mẫu** để thử trên một dòng họ hư cấu 59 người.

## Gửi cho người khác

| Người nhận                                  | Bạn gửi                       | Người nhận làm                          |
| ------------------------------------------- | ----------------------------- | --------------------------------------- |
| Có máy tính Windows, muốn tự lập phả        | Liên kết tải phần mềm         | Cài đặt như trên                        |
| Có máy tính Windows, cùng giữ phả với bạn   | Liên kết tải và tệp `.giapha` | Cài phần mềm, rồi bấm đúp tệp `.giapha` |
| Dùng điện thoại, máy tính bảng hoặc máy Mac | Tệp `.html`                   | Bấm vào tệp để xem                      |
| Muốn đọc hoặc in thành sách                 | Tệp PDF                       | Mở như mọi tệp PDF                      |

Cả ba loại tệp đều lưu từ trang **In và xuất**.

![Trang In và xuất, nơi lưu sách PDF, bản điện thoại và tệp .giapha](docs/gui.png)

### Sang máy tính khác

1. Gửi liên kết tải qua Zalo, Messenger hoặc email, dặn người nhận mở trên máy tính:

   ```text
   https://github.com/TMH611205/gia-pha/releases/latest/download/GiaPha-Setup.exe
   ```

2. Mở phả của bạn, vào **In và xuất**, bấm **Lưu .giapha** rồi gửi tệp vừa lưu.
3. Người nhận cài phần mềm trước, sau đó bấm đúp tệp `.giapha`.

Gmail chặn tệp `.exe` và chỉ nhận đính kèm đến 25 MB, nên gửi liên kết thay vì gửi bộ cài. Nơi không có mạng thì chép bộ cài vào USB.

Tệp `.giapha` chứa toàn bộ phả kèm ảnh, có cả số điện thoại và địa chỉ bạn đã ghi. Chỉ gửi cho người tin cậy.

Các máy không tự đồng bộ với nhau. Nếu máy kia đã có phả này, phần mềm sẽ hỏi thay bằng bản trong tệp hay giữ cả hai. Để khỏi lẫn, nên giao một người sửa, những người còn lại báo chỗ cần sửa.

### Cho người dùng điện thoại

Phần mềm chỉ chạy trên Windows. Trên điện thoại, con cháu xem phả bằng một tệp `.html`, không cần cài gì và không cần mạng.

1. Vào **In và xuất**, mục **Sách gia phả**, bấm **Lưu bản điện thoại**.
2. Gửi tệp vừa lưu qua Zalo, Messenger hoặc email.
3. Người nhận bấm vào tệp để xem. Nếu chưa mở được ngay thì lưu tệp về máy, rồi mở bằng Chrome trên Android hoặc trong ứng dụng Tệp trên iPhone.

![Bản điện thoại: bìa và mục lục, phả đồ, hồ sơ một người](docs/dien-thoai.jpg)

Trong tệp có phả đồ, phả ký, hồ sơ từng người, ngày giỗ trong năm và bảng tra tên. Tệp của phả mẫu nặng khoảng 1,5 MB. Nơi ở, số điện thoại và email chỉ có mặt khi bạn đánh dấu **Có nơi ở, điện thoại, email**.

Tệp giữ nguyên nội dung lúc lưu, nên sửa phả xong thì lưu và gửi lại. Điện thoại nào không mở được tệp `.html` thì gửi sách PDF, cũng ở mục **Sách gia phả**. Muốn điện thoại nhắc ngày giỗ thì gửi thêm tệp ở dòng **Lịch giỗ 10 năm tới** để nhập vào lịch.

## Làm được gì

### Phả đồ

- Vẽ dọc hoặc ngang, xem con cháu hoặc tổ tiên của bất kỳ ai, gập từng nhánh, tô màu theo nam nữ hoặc theo chi.
- Có hai kiểu vẽ. Kiểu cổ truyền có nền giấy cổ, viền hoa sen, hoành phi chạm rồng, câu đối và thẻ tên đứng như bài vị. Kiểu giản dị nền trắng, ít tốn mực.
- In vừa một tờ từ A4 đến A0, ghép từ nhiều tờ, hoặc trên một trang khổ lớn để đem ra tiệm. Họ đông người thì in mỗi nhánh một tờ cho chữ khỏi nhỏ, trên thẻ ghi sẵn xem tiếp ở tờ nào. Xuất được PDF, ảnh và SVG.

![Phả đồ bảy đời in trên một trang khổ lớn](docs/ban-in.jpg)

### Sách gia phả

Sách khổ A4 có bìa, mục lục ghi số trang, phả ký, hồ sơ từng người theo đời, danh sách ngày giỗ trong năm và bảng tra tên. Bấm **Xem cả cuốn** để xem hết các trang trước khi in.

![Xem cả cuốn sách trước khi in](docs/sach.jpg)

### Hồ sơ từng người

Mỗi người có tên chữ Hán Nôm, tên húy, tên tự, tên hiệu, tên thụy, ngày sinh và ngày mất theo dương lịch hoặc âm lịch, tiểu sử, ảnh chân dung, nơi an táng và ảnh mộ. Phần mềm ghi được nhiều vợ hoặc chồng, và con nuôi.

### Ngày giỗ và việc họ

Ngày giỗ tính theo âm lịch Việt Nam, kể cả tháng nhuận. Phần mềm báo trước trên Windows và xuất được lịch giỗ sang Google Calendar, Outlook hoặc điện thoại. Cũng ở trang này, bạn ghi việc họ và xem ai sắp mừng thọ.

![Ngày giỗ và lịch âm dương](docs/ngay-gio.png)

### Các việc khác

- Tra cách xưng hô: chọn hai người để biết ai gọi ai là gì theo lối miền Bắc hoặc miền Nam, kèm đường họ hàng nối hai người.
- Soạn phả ký và tộc ước, thống kê theo đời và theo chi.
- Nhập dữ liệu từ Excel và GEDCOM, xuất ra hai loại tệp đó.
- Tự lưu sau mỗi thay đổi, hoàn tác được 100 bước.

## Dữ liệu và sao lưu

Mỗi cuốn phả là một thư mục trong `%APPDATA%\GiaPha\library`. Ngày nào có sửa đổi, phần mềm giữ lại một bản sao, tối đa 30 bản. Muốn quay về bản cũ, mở **Cài đặt**, mục **Sao lưu**.

Cũng ở mục đó, bạn chọn được một thư mục Google Drive, OneDrive hoặc USB. Phần mềm chép phả sang đấy mỗi giờ và khi thoát, nên hỏng máy vẫn còn phả.

Đổi sang máy mới thì mang theo tệp `.giapha` như khi gửi cho người khác. Gỡ phần mềm không xóa dữ liệu gia phả.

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
npm run dist       # tạo dist\GiaPha-Setup.exe rồi chép ra Gia Phả.exe ở thư mục gốc
```

Bấm đúp `Gia Phả.exe` là mở bản mới nhất. Máy chưa có bản đó thì tệp tự cài rồi mở, có rồi thì mở ngay.

| Thư mục        | Nội dung                                                                         |
| -------------- | -------------------------------------------------------------------------------- |
| `src/core`     | Âm lịch, xưng hô, bố cục cây, GEDCOM, Excel, sách in. Không phụ thuộc giao diện. |
| `src/main`     | Tiến trình chính của Electron: lưu tệp, sao lưu, nhắc giỗ, cập nhật.             |
| `src/renderer` | Giao diện React.                                                                 |
| `e2e`          | Bài thử chạy trên ứng dụng thật.                                                 |

Tranh trang trí (hoành phi, câu đối, viền, nền giấy, bìa sách) vẽ bằng Z-Image Turbo qua ComfyUI.

### Phát hành bản mới

```powershell
git add -A
git commit -m "Mô tả thay đổi"
npm version patch
```

Lệnh cuối tăng số phiên bản (1.0.0 thành 1.0.1) rồi đẩy mã cùng thẻ `v1.0.1` lên GitHub. GitHub Actions chạy hết các bài thử, dựng bộ cài và tạo bản phát hành, mất vài phút. Các máy đã cài tự cập nhật trong lần kiểm tra kế tiếp.

Thay đổi lớn hơn thì dùng `npm version minor` (1.1.0) hoặc `npm version major` (2.0.0). Tạo bản phát hành trên trang GitHub với thẻ dạng `v1.0.1` cũng được: bộ cài sẽ được gắn vào sau vài phút.
