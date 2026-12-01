export function mountHelp(app: HTMLElement, role: "host" | "controller") {
  if (app.querySelector(".help-actions")) return;
  const actions = document.createElement("nav");
  actions.className = "help-actions";
  actions.innerHTML = `<button class="quiet" data-help>Cách chơi</button><button class="quiet" data-support>Xin được nhận góp ý</button>`;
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
      `<ol><li><strong>Chọn cách chơi.</strong> ${role === "host" ? "Trên máy tính, chọn một trong ba thẻ: <em>Chơi với bạn ở xa</em> (mỗi người 1 máy tính + 1 điện thoại, gửi link mời cho bạn), <em>Chơi với máy</em> (1 máy tính + 1 điện thoại) hoặc <em>Ngồi cạnh nhau</em> (1 máy tính + 2 điện thoại). Được bạn gửi link thì mở link trên máy tính là vào phòng." : "Quét QR trên màn hình máy tính là vào phòng, không cần gõ gì. Mỗi máy tính có QR riêng cho điện thoại của mình."}</li><li><strong>Vung thử.</strong> Bạn được giao sẵn một nhân vật, bấm Đổi nếu muốn. Bấm Bắt đầu, cho phép cảm biến, rồi chĩa điện thoại vào màn hình và vung một cái là sẵn sàng. Nếu điện thoại không dùng được cảm biến (cần HTTPS: iPhone dùng Safari, Android dùng Chrome), game tự chuyển sang nút bấm.</li><li><strong>Chơi.</strong> Đủ người sẵn sàng thì đếm ngược 3 giây rồi vào trận. Màn hình phòng chờ luôn ghi bước tiếp theo. Hết trận về phòng để chơi lại.</li></ol><p>Cầm chắc điện thoại, đứng cách nhau và đồ vật xung quanh.</p>`,
    );
  }
  actions.querySelector("[data-help]")!.addEventListener("click", help);
  actions.querySelector("[data-support]")!.addEventListener("click", () => {
    const el = dialog(
      "Xin được nhận góp ý",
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
