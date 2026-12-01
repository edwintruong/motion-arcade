# Review UI/UX: hành trình từ sảnh đến trận đấu

Ngày review: 2026-11-30, trên bản `main` (39e4229) cộng thay đổi âm thanh chưa commit.
Cách thử: dùng Playwright đi hết hành trình bằng một máy tính (1280×720) và hai điện thoại
(390×780). Đã thử chế độ một màn hình, hai màn hình, phòng riêng và "Tập hoặc chơi với máy".
Ảnh chụp nằm trong `screens/`.

Phần 1 ghi những gì đang xảy ra. Phần 2 là hành trình đề xuất. Phần 3 là các ticket để
đi từ hiện tại tới hành trình đó.

---

## Phần 1: Hiện trạng

### 1.1 Lỗi chắc chắn gặp

| # | Ở đâu | Hiện tượng |
|---|---|---|
| B1 | Sảnh | Máy tính đóng tab nhưng phòng vẫn hiện "Đang chờ · 1/2 người" khoảng 60 giây. Hai thẻ "Sân nhà Edwin" trông giống hệt nhau, không có mã hay thời gian để phân biệt. Điện thoại bấm vào thẻ của phòng đã chết vẫn báo "Đã kết nối phòng". |
| B2 | Phòng chờ | Cả hai điện thoại mặc định cùng nhân vật Ren, nên trong trận hai bên giống hệt nhau. Máy tính ghi người chơi 2 là "Aiko", nhưng điện thoại vào lại đổi thành Ren. |
| B3 | Phòng chờ (máy tính) | Tên của máy tính bị gán vào ô người chơi 1 ("Edwin · Ren · Chưa kết nối") trước khi có điện thoại nào. Người tạo phòng chưa chắc là người chơi. |
| B4 | Hai màn hình | Mã phòng 4 ký tự hiện rất to kèm dòng "Mở … trên điện thoại rồi nhập mã phòng", trong khi điện thoại phải dùng **mã ghép cá nhân** 8 ký tự. Quét theo hướng dẫn thì bị báo "Dùng mã ghép cá nhân…". |
| B5 | Hai màn hình | Máy tính bên kia chưa có điện thoại nào nhưng vẫn ghi "Đối thủ: Edwin · Ren · Đang chỉnh tay cầm". Khi máy tính đối thủ đóng, không có dấu hiệu "mất kết nối". |
| B6 | Tay cầm trong trận | Nút "Đã sẵn sàng · hủy" vẫn to và đậm, nằm ngay trên các nút đánh, rất dễ bấm nhầm. |
| B7 | Phòng chờ (máy tính) | Bố cục vỡ: hai khối chữ nhật cam và xanh đè lên nhân vật 3D, chữ "Edwin · Ren" đè lên nhân vật, thẻ QR đè lên ô người chơi, nút "Rời phòng" bị cắt ở mép dưới màn 720p. (Khối chữ nhật có thể do trình duyệt giả lập GPU vẽ sai, cần xem lại trên máy thật.) |

![Phòng chờ máy tính](screens/pc-waiting-room.png)

### 1.2 Hai hệ thống tạo phòng chạy song song

Nút "Tập hoặc chơi với máy →" ở sảnh mở ra một phòng mới, và trong phòng đó lại có thêm
menu cũ "Chơi một ván nhé?". Menu này có các nút Vào sân tập, Đấu với máy, "Hai người ·
chung một màn hình", "Hai người · mỗi người một màn hình · Tạo trận / Vào trận / Mã của bạn bè".

Hậu quả là người dùng thấy:
- hai nơi chọn chế độ một màn hình hay hai màn hình (sảnh và menu cũ);
- ba loại mã: mã phòng, mã ghép cá nhân, "mã của bạn bè";
- hai chỗ chọn nhân vật (thẻ "Bạn · Người chơi 1" trên máy tính và hộp "Nhân vật" trên điện thoại);
- giao diện phòng chờ và menu cũ đè lên nhau.

![Tập hoặc chơi với máy](screens/pc-practice.png)

### 1.3 Màn đầu tiên và sảnh (máy tính)

- Có ba cái tên khác nhau: "Motion Arcade", "Hẹn nhau ở vườn" (sảnh) và "Pickle Garden ·
  Một chút vận động. Một ngày vui hơn." (phòng). Người dùng không rõ mình đang ở đâu.
- Phải nhập tên trước khi được thấy bất cứ thứ gì, kể cả trên máy tính chỉ dùng làm màn hình.
- Hướng dẫn 3 bước tự bật lên ngay sau khi nhập tên, mà bước 1 lại bảo "Nhập tên". Hai
  nút "Bỏ qua" và "Đóng" làm cùng một việc.
- Muốn tạo phòng phải điền 3 trường (tên phòng, màn hình, công khai/riêng tư). Tên phòng là
  bắt buộc dù có thể tự đặt.
- Danh sách "Phòng đang mở" nằm dưới màn hình đầu, phải cuộn mới thấy.
- Ô "Vào bằng mã" bắt chọn "Thiết bị này: Điện thoại / Máy tính". Người mới không hiểu câu hỏi này.

![Sảnh máy tính](screens/pc-lobby.png)

### 1.4 Sảnh và vào phòng (điện thoại)

- Mở trang chính trên điện thoại vẫn thấy form "Tạo một phòng", trong khi điện thoại không
  làm màn hình chính được.
- Quét QR: mã đã được điền sẵn nhưng vẫn hiện; ô tên trống và không tự đặt con trỏ; hướng
  dẫn dài bật lên che màn hình; nút "Rời phòng · về sảnh" hiện dù chưa vào phòng nào.
- Nút "Vào phòng" khi bị khoá có màu nhạt, độ tương phản thấp.

![Điện thoại quét QR](screens/phone-qr-guide.png)

### 1.5 Phòng chờ

**Máy tính**
- Mã phòng hiện hai lần (khung mã và "Phòng JZK8"). Tên phòng lơ lửng giữa khoảng trống.
- Thông tin kỹ thuật hiện thẳng cho người chơi: "Độ trễ ~119 ms · 0 mẫu/giây".
- Trạng thái người chơi chỉ là một dòng chữ nhỏ ("An · Ren · Chọn cách điều khiển"),
  không biết mỗi người đang ở bước nào.
- QR nhỏ dù đây là cách vào chính.

**Điện thoại**
- Nhiều thứ cùng tranh chỗ: tùy chỉnh tay cầm (tên, nhân vật bằng hộp thả xuống, độ nhạy,
  tay trái/phải), chọn cách điều khiển, hướng dẫn cầm máy, nút sẵn sàng.
- Nút "Sẵn sàng" bị mờ, chỉ có dòng chữ nhỏ "Thử một cú đánh trước khi sẵn sàng" giải thích.
- Bấm sẵn sàng xong gần như vào trận ngay, không kịp thấy đếm ngược 3 giây.

![Tay cầm ở phòng chờ](screens/phone-waiting.png)

### 1.6 Trong trận

- Một thông tin lặp ba lần: "An giao bóng: vung để giao", "An: Đánh để giao bóng · Binh:
  Chuẩn bị ván tiếp theo", và dòng mẹo dài ở dưới.
- Nhãn "Ren · Ren" ở góc trên trái trông như chữ debug.
- Nút "Về vườn" nằm ngay góc trên, bấm là thoát trận, không hỏi xác nhận.
- Trên điện thoại vẫn còn khối tùy chỉnh và nút "Đã sẵn sàng · hủy" (xem B6).

![Trận đấu](screens/pc-match.png) ![Tay cầm trong trận](screens/phone-match.png)

---

## Phần 2: Hành trình đề xuất

Nguyên tắc:
1. **Mỗi màn có một việc chính và một nút chính.**
2. **Máy tính là màn hình, điện thoại là người chơi.** Chỉ điện thoại mới cần tên và nhân vật.
3. **Mỗi lúc người dùng chỉ thấy đúng một loại mã**, loại mà thiết bị của họ cần nhập.
4. **Trạng thái phải thấy được từ xa:** đứng cách màn hình 2 m vẫn biết ai đã vào và ai đã sẵn sàng.
5. **Thông tin kỹ thuật và cài đặt hiếm dùng để trong ⚙️.**

### 2.1 Máy tính

```
[Trang đầu]  Pickle Garden
  ┌────────────────────────────┐   ┌──────────────────────┐
  │  ▶  Chơi trên màn hình này │   │  Có mã? [____] Vào   │
  └────────────────────────────┘   └──────────────────────┘
  Phòng đang mở (thấy ngay, không cần cuộn)
   ┌ Sân nhà Edwin · AB12 · 1/2 · 2 phút trước   [Vào] ┐
  ▸ Tùy chọn: hai màn hình · riêng tư · đặt tên phòng
```

- "Chơi trên màn hình này" tạo ngay phòng một màn hình, công khai, tên tự đặt. Không hỏi tên.
- Kiểu chơi (hai người, đấu với máy, tự tập) được chọn **trong phòng chờ**, sau khi có điện
  thoại. Thay hoàn toàn menu cũ "Chơi một ván nhé?".
- Ô "Có mã?" tự nhận loại mã: 4 ký tự là mã phòng, nên máy tính vào làm màn hình thứ hai;
  8 ký tự là mã ghép cá nhân, nên báo "Mã này dành cho điện thoại".

```
[Phòng chờ]  Sân nhà Edwin                            ⚙️  Rời phòng
  ┌────────────── QR lớn ──────────────┐   ┌ Người chơi 1 ─────────────┐
  │                                    │   │ (ảnh Ren)  An             │
  │   Quét để vào   ·   mã  AB12       │   │ ✓Vào ✓Nhân vật ✓Vung ✓Sẵn │
  │   pickle.example.com               │   ├ Người chơi 2 ─────────────┤
  └────────────────────────────────────┘   │ Đang chờ người chơi…      │
                                           └───────────────────────────┘
  Kiểu chơi:  ( Hai người )  ( Đấu với máy: Dễ / Vừa / Khó )  ( Tự tập )
```

- Ô người chơi còn trống ghi "Đang chờ người chơi…". Chỉ hiện tên và nhân vật khi có điện thoại vào.
- Mỗi ô có thanh tiến trình 4 bước: **Đã vào → Đã chọn nhân vật → Đã vung thử → Sẵn sàng**.
- Chế độ hai màn hình: QR là **mã ghép cá nhân** của máy này, có ghi chú nhỏ "Máy tính của
  bạn bè nhập mã phòng AB12". Ô đối thủ có trạng thái riêng: chưa có điện thoại / đang chuẩn
  bị / sẵn sàng / mất kết nối.
- Độ trễ và số mẫu mỗi giây để trong ⚙️.

### 2.2 Điện thoại

```
[Quét QR]          [Phòng chờ — từng bước]                 [Trong trận]
  Sân nhà Edwin      1 Chọn nhân vật (lưới 6 ảnh)            Ren · An
  Tên: [An____]      2 Cảm biến | Nút bấm                    Đánh để giao bóng
  [ Vào sân ]        3 Vung thử → "Tốt lắm!" + rung          [Thuận][Trái tay]
                     4 [ SẴN SÀNG ]                          [ Lốp ][ Đập ]
                                         ⚙️                                 ⏸
```

- Quét QR: chỉ hỏi tên (nhớ từ lần trước, tự đặt con trỏ). Mã ẩn đi, không bật hướng dẫn.
  Phòng không còn thì báo "Phòng đã đóng" và chỉ đường về sảnh.
- Mở trang chính trên điện thoại: chỉ có "Nhập mã" và danh sách phòng.
- Phòng chờ: 4 bước tuần tự. Bước hiện tại được làm nổi, các bước xong có dấu ✓. Nhân vật đã
  có người chọn thì bị khoá. Độ nhạy, tay trái/phải và đổi tên để trong ⚙️.
- Đếm ngược 3-2-1 to trên cả máy tính lẫn điện thoại.
- Trong trận: chỉ có lời nhắc hiện tại, các nút đánh (nếu dùng nút bấm) và nút ⏸ nhỏ.

### 2.3 Trong trận (máy tính)

- Mỗi lúc chỉ một dòng hướng dẫn, đặt dưới bảng điểm. Dòng mẹo dài chỉ hiện ở lượt giao đầu tiên.
- Bỏ nhãn "Ren · Ren". Tên người chơi đặt trên từng nửa sân là đủ.
- "Về vườn" đổi thành ⏸. Menu tạm dừng có: Tiếp tục / Đổi góc nhìn / Về phòng chờ (có xác nhận).

---

## Phần 3: Ticket

Thứ tự đã sắp theo phụ thuộc: ticket bị chặn luôn đứng sau ticket chặn nó. Ticket nào có
"Bị chặn bởi: Không" thì làm được ngay và làm song song được.

```
01, 02  ──> 05 ──> 06
03, 04  ──> 08 ─┐
04      ──> 09 ─┴─> 10
09      ──> 11
07, 12      (không phụ thuộc ticket nào)
```

---

### 01: Gộp "Tập hoặc chơi với máy" vào phòng, bỏ menu cũ "Chơi một ván nhé?"

**Cần làm:** Chỉ còn một cách tạo phòng là từ sảnh. Kiểu chơi (hai người, đấu với máy
Dễ/Vừa/Khó, tự tập) được chọn trong phòng chờ của chế độ một màn hình. Menu cũ với "Tạo trận /
Vào trận / Mã của bạn bè" và thẻ chọn nhân vật trên máy tính bị gỡ hẳn. Link "Tập hoặc chơi
với máy" ở sảnh cũng bỏ.

**Bị chặn bởi:** Không (làm được ngay). Đây là bước dọn dẹp để các ticket sau dễ làm.

**Trạng thái:** ready-for-agent

- [ ] Phòng chờ một màn hình có lựa chọn kiểu chơi: Hai người / Đấu với máy (3 mức) / Tự tập.
- [ ] Đấu với máy và tự tập bắt đầu được khi chỉ có một điện thoại sẵn sàng.
- [ ] Không còn chữ "Mã của bạn bè", "Tạo trận", "Vào trận", "Chơi một ván nhé?" ở đâu trong giao diện.
- [ ] Nhân vật chỉ được chọn trên điện thoại.
- [ ] Các e2e đang dùng menu cũ được viết lại theo luồng mới và đều qua.

---

### 02: Sảnh chỉ hiện phòng còn sống, mỗi thẻ phòng phân biệt được

**Cần làm:** Thẻ trong "Phòng đang mở" chỉ hiện khi máy tính của phòng còn kết nối. Phòng
đang chờ chủ phòng quay lại thì ẩn khỏi sảnh. Mỗi thẻ ghi mã phòng, số người, trạng thái và
thời gian tạo ("2 phút trước"). Bấm vào một phòng vừa đóng thì báo "Phòng đã đóng" thay vì
báo đã kết nối.

**Bị chặn bởi:** Không (làm được ngay).

**Trạng thái:** ready-for-agent

- [ ] Đóng tab máy tính chủ phòng thì thẻ phòng biến khỏi sảnh của người khác trong vài giây, không phải 60 giây.
- [ ] Hai phòng trùng tên phân biệt được bằng mã và thời gian.
- [ ] Vào phòng đã đóng từ sảnh, link hoặc mã thì thấy thông báo rõ ràng và quay về sảnh được.
- [ ] Chủ phòng nối lại trong thời gian chờ thì phòng hiện lại trong sảnh.

---

### 03: Ô người chơi phản ánh đúng điện thoại thật

**Cần làm:** Ô người chơi trên máy tính chỉ hiện tên và nhân vật khi đã có điện thoại vào ô
đó. Tên của máy tính không còn bị gán vào ô người chơi. Ở chế độ hai màn hình, ô đối thủ chỉ
ghi "đang chuẩn bị" khi máy bên kia thật sự có điện thoại, và ghi "Mất kết nối" khi máy hoặc
điện thoại bên kia rớt mạng.

**Bị chặn bởi:** Không (làm được ngay).

**Trạng thái:** ready-for-agent

- [ ] Phòng vừa tạo hiện hai ô "Đang chờ người chơi…" và không có tên máy tính.
- [ ] Phòng hai màn hình chưa có điện thoại nào không ghi "Đang chỉnh tay cầm".
- [ ] Đóng máy tính hoặc điện thoại đối thủ thì ô tương ứng ghi "Mất kết nối" cho tới khi nối lại hoặc phòng đóng.
- [ ] Có e2e cho cả ba trường hợp trên.

---

### 04: Nhân vật không trùng và chọn trên điện thoại

**Cần làm:** Người vào sau tự nhận một nhân vật chưa có ai dùng. Nhân vật đã có người chọn
bị khoá trên điện thoại của người còn lại. Nhân vật chọn trên điện thoại hiện ngay ở ô người
chơi trên máy tính và giữ nguyên khi vào trận.

**Bị chặn bởi:** Không (làm được ngay).

**Trạng thái:** ready-for-agent

- [ ] Hai điện thoại mới vào cùng phòng có hai nhân vật khác nhau.
- [ ] Điện thoại B không chọn được nhân vật mà A đang dùng; nhân vật đó hiện là đã có người.
- [ ] Nhân vật đã nhớ từ lần chơi trước vẫn được ưu tiên nếu còn trống.
- [ ] Trong trận, mỗi bên mang đúng nhân vật đã chọn (cả hai chế độ).

---

### 05: Trang đầu và sảnh trên máy tính: một nút để bắt đầu

**Cần làm:** Máy tính vào trang chính thấy ngay nút lớn "Chơi trên màn hình này", ô "Có mã?",
và danh sách phòng ở màn hình đầu tiên. Không hỏi tên. Hai màn hình, riêng tư và tên phòng
nằm trong "Tùy chọn" thu gọn. Ô mã tự nhận loại mã nên không cần chọn "Thiết bị này". Hướng
dẫn không tự bật lên, chỉ mở qua "Cách chơi". Tên và giọng văn thống nhất một tên game trên
mọi màn.

**Bị chặn bởi:** 01, 02

**Trạng thái:** ready-for-agent

**Cần bạn chốt trước khi làm:** tên hiển thị chính. Đề xuất: "Pickle Garden" là tên game,
"Motion Arcade" chỉ xuất hiện như thương hiệu nhỏ, bỏ "Hẹn nhau ở vườn".

- [ ] Từ trang chính tới phòng chờ chỉ cần một cú bấm, không phải nhập gì.
- [ ] Danh sách phòng thấy được ở màn hình 1280×720 mà không cần cuộn.
- [ ] Nhập 4 ký tự thì vào làm màn hình thứ hai. Nhập 8 ký tự trên máy tính thì báo "Mã này dành cho điện thoại".
- [ ] Không còn hộp chọn "Thiết bị này".
- [ ] Hướng dẫn không tự bật. Hộp hướng dẫn chỉ có một nút đóng.
- [ ] Sảnh, phòng chờ và trận dùng cùng một tên game.

---

### 06: Sảnh trên điện thoại chỉ để vào phòng

**Cần làm:** Điện thoại mở trang chính chỉ thấy ô nhập mã và danh sách phòng. Không có form
tạo phòng hay hộp chọn thiết bị. Có một dòng nhỏ "Muốn tạo sân? Mở trang này trên máy tính".

**Bị chặn bởi:** 05

**Trạng thái:** ready-for-agent

- [ ] Ở 390×780, ô nhập mã và phòng đầu tiên trong danh sách hiện mà không cần cuộn.
- [ ] Không có nút "Tạo phòng" trên điện thoại.
- [ ] Mã phòng hoặc mã ghép cá nhân nhập ở đây đưa thẳng vào tay cầm.

---

### 07: Quét QR là vào sân, không qua bước thừa

**Cần làm:** Điện thoại mở từ QR hoặc link chỉ thấy tên phòng, ô tên (nhớ từ lần trước, tự
đặt con trỏ) và nút "Vào sân". Mã ẩn đi. Không tự bật hướng dẫn. Chưa vào phòng thì không có
"Rời phòng". Nếu đã nhớ tên thì vào thẳng phòng chờ. Mã sai loại (ví dụ mã phòng hai màn
hình) thì báo cụ thể cần mã nào và tìm nó ở đâu.

**Bị chặn bởi:** Không (làm được ngay).

**Trạng thái:** ready-for-agent

- [ ] Người dùng lần đầu: quét QR, gõ tên, bấm một nút là vào phòng chờ.
- [ ] Người dùng quay lại: quét QR là vào phòng chờ luôn.
- [ ] Không có hướng dẫn bật lên trên màn hình này.
- [ ] Nút chính khi bị khoá vẫn đủ tương phản (đạt WCAG AA cho chữ).
- [ ] Mã phòng 4 ký tự của phòng hai màn hình nhập trên điện thoại thì hiện hướng dẫn tìm mã ghép cá nhân 8 ký tự.

---

### 08: Dựng lại phòng chờ trên máy tính để đọc được từ xa

**Cần làm:** Phòng chờ có một tiêu đề (tên phòng), một QR lớn kèm mã và địa chỉ, và hai thẻ
người chơi lớn có ảnh nhân vật và tiến trình 4 bước (Đã vào → Nhân vật → Vung thử → Sẵn
sàng). Chế độ hai màn hình: QR là mã ghép cá nhân của máy này, mã phòng cho máy tính bạn bè
chỉ là ghi chú phụ. Độ trễ và số mẫu để trong ⚙️. "Rời phòng" luôn thấy được. Không có chữ
hay thẻ nào đè lên nhân vật 3D.

**Bị chặn bởi:** 03, 04

**Trạng thái:** ready-for-agent

- [ ] Ở 1280×720 và 1920×1080: không phần nào chồng lên nhau, không cần cuộn, "Rời phòng" nằm trọn trong màn hình.
- [ ] Mỗi lúc chỉ có một loại mã hiện to, đúng loại điện thoại cần nhập.
- [ ] Thẻ người chơi cập nhật từng bước khi điện thoại chọn nhân vật, vung thử và bấm sẵn sàng.
- [ ] Độ trễ chỉ hiện khi mở ⚙️.
- [ ] Đã kiểm tra trên GPU thật xem các khối chữ nhật màu còn xuất hiện không, có ảnh chụp đính kèm.

---

### 09: Tay cầm ở phòng chờ đi theo từng bước

**Cần làm:** Sau khi vào phòng, điện thoại dẫn qua 4 bước: chọn nhân vật (lưới ảnh 6 nhân
vật, nhân vật đã có người bị khoá), chọn cảm biến hoặc nút bấm, vung thử (có rung và chữ
"Tốt lắm!") rồi bấm "Sẵn sàng". Bước hiện tại được làm nổi, bước xong có ✓. Đổi tên, độ nhạy
và tay trái/phải nằm trong ⚙️.

**Bị chặn bởi:** 04

**Trạng thái:** ready-for-agent

- [ ] Nhân vật được chọn bằng lưới ảnh, không còn hộp thả xuống.
- [ ] Nút "Sẵn sàng" chỉ hiện ở bước 4, nên không còn nút bị mờ mà không rõ lý do.
- [ ] Vung thử thành công có phản hồi thấy được (và rung nếu máy hỗ trợ).
- [ ] Ở 390×780, mỗi bước nằm gọn trong một màn hình.
- [ ] Cài đặt trong ⚙️ vẫn được nhớ như hiện nay.

---

### 10: Đếm ngược 3-2-1 thấy được trên mọi thiết bị

**Cần làm:** Khi đủ người sẵn sàng, cả máy tính lẫn điện thoại hiện đếm ngược 3-2-1 lớn
trước khi giao bóng. Bất kỳ ai huỷ sẵn sàng trong lúc đếm thì đếm ngược dừng, mọi màn quay
về phòng chờ.

**Bị chặn bởi:** 08, 09

**Trạng thái:** ready-for-agent

- [ ] Đếm ngược hiện đủ 3 giây trên cả hai loại thiết bị và ở cả hai chế độ.
- [ ] Huỷ trong lúc đếm thì mọi thiết bị quay về phòng chờ.
- [ ] Có e2e chụp được trạng thái đang đếm.

---

### 11: Tay cầm trong trận chỉ còn thứ cần để chơi

**Cần làm:** Trong trận, điện thoại chỉ có lời nhắc hiện tại, các nút đánh (nếu dùng nút
bấm) và nút ⏸ nhỏ. Nút sẵn sàng, khối tùy chỉnh và "Rời phòng" bị ẩn. Rời phòng phải đi qua
⏸ và có xác nhận.

**Bị chặn bởi:** 09

**Trạng thái:** ready-for-agent

- [ ] Trong trận không còn nút "Đã sẵn sàng · hủy".
- [ ] Các nút đánh chiếm phần lớn màn hình, không có nút nguy hiểm nào ngay cạnh.
- [ ] ⏸ tạm dừng trận trên máy tính. Menu tạm dừng có Tiếp tục / Rời phòng (có xác nhận).

---

### 12: Màn trận trên máy tính chỉ một lời nhắc, tạm dừng thay cho thoát

**Cần làm:** Mỗi lúc chỉ một dòng hướng dẫn dưới bảng điểm. Dòng mẹo dài chỉ hiện ở lượt giao
đầu tiên của trận. Bỏ nhãn "Ren · Ren". Nút "Về vườn" đổi thành ⏸, mở menu: Tiếp tục / Đổi
góc nhìn / Về phòng chờ (có xác nhận). Hộp "Góc nhìn" chuyển vào menu này.

**Bị chặn bởi:** Không (làm được ngay).

**Trạng thái:** ready-for-agent

- [ ] Ở mọi thời điểm của trận chỉ có tối đa một dòng hướng dẫn trên màn.
- [ ] Không còn nhãn tên nhân vật ở góc trên trái.
- [ ] Bấm ⏸ thì trận dừng. "Về phòng chờ" cần bấm xác nhận lần nữa.
- [ ] Điện thoại thấy trạng thái "Đang tạm dừng" khi máy tính tạm dừng.
