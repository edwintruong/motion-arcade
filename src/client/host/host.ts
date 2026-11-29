import { guestProfile, returnToLobby } from "../guest";
import { mountHelp } from "../help";
import { parseRoomSettings } from "../../shared/directory";
import QRCode from "qrcode";
import type { LobbyState, GameInfo } from "../../shared/multiplayer";
import { readStored, saveStored } from "../storage";
import type { AiLevel } from "../../games/pickleball/ai";
import {
  parseControllerMsg,
  type ControllerMsg,
  type HostMsg,
} from "../../shared/messages";
import type { SwingKind } from "../../shared/gestures/swing";
import { connect } from "../connection";
import { sounds, unlockAudio } from "./audio";
import { PickleballSession, type PlayMode } from "./pickleball";
import { Stage } from "./stage";
import { mountCharacterPicker } from "./character-picker";
import { characterDesign, isCharacterId } from "../../shared/characters";

const KIND_NAMES: Record<SwingKind, string> = {
  forehand: "Thuận tay",
  backhand: "Trái tay",
  lob: "Lốp",
  smash: "Đập",
};

interface Phone {
  connected: boolean;
  /** One-way delay estimate, milliseconds. */
  latency?: number;
  /** Orientation messages received in the last second. */
  rate: number;
  count: number;
}

/** The computer: owns the room, the 3D picture and the game being played. */
export function showHost(app: HTMLElement) {
  const params = new URLSearchParams(location.search);
  const settings = parseRoomSettings({
    name: params.get("roomName"),
    mode: params.get("mode"),
    visibility: params.get("visibility"),
  });
  const joinCode = params.get("join");
  const managed = !!settings || !!joinCode;
  let joined = false;
  app.className = "host";
  app.innerHTML = `
    <canvas></canvas>
    <div class="overlay lobby">
      <header>
        <span class="eyebrow">MOTION ARCADE · PLAY TOGETHER</span>
        <h1>Pickle Garden<span>Một chút vận động.<br>Một ngày vui hơn.</span></h1>
        <p>Mở <strong>${location.host}</strong> trên điện thoại rồi nhập mã phòng</p>
        <div class="code" aria-label="Mã phòng">····</div>
        <p class="status">Đang tạo phòng…</p>
      </header>
      <h2 class="room-title"></h2><button class="quiet" data-act="leave-room">Rời phòng · về sảnh</button>
      <section class="pairing" aria-label="Ghép tay cầm"></section>
      <div class="phones"></div>
      <button class="cancel-setup quiet" data-act="cancel-setup" hidden>Hủy thiết lập · về phòng chờ</button>
      <p class="setup-state" aria-live="polite">Chọn kiểu chơi, ghép điện thoại, thử tay cầm rồi xác nhận sẵn sàng.</p>
      <nav class="menu" aria-label="Chọn chế độ chơi">
        <span class="eyebrow">HẸN NHAU TRÊN SÂN</span><h2>Chơi một ván nhé?</h2>
        <section class="character-picker" aria-label="Chọn nhân vật"></section>
        <button data-mode="practice">Vào sân tập<small>Làm quen với vợt, tìm nhịp của bạn</small></button>
        <div class="group">
          <span>Đấu với máy</span>
          <button data-mode="ai" data-level="easy">Dễ</button>
          <button data-mode="ai" data-level="normal">Vừa</button>
          <button data-mode="ai" data-level="hard">Khó</button>
        </div>
        <button data-mode="local2">Hai người · chung một màn hình</button>
        <div class="group online">
          <span>Hai người · mỗi người một màn hình</span>
          <button data-mode="online-create">Tạo trận</button>
          <input class="match-code" maxlength="4" autocomplete="off" spellcheck="false"
            placeholder="Mã của bạn bè" aria-label="Mã phòng của bạn bè" />
          <button data-mode="online-join">Vào trận</button>
        </div>
        <p class="online-status"></p>
        <p class="hint"></p>
      </nav>
      <a href="?role=controller">Thiết bị này là điện thoại?</a>
    </div>
    <div class="overlay game" hidden>
      <div class="topbar">
        <button class="quiet" data-act="menu">Về vườn</button>
        <span class="lineup" aria-label="Nhân vật trong trận"></span>
        <span class="room"></span>
        <label class="view-choice" hidden>Góc nhìn <select aria-label="Góc nhìn"><option value="split">Chia đôi — dễ điều khiển</option><option value="side">Toàn sân — nhìn chung</option></select></label>
      </div>
      <div class="view-labels" hidden><span class="view-label">Người chơi 1</span><span class="view-label">Người chơi 2</span></div><div class="hud"></div>
      <div class="paused" hidden>
        <h2>Tạm dừng</h2>
        <p></p>
        <button data-act="continue" hidden>Chờ thêm 60 giây</button>
        <button data-act="menu">Về phòng chờ</button>
      </div>
    </div>`;
  const $ = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
  mountHelp(app, "host", true);
  $(".lobby").append($(".help-actions"));
  $(".setup-state").after($(".online-status"));
  $(".room-title").textContent =
    settings?.name ??
    (joinCode ? `Phòng ${joinCode}` : "Sân tập và chơi với máy");
  if (managed) {
    $(".menu").hidden = true;
    $(".cancel-setup").textContent = "Làm lại lượt sẵn sàng";
  }
  const code = $(".code");
  const status = $(".status");
  const phonesEl = $(".phones");
  const say = (text: string, tone = "") => {
    status.textContent = text;
    status.className = `status ${tone}`;
  };
  addEventListener("pointerdown", unlockAudio);
  addEventListener("keydown", unlockAudio);

  const stage = new Stage($<HTMLCanvasElement>("canvas"));
  const picker = mountCharacterPicker($(".character-picker"), (id) =>
    stage.previewCharacter(id),
  );
  let matchCharacters: [string, string] = picker.getSelection();
  function showLineup() {
    $(".lineup").textContent = matchCharacters
      .map((id) => characterDesign(id).name)
      .join(" · ");
    $(".lineup").dataset.characters = matchCharacters.join(",");
  }
  const phones: Phone[] = [];
  let session: PickleballSession | undefined;
  let mode: PlayMode | undefined;
  /** Online: this computer has opened its room to a challenger. */
  let waiting = false;
  let lobbyState: LobbyState | undefined;
  let game: GameInfo | undefined;
  let gameId: string | undefined;
  let appliedRevision = -1;
  let phaseEndsAt = 0;
  let networkOnline = false;
  let checkpointAt = 0;
  let checkpointRallies = -1;
  let resumeRetries = 0;
  let courtView: "split" | "side" =
    readStored("court-view") === "side" ? "side" : "split";
  const cachedHost = readStored("host-session") as {
    code?: unknown;
    token?: unknown;
  } | null;
  const hostToken =
    typeof cachedHost?.token === "string"
      ? cachedHost.token
      : crypto.randomUUID();
  let hostCode =
    typeof cachedHost?.code === "string" ? cachedHost.code : undefined;
  const hostCodeBeforeResume = hostCode;
  function renderPairing(roomCode: string, pairCode?: string) {
    const area = $(".pairing");
    area.replaceChildren();
    const card = document.createElement("article");
    card.className = "pair-card";
    const url = new URL(location.origin);
    url.searchParams.set("role", "controller");
    url.searchParams.set(pairCode ? "pair" : "code", pairCode ?? roomCode);
    const title = document.createElement("strong");
    title.textContent = pairCode
      ? `Ghép điện thoại của bạn · ${pairCode}`
      : "Hai điện thoại · cùng một mã phòng";
    const link = document.createElement("a");
    link.href = url.href;
    link.textContent = pairCode
      ? "Ghép điện thoại của tôi"
      : "Vào phòng bằng điện thoại";
    link.target = "_blank";
    link.rel = "noopener";
    const img = document.createElement("img");
    img.alt = pairCode ? "QR ghép cá nhân" : "QR chung của phòng";
    img.width = img.height = 112;
    QRCode.toDataURL(url.href, { width: 160, margin: 1 })
      .then((data) => (img.src = data))
      .catch(() => img.remove());
    card.append(title, img, link);
    area.append(card);
    for (const slot of [0, 1]) {
      const detail = document.createElement("p");
      detail.className = "seat-status";
      detail.dataset.slot = String(slot);
      area.append(detail);
    }
  }
  function applyLobby(state: LobbyState) {
    lobbyState = state;
    state.players.forEach((p) => {
      const previous = phones[p.slot];
      phones[p.slot] = {
        connected: p.connected,
        rate: previous?.rate ?? 0,
        count: previous?.count ?? 0,
        latency: previous?.latency,
      };
      const detail = app.querySelector(`.seat-status[data-slot="${p.slot}"]`);
      if (detail)
        detail.textContent = `${p.profile.name} · ${characterDesign(p.profile.character).name} · ${!p.connected ? "Chưa kết nối" : p.status.ready ? "Sẵn sàng" : p.status.input === "none" ? "Chọn cách điều khiển" : !p.status.tested ? "Thử tay cầm" : "Chờ xác nhận"}`;
    });
    waiting = state.accepting;
    $("[data-mode=online-create]").textContent = waiting
      ? "Huỷ chờ"
      : "Tạo trận";
    const previousGame = game;
    game = state.game;
    $(".cancel-setup").hidden = !game || game.phase !== "lobby";
    const secondCard = app.querySelector<HTMLElement>(
      '.seat-status[data-slot="1"]',
    );
    if (secondCard)
      secondCard.hidden = state.accepting || game?.kind === "online";
    if (game) {
      phaseEndsAt =
        performance.now() +
        (game.phase === "countdown" ? game.countdownMs : game.waitMs);
      const profiles =
        game.kind === "local2"
          ? state.players.map((p) => p.profile)
          : game.side === 0
            ? [state.players[0]!.profile, state.opponent?.profile]
            : [state.opponent?.profile, state.players[0]!.profile];
      $(".setup-state").textContent =
        game.phase === "lobby"
          ? "Phòng chờ · mỗi người thử tay cầm rồi bấm Sẵn sàng trên điện thoại."
          : game.phase === "playing"
            ? "Đang thi đấu"
            : "Đang chờ cả hai sẵn sàng";
      if (state.opponent)
        onlineStatus(
          `Đối thủ: ${state.opponent.profile.name} · ${characterDesign(state.opponent.profile.character).name} · ${state.opponent.status.ready ? "Sẵn sàng" : "Đang chỉnh tay cầm"}`,
        );
      const restoringSession = gameId !== game.id;
      if (game.phase !== "lobby" && restoringSession) {
        session?.dispose();
        gameId = game.id;
        checkpointRallies = -1;
        checkpointAt = 0;
        appliedRevision = -1;
        start(
          game.kind === "local2"
            ? { kind: "local2" }
            : {
                kind: "online",
                side: game.side,
                send: (data) => conn.send({ type: "to-opponent", data }),
              },
        );
      }
      if (session && gameId === game.id) {
        profiles.forEach((p, side) => {
          if (p) {
            matchCharacters[side] = p.character;
            stage.setCharacter(side, p.character);
          }
        });
        session.setNames(
          profiles.map((p, i) =>
            !p || /^Người chơi [12]$/.test(p.name)
              ? `Người chơi ${i + 1}`
              : p.name,
          ) as [string, string],
        );
        showLineup();
        app
          .querySelectorAll(".view-label")
          .forEach(
            (el, i) =>
              (el.textContent =
                !profiles[i] || /^Người chơi [12]$/.test(profiles[i]!.name)
                  ? `Người chơi ${i + 1}`
                  : profiles[i]!.name),
          );
        if (
          game.snapshot &&
          game.revision !== appliedRevision &&
          (restoringSession || game.side !== 0) &&
          (game.phase === "paused" || game.phase === "countdown")
        )
          session.restore(game.snapshot);
        if (game.needsCheckpoint) {
          session.setPaused(true);
          conn.send({
            type: "checkpoint",
            gameId: game.id,
            snapshot: session.snapshot(),
            pauseRevision: game.revision,
          });
        }
        appliedRevision = game.revision;
        updatePause();
      }
    } else if (previousGame) {
      session?.dispose();
      session = undefined;
      mode = undefined;
      gameId = undefined;
      $(".lobby").hidden = false;
      $(".game").hidden = true;
      $(".setup-state").textContent =
        "Đã về phòng chờ. Kiểm tra tay cầm và xác nhận lại để chơi tiếp.";
    }
    renderLobby();
  }
  const onlineStatus = (text: string) =>
    ($(".online-status").textContent = text);
  const setWaiting = (next: boolean) => {
    waiting = next;
    $("[data-mode=online-create]").textContent = waiting
      ? "Huỷ chờ"
      : "Tạo trận";
    onlineStatus(
      waiting
        ? `Đang chờ đối thủ. Gửi mã phòng ${code.textContent} cho bạn bè để họ bấm Vào trận.`
        : "",
    );
  };
  const connectedSlots = () =>
    phones.flatMap((p, slot) => (p?.connected ? [slot] : []));

  // ---- lobby ---------------------------------------------------------------

  function renderLobby() {
    const slots = connectedSlots();
    if (!session) stage.showLobby(slots);
    phonesEl.innerHTML = phones
      .map((p, slot) =>
        p?.connected
          ? `<div class="phone" data-slot="${slot}">
              <strong>Điện thoại ${slot + 1}</strong>
              <span class="stats"></span>
              <div class="power"><i></i></div>
              <span class="swing"></span>
            </div>`
          : "",
      )
      .join("");
    say(
      slots.length ? "Điện thoại đã kết nối" : "Đang chờ điện thoại…",
      slots.length ? "ok" : "",
    );
    for (const button of app.querySelectorAll<HTMLButtonElement>(
      ".menu [data-mode]",
    ))
      button.disabled =
        !networkOnline ||
        ((button.dataset.mode === "practice" || button.dataset.mode === "ai") &&
          slots.length === 0) ||
        !!game;
    $(".hint").textContent = !slots.length
      ? "Kết nối điện thoại để bắt đầu."
      : slots.length < 2
        ? "Muốn chơi hai người: điện thoại thứ hai nhập cùng mã phòng."
        : "Đã đủ hai điện thoại.";
    updatePause();
  }

  // ---- starting and leaving a game ----------------------------------------

  function start(next: PlayMode) {
    if (next.kind === "practice" || next.kind === "ai") {
      conn.send({ type: "end-game" });
      setWaiting(false);
    }
    waiting = false;
    mode = next;
    $(".view-choice").hidden = next.kind !== "local2";
    $(".view-labels").hidden = next.kind !== "local2";
    $<HTMLSelectElement>('[aria-label="Góc nhìn"]').value = courtView;
    stage.hideLobby();
    $(".lobby").hidden = true;
    $(".game").hidden = false;
    session = new PickleballSession(stage, $(".hud"), next, {
      say: (slot, text) => toPhones({ k: "say", text }, slot),
      buzz: (slot, ms) => toPhones({ k: "buzz", ms }, slot),
      finished: managed ? () => toMenu() : undefined,
    });
    if (next.kind === "local2") {
      stage.showCourt(courtView);
      $(".view-labels").hidden = courtView !== "split";
    }
    const chosen = picker.getSelection();
    matchCharacters =
      next.kind === "online" && next.side === 1
        ? [chosen[1], chosen[0]]
        : chosen;
    matchCharacters.forEach((id, side) => stage.setCharacter(side, id));
    showLineup();

    updatePause();
  }

  function toMenu() {
    if (game) conn.send({ type: "end-game" });
    else if (mode?.kind === "online") conn.send({ type: "leave-match" });
    game = undefined;
    gameId = undefined;
    $(".cancel-setup").hidden = true;
    session?.dispose();
    session = undefined;
    mode = undefined;
    $(".lobby").hidden = false;
    $(".game").hidden = true;
    toPhones({ k: "say", text: "" });
    renderLobby();
  }

  /** The game waits whenever a phone it needs is missing. */
  function updatePause() {
    if (!session || !mode) return;
    if (game) {
      const paused = !networkOnline || game.phase !== "playing";
      session.setPaused(paused);
      $(".paused").hidden = !paused;
      const seconds = Math.ceil(
        Math.max(0, phaseEndsAt - performance.now()) / 1000,
      );
      $(".paused h2").textContent =
        game.phase === "countdown" ? `Bắt đầu trong ${seconds}` : "Tạm dừng";
      $(".paused p").textContent = !networkOnline
        ? "Máy tính mất kết nối. Đang nối lại…"
        : game.phase === "countdown"
          ? "Cầm chắc điện thoại · chuẩn bị vào sân"
          : `Đang giữ điểm và vị trí · ${seconds} giây. Kiểm tra tay cầm rồi xác nhận Sẵn sàng trên điện thoại.`;
      $("[data-act=continue]").hidden = game.phase !== "paused" || seconds > 0;
      return;
    }
    const slots = connectedSlots();
    // Two-player games need both seats; the others just need somebody.
    const absent =
      mode.kind === "local2" ? [0, 1].filter((s) => !slots.includes(s)) : [];
    const missing =
      mode.kind === "local2" ? absent.length > 0 : slots.length === 0;
    session.setPaused(missing);
    $(".paused").hidden = !missing;
    const who = absent.length
      ? `của Người chơi ${absent.map((s) => s + 1).join(" và ")} `
      : "";
    $(".paused p").textContent =
      `Điện thoại ${who}mất kết nối. Đang chờ nối lại… Nếu cần, nhập lại mã phòng ${code.textContent}.`;
  }

  $<HTMLSelectElement>('[aria-label="Góc nhìn"]').addEventListener(
    "change",
    (e) => {
      const view =
        (e.target as HTMLSelectElement).value === "side" ? "side" : "split";
      if (mode?.kind !== "local2") return;
      courtView = view;
      saveStored("court-view", view);
      stage.showCourt(view);
      $(".view-labels").hidden = view !== "split";
    },
  );
  app.addEventListener("click", (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-mode],[data-act]",
    );
    if (!target || (target as HTMLButtonElement).disabled) return;
    if (target.dataset.act === "leave-room") {
      conn.send({ type: "leave-room" });
      return;
    }
    if (target.dataset.act === "menu" || target.dataset.act === "cancel-setup")
      toMenu();
    else if (target.dataset.act === "continue")
      conn.send({ type: "continue-wait" });
    else if (target.dataset.mode === "practice") start({ kind: "practice" });
    else if (target.dataset.mode === "local2")
      conn.send({ type: "prepare-game", kind: "local2" });
    else if (target.dataset.mode === "online-create") {
      setWaiting(!waiting);
      conn.send({ type: "prepare-game", kind: "online" });
    } else if (target.dataset.mode === "online-join") {
      onlineStatus("Đang vào trận…");
      conn.send({
        type: "join-match",
        code: $<HTMLInputElement>(".match-code").value,
      });
    } else if (target.dataset.mode === "ai")
      start({ kind: "ai", level: target.dataset.level as AiLevel });
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && session) toMenu();
  });

  // ---- phones --------------------------------------------------------------

  function onController(slot: number, msg: ControllerMsg) {
    const phone = phones[slot];
    if (!phone) return;
    if (session && mode?.kind === "online" && slot !== 0 && msg.k !== "pong")
      return;
    if (msg.k === "o") {
      phone.count++;
      if (session) session.onOrientation(slot, msg.q);
      else stage.setLobbyPaddle(slot, msg.q);
    } else if (msg.k === "move") {
      session?.onMove(slot, msg.x, msg.y);
    } else if (msg.k === "pong") {
      phone.latency = (performance.now() - msg.t) / 2;
    } else if (msg.k === "swing") {
      if (session) return session.onSwing(slot, msg);
      sounds.swoosh(msg.power);
      stage.kickLobbyPaddle(slot, msg.power);
      const card = phonesEl.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
      if (card) {
        card.querySelector<HTMLElement>(".power i")!.style.width =
          `${Math.round(msg.power * 100)}%`;
        card.querySelector(".swing")!.textContent =
          `${KIND_NAMES[msg.kind]} · lực ${Math.round(msg.power * 100)}%`;
      }
    }
  }

  const conn = connect({
    onOpen: (c) => {
      networkOnline = true;
      resumeRetries = 0;
      c.send(
        hostCode
          ? { type: "resume-room", code: hostCode, token: hostToken }
          : {
              type: "create-room",
              token: hostToken,
              settings,
              profile: guestProfile(),
            },
      );
    },
    onMessage(msg) {
      if (msg.type === "room-closed") {
        returnToLobby(msg.reason);
        return;
      }
      if (msg.type === "lobby-state") {
        applyLobby(msg.state);
      } else if (msg.type === "room-created") {
        networkOnline = true;
        resumeRetries = 0;
        hostCode = msg.code;
        saveStored("host-session", { code: hostCode, token: hostToken });
        code.textContent = joinCode ?? msg.code;
        renderPairing(msg.code, msg.pairCode);
        if (joinCode && !joined && !hostCodeBeforeResume) {
          joined = true;
          conn.send({ type: "join-match", code: joinCode });
        }
        $(".room").textContent = `Phòng ${joinCode ?? msg.code}`;
        phones.length = 0;
        renderLobby();
      } else if (msg.type === "peer-joined") {
        phones[msg.slot] = { connected: true, rate: 0, count: 0 };
        renderLobby();
      } else if (msg.type === "peer-left") {
        if (phones[msg.slot]) phones[msg.slot].connected = false;
        renderLobby();
      } else if (msg.type === "opponent-joined") {
        // Whoever opened the match plays the near side; a challenge nobody asked for is declined.
        // The server sends the shared lobby next; it owns the start barrier.
      } else if (msg.type === "match-joined") {
        // Wait for lobby-state and both ready confirmations.
      } else if (msg.type === "opponent-left") {
        if (mode?.kind === "online") toMenu();
        onlineStatus("Đối thủ đã rời trận hoặc chưa sẵn sàng.");
      } else if (msg.type === "from-opponent") {
        if (mode?.kind === "online") {
          const data = msg.data as { k?: unknown; id?: unknown } | null;
          if (
            data &&
            (data.k === "character" || data.k === "character-reply")
          ) {
            if (isCharacterId(data.id)) {
              const opponent = mode.side === 0 ? 1 : 0;
              matchCharacters[opponent] = data.id;
              stage.setCharacter(opponent, data.id);
              showLineup();
              // Reply handles either peer entering the match first, without a loop.
              if (data.k === "character")
                conn.send({
                  type: "to-opponent",
                  data: {
                    k: "character-reply",
                    id: matchCharacters[mode.side],
                  },
                });
            }
          } else session?.onRemote(msg.data);
        }
      } else if (msg.type === "error") {
        if (msg.reason === "session-expired") {
          if (managed) {
            returnToLobby("owner-timeout");
            return;
          }
          session?.dispose();
          session = undefined;
          mode = undefined;
          game = undefined;
          gameId = undefined;
          $(".game").hidden = true;
          $(".lobby").hidden = false;
          hostCode = undefined;
          conn.send({ type: "create-room", token: hostToken });
          $(".setup-state").textContent =
            "Phiên cũ đã hết hạn. Ghép điện thoại vào mã phòng mới.";
        } else if (msg.reason === "session-in-use") {
          // A reload can open its new socket just before the old close reaches us.
          if (hostCode && ++resumeRetries < 4) {
            setTimeout(
              () =>
                conn.send({
                  type: "resume-room",
                  code: hostCode!,
                  token: hostToken,
                }),
              250,
            );
            return;
          }
          networkOnline = false;
          say(
            "Phòng đang mở ở tab khác. Đóng tab trùng rồi tải lại trang này.",
            "bad",
          );
        }

        if (msg.reason === "match-not-found")
          onlineStatus("Không tìm thấy trận với mã này.");
        else if (msg.reason === "match-full")
          onlineStatus("Trận này đã đủ hai người.");
        if (
          managed &&
          (msg.reason === "match-not-found" || msg.reason === "match-full")
        )
          say(
            "Không thể vào phòng: phòng đã đầy hoặc không còn mở. Bấm Rời phòng để chọn lại trong sảnh.",
            "bad",
          );
      } else if (msg.type === "from-controller") {
        const data = parseControllerMsg(msg.data);
        if (data) onController(msg.slot, data);
      }
    },
    onClose() {
      networkOnline = false;
      session?.setPaused(true);
      setWaiting(false);
      phones.length = 0;
      renderLobby();
      say(
        navigator.onLine
          ? "Mất kết nối tới server. Đang nối lại…"
          : "Không có mạng. Cần mạng để ghép điện thoại; game sẽ tự nối lại khi có mạng.",
        "bad",
      );
    },
  });
  const toPhones = (data: HostMsg, slot?: number) =>
    conn.send({ type: "to-controller", slot, data });

  // Once a second: measure delay and how fast orientation is arriving.
  setInterval(() => {
    toPhones({ k: "ping", t: performance.now() });
    phones.forEach((p, slot) => {
      if (!p?.connected) return;
      p.rate = p.count;
      p.count = 0;
      const stats = phonesEl.querySelector(`[data-slot="${slot}"] .stats`);
      if (stats)
        stats.textContent = `Độ trễ ~${p.latency === undefined ? "?" : Math.round(p.latency)} ms · ${p.rate} mẫu/giây`;
    });
  }, 1000);

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    updatePause();
    session?.update(dt);
    if (
      game?.phase === "playing" &&
      game.side === 0 &&
      session &&
      (now - checkpointAt > 200 ||
        checkpointRallies !== session.completedRallies)
    ) {
      checkpointAt = now;
      checkpointRallies = session.completedRallies;
      conn.send({
        type: "checkpoint",
        gameId: game.id,
        snapshot: session.snapshot(),
      });
    }
    stage.render(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
