import {
  PAIR_CODE_LENGTH,
  ROOM_CODE_LENGTH,
  isPairCode,
} from "../shared/protocol";
import { connect } from "./connection";
import type { RoomListing } from "../shared/directory";
import { mountHelp } from "./help";
import { saveStored } from "./storage";

export function showDirectory(app: HTMLElement) {
  app.className = "directory";
  const phone = matchMedia("(pointer: coarse)").matches;
  app.innerHTML = `<header><h1>Motion Arcade</h1></header>
  <section class="directory-content">
    <p class="notice" role="status"></p>
    <div class="directory-grid${phone ? "" : " directory-with-coach"}">
    <div class="directory-actions">${
      phone
        ? ""
        : `<section><form class="create-room">
      <button>Chơi trên màn hình này</button>
      <details><summary>Tùy chọn</summary>
      <label>Tên phòng<input aria-label="Tên phòng" maxlength="40" placeholder="Tên tự động"></label>
      <label>Màn hình<select aria-label="Màn hình"><option value="local2">Một màn hình</option><option value="online">Hai màn hình</option></select></label>
      <label>Ai thấy phòng?<select aria-label="Hiển thị phòng"><option value="public">Công khai</option><option value="private">Riêng tư</option></select></label>
      </details></form></section>`
    }
    <section><form class="join-code"><label>${phone ? "Nhập mã" : "Có mã?"}<input aria-label="Mã để vào" required minlength="4" maxlength="${PAIR_CODE_LENGTH}" autocapitalize="characters"></label><button>Vào phòng</button></form>
    ${phone ? "<p>Muốn tạo sân? Mở trang này trên máy tính.</p>" : ""}</section></div>
    ${
      phone
        ? ""
        : `<section class="landing-coach" aria-label="Hướng dẫn chơi bằng hình ảnh">
      <div class="coach-viewport"></div>
      <p class="coach-caption" aria-live="polite"></p>
      <div class="coach-controls"></div>
    </section>`
    }
    <section class="directory-rooms"><h2>Phòng đang mở</h2><p class="directory-status" role="status">Đang kết nối sảnh…</p><div class="room-list"></div></section></div>
  </section>`;
  const $ = <T extends HTMLElement>(s: string) => app.querySelector<T>(s)!;
  const stopCoach = mountDirectoryCoach(app.querySelector(".landing-coach"));
  mountHelp(app, phone ? "controller" : "host");
  let rooms: RoomListing[] = [];
  let connected = false;
  const notice = new URLSearchParams(location.search).get("notice");
  $(".notice").textContent =
    notice === "full"
      ? "Phòng đã đầy."
      : notice === "closed"
        ? "Phòng đã đóng."
        : notice === "owner-timeout"
          ? "Chủ phòng mất kết nối quá 60 giây. Phòng đã đóng."
          : notice === "owner-left"
            ? "Chủ phòng đã đóng phòng."
            : notice === "left"
              ? "Bạn đã rời phòng."
              : "";
  $(".create-room")?.addEventListener("submit", (e) => {
    e.preventDefault();
    saveStored("host-session", null);
    const q = new URLSearchParams({
      role: "host",
      roomName: $<HTMLInputElement>('[aria-label="Tên phòng"]').value.trim(),
      visibility: $<HTMLSelectElement>('[aria-label="Hiển thị phòng"]').value,
      mode: $<HTMLSelectElement>('[aria-label="Màn hình"]').value,
    });
    stopCoach();
    location.href = `/?${q}`;
  });
  function join(code: string) {
    if (!phone && isPairCode(code)) {
      $(".notice").textContent = "Mã này dành cho điện thoại.";
      return;
    }
    if (code.length !== ROOM_CODE_LENGTH && !isPairCode(code)) {
      $(".notice").textContent = "Kiểm tra lại mã trên màn hình phòng chờ.";
      return;
    }
    if (!phone) saveStored("host-session", null);
    const q = new URLSearchParams({ role: phone ? "controller" : "host" });
    q.set(!phone ? "join" : isPairCode(code) ? "pair" : "code", code);
    stopCoach();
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
      info.textContent = `${room.code} · ${age(room.createdAt)} · ${room.occupancy}/2 ${room.mode === "online" ? "máy" : "người"} · ${room.phase === "playing" ? "Đang chơi" : "Đang chờ"} · ${room.mode === "local2" ? "Một màn hình" : "Hai màn hình"}`;
      const button = document.createElement("button");
      button.textContent = "Vào phòng";
      const unavailable =
        room.mode === "local2" && !phone
          ? "Dùng điện thoại để vào phòng này."
          : room.mode === "online" && phone
            ? "Dùng mã ghép cá nhân trên máy tính của bạn."
            : room.phase === "playing"
              ? "Phòng đang chơi."
              : !room.joinable
                ? room.occupancy < 2
                  ? "Đang giữ chỗ cho thiết bị kết nối lại."
                  : "Phòng đã đủ thiết bị."
                : "";
      card.append(title, info);
      if (unavailable) {
        const hint = document.createElement("small");
        hint.textContent = unavailable;
        card.append(hint);
      } else {
        button.onclick = () => join(room.code);
        card.append(button);
      }
      list.append(card);
    }
    $(".directory-status").textContent = rooms.length
      ? `${rooms.length} phòng công khai`
      : "Chưa có phòng công khai.";
  }
  setInterval(() => {
    if (connected) render();
  }, 60_000);
  connect({
    onOpen: (c) => c.send({ type: "watch-rooms" }),
    onMessage: (m) => {
      if (m.type === "room-directory") {
        connected = true;
        rooms = m.rooms;
        render();
      }
    },
    onClose: () => {
      $(".directory-status").textContent = "Mất kết nối · đang nối lại sảnh…";
      connected = false;
      rooms = [];
      $(".room-list").replaceChildren();
    },
  });
}

function age(createdAt: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - createdAt) / 60_000));
  return minutes ? `${minutes} phút trước` : "Vừa tạo";
}

function mountDirectoryCoach(section: HTMLElement | null) {
  if (!section) return () => {};
  const panel = section;
  let generation = 0;
  let dispose: (() => void) | undefined;
  function stop() {
    generation++;
    dispose?.();
    dispose = undefined;
  }
  function start() {
    const thisGeneration = ++generation;
    requestAnimationFrame(() => {
      setTimeout(async () => {
        if (thisGeneration !== generation) return;
        try {
          const { mountLandingCoach } = await import(
            "../games/pickleball/landing-coach"
          );
          if (thisGeneration !== generation) return;
          dispose = mountLandingCoach(panel, () => {
            panel.hidden = true;
          });
        } catch {
          panel.hidden = true;
        }
      }, 0);
    });
  }
  addEventListener("pagehide", stop);
  addEventListener("pageshow", (event) => {
    if (event.persisted && !section.hidden) start();
  });
  start();
  return stop;
}
