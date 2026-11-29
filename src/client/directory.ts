import { PAIR_CODE_LENGTH, isPairCode } from "../shared/protocol";
import { connect } from "./connection";
import { guestProfile, rememberName } from "./guest";
import { readStored } from "./storage";
import type { RoomListing } from "../shared/directory";
import { mountHelp } from "./help";

export function showDirectory(app: HTMLElement) {
  app.className = "directory";
  app.innerHTML = `<header><span class="eyebrow">MOTION ARCADE</span><h1>Hẹn nhau ở vườn</h1><p>Chọn phòng, ghép điện thoại và cùng vào sân.</p></header>
  <form class="guest-entry"><label>Tên của bạn<input maxlength="24" required aria-label="Tên của bạn" autocomplete="nickname"></label><button>Vào vườn</button></form>
  <section class="directory-content" hidden>
    <p class="welcome"></p><p class="notice" role="status"></p>
    <div class="directory-grid"><section><h2>Tạo một phòng</h2><form class="create-room">
      <label>Tên phòng<input aria-label="Tên phòng" required maxlength="40" placeholder="Vườn cuối tuần"></label>
      <label>Màn hình<select aria-label="Màn hình"><option value="local2">Một máy tính · hai điện thoại</option><option value="online">Hai máy tính · hai điện thoại</option></select></label>
      <label>Ai thấy phòng?<select aria-label="Hiển thị phòng"><option value="public">Công khai trong sảnh</option><option value="private">Riêng tư · chỉ người có mã</option></select></label>
      <button>Tạo phòng</button></form><p>Mở trên máy tính để xem sân, dùng điện thoại làm vợt.</p>
      <a href="?role=host">Tập hoặc chơi với máy →</a></section>
    <section><h2>Vào bằng mã</h2><form class="join-code"><label>Mã phòng / mã ghép cá nhân<input aria-label="Mã để vào" required minlength="4" maxlength="${PAIR_CODE_LENGTH}" autocapitalize="characters"></label>
    <label>Thiết bị này<select aria-label="Thiết bị này"><option value="controller">Điện thoại · tay cầm</option><option value="host">Máy tính · màn hình thứ hai</option></select></label><button>Vào phòng</button></form></section></div>
    <section><h2>Phòng đang mở</h2><p class="directory-status" role="status">Đang kết nối sảnh…</p><div class="room-list"></div></section>
  </section>`;
  const $ = <T extends HTMLElement>(s: string) => app.querySelector<T>(s)!;
  const input = $<HTMLInputElement>('[aria-label="Tên của bạn"]');
  const stored = readStored("guest-name", true);
  input.value = typeof stored === "string" ? stored : "";
  let rooms: RoomListing[] = [];
  const device = $<HTMLSelectElement>('[aria-label="Thiết bị này"]');
  device.value = matchMedia("(pointer: coarse)").matches
    ? "controller"
    : "host";
  function enter() {
    rememberName(input.value);
    $(".guest-entry").hidden = true;
    $(".directory-content").hidden = false;
    $(".welcome").textContent = `Xin chào, ${guestProfile().name}`;
    mountHelp(app, device.value === "controller" ? "controller" : "host", true);
  }
  $(".guest-entry").addEventListener("submit", (e) => {
    e.preventDefault();
    enter();
  });
  if (input.value.trim()) enter();
  const notice = new URLSearchParams(location.search).get("notice");
  $(".notice").textContent =
    notice === "owner-timeout"
      ? "Chủ phòng mất kết nối quá 60 giây. Phòng đã đóng."
      : notice === "owner-left"
        ? "Chủ phòng đã đóng phòng."
        : notice === "left"
          ? "Bạn đã rời phòng."
          : "";
  $(".create-room").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = new URLSearchParams({
      role: "host",
      roomName: $<HTMLInputElement>('[aria-label="Tên phòng"]').value,
      visibility: $<HTMLSelectElement>('[aria-label="Hiển thị phòng"]').value,
      mode: $<HTMLSelectElement>('[aria-label="Màn hình"]').value,
    });
    location.href = `/?${q}`;
  });
  function join(code: string) {
    const q = new URLSearchParams({ role: device.value });
    q.set(
      device.value === "host" ? "join" : isPairCode(code) ? "pair" : "code",
      code,
    );
    location.href = `/?${q}`;
  }
  $(".join-code").addEventListener("submit", (e) => {
    e.preventDefault();
    join(
      $<HTMLInputElement>('[aria-label="Mã để vào"]')
        .value.trim()
        .toUpperCase(),
    );
  });
  function render() {
    const list = $(".room-list");
    list.replaceChildren();
    for (const room of rooms) {
      const card = document.createElement("article");
      card.className = "room-card";
      const title = document.createElement("h3");
      title.textContent = room.name;
      const info = document.createElement("p");
      info.textContent = `${room.owner} · ${room.occupancy}/2 người · ${room.phase === "playing" ? "Đang chơi" : "Đang chờ"} · ${room.mode === "local2" ? "Một màn hình" : "Hai màn hình"}`;
      const button = document.createElement("button");
      button.textContent = "Vào phòng";
      button.disabled =
        room.occupancy >= 2 ||
        room.phase === "playing" ||
        (room.mode === "local2" && device.value === "host") ||
        (room.mode === "online" && device.value === "controller");
      const hint = document.createElement("small");
      hint.textContent =
        room.mode === "online"
          ? "Vào bằng máy tính, rồi ghép điện thoại bằng mã riêng trên máy đó."
          : "Hai điện thoại nhập cùng mã phòng.";
      button.onclick = () => join(room.code);
      card.append(title, info, button, hint);
      list.append(card);
    }
    $(".directory-status").textContent = rooms.length
      ? `${rooms.length} phòng công khai`
      : "Chưa có phòng công khai. Hãy tạo phòng đầu tiên!";
  }
  device.addEventListener("change", render);
  connect({
    onOpen: (c) => c.send({ type: "watch-rooms" }),
    onMessage: (m) => {
      if (m.type === "room-directory") {
        rooms = m.rooms;
        render();
      }
    },
    onClose: () => {
      $(".directory-status").textContent = "Mất kết nối · đang nối lại sảnh…";
      $(".room-list").replaceChildren();
    },
  });
}
