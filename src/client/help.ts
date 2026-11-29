import { readStored, saveStored } from "./storage";

export function mountHelp(
  app: HTMLElement,
  role: "host" | "controller",
  firstVisit = false,
) {
  if (app.querySelector(".help-actions")) return;
  const actions = document.createElement("nav");
  actions.className = "help-actions";
  actions.innerHTML = `<button class="quiet" data-help>Cách chơi</button><button class="quiet" data-support>Ủng hộ nhà phát triển</button>`;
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
    const el = dialog(
      "Cùng vào sân trong 3 bước",
      `<ol><li><strong>Vào phòng.</strong> ${role === "host" ? "Nhập tên, tạo phòng hoặc chọn phòng trong sảnh. Chọn một màn hình chia đôi hay hai màn hình riêng." : "Nhập tên rồi quét QR chung hoặc nhập mã phòng trên máy tính. Nếu mỗi người có máy tính riêng, dùng mã ghép cá nhân trên máy của mình."}</li><li><strong>Ghép và thử vợt.</strong> Hai điện thoại tự nhận vị trí; không cần chọn Người chơi 1/2. Mở web HTTPS: iPhone dùng Safari, Android dùng Chrome. Bấm Bật cảm biến, cấp quyền, căn chỉnh và thử vung. Có thể chọn Dùng nút bấm.</li><li><strong>Sẵn sàng và chơi.</strong> Cả hai bấm Sẵn sàng trên điện thoại, chờ 3 giây. Màn hình chia đôi nhìn dọc sân theo từng người. Hết trận về phòng để chơi lại.</li></ol><p>Cầm chắc điện thoại, đứng cách nhau và đồ vật xung quanh.</p><button class="quiet" data-skip>Bỏ qua</button>`,
    );
    const seen = () => saveStored(`guide-seen-${role}`, true, true);
    el.addEventListener("close", seen);
    el.addEventListener("cancel", seen);
    el.querySelector("form")!.addEventListener("submit", seen);
    el.querySelector("[data-skip]")!.addEventListener("click", () => {
      seen();
      el.close();
    });
  }
  actions.querySelector("[data-help]")!.addEventListener("click", help);
  actions.querySelector("[data-support]")!.addEventListener("click", () => {
    const el = dialog(
      "Một lời cảm ơn từ khu vườn",
      `<p>Nếu thích trò chơi, bạn có thể ủng hộ nhà phát triển. Hoàn toàn tùy chọn.</p><img class="support-qr" src="/support/developer-qr.png" alt="QR chuyển khoản ủng hộ nhà phát triển: VietinBank, TRUONG CONG DAT"><p class="support-image-status" role="status"></p><dl><dt>Ngân hàng</dt><dd>VietinBank</dd><dt>Chủ tài khoản</dt><dd>TRUONG CONG DAT</dd><dt>Số tài khoản</dt><dd>102877795196</dd></dl><a class="download-qr" href="/support/developer-qr.png" download="ung-ho-pickle-garden.png">Tải ảnh QR</a><button data-copy>Sao chép thông tin</button><p class="copy-status" role="status"></p>`,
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
  if (firstVisit && !readStored(`guide-seen-${role}`, true)) help();
}
