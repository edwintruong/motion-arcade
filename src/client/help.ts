export function mountHelp(app: HTMLElement, role: "host" | "controller") {
  if (app.querySelector(".help-actions")) return;
  const actions = document.createElement("nav");
  actions.className = "help-actions";
  actions.innerHTML = `<button class="quiet" data-help>Cách chơi</button><button class="quiet" data-support>Góp ý và mời cà phê</button>`;
  app.append(actions);
  function dialog(title: string, content: string) {
    const el = document.createElement("dialog");
    el.className = "guide-dialog";
    el.innerHTML = `<h2>${title}</h2>${content}<form method="dialog"><button>Đóng</button></form>`;
    document.body.append(el);
    el.addEventListener("close", () => el.remove());
    el.showModal();
    return el;
  }
  function help() {
    dialog(
      "Cùng vào sân trong 3 bước",
      `<ol><li><strong>Vào phòng.</strong> ${role === "host" ? "Tạo phòng hoặc vào phòng bằng mã. Chọn một màn hình chia đôi hay hai màn hình riêng." : "Quét QR hoặc nhập mã hiện trên máy tính, rồi nhập tên. Nếu mỗi người có máy tính riêng, dùng mã ghép cá nhân trên máy của mình."}</li><li><strong>Ghép và thử vợt.</strong> Chọn nhân vật trên điện thoại. Mở web HTTPS: iPhone dùng Safari, Android dùng Chrome. Bấm Bật cảm biến, cấp quyền, căn chỉnh và thử vung. Có thể chọn Dùng nút bấm.</li><li><strong>Sẵn sàng và chơi.</strong> Bấm Sẵn sàng trên điện thoại, chờ đếm ngược 3 giây. Màn hình chia đôi nhìn dọc sân theo từng người. Hết trận về phòng để chơi lại.</li></ol><p>Cầm chắc điện thoại, đứng cách nhau và đồ vật xung quanh.</p>`,
    );
  }
  actions.querySelector("[data-help]")!.addEventListener("click", help);
  actions.querySelector("[data-support]")!.addEventListener("click", () => {
    const el = dialog(
      "Góp ý và mời cà phê",
      `<p>Bạn có thể ghi lời góp ý trong nội dung chuyển khoản hoặc mời nhà phát triển một ly cà phê. Quét mã QR bên dưới nếu bạn muốn gửi. Hoàn toàn tùy chọn.</p><img class="support-qr" src="/support/developer-qr.jpg" alt="QR chuyển khoản ủng hộ nhà phát triển: VietinBank, TRUONG CONG DAT"><p class="support-image-status" role="status"></p><dl><dt>Ngân hàng</dt><dd>VietinBank</dd><dt>Chủ tài khoản</dt><dd>TRUONG CONG DAT</dd><dt>Số tài khoản</dt><dd>102877795196</dd></dl><a class="download-qr" href="/support/developer-qr.jpg" download="ung-ho-motion-arcade.jpg">Tải ảnh QR</a><button data-copy>Sao chép thông tin</button><p class="copy-status" role="status"></p>`,
    );
    const image = el.querySelector<HTMLImageElement>(".support-qr")!;
    image.onerror = () => {
      image.hidden = true;
      el.querySelector<HTMLElement>(".download-qr")!.hidden = true;
      el.querySelector(".support-image-status")!.textContent =
        "Ảnh QR chưa được cài đặt. Bạn có thể sao chép thông tin bên dưới.";
    };
    el.querySelector("[data-copy]")!.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(
          "VietinBank\nTRUONG CONG DAT\n102877795196",
        );
        el.querySelector(".copy-status")!.textContent = "Đã sao chép.";
      } catch {
        el.querySelector(".copy-status")!.textContent =
          "Không thể sao chép tự động. Chọn và sao chép thông tin ở trên.";
      }
    });
  });
}
