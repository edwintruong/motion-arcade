import { showDirectory } from "./directory";
import { showController } from "./controller/controller";

const params = new URLSearchParams(location.search);
const touch = matchMedia("(pointer: coarse)").matches;

/** Same URL on both devices: a touch-first device is the controller. */
function role(): "host" | "controller" {
  const asked = params.get("role");
  if (asked === "host" || asked === "controller") return asked;
  return touch ? "controller" : "host";
}

function showInviteOnPhone(app: HTMLElement) {
  app.className = "directory";
  app.innerHTML = `<header><h1>Motion Arcade</h1></header>
    <section class="room-error invite-on-phone" role="alert"><h2>Mở link này trên máy tính</h2>
    <p>Đây là link mời vào phòng. Mở nó trên máy tính, rồi dùng điện thoại quét QR trên máy tính đó.</p>
    <a href="/" class="back">Về trang chính</a></section>`;
}

const app = document.querySelector<HTMLElement>("#app")!;
// An invite link carries only the room: the computer joins, a phone is told where to open it.
if (params.has("join") && !params.has("role") && touch) showInviteOnPhone(app);
else if (!params.has("role") && !params.has("join")) showDirectory(app);
else if (role() === "controller") showController(app);
else {
  void import("./host/host")
    .then(({ showHost }) => showHost(app))
    .catch(() => {
      app.className = "directory";
      app.innerHTML =
        '<header><h1>Motion Arcade</h1></header><p class="notice" role="status"></p><a href="/">Về trang chính</a>';
      app.querySelector(".notice")!.textContent = navigator.onLine
        ? "Không tải được phòng. Hãy thử lại."
        : "Cần mạng để ghép điện thoại.";
    });
}

// Installable app: only the built version registers the offline cache.
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
