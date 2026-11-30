import { connect } from "./connection";
import type { RoomListing } from "../shared/directory";
import { mountHelp } from "./help";
import { saveStored } from "./storage";
import { readEntry } from "./entry";

/** The three ways to play, each saying what it needs. */
export const PLAY_CHOICES = [
  {
    id: "online",
    title: "Chơi với bạn ở xa",
    needs: "Cần: mỗi người 1 máy tính + 1 điện thoại",
    query: { mode: "online" },
  },
  {
    id: "ai",
    title: "Chơi với máy",
    needs: "Cần: 1 máy tính + 1 điện thoại",
    query: { mode: "local2", play: "ai" },
  },
  {
    id: "local2",
    title: "Ngồi cạnh nhau",
    needs: "Cần: 1 máy tính + 2 điện thoại",
    query: { mode: "local2" },
  },
] as const;
export type PlayChoice = (typeof PLAY_CHOICES)[number]["id"];

const NOTICES: Record<string, string> = {
  full: "Phòng đã đầy.",
  closed: "Phòng đã đóng.",
  ended: "Phòng này đã đóng. Hãy xin bạn link mới, hoặc tự tạo phòng.",
  "not-found": "Không tìm thấy phòng này. Kiểm tra lại mã hoặc link.",
  "owner-timeout": "Chủ phòng mất kết nối quá 60 giây. Phòng đã đóng.",
  "owner-left": "Chủ phòng đã đóng phòng.",
  left: "Bạn đã rời phòng.",
};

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
        : `<section class="play-choices" aria-label="Chọn cách chơi">${PLAY_CHOICES.map(
            (choice) =>
              `<button type="button" class="play-choice" data-play="${choice.id}"><strong>${choice.title}</strong><span>${choice.needs}</span></button>`,
          ).join("")}</section>`
    }
    <section><form class="join-code"><label>${phone ? "Nhập mã" : "Có link hoặc mã từ bạn?"}<input aria-label="Mã để vào" required autocomplete="off" spellcheck="false" autocapitalize="characters"></label><button>${phone ? "Vào phòng" : "Vào"}</button></form>
    ${phone ? "<p>Quét QR trên màn hình máy tính, hoặc nhập mã hiện ở đó.</p>" : ""}</section></div>
    ${
      phone
        ? ""
        : `<section class="landing-coach" aria-label="Hướng dẫn chơi bằng hình ảnh">
      <div class="coach-viewport"></div>
      <p class="coach-caption" aria-live="polite"></p>
      <div class="coach-controls"></div>
    </section>
    <section class="directory-rooms" hidden><h2>Phòng đang mở</h2><p class="directory-status" role="status"></p><div class="room-list"></div></section>`
    }</div>
  </section>`;
  const $ = <T extends HTMLElement>(s: string) => app.querySelector<T>(s)!;
  const coach = mountDirectoryCoach(app.querySelector(".landing-coach"));
  mountHelp(app, phone ? "controller" : "host");
  let rooms: RoomListing[] = [];
  let connected = false;
  const notice = new URLSearchParams(location.search).get("notice");
  $(".notice").textContent = (notice && NOTICES[notice]) || "";
  $(".notice").classList.toggle("shown", !!$(".notice").textContent);
  for (const button of app.querySelectorAll<HTMLElement>("[data-play]")) {
    const choice = PLAY_CHOICES.find((c) => c.id === button.dataset.play)!;
    const preview = () => coach.show(choice.id);
    button.addEventListener("pointerenter", preview);
    button.addEventListener("focus", preview);
    button.addEventListener("click", () => {
      saveStored("host-session", null);
      coach.stop();
      location.href = `/?${new URLSearchParams({ role: "host", visibility: "private", ...choice.query })}`;
    });
  }
  function join(text: string) {
    const entry = readEntry(text);
    const say = (message: string) => {
      $(".notice").textContent = message;
      $(".notice").classList.add("shown");
    };
    if (!entry) return say("Kiểm tra lại mã hoặc link bạn được gửi.");
    if (!phone && entry.kind === "pair")
      return say("Mã 8 ký tự này dành cho điện thoại.");
    if (!phone) saveStored("host-session", null);
    const q = new URLSearchParams(
      phone
        ? {
            role: "controller",
            [entry.kind === "pair" ? "pair" : "code"]: entry.code,
          }
        : { join: entry.code },
    );
    coach.stop();
    location.href = `/?${q}`;
  }
  $(".join-code").addEventListener("submit", (e) => {
    e.preventDefault();
    join($<HTMLInputElement>('[aria-label="Mã để vào"]').value);
  });
  if (phone) return;
  function render() {
    const list = $(".room-list");
    list.replaceChildren();
    for (const room of rooms) {
      const card = document.createElement("article");
      card.className = "room-card";
      const title = document.createElement("h3");
      title.textContent = room.name;
      const info = document.createElement("p");
      info.textContent = `${room.code} · ${age(room.createdAt)} · ${room.occupancy}/2 máy · ${room.phase === "playing" ? "Đang chơi" : "Đang chờ"}`;
      const button = document.createElement("button");
      button.textContent = "Vào phòng";
      const unavailable =
        room.phase === "playing"
          ? "Phòng đang chơi."
          : !room.joinable
            ? "Phòng đã đủ máy."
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
    $(".directory-rooms").hidden = !rooms.length;
    $(".directory-status").textContent =
      `${rooms.length} phòng cho người lạ vào`;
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
      connected = false;
      $(".directory-rooms").hidden = true;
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
  if (!section) return { stop: () => {}, show: (_choice: PlayChoice) => {} };
  const panel = section;
  let generation = 0;
  let choice: PlayChoice | undefined;
  let coach:
    { dispose: () => void; play: (choice?: PlayChoice) => void } | undefined;
  function stop() {
    generation++;
    coach?.dispose();
    coach = undefined;
  }
  function start() {
    const thisGeneration = ++generation;
    requestAnimationFrame(() => {
      setTimeout(async () => {
        if (thisGeneration !== generation) return;
        try {
          const { mountLandingCoach } =
            await import("../games/pickleball/landing-coach");
          if (thisGeneration !== generation) return;
          coach = mountLandingCoach(panel, () => {
            panel.hidden = true;
          });
          if (choice) coach.play(choice);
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
  return {
    stop,
    /** Tells the lesson for the way to play being looked at. */
    show(next: PlayChoice) {
      choice = next;
      coach?.play(next);
    },
  };
}
