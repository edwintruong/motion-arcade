import { showDirectory } from "./directory";
import { showController } from "./controller/controller";

/** Same URL on both devices: a touch-first device is the controller. */
function role(): "host" | "controller" {
  const asked = new URLSearchParams(location.search).get("role");
  if (asked === "host" || asked === "controller") return asked;
  return matchMedia("(pointer: coarse)").matches ? "controller" : "host";
}

const app = document.querySelector<HTMLElement>("#app")!;
if (!new URLSearchParams(location.search).has("role")) showDirectory(app);
else if (role() === "controller") showController(app);
else {
  void import("./host/host")
    .then(({ showHost }) => showHost(app))
    .catch(() => {
      app.className = "directory";
      app.innerHTML =
        '<header><h1>Motion Arcade</h1></header><p class="notice" role="status"></p><a href="/">Về sảnh</a>';
      app.querySelector(".notice")!.textContent = navigator.onLine
        ? "Không tải được phòng. Hãy thử lại."
        : "Cần mạng để ghép điện thoại.";
    });
}

// Installable app: only the built version registers the offline cache.
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
