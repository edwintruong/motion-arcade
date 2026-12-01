# Review UI/UX lần 2: hành trình vào phòng

Ngày: 2026-11-30, bản `main` (2b16f71) + thay đổi chưa commit.
Cách thử: Playwright chạy `.scratch/ux-review/walk.ts`, gồm 1 máy tính 1280×720 và 2 điện thoại 390×780
(một máy dùng cảm biến, một máy dùng nút bấm), thêm chế độ hai màn hình, mã sai, phòng đầy,
máy tính đóng tab, và các màn 1920×1080, 1024×600. Ảnh chụp nằm trong `now/`.

So với lần review trước, phần lớn ticket 01–12 đã xong: một nút tạo phòng, mã tự nhận loại,
ô người chơi có 4 bước, lưới chọn nhân vật, nhân vật không trùng, đếm ngược, ⏸ thay cho thoát,
bố cục 1024–1920 không còn đè nhau. Dưới đây chỉ ghi những vấn đề **còn lại**.

---

## 1. Lỗi cần sửa ngay

| # | Ở đâu | Hiện tượng | Ảnh |
|---|---|---|---|
| R1 | Trận đấu (máy tính) | Dòng hướng dẫn "An giao bóng: vung để giao…" **gần như không đọc được**: chữ trắng trên nền kem. Lý do: `.hit-cue.ready` đặt `color:#fff` + nền xanh, nhưng `.banner:not(:empty)` khai báo sau, cùng độ ưu tiên nên đè nền thành `#fffaf2`. Đây đúng là lúc người chơi cần đọc nhất. | `22-pc-match` |
| R2 | Đấu với máy / Tự tập | Máy tính chọn "Dễ" khi có 2 điện thoại → **ai bấm Sẵn sàng trước sẽ vào chơi một mình ngay**, người kia bị đẩy sang "Đang có lượt chơi một người". Điện thoại không hề biết máy tính đã đổi kiểu chơi. | code: `refreshGame` gán `soloSlot` cho người sẵn sàng đầu tiên |
| R3 | Hai người, chỉ có 1 điện thoại | Người chơi bấm Sẵn sàng rồi… chờ mãi. Máy tính chỉ ghi "Điện thoại đã kết nối", không nói thiếu gì, không gợi ý chuyển sang "Đấu với máy". | `13-pc-one-ready`, `12-phone-ready` |
| R4 | Máy tính rớt mạng | Điện thoại vẫn hiện nút **Sẵn sàng** to, bấm được, kèm "Tốt lắm! Bấm Sẵn sàng."; thông báo "Máy tính mất kết nối" là chữ nhỏ ở cuối. | `33-phone-host-gone` |
| R5 | Hai màn hình | Máy tính bạn bè đã vào phòng nhưng máy chủ phòng vẫn ghi "Đối thủ: Đang chờ người chơi…", y hệt lúc chưa ai vào. Không phân biệt được "chưa có máy" và "có máy, chưa có điện thoại". | `29` vs `32` |

## 2. Vấn đề hành trình (theo thứ tự người dùng gặp)

### 2.1 Sảnh máy tính
- Thẻ phòng một màn hình có nút "Vào phòng" **bị mờ mà không nói lý do** (máy tính không vào được phòng một màn hình). Dòng gợi ý "Hai điện thoại nhập cùng mã phòng" không giải thích việc bị khoá. `30`
- "0/2 người" ở phòng hai màn hình đếm điện thoại chứ không đếm máy tính, nên phòng đã có bạn bè vẫn ghi 0/2.
- Tên phòng mặc định của mọi phòng đều là "Sân Motion Arcade", nên danh sách toàn tên trùng.

### 2.2 Điện thoại: quét QR → vào phòng
- Màn quét QR chỉ có ô "Tên của bạn" và nút "Vào sân", ở trên cùng, phần còn lại trống. Nút khi bị khoá có màu xám đậm (#665e54) trông như nút bình thường, bấm không có phản hồi. `05`
- Dùng lẫn "Vào sân" (QR) và "Vào phòng" (sảnh) cho cùng một việc.
- Mã sai / phòng đầy: chỉ là một dòng chữ đỏ, và link "Về sảnh" nhỏ **nằm trên** thông báo. Không có nút hành động chính (nhập mã khác). `27`, `28`

### 2.3 Điện thoại: 4 bước trong phòng chờ
- **Bước 1:** Ren đã có khung "đang chọn" sẵn, nhưng bước "Nhân vật" chưa xong. Máy tính hiện "An · Ren" với ○ Nhân vật. Người dùng tưởng đã chọn rồi nên không biết phải bấm. `06`, `07`
- **Bước 2:** câu "Chọn cách điều khiển." nằm trong thẻ, còn các nút lựa chọn lại ở **ngoài** thẻ, phía dưới. Dòng HTTPS/Safari/Chrome mang tính kỹ thuật, hiện cho cả người dùng không gặp lỗi. `08`
- **Bước 3:** gộp hai việc (Căn chỉnh rồi Vung thử) thành một bước, nên thanh bước không cho biết đang ở việc nào. Cùng một câu "Chĩa vào màn hình rồi bấm Căn chỉnh" hiện hai lần. Khối "Tự đón bóng" với thanh lực trống chưa có ý nghĩa ở đây. `09`
- **Bước 4 / sau khi sẵn sàng:** màn trống, chỉ có "Đã sẵn sàng · chờ bắt đầu". Không biết đang chờ ai, kiểu chơi là gì. `12`
- "Rời phòng · về sảnh" là nút cỡ lớn ngay dưới nút chính ở mọi bước, không hỏi xác nhận. Ở trong trận thì rời phòng có hỏi xác nhận, ở phòng chờ thì không.

### 2.4 Máy tính: phòng chờ
- **Chỉ máy tính chọn được kiểu chơi, và phải dùng chuột.** Khi máy tính nối TV ở xa thì người cầm điện thoại phải đi lại chỗ máy. `03`
- Các nút kiểu chơi bị mờ khi chưa có điện thoại, nhưng "Hai người" đã có viền "đang chọn". Trông vừa bị khoá vừa được chọn.
- Dòng trạng thái cuối màn ("Điện thoại đã kết nối") không nói bước tiếp theo.
- Mỗi ô người chơi đủ to để đọc từ xa, nhưng ảnh nhân vật nhỏ (80px) nằm lệch ở góc phải.

### 2.5 Trong trận
- Điện thoại dùng cảm biến: màn trống trơn, chỉ có một dòng nhỏ. Không có màu hay tên để biết mình là bên nào. `23`
- Nút ⏸ trên điện thoại màu cam đậm (màu nút chính), glyph hiện thành ô vuông. ⏸ trên máy tính nhỏ, nằm ở góc. `22`, `24`
- Nhãn "Motion Arcade" ở góc phải máy tính không có tác dụng gì. Tên "An"/"Bình" hiện 2 lần (bảng điểm và nhãn trên từng nửa màn).
- Menu tạm dừng: "Về phòng chờ" cùng màu đậm như "Tiếp tục". Điện thoại thì "Rời phòng" cùng màu như "Tiếp tục". `25`, `26`

---

## 3. Đề xuất

Nguyên tắc: **điện thoại là cái điều khiển từ xa**. Mọi việc cần làm trong phòng chờ đều phải
làm được trên điện thoại. Máy tính chỉ để hiển thị.

### Hành trình đề xuất (một màn hình)

```
Máy tính                         Điện thoại A                    Điện thoại B
───────────────────────────────  ──────────────────────────────  ─────────────────────
[Chơi trên màn hình này]
QR + mã ─────── quét ─────────>  Tên → [Vào phòng]
                                 1 Nhân vật (chưa chọn sẵn ai)
Ô 1: An · ✓Vào ○Nhân vật…        2 Cảm biến | Nút bấm
                                 3a Căn chỉnh  3b Vung thử
                                 4 Kiểu chơi: (Hai người)(Máy)(Tập)  ← người vào trước chọn
Thanh trạng thái:                   [Sẵn sàng]
 "Chờ người chơi 2 · hoặc        "Chờ Bình… / hoặc chơi với máy"
  An chọn Đấu với máy"                                           quét → … → [Sẵn sàng]
3‑2‑1 ──────────────────────────────────────────────────────────────────────────────
```

### Ticket đề xuất

Thứ tự gợi ý: R1 → 13 → 14 → 15 → 16 → 17 → 18. Các ticket R1, 15, 16, 17, 18 không phụ thuộc nhau.

**R1: Sửa độ tương phản dòng hướng dẫn trong trận** (sửa 1 dòng)
- Cho `.banner.hit-cue.ready` cùng màu nền và màu chữ với nhau (nền xanh, chữ trắng), hoặc bỏ màu nền trắng của `.banner:not(:empty)` khi có `.ready`.
- [ ] Chữ hướng dẫn đạt tương phản AA ở cả trạng thái thường và `.ready`.

**13: Kiểu chơi chọn được trên điện thoại, và thay đổi phải hiện cho mọi người** (sửa R2, R3)
- Điện thoại của người chơi 1 có thêm bước chọn kiểu chơi (Hai người / Đấu với máy Dễ–Vừa–Khó / Tự tập). Máy tính vẫn chọn được. Lựa chọn hiện trên mọi điện thoại.
- Kiểu "Đấu với máy"/"Tự tập" khi phòng có 2 điện thoại thì không tự vào trận theo kiểu ai sẵn sàng trước. Hoặc phải hỏi "Ai chơi?", hoặc ẩn hai kiểu này khi đã đủ 2 người.
- [ ] Với 2 điện thoại, chọn "Dễ" không đẩy ai ra khỏi lượt mà không báo.
- [ ] Có 1 điện thoại sẵn sàng ở chế độ Hai người thì máy tính và điện thoại đều ghi "Chờ người chơi 2", kèm nút "Chơi với máy" ngay trên điện thoại.

**14: Màn chờ sau "Sẵn sàng" nói rõ đang chờ gì**
- Điện thoại: "Chờ Bình sẵn sàng" / "Chờ người chơi 2 quét QR", kèm kiểu chơi hiện tại.
- Máy tính: dòng trạng thái đổi thành câu hướng dẫn bước tiếp theo, ví dụ "Bình đang vung thử…".
- [ ] Không còn trạng thái nào mà người dùng không biết phải chờ ai hay làm gì.

**15: Bước nhân vật và bước vung thử rõ ràng hơn trên điện thoại**
- Không đánh dấu sẵn nhân vật nào, hoặc coi nhân vật đã nhớ là đã chọn và có nút "Đổi" nhỏ.
- Tách bước 3 thành "Căn chỉnh" và "Vung thử" (hoặc hiện bước phụ trong bước 3). Mỗi câu hướng dẫn chỉ hiện một lần. Ẩn khối "Tự đón bóng" khi chưa vào trận.
- Đưa các nút chọn cảm biến/nút bấm vào trong thẻ bước. Dòng HTTPS/Safari chỉ hiện khi bật cảm biến thất bại.
- "Rời phòng" thành link nhỏ ở cuối (hoặc để trong ⚙), có hỏi xác nhận.

**16: Trạng thái mất kết nối và lỗi chiếm cả màn**
- Máy tính rớt mạng: điện thoại khoá các bước và hiện một khối rõ ràng: "Máy tính mất kết nối · giữ chỗ 0:58".
- Mã sai / phòng đầy / phòng đóng: tiêu đề lỗi, một câu giải thích, nút chính "Nhập mã khác" và link "Về sảnh" ở dưới.
- Hai màn hình: ô đối thủ có 3 trạng thái: chưa có máy / máy bạn bè đã vào, chờ điện thoại / tên + 4 bước.

**17: Sảnh: thẻ phòng tự giải thích**
- Thẻ phòng mà thiết bị này không vào được: ẩn nút "Vào phòng" và ghi lý do ("Dùng điện thoại để vào phòng này").
- Phòng hai màn hình đếm số máy (1/2 máy) thay vì số điện thoại.
- Tên phòng mặc định có thêm phần riêng (ví dụ "Sân Mimi", lấy ngẫu nhiên tên nhân vật), để các phòng không trùng tên.
- Thống nhất chữ: "Vào phòng" ở mọi chỗ.

**18: Trong trận: điện thoại có danh tính, nút phụ nhẹ hơn**
- Điện thoại (cảm biến) hiện tên, màu bên (Cam/Xanh) và điểm số lớn.
- ⏸ dùng kiểu nút `quiet`. Glyph thay bằng SVG hoặc chữ "Tạm dừng".
- Menu tạm dừng: "Về phòng chờ"/"Rời phòng" dùng kiểu `quiet` (hoặc màu nguy hiểm), chỉ "Tiếp tục" là nút chính.
- Bỏ nhãn "Motion Arcade" ở góc phải màn trận.
