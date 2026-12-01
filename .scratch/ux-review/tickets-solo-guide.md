# Chơi một mình với máy · Hướng dẫn bằng nhân vật 3D · Video giới thiệu

Ngày: 2026-11-30. Viết sau [review-2.md](review-2.md).

## Mục tiêu

1. **Một điện thoại + một máy tính là chơi được ngay.** Chơi với máy là đường chính, không phải lựa chọn phụ. Người thứ hai vào lúc nào cũng được.
2. **Hướng dẫn bằng hình, không bằng chữ.** Mỗi màn chỉ có 1–2 câu ngắn, kèm một nhân vật 3D cầm điện thoại làm mẫu đúng động tác cần làm.
3. **Màn hình không còn trống.** Trang đầu và phòng chờ luôn có thứ đang chuyển động: sân có máy đang đấu với máy, nhân vật làm mẫu, video 20 giây.

## Ý tưởng chính

**Chơi với máy**
- Đối thủ máy là **nhân vật có tên và tính cách**, không phải "Dễ / Vừa / Khó". Ví dụ: Kuma (hiền, đánh chậm), Mimi (lốp nhiều), Yuki (đập mạnh).
- **Đường lên sân lớn**: thắng lần lượt 3–4 đối thủ, điện thoại tự nhớ đã thắng ai. Người chơi một mình có lý do để quay lại.
- **Máy tự nương tay** cho người mới: thua liền nhiều điểm thì máy đánh chậm lại, để trận nào cũng có những pha bóng qua lại.
- **Người thứ hai vào giữa chừng**: đang chơi với máy mà có người quét QR thì không bị chặn, hết ván sẽ được hỏi "Bình muốn vào. Chơi hai người?".

**Hướng dẫn bằng nhân vật 3D**
- Một **"huấn luyện viên"**: dùng lại một trong 6 nhân vật, cầm điện thoại như cán vợt. Nhân vật có sẵn các động tác: quét QR, chĩa điện thoại vào màn hình, vung ngang, hất lên, chém xuống, giơ ngón cái.
- Máy tính phát động tác **đúng với bước người chơi đang làm**. Điện thoại phát cùng động tác đó bằng clip ngắn quay sẵn, vì three.js chạy trên điện thoại sẽ nặng.
- Lời đi kèm chỉ một câu, ví dụ "Cầm điện thoại như cầm vợt." hay "Vung ngang để đánh."

**Video và sân sống động**
- **Trang đầu**: phía sau là sân 3D có hai máy đang đấu với nhau (chế độ chờ, giống máy arcade). Bên cạnh có ô "Xem cách chơi · 20 giây".
- **Video 20 giây** ghép ba khung: người (nhân vật 3D) cầm điện thoại, màn hình điện thoại và màn hình máy tính. Quay tự động bằng script để video luôn khớp với bản mới nhất. Sau này có thể thay bằng video quay người thật.

## Cần bạn chốt

- **Tên và tính cách của đối thủ máy** (ticket 03). Đề xuất: Kuma (dễ), Mimi (vừa, hay lốp), Yuki (khó, hay đập), Ren (trùm cuối).
- **Video người thật** (ticket 13) là việc của bạn: cần quay người cầm điện thoại thật. Các ticket khác không phải chờ ticket này.

## Liên quan tới review-2.md

- Ticket 01 và 02 ở đây **thay** cho ticket 13 bên review-2. Ticket 14 bên đó gộp vào ticket 01 ở đây.
- Ticket R1 (chữ trắng trên nền kem) vẫn nên làm trước: chỉ sửa 1 dòng.
- Ghi chú multi-game: bộ dựng nhân vật làm mẫu (07) và chế độ chờ (11) đặt ở tầng dùng chung. Mỗi game chỉ khai báo động tác và lời của riêng nó, để cầu lông, bóng bàn và nhảy dây dùng lại được.

## Sơ đồ phụ thuộc

```
01 ──> 02 ──> 03 ──> 04
01 ──> 05
06               (không phụ thuộc)
07 ──> 08
07 ──> 09 ──> 10
07, 11 ──> 12
12 ──> 13
```

Thứ tự đề xuất: 06 và 07 làm song song với 01. Sau đó tới 08, 09, 02. Cuối cùng là 03, 11, 12.

---

### 01: Một điện thoại là vào trận với máy

**Cần làm:** Phòng một màn hình mặc định là **chơi với máy** khi chỉ có một điện thoại. Điện thoại đầu tiên bấm Sẵn sàng thì sau 3-2-1 vào trận với đối thủ máy (mặc định mức Vừa, hoặc đối thủ máy cuối cùng mà điện thoại đó chọn). Khi có điện thoại thứ hai vào phòng chờ thì kiểu chơi chuyển sang **Hai người**, và cả hai điện thoại đều thấy thay đổi này. Sau khi Sẵn sàng, điện thoại ghi rõ đang chờ gì: "Chờ Bình sẵn sàng" hoặc "Vào trận với Kuma".

**Bị chặn bởi:** Không (làm được ngay).

**Trạng thái:** ready-for-agent

- [ ] Một điện thoại: quét QR → 4 bước → Sẵn sàng → đếm ngược → trận với máy. Không cần chạm vào máy tính.
- [ ] Hai điện thoại: kiểu chơi tự thành Hai người. Không ai bị gạt ra vì người kia bấm Sẵn sàng trước (lỗi R2 trong review-2).
- [ ] Điện thoại thứ hai rời phòng chờ thì kiểu chơi trở lại chơi với máy.
- [ ] Màn sau Sẵn sàng của điện thoại và dòng trạng thái của máy tính nói đúng điều đang chờ.
- [ ] Có e2e cho cả 3 trường hợp trên.

---

### 02: Điện thoại chọn đối thủ, máy tính chỉ hiển thị

**Cần làm:** Thêm một bước "Đối thủ" trên điện thoại, chỉ hiện khi đang chơi với máy, ngay trước bước Sẵn sàng. Bước này là một lưới thẻ đối thủ (ảnh + tên + mức). Người chơi hai người không thấy bước này. Máy tính bỏ thanh "Kiểu chơi" ở dưới, thay bằng thẻ đối thủ to ở ô Người chơi 2, kèm dòng "chọn trên điện thoại". "Tự tập" thành một thẻ trong lưới đối thủ ("Tập với máy phát bóng").

**Bị chặn bởi:** 01

**Trạng thái:** ready-for-agent

- [ ] Ở 390×780, chọn đối thủ không cần cuộn.
- [ ] Thẻ đối thủ trên máy tính cập nhật ngay khi điện thoại đổi lựa chọn.
- [ ] Điện thoại nhớ đối thủ chọn lần trước và chọn sẵn ở lần sau.
- [ ] Trên màn hình máy tính không còn nút chọn kiểu chơi nào bị mờ mà không rõ lý do.

---

### 03: Đối thủ máy có tên, tính cách và lối đánh riêng

**Cần làm:** Mỗi đối thủ máy là một nhân vật có sẵn: tên, một câu giới thiệu, mức chơi và lối đánh (tỉ lệ lốp, đập, tốc độ chạy). Lối đánh được thêm vào `AI_LEVELS` như tham số mới, không viết thêm lớp AI. Đối thủ máy không được trùng nhân vật với người chơi. Trùng thì lấy nhân vật kế tiếp cùng mức.

**Bị chặn bởi:** 02

**Trạng thái:** ready-for-human (cần chốt danh sách đối thủ, xem "Cần bạn chốt"), sau đó ready-for-agent.

- [ ] Có 3–4 đối thủ, mỗi người có lối đánh khác nhau thấy được (test đơn vị đếm tỉ lệ lốp/đập trong 200 cú).
- [ ] Bảng điểm và màn kết quả dùng tên đối thủ, không ghi "Máy".
- [ ] Đối thủ máy không bao giờ trùng nhân vật với người chơi.

---

### 04: Đường lên sân lớn và máy nương tay

**Cần làm:** Thắng một đối thủ thì mở khoá đối thủ kế tiếp. Tiến độ lưu trên điện thoại (localStorage). Thẻ đối thủ chưa mở có khoá và ghi "Thắng Mimi để mở". Màn kết quả có nút chính "Đấu tiếp với Yuki" khi vừa thắng, hoặc "Đấu lại" khi thua. Thêm chế độ nương tay: người chơi thua liền 4 điểm thì máy giảm tốc độ và tăng tỉ lệ đánh hỏng một chút. Người chơi thắng một điểm thì trở lại bình thường. Chế độ này không áp dụng cho đối thủ trùm cuối.

**Bị chặn bởi:** 03

**Trạng thái:** ready-for-agent

- [ ] Thắng Kuma thì thấy Mimi được mở khoá, kể cả sau khi tải lại trang.
- [ ] Màn kết quả có đúng một nút chính, dẫn tới bước hợp lý tiếp theo.
- [ ] Test đơn vị: sau 4 điểm thua liền, tham số của máy giảm. Sau một điểm thắng, tham số trở lại.

---

### 05: Người thứ hai vào giữa trận với máy

**Cần làm:** Đang có trận với máy mà điện thoại khác quét QR thì vẫn vào được phòng chờ, làm 4 bước và bấm Sẵn sàng. Máy tính hiện thẻ nhỏ ở góc: "Bình đã sẵn sàng". Hết ván, cả hai điện thoại được hỏi "Chơi hai người?" với hai nút Có / Không. Bấm Có thì vào trận hai người sau 3-2-1. Bấm Không thì người chơi một mình tiếp tục với máy.

**Bị chặn bởi:** 01

**Trạng thái:** ready-for-agent

- [ ] Điện thoại thứ hai không thấy thông báo "Đang có lượt chơi một người. Chờ về phòng chờ" nữa, mà thấy "Bạn sẽ vào sau ván này".
- [ ] Trận đang chơi không bị dừng hay giật khi người thứ hai vào.
- [ ] Có e2e: trận với máy → người thứ hai sẵn sàng → hết ván → Có → trận hai người.

---

### 06: Viết lại lời trên mọi màn: tối đa 1–2 câu đời thường

**Cần làm:** Đi qua từng màn của hành trình (sảnh, quét QR, 4 bước, chờ, trận, tạm dừng, kết quả, lỗi) và viết lại lời. Mỗi màn tối đa 2 câu ngắn, không dùng từ kỹ thuật (HTTPS, cảm biến chuyển động, căn chỉnh). Những câu dài hiện nay, như lưu ý HTTPS/Safari, cách cầm máy hay "Nhân vật tự đón bóng", chỉ hiện khi có lỗi hoặc được thay bằng hình ở 08 và 09. Toàn bộ lời đặt trong một file (ví dụ `src/client/copy.ts`) để sửa một chỗ.

**Bị chặn bởi:** Không (làm được ngay).

**Trạng thái:** ready-for-agent

| Hiện tại | Đề xuất |
|---|---|
| Bật cảm biến chuyển động | Dùng điện thoại làm vợt |
| Chĩa điện thoại vào màn hình rồi bấm Căn chỉnh | Chĩa điện thoại vào màn hình, rồi bấm nút. |
| Chọn cách điều khiển và thử một cú đánh. | Vung thử một cái nào! |
| An giao bóng: vung để giao · Nhân vật tự đón bóng | An giao bóng: vung đi! |

- [ ] Không màn nào có quá 2 câu hướng dẫn cùng lúc (không tính lời báo lỗi).
- [ ] Không còn chữ "HTTPS", "cảm biến chuyển động", "mẫu/giây" ở đâu trong hành trình bình thường.
- [ ] Toàn bộ lời hiển thị nằm trong một file.

---

### 07: Nhân vật làm mẫu: cầm điện thoại và diễn động tác

**Cần làm:** Thêm vào tầng 3D dùng chung một "người làm mẫu". Đó là một nhân vật có sẵn ([characters.ts](../../src/client/host/characters.ts)), tay cầm một chiếc điện thoại dựng bằng three.js, đứng cạnh một màn hình máy tính thu nhỏ. Có sẵn các động tác lặp lại khoảng 2–3 giây: `scan-qr`, `hold` (cầm như vợt), `point-screen` (căn chỉnh), `swing-forehand`, `swing-backhand`, `lob`, `smash`, `thumbs-up`. Động tác viết bằng keyframe trong code, không cần file mô hình mới. Mỗi game khai báo danh sách động tác và lời của mình. Pickleball là game đầu tiên dùng.

**Bị chặn bởi:** Không (làm được ngay).

**Trạng thái:** ready-for-agent

- [ ] Có trang thử (ví dụ `?role=guide-preview`) phát lần lượt từng động tác để xem bằng mắt.
- [ ] Động tác vung trông giống cách vung mà bộ nhận cử chỉ chấp nhận (cùng hướng trục với `swing()` trong e2e helpers).
- [ ] Chạy ổn 60 fps trên máy tính cùng lúc với sân đấu, và có hàm hủy để giải phóng bộ nhớ.
- [ ] Mã của người làm mẫu không import gì từ `games/pickleball`.

---

### 08: Phòng chờ máy tính: người làm mẫu chỉ đúng bước tiếp theo

**Cần làm:** Khoảng trống của phòng chờ máy tính được thay bằng người làm mẫu cỡ lớn, kèm một câu bên dưới. Động tác đi theo người chơi chậm nhất: chưa ai vào thì `scan-qr` + "Quét mã bằng camera điện thoại.", đang căn chỉnh thì `point-screen`, đang vung thử thì `swing-forehand`, tất cả sẵn sàng thì `thumbs-up`. Khi có hai người ở hai bước khác nhau, mỗi ô người chơi có một biểu tượng động tác nhỏ.

**Bị chặn bởi:** 07

**Trạng thái:** ready-for-agent

- [ ] Ở 1280×720 và 1920×1080: người làm mẫu, QR và hai ô người chơi đều thấy được, không chồng lên nhau.
- [ ] Động tác đổi trong vòng 1 giây sau khi điện thoại chuyển bước.
- [ ] Phòng chờ không còn vùng trống lớn nào (so với ảnh `now/03-pc-waiting-empty.png`).

---

### 09: Clip làm mẫu trên điện thoại cho từng bước

**Cần làm:** Viết script (trong `scripts/`) dùng Playwright để quay từng động tác của 07 thành clip lặp ngắn (webm hoặc webp động, dưới 300 KB mỗi clip, nền trong hoặc cùng màu nền app). Clip được đưa vào `public/guide/`. Mỗi bước trên điện thoại có clip tương ứng ở phía trên và tối đa 1 câu bên dưới. Bỏ khối "Cách cầm và căn chỉnh điện thoại" dạng chữ.

**Bị chặn bởi:** 07

**Trạng thái:** ready-for-agent

- [ ] Chạy một lệnh là quay lại được toàn bộ clip.
- [ ] Ở 390×780, clip, câu hướng dẫn và nút chính của mỗi bước nằm gọn trong một màn.
- [ ] Bật "giảm chuyển động" trong hệ điều hành thì clip dừng ở khung đẹp nhất.
- [ ] Tổng dung lượng clip dưới 2 MB, và có trong cache offline của PWA.

---

### 10: Trong trận: nhắc bằng hình ở lần đầu

**Cần làm:** Ở ván đầu tiên, mỗi khi người chơi cần làm một việc lần đầu (giao bóng, đỡ bóng, thử lốp, thử đập), máy tính hiện người làm mẫu nhỏ ở góc nửa sân của người đó, diễn động tác khoảng 2 giây kèm 3–4 chữ ("Vung ngang!"). Mỗi gợi ý chỉ hiện một lần mỗi trận, và tắt hẳn sau khi người chơi đã làm được động tác đó. Gợi ý này thay cho dòng banner dài hiện nay.

**Bị chặn bởi:** 09 (dùng cùng bộ động tác; trên máy tính có thể dùng 3D trực tiếp hoặc clip).

**Trạng thái:** ready-for-agent

- [ ] Trận đầu: thấy gợi ý giao bóng và đỡ bóng. Trận thứ hai trở đi: không còn gợi ý nào đã làm được.
- [ ] Gợi ý không che bóng hay nhân vật đang chơi (kiểm bằng ảnh chụp ở 1280×720, cả màn chia đôi).
- [ ] Lúc nào cũng chỉ có tối đa một dòng chữ hướng dẫn trên màn.

---

### 11: Chế độ chờ: hai máy đấu với nhau phía sau trang đầu

**Cần làm:** Trang đầu trên máy tính có sân 3D phía sau, với hai đối thủ máy đánh với nhau liên tục (không tính điểm, camera lia chậm). Nội dung trang đầu đặt trên một lớp nền mờ để dễ đọc. Chế độ chờ dùng lại `Stage` và AI, chạy ở tốc độ khung hình thấp hơn để không tốn pin. Nó dừng khi tab bị ẩn, và tắt khi hệ điều hành bật "giảm chuyển động". Trên điện thoại không chạy 3D. Trang đầu của điện thoại dùng ảnh tĩnh hoặc clip từ 09.

**Bị chặn bởi:** Không (làm được ngay; dùng AI hiện có). Nếu làm sau 03 thì hai máy là hai đối thủ có tên.

**Trạng thái:** ready-for-agent

- [ ] Trang đầu ở 1280×720 có sân chuyển động phía sau, và chữ, nút vẫn đạt độ tương phản AA.
- [ ] Ẩn tab thì vòng render dừng (kiểm bằng e2e đếm số frame).
- [ ] Thời gian tới lúc bấm được "Chơi trên màn hình này" không chậm hơn bản hiện tại quá 300 ms.

---

### 12: Video "Cách chơi trong 20 giây" quay tự động

**Cần làm:** Viết script Playwright quay một video khoảng 20 giây gồm ba khung đặt cạnh nhau: người làm mẫu cầm điện thoại (07), màn hình điện thoại (390×780, đi qua các bước quét → nhân vật → vung thử → sẵn sàng) và màn hình máy tính (phòng chờ → 3-2-1 → vài pha bóng). Video kèm 3 dòng chữ to theo thời gian: "Mở trên máy tính", "Quét bằng điện thoại", "Vung là đánh". Video đặt ở ô "Xem cách chơi" trên trang đầu, và thay nội dung hộp "Cách chơi" (giữ 3 câu tóm tắt dưới video).

**Bị chặn bởi:** 07, 11

**Trạng thái:** ready-for-agent

- [ ] Chạy một lệnh là quay lại được video. Video dưới 3 MB, có ảnh poster.
- [ ] Video không tự phát có tiếng. Bấm vào mới phát, và có phụ đề bằng chữ.
- [ ] Hộp "Cách chơi" mở ra thấy video trước, chữ sau, và không còn danh sách 3 bước dài.

---

### 13: Video người thật cầm điện thoại chơi

**Cần làm:** Quay 15–20 giây một người cầm điện thoại đứng trước màn hình máy tính hoặc TV: quét QR, vung, bóng bay trên màn hình. Nên quay ngang, ánh sáng tốt, không lộ mặt nếu không muốn. Sau đó dựng thành video kèm 3 dòng chữ như ở 12, và thay video tự động trên trang đầu. Video tự động vẫn giữ trong hộp "Cách chơi".

**Bị chặn bởi:** 12 (dùng chung chỗ đặt video và kịch bản 3 dòng chữ).

**Trạng thái:** ready-for-human

- [ ] Có file video dưới 5 MB và ảnh poster, đã thay vào trang đầu.
- [ ] Người trong video đồng ý cho dùng hình ảnh.
