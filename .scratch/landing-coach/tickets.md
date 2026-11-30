# Cảnh hướng dẫn 3D trên trang đầu

Ngày: 2026-11-30. Chốt qua buổi grilling Q1–Q15. Đây là bước đầu của ticket 07 ("huấn luyện viên 3D") trong [../ux-review/tickets-solo-guide.md](../ux-review/tickets-solo-guide.md).

> **QUY TẮC BẮT BUỘC: làm xong mục nào thì tick `[x]` mục đó ngay trong file này**, trước khi chuyển sang mục tiếp theo. Không để dồn tới cuối mới tick. Một ticket chỉ được đánh dấu xong khi mọi mục con của nó đã tick và `npm run typecheck`, `npm test`, `npm run e2e` đều qua.

## Mục tiêu

Người vào trang đầu trên máy tính hiểu ngay cách chơi mà không phải đọc: một nhân vật 3D làm mẫu, gồm máy tính hiện QR → điện thoại quét để vào phòng → cầm điện thoại như cầm vợt → vung tay đánh, bóng trên màn hình máy tính bay theo.

## Quyết định đã chốt

| # | Quyết định |
|---|---|
| Q1 | Cảnh nằm cạnh form "Chơi trên màn hình này", tự chạy lặp lại, **không chặn** thao tác. Hộp "Cách chơi" vẫn giữ bản chữ. |
| Q2 | 4 cảnh trong khoảng 12–15 giây, mỗi cảnh một câu (xem bảng kịch bản bên dưới). |
| Q3 | Dùng lại nhân vật có sẵn, chọn ngẫu nhiên mỗi lần tải trang. Ở cảnh 3, quanh điện thoại hiện dần một cái vợt mờ. |
| Q4 | Màn hình máy tính và màn hình điện thoại trong cảnh vẽ đơn giản bằng `CanvasTexture`, không dùng ảnh chụp giao diện. |
| Q5 | Chuyển động viết bằng code theo khung hình chính. Không dùng khung xương, không dùng GLTF. |
| Q6 | Chỉ làm cho máy tính. Trên điện thoại (pointer coarse) không hiện cảnh. Sau này sẽ dùng video quay từ chính cảnh này. |
| Q7 | Bộ dựng cảnh và dòng thời gian nằm ở **tầng dùng chung**, mỗi game chỉ khai báo kịch bản của mình. Cầu lông, bóng bàn và nhảy dây sẽ dùng lại. |
| Q8 | Tải riêng phần three.js sau khi trang hiện xong. Dừng vẽ khi tab bị ẩn hoặc cảnh trôi khỏi màn hình. `prefers-reduced-motion` thì hiện 4 khung tĩnh. |
| Q9 | Camera chéo 3/4 từ sau lưng người chơi. Người đứng bên trái, màn hình máy tính bên phải phía trước. Camera đứng yên, chỉ trôi rất nhẹ. |
| Q10 | Chữ chú thích là HTML (`aria-live`). Có 4 chấm bấm để nhảy cảnh và nút tạm dừng. |
| Q11 | Màn hình điện thoại đổi lần lượt: khung quét → ✓ Đã vào phòng → Sẵn sàng → tối đi ở cảnh 4. |
| Q12 | Cảnh 4 có 2 cú: thuận tay và hất lên. Bóng phản hồi đúng lúc tay chạm bóng. |
| Q13 | Unit test cho dòng thời gian, e2e cho máy tính, điện thoại và giảm chuyển động. Không làm snapshot pixel. |
| Q14 | Cửa sổ dưới khoảng 900px thì cảnh chuyển xuống dưới form. Nút tạo phòng luôn ở vị trí đầu tiên. |
| Q15 | Ở cảnh 4, màn hình máy tính trong cảnh phải hiện **rõ** trận đấu: sân, lưới, bóng, đối thủ, đánh qua lại. Mắt người xem đặt vào đó. |

## Kịch bản (pickleball)

| Cảnh | Thời lượng gợi ý | Màn hình máy tính | Màn hình điện thoại | Nhân vật | Chú thích |
|---|---|---|---|---|---|
| 1 | ~3 giây | QR + mã phòng | tắt | đứng nhìn màn hình, điện thoại cầm thấp | "Mở trang trên máy tính." |
| 2 | ~3 giây | QR, nhấp nháy nhẹ khi quét trúng | khung quét → ✓ Đã vào phòng | giơ điện thoại hướng về QR rồi hạ xuống | "Quét QR bằng điện thoại." |
| 3 | ~3 giây | phòng chờ: nhân vật đã vào | Sẵn sàng | đổi sang tư thế cầm vợt, vợt mờ hiện dần | "Cầm điện thoại như cầm vợt." |
| 4 | ~5 giây | sân thu nhỏ, bóng đi qua lại | tối | thuận tay → hất lên, chân bước theo | "Vung tay để đánh." |

## Sơ đồ phụ thuộc

```
01 ──> 02 ──┬──> 03
            ├──> 04
            ├──> 05
            └──> 06
```

Ticket 03, 04, 05 và 06 làm song song được sau khi 02 xong.

---

## [x] 01 · Nhân vật cầm được đồ vật khác ngoài vợt

**Phải chờ:** không, làm được ngay.

**Kết quả:** Hàm dựng nhân vật cho chọn thứ cầm trên tay (vợt, điện thoại hoặc để trống) và cho code bên ngoài truy cập các khớp cần cho động tác. Trong game không có gì thay đổi.

- [x] Hàm dựng nhân vật nhận tùy chọn đồ cầm tay: `paddle` (mặc định, giữ nguyên hành vi cũ), `phone` hoặc `none`.
- [x] Có mô hình điện thoại đơn giản: thân máy, viền, và mặt màn hình là một mesh riêng để gắn `CanvasTexture`.
- [x] Trả ra thêm các điểm cần cho động tác: bàn tay cầm đồ, đầu hoặc mặt (để quay nhìn), và khớp mà các bên ngoài đang dùng. Không đổi tên các trường cũ.
- [x] Đổi đồ cầm tay khi nhân vật đang hiển thị được (cần cho cảnh 3: điện thoại vẫn ở tay, thêm vợt mờ).
- [x] Hàm dọn nhân vật giải phóng luôn geometry và material của đồ cầm tay mới.
- [x] Unit test: mặc định vẫn cầm vợt; tùy chọn `phone` có mesh màn hình; `none` không gắn gì vào tay.
- [x] Test cũ và e2e nhân vật vẫn qua, trong game nhìn không khác.

## [x] 02 · Bản chạy xuyên suốt đầu tiên: cảnh hướng dẫn trên trang đầu

**Phải chờ:** 01

**Kết quả:** Mở trang đầu trên máy tính thì thấy cảnh 3D chạy lặp 4 cảnh kèm chú thích, có chấm và nút tạm dừng. Mỗi cảnh mới chỉ có tư thế tạm (chưa có chuyển động đẹp), nhưng toàn bộ đường đi từ kịch bản → dòng thời gian → cảnh 3D → HTML đã chạy.

**Tầng dùng chung (không biết gì về pickleball):**
- [x] Kiểu dữ liệu **kịch bản hướng dẫn**: danh sách cảnh. Mỗi cảnh gồm id, lời chú thích, thời lượng, các khung hình chính cho khớp nhân vật, trạng thái màn hình điện thoại, trạng thái màn hình máy tính, và các sự kiện theo thời điểm (ví dụ "chạm bóng").
- [x] **Dòng thời gian** là hàm thuần, không phụ thuộc three.js: từ thời điểm `t` tính ra cảnh hiện tại, tiến độ trong cảnh, tư thế đã nội suy, và các sự kiện vừa đi qua. Hỗ trợ lặp, nhảy cảnh, tạm dừng và chạy tiếp.
- [x] **Bộ dựng cảnh**: sân khấu đơn giản (sàn, ánh sáng), bàn kèm màn hình máy tính có mặt hiển thị `CanvasTexture`, nhân vật cầm điện thoại. Camera chéo 3/4 từ sau lưng, trôi rất nhẹ.
- [x] Bộ vẽ màn hình nhận "trạng thái màn hình" từ dòng thời gian rồi vẽ lại `CanvasTexture`, chỉ vẽ khi trạng thái đổi.
- [x] Khi tạo cảnh, nhân vật được chọn ngẫu nhiên trong danh sách nhân vật có sẵn.
- [x] Hàm `mount` trả về hàm `dispose`, dọn renderer, geometry, texture và các listener.

**Pickleball:**
- [x] Pickleball khai báo kịch bản 4 cảnh theo bảng ở trên. Tư thế lúc này chỉ cần đúng ý từng cảnh, chưa cần chuyển động mượt.

**Trang đầu:**
- [x] Chỉ khi pointer không phải coarse mới hiện khung cảnh cạnh form tạo phòng. Trên điện thoại không render gì và không tải three.js.
- [x] three.js và code cảnh được tải bằng `import()` sau khi trang đầu đã hiện xong. Trong lúc chờ, khung giữ đúng kích thước để trang không bị nhảy bố cục.
- [x] Chú thích là HTML có `aria-live="polite"` và đổi theo từng cảnh.
- [x] Có 4 chấm (nút, có `aria-label` "Bước 1…4", chấm hiện tại có `aria-current`), bấm vào thì nhảy tới đầu cảnh đó.
- [x] Nút tạm dừng / chạy tiếp, có nhãn đổi theo trạng thái.
- [x] Dừng vòng vẽ khi `document.hidden` hoặc khi khung trôi khỏi màn hình (IntersectionObserver), hiện lại thì chạy tiếp.
- [x] Cửa sổ rộng ≥ 900px thì cảnh nằm cạnh form. Dưới 900px thì cảnh nằm dưới form, nút "Chơi trên màn hình này" vẫn đứng đầu.
- [x] Rời trang đầu (vào phòng) thì gọi `dispose`.
- [x] Nếu WebGL lỗi hoặc tải module thất bại thì ẩn khung cảnh, trang đầu vẫn dùng được bình thường.

**Test:**
- [x] Unit test dòng thời gian: `t` → đúng cảnh và chú thích; lặp lại khi vượt tổng thời lượng; nhảy cảnh; tạm dừng thì `t` không chạy; nội suy khung hình chính đúng ở đầu, giữa và cuối.
- [x] Unit test kịch bản pickleball: đủ 4 cảnh, tổng thời lượng nằm trong 12–15 giây, chú thích đúng nội dung đã chốt.
- [x] E2E máy tính: trang đầu có canvas, 4 chấm và chú thích. Bấm chấm 3 thì chú thích đổi thành "Cầm điện thoại như cầm vợt.". Bấm tạm dừng thì chú thích không đổi nữa.
- [x] E2E điện thoại (pointer coarse): không có canvas, không có chấm.
- [x] E2E cửa sổ hẹp: cảnh nằm dưới form tạo phòng.

## [x] 03 · Cảnh 1–2: máy tính hiện QR, điện thoại quét và vào phòng

**Phải chờ:** 02

**Kết quả:** Hai cảnh đầu có chuyển động thật. Người xem hiểu được rằng mở trang trên máy tính, rồi dùng điện thoại quét QR là vào phòng.

- [x] Màn hình máy tính vẽ QR (giả, không quét được cũng được) kèm mã phòng chữ to, cùng phong cách với phòng chờ thật.
- [x] Cảnh 1: nhân vật đứng quay về phía màn hình, đầu hơi nhìn lên màn hình, tay cầm điện thoại thấp. Có thở nhẹ (thân nhấp nhô) cho khỏi đứng hình.
- [x] Cảnh 2: tay giơ điện thoại lên, mặt điện thoại hướng về QR, giữ khoảng 1 giây rồi hạ xuống.
- [x] Màn hình điện thoại: khung quét có góc vuông và vạch quét chạy, đúng lúc quét trúng thì đổi sang ✓ "Đã vào phòng".
- [x] Đúng lúc quét trúng, QR trên máy tính nhấp nháy hoặc viền sáng lên một nhịp (sự kiện khai báo trong kịch bản).
- [x] Chuyển động có easing, không giật ở chỗ nối giữa cảnh 1 và 2, và khi vòng lặp quay lại cảnh 1.
- [x] Unit test: sự kiện "quét trúng" nằm trong cảnh 2, và màn hình điện thoại ở trạng thái ✓ sau sự kiện đó.

## [x] 04 · Cảnh 3: cầm điện thoại như cầm vợt

**Phải chờ:** 02

**Kết quả:** Người xem thấy điện thoại chính là cán vợt.

- [x] Tay chuyển từ tư thế "cầm điện thoại để nhìn" sang "cầm như cán vợt": điện thoại dựng dọc, màn hình hướng ngang, cổ tay thẳng.
- [x] Vợt mờ (trong suốt, có viền sáng) hiện dần quanh điện thoại, nối dài từ điện thoại ra thành mặt vợt.
- [x] Màn hình điện thoại hiện biểu tượng vợt kèm chữ "Sẵn sàng".
- [x] Màn hình máy tính chuyển sang phòng chờ, thấy nhân vật của mình đã vào.
- [x] Nhân vật vào thế chờ: gối hơi chùng, nhún nhẹ.
- [x] Vợt mờ vẫn ở trong tay sang cảnh 4, và biến mất khi vòng lặp quay lại cảnh 1.

## [x] 05 · Cảnh 4: vung tay, màn hình máy tính hiện bóng

**Phải chờ:** 02

**Kết quả:** Người xem thấy vung tay ngoài đời thì bóng trên màn hình bay đi, và hai kiểu vung cho ra hai cú khác nhau.

- [x] Màn hình máy tính hiện **rõ** sân thu nhỏ: sân, lưới, bóng, đối thủ ở bên kia lưới (Q15).
- [x] Cú 1, thuận tay: lấy đà ra sau, vung ngang ra trước, thân xoay theo, chân bước nhẹ.
- [x] Cú 2, hất lên: hạ vợt thấp rồi kéo lên.
- [x] Đúng lúc tay chạm bóng (sự kiện `hit` trong kịch bản), bóng trên màn hình máy tính đổi hướng. Cú thuận tay cho đường bóng thấp và thẳng, cú hất lên cho đường bóng vồng cao.
- [x] Giữa hai cú, đối thủ trên màn hình đánh bóng trả lại, để người xem thấy hai bên đánh qua lại.
- [x] Màn hình điện thoại tối đi trong suốt cảnh 4.
- [x] Đầu nhân vật nhìn về màn hình máy tính, không nhìn xuống điện thoại.
- [x] Unit test: có đúng 2 sự kiện `hit` trong cảnh 4, mỗi sự kiện trùng với khung hình chính lúc tay vươn xa nhất. Quỹ đạo bóng trên màn hình đổi hướng ngay tại thời điểm đó.

## [x] 06 · Chế độ giảm chuyển động: 4 khung tĩnh

**Phải chờ:** 02

**Kết quả:** Người bật `prefers-reduced-motion` vẫn xem được 4 bước, nhưng không có gì tự chuyển động.

- [x] Khi `prefers-reduced-motion: reduce` thì không chạy vòng vẽ liên tục.
- [x] Mỗi cảnh khai báo một "thời điểm tiêu biểu" trong kịch bản. Hiển thị khung tĩnh bằng cách nhảy tới thời điểm đó rồi vẽ một lần.
- [x] 4 chấm dùng để chuyển khung. Chú thích đổi theo. Ẩn nút tạm dừng.
- [x] Đổi cài đặt giảm chuyển động lúc đang mở trang thì chuyển chế độ ngay, không cần tải lại.
- [x] E2E (giả lập reduced motion): có canvas và chấm, không có nút tạm dừng. Chú thích đứng yên sau vài giây, bấm chấm 4 thì chú thích đổi thành "Vung tay để đánh.".
- [x] Ghi chú: khi 03, 04 và 05 xong, khung tĩnh tự đẹp lên mà không phải sửa ticket này.

---

## Ngoài phạm vi (để sau)

- Cảnh hướng dẫn trên điện thoại. Sẽ dùng video quay tự động từ chính cảnh này (ticket 12–13 trong `tickets-solo-guide.md`).
- Cảnh chạy theo trạng thái thật (ví dụ điện thoại thật vừa vào phòng thì cảnh nhảy bước). Thuộc phần còn lại của ticket 07 cũ.
- Kịch bản cho cầu lông, bóng bàn và nhảy dây. Tầng dùng chung đã sẵn, mỗi game chỉ cần thêm kịch bản.
