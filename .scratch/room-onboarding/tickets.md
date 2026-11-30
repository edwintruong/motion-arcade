# Tạo phòng và vào phòng dễ hơn cho người mới

Ngày: 2026-11-30. Bản gốc: `main` 4a489ac.
Nguồn: buổi review lại hành trình tạo và vào phòng. Đã chạy lại kịch bản thử 35 màn (`.scratch/ux-review/walk.ts`).

**Trạng thái:** đã làm xong, trừ phần hình của 2 cảnh ở phần 8 và bước nghiệm thu với người thật

## Bối cảnh

Người mới chủ yếu gặp hai tình huống:

1. **Chơi với bạn ở xa:** hai nơi khác nhau, mỗi người có 1 máy tính và 1 điện thoại.
2. **Không có ai chơi cùng:** đấu với máy.

Hai điện thoại chung một màn hình ("Ngồi cạnh nhau") vẫn giữ, nhưng chỉ là chế độ phụ.

Những chỗ người mới đang bị vấp:

- Muốn chơi online phải mở "Tùy chọn → Màn hình → Hai màn hình". Nút lớn "Chơi trên màn hình này" lại tạo phòng một màn hình.
- Không có link mời. Mã cần gửi cho bạn chỉ là một dòng chữ nhỏ. Trên màn hình, mã to nhất lại là mã ghép 8 ký tự dành cho điện thoại của chính mình.
- Phòng online không đánh được với máy trong lúc chờ. Bạn không tới thì phải tạo phòng mới.
- Quét QR lần đầu bắt gõ tên. Điện thoại phải qua 4 bước rồi mới chọn kiểu chơi.
- Màn lỗi tự mâu thuẫn: tiêu đề "Phòng đã đóng hoặc mã không đúng", nội dung lại khẳng định "Phòng đã đóng."

## Quyết định đã chốt

- Chế độ chơi được chọn **lúc tạo phòng**, qua 3 thẻ. Thẻ nào cũng ghi rõ "Cần gì".
- Hướng dẫn chính là một **danh sách bước tự đánh dấu trong phòng chờ**, riêng cho từng chế độ.
- **Phải giữ hướng dẫn sử dụng hiện có:** đoạn hoạt hình ở trang chính và hộp "Cách chơi". Được sửa nội dung cho khớp luồng mới, không được bỏ.
- Link mời là cách chính. Mã 4 ký tự là cách dự phòng.
- Phòng mặc định là riêng tư.

## Thứ tự làm

Phần 1, 2, 3, 4 và 6 không phụ thuộc nhau, làm được ngay. Phần 5 và 8 cần làm xong phần 1. Phần 7 làm cuối cùng.

Mỗi phần chỉ coi là xong khi typecheck, unit test và e2e đều qua.

---

## 1. Trang chính có ba thẻ chế độ

Bị chặn bởi: không.

```
┌───────────────────┐ ┌───────────────────┐ ┌───────────────────┐
│ Chơi với bạn ở xa │ │ Chơi với máy      │ │ Ngồi cạnh nhau    │
│ Cần: mỗi người    │ │ Cần: 1 máy tính   │ │ Cần: 1 máy tính   │
│ 1 máy tính +      │ │ + 1 điện thoại    │ │ + 2 điện thoại    │
│ 1 điện thoại      │ │                   │ │                   │
└───────────────────┘ └───────────────────┘ └───────────────────┘
Có link hoặc mã từ bạn? [ ô nhập ] [Vào]
```

- [x] Trang chính trên máy tính có 3 thẻ như trên, thay cho nút "Chơi trên màn hình này" và phần "Tùy chọn".
- [x] "Chơi với bạn ở xa" tạo phòng hai màn hình.
- [x] "Chơi với máy" tạo phòng một màn hình, kiểu chơi chọn sẵn là Đấu với máy, mức Vừa. Trong phòng chờ vẫn đổi được sang Dễ, Khó hoặc Tự tập.
- [x] "Ngồi cạnh nhau" tạo phòng một màn hình, kiểu chơi Hai người.
- [x] Bỏ ô Tên phòng (tên luôn tự động), ô Màn hình và ô Ai thấy phòng ở bước tạo phòng.
- [x] Ô "Có link hoặc mã?" nhận được cả mã 4 ký tự lẫn cả link dán vào.
- [x] Đoạn hoạt hình hướng dẫn và nút "Cách chơi" vẫn còn ở trang chính.
- [x] Nội dung "Cách chơi" giải thích 3 chế độ theo đúng chữ trên thẻ.
- [x] Ở 1280×720 và 1024×600: thấy đủ 3 thẻ mà không cần cuộn.
- [x] Viết lại các e2e đang dùng "Chơi trên màn hình này" hoặc "Tùy chọn" theo luồng mới.

## 2. Quét QR là vào phòng luôn

Bị chặn bởi: không.

- [x] Người dùng lần đầu quét QR là vào thẳng phòng chờ, không phải gõ tên.
- [x] Tên được gợi ý sẵn, không trùng với người kia trong phòng. Sửa được trong ⚙.
- [x] Người dùng quay lại vẫn dùng tên đã nhớ.
- [x] Nhập mã thủ công trên điện thoại cũng không bắt buộc gõ tên.
- [x] Mạng chậm vẫn vào được và không hiện màn trống. Giữ hành vi đang có của e2e "first-time QR joining on slow connections".

## 3. Chuẩn bị trên điện thoại chỉ còn 1–2 màn

Bị chặn bởi: không.

- [x] Nhân vật được giao sẵn: ưu tiên nhân vật đã nhớ nếu còn trống, nếu không thì một nhân vật chưa ai dùng. Màn hiện "Bạn là Aiko" và nút "Đổi". Không đổi thì coi như đã chọn.
- [x] Mặc định dùng cảm biến nếu máy hỗ trợ.
- [x] Bật cảm biến thất bại thì tự chuyển sang nút bấm và nói lý do bằng một câu dễ hiểu. Dòng kỹ thuật (HTTPS/Safari/Chrome) chỉ hiện khi có lỗi.
- [x] Gộp Căn chỉnh, Vung thử và Sẵn sàng thành một bước: "Chĩa điện thoại vào màn hình, vung một cái để sẵn sàng." Vung thử đạt là sẵn sàng.
- [x] Người dùng nút bấm: bấm một nút đánh thử là sẵn sàng.
- [x] Vẫn huỷ được sẵn sàng. Vẫn căn chỉnh lại được trong ⚙.
- [x] Bỏ dãy nút chọn kiểu chơi trên điện thoại trong phòng chờ. Bỏ luôn nút "Chơi với máy" đang trùng việc.
- [x] Ô người chơi trên máy tính vẫn cập nhật đúng theo các bước mới.
- [x] Ở 390×780, mỗi màn vừa một màn hình.

## 4. Mời bạn bằng link, mỗi máy chỉ hiện to một QR

Bị chặn bởi: không.

- [x] Phòng chờ online của chủ phòng có khối "Mời bạn" gồm nút "Sao chép link mời", nút "Chia sẻ" (khi máy hỗ trợ) và mã phòng 4 ký tự cỡ vừa.
- [x] Bạn mở link mời trên máy tính là vào thẳng phòng với vai máy khách, không phải nhập gì.
- [x] Mở link mời trên điện thoại thì báo: "Mở link này trên máy tính. Điện thoại dùng để quét QR trên máy tính đó."
- [x] Trên mỗi máy tính, thứ hiện to nhất là QR để điện thoại của chính máy đó kết nối.
- [x] Mã ghép 8 ký tự chỉ hiện khi bấm "Không quét được? Nhập mã".
- [x] Máy khách không thấy khối "Mời bạn".
- [x] Mở link tới phòng đã đóng thì báo đúng một lý do, không gộp "đã đóng" với "sai mã". Nút chính là "Về trang chính". *(Trên máy tính: tự chuyển về trang chính và hiện thông báo nổi bật, không có nút riêng. Trên điện thoại: thẻ lỗi có link "Về trang chính".)*
- [x] Mã sai hoặc phòng đầy: tiêu đề và nội dung lỗi phải nói cùng một điều.
- [x] e2e: chủ phòng sao chép link, máy thứ hai mở link, hai điện thoại ghép đúng máy, rồi vào trận.

## 5. Phòng riêng tư theo mặc định

Bị chặn bởi: 1.

- [x] Phòng mới tạo không hiện trong danh sách "Phòng đang mở".
- [x] Phòng chờ online có công tắc "Cho người lạ vào". Bật lên thì phòng hiện trong danh sách, tắt đi thì phòng biến khỏi danh sách.
- [x] Phòng một màn hình không bao giờ hiện trong danh sách.
- [x] Trang chính trên điện thoại chỉ còn ô nhập mã và câu "Quét QR trên màn hình máy tính". Không liệt kê phòng.
- [x] Không có phòng công khai nào thì ẩn hẳn mục "Phòng đang mở" trên máy tính.
- [x] Cập nhật các e2e của danh sách phòng.

## 6. Đánh với máy trong lúc chờ bạn

Bị chặn bởi: không.

- [x] Khi chưa có đối thủ, phòng chờ online có link "Chưa thấy bạn? Đánh với máy trong lúc chờ".
- [x] Bấm link thì bắt đầu trận đấu với máy, mức Vừa, chỉ cần điện thoại của mình sẵn sàng.
- [x] Bạn vào trong lúc đang đánh: trận không bị ngắt. Máy tính hiện "Bình đã vào · đấu với Bình sau trận này" và có nút "Dừng để đấu với Bình".
- [x] Hết trận với máy thì về phòng chờ online, ô đối thủ hiện đúng trạng thái của bạn.
- [x] Máy khách vào phòng trong lúc chủ phòng đánh với máy sẽ thấy "Chủ phòng đang đánh với máy · chờ chút". Không bị báo lỗi.
- [x] Có unit hoặc server test cho việc đổi giữa trận với máy và trận online trong cùng một phòng, và có e2e cho luồng bạn vào giữa trận.

## 7. Danh sách bước tự đánh dấu trong phòng chờ

Bị chặn bởi: 1, 3, 4, 6.

Ví dụ với chế độ "Chơi với bạn ở xa" (chủ phòng):

```
✓ 1. Quét QR bằng điện thoại của bạn
● 2. Gửi link cho bạn   [Sao chép link]   ← đang ở đây
○ 3. Bạn mở link trên máy tính, rồi quét QR của họ
○ 4. Cả hai vung thử → bắt đầu
```

- [x] Phòng chờ trên máy tính hiện danh sách bước riêng cho từng chế độ: bạn ở xa (chủ phòng), bạn ở xa (máy khách), với máy, ngồi cạnh nhau.
- [x] Bước đang làm được làm nổi bật, bước xong tự đánh dấu ✓ theo trạng thái thật, không cần bấm. Bước lùi lại thì bỏ dấu ✓ (ví dụ điện thoại mất kết nối).
- [x] Mỗi bước có nút hành động ngay trên dòng nếu có (Sao chép link, Đánh với máy trong lúc chờ).
- [x] Điện thoại hiện một câu ứng với bước hiện tại, ví dụ "Chờ Bình mở link trên máy tính".
- [x] Dòng trạng thái cuối màn hình máy tính không lặp lại nội dung của danh sách bước.
- [x] Đọc được từ xa: ở 1920×1080 cỡ chữ không nhỏ hơn ô người chơi.
- [x] e2e kiểm tra dấu ✓ đổi đúng qua từng bước của cả 4 trường hợp.

## 8. Hoạt hình trang chính đổi theo thẻ chế độ

Bị chặn bởi: 1.

- [x] Trỏ chuột, chạm hoặc focus bàn phím vào một thẻ thì hoạt hình chuyển sang kịch bản của chế độ đó.
- [ ] Bạn ở xa: hai máy tính ở hai nơi, mỗi bên một điện thoại. *(Mới đổi lời thoại; Bạn ở xa có thêm màn "Mời bạn". Cảnh 3D vẫn chỉ có 1 người, 1 máy tính.)*
- [x] Với máy: một người, một máy.
- [ ] Ngồi cạnh nhau: hai người, chung một màn hình. *(Mới đổi lời thoại; Bạn ở xa có thêm màn "Mời bạn". Cảnh 3D vẫn chỉ có 1 người, 1 máy tính.)*
- [x] Kịch bản hiện tại giữ làm mặc định khi chưa chọn thẻ.
- [x] Nút Tạm dừng và các chấm chuyển cảnh vẫn hoạt động. Vẫn tôn trọng `prefers-reduced-motion`.
- [x] Lỗi tải hoạt hình thì ẩn khung như hiện nay, 3 thẻ vẫn dùng được.
- [x] Cập nhật e2e landing-coach.

---

## Nghiệm thu chung

- [x] Chạy lại kịch bản thử theo luồng mới (`.scratch/room-onboarding/walk.ts`), ảnh lưu ở `.scratch/room-onboarding/after/`.
- [ ] Một người chưa từng chơi tạo phòng online, mời bạn và vào trận mà không cần ai giải thích. Ghi lại chỗ họ bị khựng.
- [x] Cập nhật `docs/LOBBY.md` theo luồng mới.
