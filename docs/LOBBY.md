# Sảnh và phòng chơi

Phạm vi đã thống nhất: GitHub #10–#17. Mốc review trước triển khai:
`e9c3cccdd206a405122f234dd6baf7e93c5e2788`. Thay đổi âm thanh có sẵn không thuộc diff này.

## Vào chơi

Mở trang gốc trên máy tính và bấm **Chơi trên màn hình này**. Mở **Tùy chọn** để đặt tên sân, chọn hai màn hình hoặc tạo phòng riêng. Người chơi nhập tên trên điện thoại. Phiên ngẫu nhiên giữ đúng vị trí khi nối lại.

- Một máy tính, hai điện thoại: dùng tùy chọn **Một màn hình** mặc định.
  Cả hai dùng cùng QR/link/mã phòng. Server chia vị trí theo lượt vào,
  thêm hậu tố khi trùng tên. Góc sân mặc định chia đôi nhìn dọc.
- Hai máy tính, hai điện thoại: chọn **Hai màn hình** trước khi tạo phòng,
  máy tính còn lại chọn phòng trong sảnh hoặc nhập mã. Mỗi máy hiện một mã
  ghép cá nhân tám ký tự và QR; điện thoại ghép vào đúng máy đó.
- Phòng công khai có trong sảnh, phòng riêng chỉ vào qua mã/link.
  Mỗi trận có hai người. Các phòng có điểm, tay cầm và trận riêng.
- Trên điện thoại, chọn nhân vật, chọn cách điều khiển, thử tay cầm rồi bấm **Sẵn sàng**. Cả hai điện thoại phải sẵn sàng khi đấu hai người. Tự tập và đấu với máy cần một điện thoại sẵn sàng.

Tên, tùy chỉnh tay cầm được nhớ trong trình duyệt. Tắt lưu trữ vẫn chơi được,
nhưng không đảm bảo giữ phiên khi tải lại. Cùng mã phòng không thay thế quyền ghép
cá nhân trong chế độ hai màn hình.

## Vòng đời

Rời phòng bằng nút **Rời phòng**. Trong trận, mở menu tạm dừng trên điện thoại để rời. Chủ rời thì đóng phòng. Mất kết nối
của chủ được giữ 60 giây và phòng tạm ẩn khỏi sảnh khi server phát hiện mất kết nối. Heartbeat có thể
mất thêm 15–30 giây để phát hiện mất mạng im lặng. Không gia hạn vô hạn thời gian
vắng chủ khi người chơi còn lại bấm chờ thêm. Người còn lại nhận lý do đóng phòng.

Hết trận về phòng chờ, giữ ghép điện thoại; cả hai xác nhận lại để chơi tiếp.

## Hướng dẫn và ủng hộ

Mở hướng dẫn bằng **Cách chơi** trong sảnh. Cảm biến cần HTTPS; quyền phải được cấp từ thao tác
người dùng. Thử thiết bị thật Android Chrome và iPhone Safari vẫn theo dõi ở #9.

Modal ủng hộ là tùy chọn. Ảnh gốc được phục vụ từ
`src/client/public/support/developer-qr.png`; không sinh lại hoặc chỉnh sửa mã ngân hàng.
Nếu chưa có ảnh, modal báo rõ và chỉ cung cấp thông tin tài khoản để sao chép.
Ảnh gốc hiện đang chờ đường dẫn file từ người dùng.

Ảnh chụp phòng chờ trên Chromium với ANGLE D3D12 và NVIDIA GeForce RTX 5060 Laptop GPU. [1280×720](waiting-room-1280.png) · [1920×1080](waiting-room-1920.png)

Ảnh chụp kiểm thử đếm ngược. [Máy tính](host-countdown.png) · [Điện thoại](phone-countdown.png)

Kiểm thử và review: [LOBBY-REVIEW.md](LOBBY-REVIEW.md).
