# Sảnh và phòng chơi

Phạm vi đã thống nhất: GitHub #10–#17. Mốc review trước triển khai:
`e9c3cccdd206a405122f234dd6baf7e93c5e2788`. Thay đổi âm thanh có sẵn không thuộc diff này.

## Vào chơi

Mở trang gốc, nhập tên khách. Không cần tài khoản. Tên chỉ để hiển thị;
phiên ngẫu nhiên giữ quyền nối lại, không thể lấy chỗ bằng cách nhập tên người khác.

- Một máy tính, hai điện thoại: tạo phòng **Một máy tính · hai điện thoại**.
  Cả hai dùng cùng QR/link/mã phòng. Server chia vị trí theo lượt vào,
  thêm hậu tố khi trùng tên. Góc sân mặc định chia đôi nhìn dọc.
- Hai máy tính, hai điện thoại: tạo phòng **Hai máy tính · hai điện thoại**,
  máy tính còn lại chọn phòng trong sảnh hoặc nhập mã. Mỗi máy hiện một mã
  ghép cá nhân tám ký tự và QR; điện thoại ghép vào đúng máy đó.
- Phòng công khai có trong sảnh, phòng riêng chỉ vào qua mã/link.
  Mỗi trận có hai người. Các phòng có điểm, tay cầm và trận riêng.
- Trên điện thoại, chọn cảm biến hoặc nút bấm, thử một cú đánh rồi bấm
  **Sẵn sàng**. Chỉ khi đủ cả hai mới đếm ngược ba giây.

Tên, tùy chỉnh tay cầm được nhớ trong trình duyệt. Tắt lưu trữ vẫn chơi được,
nhưng không đảm bảo giữ phiên khi tải lại. Cùng mã phòng không thay thế quyền ghép
cá nhân trong chế độ hai màn hình.

## Vòng đời

Rời phòng bằng nút **Rời phòng · về sảnh**. Chủ rời thì đóng phòng. Mất kết nối
của chủ được giữ 60 giây tính từ khi server phát hiện mất kết nối; heartbeat có thể
mất thêm 15–30 giây để phát hiện mất mạng im lặng. Không gia hạn vô hạn thời gian
vắng chủ khi người chơi còn lại bấm chờ thêm. Người còn lại nhận lý do đóng phòng.

Hết trận về phòng chờ, giữ ghép điện thoại; cả hai xác nhận lại để chơi tiếp.

## Hướng dẫn và ủng hộ

Hướng dẫn ngắn ở lần đầu vào sảnh, có **Bỏ qua**, nhớ đã xem theo vai trò,
và mở lại bằng **Cách chơi**. Cảm biến cần HTTPS; quyền phải được cấp từ thao tác
người dùng. Thử thiết bị thật Android Chrome và iPhone Safari vẫn theo dõi ở #9.

Modal ủng hộ là tùy chọn. Ảnh gốc được phục vụ từ
`src/client/public/support/developer-qr.png`; không sinh lại hoặc chỉnh sửa mã ngân hàng.
Nếu chưa có ảnh, modal báo rõ và chỉ cung cấp thông tin tài khoản để sao chép.
Ảnh gốc hiện đang chờ đường dẫn file từ người dùng.

Kiểm thử và review: [LOBBY-REVIEW.md](LOBBY-REVIEW.md).
