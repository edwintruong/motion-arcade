# Hai người chơi: thiết lập, sẵn sàng và khôi phục

Phạm vi được thống nhất: một máy tính + hai điện thoại, hoặc hai máy tính + hai điện thoại. Màn hình máy tính giữ chiều ngang; camera nhìn dọc sân. Không có chế độ hai người dùng chung một điện thoại.

## Chơi chung một màn hình

1. Chọn **Hai người · chung một màn hình**.
2. Mỗi người quét QR vị trí Cam hoặc Xanh bằng điện thoại của mình. Có thể nhập mã phòng thủ công; vị trí còn trống sẽ được gán và hiển thị trên điện thoại.
3. Trên điện thoại, chỉnh tên, nhân vật, tay thuận và độ nhạy. Chọn cảm biến, căn chỉnh rồi thử vung; hoặc chọn nút bấm và thử một cú đánh.
4. Cả hai bấm **Sẵn sàng**, game đếm ngược ba giây.
5. Mặc định chia màn hình trái–phải: mỗi người nhìn sân từ sau lưng nhân vật của mình. Có thể đổi sang **Toàn sân** và quay lại mà không khởi động lại trận.

Tên/màu trên điện thoại, QR và hai vùng hiển thị giúp nhận biết đúng người. Cấu hình riêng được lưu trên thiết bị; thay đổi cấu hình khi đang chơi hủy sẵn sàng và tạm dừng trận. Phần tùy chỉnh thu gọn khi vào trận, có thể mở lại.

## Chơi trên hai máy tính

Mỗi máy tính ghép điện thoại ở vị trí 1 của phòng mình. Một người bấm **Tạo trận**, người kia nhập mã phòng của người tạo rồi bấm **Vào trận**. Phòng chờ hiển thị đối thủ và trạng thái sẵn sàng; hai máy dùng chung bước đếm ngược. Mỗi máy hiển thị toàn màn hình từ phía người chơi của máy đó. Điện thoại vị trí 2 không được điều khiển nhân vật trong trận online.

## Mất kết nối

Server điều phối trạng thái phòng chờ, đếm ngược, thi đấu và tạm dừng. Mất một tay cầm hoặc máy tính sẽ hủy đếm ngược/tạm dừng cả trận sau khi phát hiện mất kết nối; cả hai phải xác nhận lại. Mất kết nối không báo đóng socket ngay có thể được phát hiện muộn hơn qua heartbeat.

- Ghế điện thoại được giữ bằng mã phiên riêng, không cho người khác lấy ghế trong trận đang chờ.
- Trong 60 giây, nối lại bằng cùng tab/trình duyệt sẽ trở về phòng và đúng ghế. Tay cầm phải kiểm tra lại trước khi xác nhận.
- Sau thời gian chờ, máy còn kết nối có thể chọn **Chờ thêm 60 giây** hoặc **Về phòng chờ**. Không tự xử thua.
- Tải lại máy tính phục hồi trận từ checkpoint trên server, gồm điểm và trạng thái mô phỏng; checkpoint được gửi ngay khi một lượt kết thúc và định kỳ 200 ms. Nếu máy điều phối vẫn kết nối, tạm dừng giữ trạng thái đang có và đồng bộ bản mới trước khi cho tiếp tục, không ghi đè điểm bằng checkpoint cũ. Một đoạn rất ngắn của lượt bóng có thể được phát lại sau khôi phục.
- Một tab đang giữ phiên không bị tab trùng thay thế. Nếu phiên đã hết hạn, game tạo phòng mới và báo cần ghép lại.
- Phòng và checkpoint ở bộ nhớ của một server. Không khôi phục sau server restart và không hỗ trợ nhiều server độc lập cho cùng phòng.

## Android và iPhone

Dùng HTTPS: Chrome trên Android hoặc Safari trên iPhone. Yêu cầu quyền được gọi từ nút bấm; game kiểm tra cả hướng và chuyển động. Sau cấp quyền, cần căn chỉnh và thử vung trước khi sẵn sàng. Khi chuyển ứng dụng, xoay màn hình hoặc dữ liệu cảm biến ngừng cập nhật, trạng thái sẵn sàng bị hủy để người chơi kiểm tra lại.

Nếu từ chối quyền hoặc không có dữ liệu, giao diện giải thích và cho chọn **Dùng nút bấm**. Có thể thử lại cảm biến. Rung và giữ màn hình sáng được dùng khi trình duyệt hỗ trợ; không bắt buộc để chơi.

## Kiểm thử và nghiệm thu

Ranh giới đã được duyệt: giao thức WebSocket và thao tác UI trên trình duyệt; không kiểm tra trực tiếp các chi tiết nội bộ thay cho hành vi người dùng.

```bash
npm run typecheck
npm test
npx playwright install --with-deps chromium webkit
npm run e2e
npm run build
```

Khi WebKit được cài tại đường dẫn riêng, biến `WEBKIT_EXECUTABLE_PATH` có thể trỏ tới launcher tương ứng.

Test tự động bao gồm chia màn hình, ghép đúng ghế, giữ ghế, sẵn sàng/đếm ngược, mất kết nối hai máy, checkpoint/khôi phục, chỉnh nhân vật, và quyền cảm biến giả lập trên Chromium/WebKit. WebKit chạy trên Linux không chứng minh cảm biến iPhone vật lý đã hoạt động.

### Nghiệm thu thiết bị thật còn cần thực hiện

Chưa có kết quả từ Android/iPhone vật lý trong phiên triển khai này. Không đánh dấu các hàng dưới đây là đã đạt chỉ dựa vào giả lập.

| Tổ hợp | Chung màn hình | Hai màn hình |
|---|---|---|
| Android + Android | Chưa thử thiết bị thật | Chưa thử thiết bị thật |
| iPhone + iPhone | Chưa thử thiết bị thật | Chưa thử thiết bị thật |
| Android + iPhone | Chưa thử thiết bị thật | Chưa thử thiết bị thật |

Với mỗi hàng: thử cấp/từ chối quyền; căn chỉnh, tay trái/phải và độ nhạy; phát/đỡ bóng; chuyển ứng dụng; xoay điện thoại; mất Wi-Fi và nối lại; tải lại máy tính; chờ quá 60 giây; xác nhận cùng điểm ở hai máy. Ghi model, phiên bản OS/trình duyệt và kết quả. Kiểm tra HTTPS có chứng chỉ được thiết bị tin cậy.

## Tickets

Các issue #1–#8 mô tả từng phần triển khai; [#9](https://github.com/edwintruong/motion-arcade/issues/9) giữ phần nghiệm thu thiết bị thật. Quan hệ chặn được lưu bằng GitHub issue dependencies.
