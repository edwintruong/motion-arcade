# Sảnh và phòng chơi

Phạm vi đã thống nhất: GitHub #10–#17. Mốc review trước triển khai:
`e9c3cccdd206a405122f234dd6baf7e93c5e2788`. Thay đổi âm thanh có sẵn không thuộc diff này.

## Vào chơi

Trang chính trên máy tính có ba thẻ. Mỗi thẻ ghi rõ cần những thiết bị gì. Bấm một thẻ là tạo phòng riêng tư, tên phòng tự động.

- **Chơi với bạn ở xa** (mỗi người 1 máy tính + 1 điện thoại). Máy tính hiện QR cho
  điện thoại của chính nó. Mã ghép 8 ký tự giấu sau "Không quét được? Nhập mã".
  Khối **Mời bạn** có nút sao chép hoặc chia sẻ link `/?join=MÃ`, kèm mã phòng 4 ký tự
  để đọc qua điện thoại. Bạn mở link trên máy tính là vào thẳng phòng. Nếu mở link trên
  điện thoại thì trang báo cần mở trên máy tính.
- **Chơi với máy** (1 máy tính + 1 điện thoại). Phòng mở sẵn kiểu Đấu với máy, mức Vừa.
  Kiểu chơi chọn được ngay khi vào phòng, trước cả khi có điện thoại. Trên máy tính, hàng
  "Kiểu chơi" có Hai người / Đấu với máy / Tự tập; lựa chọn đang dùng được tô đậm và có dấu ✓.
  Nhóm "Mức máy" (Dễ / Vừa / Khó) chỉ hiện khi đang chọn Đấu với máy. Điện thoại cũng có
  hai nút Đấu với máy / Tự tập, chọn được trước khi vung. Có điện thoại thứ hai vào thì
  phòng chuyển sang Hai người.
- **Ngồi cạnh nhau** (1 máy tính + 2 điện thoại). Hai điện thoại quét cùng một QR. Server
  chia vị trí theo thứ tự vào. Màn hình chia đôi, mỗi người nhìn dọc sân về phía mình.

Ô "Có link hoặc mã từ bạn?" nhận được cả mã 4 ký tự lẫn link mời dán vào.

Phòng chờ trên máy tính có danh sách bước riêng cho từng chế độ. Bước đã xong tự đánh
dấu ✓, bước đang làm được làm nổi bật, và bước bị lùi lại thì bỏ dấu (ví dụ điện thoại
mất kết nối). Khi đã sẵn sàng, điện thoại hiện một câu cho biết đang chờ ai.

Khi chưa có bạn vào, phòng online có link **Chưa thấy bạn? Đánh với máy trong lúc chờ**.
Nếu bạn vào giữa trận, trận không bị ngắt: máy tính hiện thông báo và nút "Dừng để đấu
với …". Hết trận thì phòng chuyển sang đấu với bạn.

Phòng không hiện trong danh sách công khai. Chủ phòng online phải tự bật **Cho người lạ vào**
thì phòng mới hiện. Phòng một màn hình không bao giờ hiện. Trên điện thoại, trang chính chỉ
có ô nhập mã.

Trên điện thoại: quét QR là vào luôn, không phải gõ tên. Người không gõ tên được gọi
bằng tên nhân vật (ví dụ "Chờ Ren sẵn sàng"). Tên đổi được trong ⚙. Ở chế độ online, ô của
chính mình ghi "Bạn", ô bên kia ghi "Đối thủ". Nhân vật được giao sẵn (ưu tiên nhân vật đã nhớ nếu còn trống) và có nút
"Đổi". Bấm **Bắt đầu** để bật cảm biến. Nếu không bật được thì tự chuyển sang nút bấm và
nói lý do. Cú vung thử đầu tiên vừa căn chỉnh (theo hướng cầm ngay trước khi vung) vừa làm
điện thoại sẵn sàng. Nếu mất sẵn sàng vì đổi kiểu chơi hoặc vì hết trận, chỉ cần vung (hoặc
bấm một nút đánh) là sẵn sàng lại, trừ khi người chơi vừa tự bấm huỷ. Căn chỉnh lại trong ⚙.

Mã của phòng đã đóng (cả mã ghép 8 ký tự) được nhớ 6 giờ. Trong thời gian đó, ai dùng mã
sẽ được báo "Phòng đã đóng", không gộp chung với "Không tìm thấy phòng".

Tên và tùy chỉnh tay cầm được nhớ trong trình duyệt. Tắt lưu trữ vẫn chơi được, nhưng
không đảm bảo giữ phiên khi tải lại.

Hướng dẫn trên trang chính vẫn giữ nguyên: đoạn hoạt hình đổi kịch bản theo thẻ đang trỏ
hoặc đang chọn, và có hộp **Cách chơi**. Kịch bản hiện đầy đủ thành danh sách bên phải
hình. Dòng đang chiếu được làm nổi bật, bấm vào dòng nào thì hình nhảy tới cảnh đó.

Trong phòng chờ, hướng dẫn của đúng chế độ đó (bỏ bước chọn thẻ) nằm ở cột trái, dưới QR,
từ lúc vào phòng cho tới khi trận bắt đầu. Hết trận về phòng chờ thì hướng dẫn hiện lại.
Khi điện thoại đầu tiên đã vào thì QR thu nhỏ lại. Với "Chơi với bạn ở xa", cảnh có hai góc riêng (mỗi
góc một thảm, một bàn, một màn hình, một người), nối với nhau bằng chuỗi chấm chạy qua lại. Với "Ngồi cạnh nhau", hai người đứng cạnh nhau
trước cùng một màn hình.

## Vòng đời

Rời phòng bằng nút **Rời phòng**. Trong trận, mở menu tạm dừng trên điện thoại để rời. Chủ rời thì đóng phòng. Mất kết nối
của chủ được giữ 60 giây và phòng tạm ẩn khỏi sảnh khi server phát hiện mất kết nối. Heartbeat có thể
mất thêm 15–30 giây để phát hiện mất mạng im lặng. Không gia hạn vô hạn thời gian
vắng chủ khi người chơi còn lại bấm chờ thêm. Người còn lại nhận lý do đóng phòng.

Hết trận về phòng chờ, giữ ghép điện thoại; cả hai xác nhận lại để chơi tiếp.

## Hướng dẫn và ủng hộ

Mở hướng dẫn bằng **Cách chơi** trên trang chính. Cảm biến cần HTTPS; quyền phải được cấp từ thao tác
người dùng. Thử thiết bị thật Android Chrome và iPhone Safari vẫn theo dõi ở #9.

Modal ủng hộ là tùy chọn. Ảnh gốc được phục vụ từ
`src/client/public/support/developer-qr.jpg`; không sinh lại hoặc chỉnh sửa mã ngân hàng.
Nếu chưa có ảnh, modal báo rõ và chỉ cung cấp thông tin tài khoản để sao chép.

Ảnh chụp phòng chờ trên Chromium với ANGLE D3D12 và NVIDIA GeForce RTX 5060 Laptop GPU. [1280×720](waiting-room-1280.png) · [1920×1080](waiting-room-1920.png)

Ảnh chụp kiểm thử đếm ngược. [Máy tính](host-countdown.png) · [Điện thoại](phone-countdown.png)

Kiểm thử và review: [LOBBY-REVIEW.md](LOBBY-REVIEW.md).
