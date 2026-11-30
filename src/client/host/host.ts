import { returnToLobby } from "../guest";
import { mountHelp } from "../help";
import { parseRoomSettings } from "../../shared/directory";
import QRCode from "qrcode";
import {
  displayName,
  type LobbyState,
  type GameInfo,
} from "../../shared/multiplayer";
import { readStored, saveStored } from "../storage";
import { modeOptions, selectMode, updateModeOptions } from "../play-mode";
import { roomSteps } from "../room-steps";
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
import { characterDesign, DEFAULT_CHARACTERS } from "../../shared/characters";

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
    name: params.get("roomName") ?? "",
    mode: params.get("mode") || "local2",
    visibility: params.get("visibility") || "private",
    play: params.get("play") ?? undefined,
  }) ?? { name: "", mode: "local2", visibility: "private" };
  const joinCode = params.get("join");
  let joined = false;
  app.className = "host";
  app.innerHTML = `
    <canvas></canvas>
    <div class="overlay lobby">
      <header><div><span class="eyebrow">Motion Arcade</span><h1 class="room-title"></h1></div>
        <div><button class="quiet" data-act="settings" aria-label="Cài đặt">⚙</button> <button class="quiet" data-act="leave-room">Rời phòng</button></div></header>
      <div class="room-left"><section class="pairing" aria-label="Ghép tay cầm"></section>
        <section class="landing-coach room-coach" aria-label="Hướng dẫn chơi bằng hình ảnh" hidden>
          <div class="coach-viewport"></div><p class="coach-caption" aria-live="polite"></p><div class="coach-controls"></div>
        </section></div>
      <section class="room-steps-panel" aria-label="Các bước"><ol class="room-steps" aria-live="polite"></ol>
        <p class="solo-waiting" hidden>Đang chuẩn bị đánh với máy. Vung thử trên điện thoại để bắt đầu. <button class="link" data-act="wait-friend">Thôi, chờ bạn</button></p>
      </section>
      <section class="seats" aria-live="polite"></section>
      <nav class="menu" aria-label="Chọn kiểu chơi">${modeOptions}</nav>
      <p class="status" role="status"></p>
      <dialog class="guide-dialog settings"><h2>Cài đặt</h2><div class="phones"></div><form method="dialog"><button>Đóng</button></form></dialog>
    </div>
    <div class="overlay game" hidden>
      <div class="topbar">
        <button class="quiet" data-act="pause" aria-label="Tạm dừng">Tạm dừng</button>
      </div>
      <div class="friend-banner" role="status" hidden><span></span><button data-act="stop-for-friend"></button></div>
      <div class="hud"></div>
      <div class="paused" hidden>
        <h2>Tạm dừng</h2>
        <p></p>
        <button data-act="continue" hidden>Chờ thêm 60 giây</button>
        <div class="pause-actions"><button data-act="resume">Tiếp tục</button>
        <label class="view-choice" hidden>Đổi góc nhìn <select aria-label="Góc nhìn"><option value="split">Chia đôi</option><option value="side">Toàn sân</option></select></label>
        <button class="quiet" data-act="menu">Về phòng chờ</button></div>
      </div>
    </div>`;
  const $ = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
  mountHelp(app, "host");
  $(".settings").prepend($(".help-actions"));
  $(".room-title").textContent = settings.name || "Sân Motion Arcade";
  $(".menu").hidden = !!joinCode || settings?.mode === "online";
  const status = $(".status");
  const phonesEl = $(".phones");
  const say = (text: string, tone = "") => {
    status.textContent = text;
    status.className = `status ${tone}`;
  };
  addEventListener("pointerdown", unlockAudio);
  addEventListener("keydown", unlockAudio);

  let stage: Stage | undefined;
  const phones: Phone[] = [];
  let session: PickleballSession | undefined;
  let mode: PlayMode | undefined;
  let game: GameInfo | undefined;
  let lobbyState: LobbyState | undefined;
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
  const inviteUrl = (roomCode: string) => {
    const url = new URL(location.origin);
    url.searchParams.set("join", roomCode);
    return url.href;
  };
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
      ? "Quét bằng điện thoại của bạn"
      : "Quét để vào phòng";
    const code = document.createElement("b");
    code.className = "code";
    code.textContent = pairCode ?? roomCode;
    const link = document.createElement("a");
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = location.host;
    const img = document.createElement("img");
    img.alt = pairCode ? "QR cho điện thoại của bạn" : "QR chung của phòng";
    img.width = img.height = 200;
    QRCode.toDataURL(url.href, { width: 256, margin: 4 })
      .then((data) => (img.src = data))
      .catch(() => img.remove());
    if (pairCode) {
      // The personal code is only a fallback: the QR is what a phone needs.
      const manual = document.createElement("details");
      manual.className = "manual-code";
      const summary = document.createElement("summary");
      summary.textContent = "Không quét được? Nhập mã";
      const how = document.createElement("p");
      how.append("Mở ", link, " trên điện thoại rồi nhập mã:");
      manual.append(summary, how, code);
      card.append(title, img, manual);
    } else card.append(title, img, code, link);
    area.append(card);
    if (pairCode && !joinCode) area.append(inviteBlock(roomCode));
  }
  function inviteBlock(roomCode: string) {
    const invite = document.createElement("section");
    invite.className = "invite";
    invite.setAttribute("aria-label", "Mời bạn");
    invite.innerHTML = `<h2>Mời bạn</h2>
      <p>Bạn mở link này trên máy tính là vào phòng.</p>
      <div class="invite-actions"><button data-act="copy-invite">Sao chép link mời</button><button class="quiet" data-act="share-invite" hidden>Chia sẻ</button></div>
      <p class="copy-status" role="status"></p>
      <p class="invite-code">Hoặc đọc mã phòng: <b></b></p>
      <label class="stranger-toggle"><input type="checkbox" data-act="public"> Cho người lạ vào</label>`;
    invite.querySelector(".invite-code b")!.textContent = roomCode;
    invite.querySelector<HTMLElement>("[data-act=share-invite]")!.hidden =
      !navigator.share;
    invite.querySelector<HTMLInputElement>("[data-act=public]")!.checked =
      settings.visibility === "public";
    return invite;
  }
  async function copyInvite() {
    const text = inviteUrl(hostCode!);
    const result = app.querySelector(".copy-status");
    try {
      await navigator.clipboard.writeText(text);
      if (result) result.textContent = "Đã sao chép. Gửi link cho bạn nhé.";
    } catch {
      if (result)
        result.textContent = `Chưa sao chép được. Gửi link này: ${text}`;
    }
  }
  function applyLobby(state: LobbyState) {
    lobbyState = state;
    if (state.roomName) $(".room-title").textContent = state.roomName;
    const strangers = app.querySelector<HTMLInputElement>("[data-act=public]");
    if (strangers) strangers.checked = state.visibility === "public";
    // Once the friend's computer is in, the invite has done its job.
    const invite = app.querySelector<HTMLElement>(".invite");
    if (invite) invite.hidden = state.opponentScreen !== "waiting";
    state.players.forEach((p) => {
      phones[p.slot] ??= { rate: 0, count: 0, connected: false };
      phones[p.slot].connected = p.connected;
    });
    const previousGame = game;
    game = state.game;
    const online = !!joinCode || settings?.mode === "online";
    const seats = online ? [state.players[0], state.opponent] : state.players;
    $(".seats").replaceChildren(
      ...seats.map((p, i) => {
        const card = document.createElement("article");
        card.className = "seat-status";
        card.dataset.slot = String(i);
        const label = document.createElement("small");
        label.textContent = online
          ? i === 1
            ? "Đối thủ"
            : "Bạn"
          : `Người chơi ${i + 1}`;
        const name = document.createElement("strong");
        const isOpponent = online && i === 1;
        const portrait =
          p?.connected && !p.disconnected && p.status.characterChosen
            ? characterDesign(p.profile.character)
            : undefined;
        name.textContent =
          isOpponent && state.opponentBusy
            ? "Đang đánh với máy · chờ chút"
            : p?.disconnected ||
                (isOpponent && state.opponentScreen === "disconnected")
              ? "Mất kết nối"
              : p?.connected
                ? portrait
                  ? displayName(p.profile) === portrait.name
                    ? portrait.name
                    : `${displayName(p.profile)} · ${portrait.name}`
                  : displayName(p.profile)
                : isOpponent
                  ? state.opponentScreen === "connected"
                    ? "Máy bạn đã vào · chờ điện thoại"
                    : "Chờ máy tính bạn bè…"
                  : "Đang chờ người chơi…";
        card.append(label, name);
        if (p?.connected && !p.disconnected) {
          if (portrait) {
            const img = document.createElement("img");
            img.src = `/portraits/${portrait.id}.png`;
            img.alt = portrait.name;
            card.prepend(img);
          }
          const steps = document.createElement("ol");
          steps.className = "seat-steps";
          const progress = [
            ["Đã vào", true],
            ["Vung thử", p.status.tested],
            ["Sẵn sàng", p.status.ready],
          ] as const;
          for (const [label, done] of progress) {
            const step = document.createElement("li");
            step.classList.toggle("done", !!done);
            step.textContent = `${done ? "✓" : "○"} ${label}`;
            steps.append(step);
          }
          card.append(steps);
        }
        return card;
      }),
    );
    if (game?.phase === "lobby" && session) clearSession();
    if (game) {
      phaseEndsAt =
        performance.now() +
        (game.phase === "countdown" ? game.countdownMs : game.waitMs);
      const profiles =
        game.kind !== "online"
          ? (game.kind === "local2"
              ? state.players
              : [state.players[game.soloSlot ?? 0]!]
            ).map((p) => p.profile)
          : game.side === 0
            ? [state.players[0]!.profile, state.opponent?.profile]
            : [state.opponent?.profile, state.players[0]!.profile];
      const restoringSession = gameId !== game.id;
      if (game.phase !== "lobby" && restoringSession) {
        session?.dispose();
        gameId = game.id;
        checkpointRallies = -1;
        checkpointAt = 0;
        appliedRevision = -1;
        start(
          game.kind !== "online"
            ? game.kind === "ai"
              ? { kind: "ai", level: game.level ?? "normal" }
              : { kind: game.kind }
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
            $(".game").dataset[side === 0 ? "nearCharacter" : "farCharacter"] =
              p.character;
            stage!.setCharacter(side, p.character);
          }
        });
        session.setNames(
          profiles.map((p, i) =>
            p ? displayName(p) : `Người chơi ${i + 1}`,
          ) as [string, string],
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
      clearSession();
    }
    renderLobby();
  }
  const connectedSlots = () =>
    phones.flatMap((p, slot) => (p?.connected ? [slot] : []));

  // ---- lobby ---------------------------------------------------------------

  function renderLobby() {
    const slots = connectedSlots();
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
    if (status.className !== "status bad") say("");
    renderSteps();
    renderCoach();
    updateModeOptions(
      $(".menu"),
      lobbyState,
      networkOnline && game?.phase === "lobby",
    );
    updatePause();
  }

  /**
   * The lesson for this room stays beside the QR from the moment the room opens
   * until play starts; once a phone is in, the QR shrinks to give it room.
   */
  let coachState: "off" | "loading" | "on" | "failed" = "off";
  function renderCoach() {
    const phoneIn =
      settings.mode === "online" || joinCode
        ? !!lobbyState?.players[0]?.connected
        : !!lobbyState?.players.some((p) => p.connected);
    const section = $(".room-coach");
    $(".lobby").classList.toggle("phone-in", phoneIn);
    section.hidden = !lobbyState || coachState === "failed";
    if (!lobbyState || coachState !== "off") return;
    coachState = "loading";
    const choice =
      settings.mode === "online" || joinCode
        ? "online"
        : settings.play === "ai" ||
            game?.kind === "ai" ||
            game?.kind === "practice"
          ? "ai"
          : "local2";
    import("../../games/pickleball/landing-coach")
      .then(({ mountRoomCoach }) => {
        mountRoomCoach(section, choice, () => {
          coachState = "failed";
          section.hidden = true;
        });
        if (coachState === "loading") coachState = "on";
      })
      .catch(() => {
        coachState = "failed";
        section.hidden = true;
      });
  }

  /** The checklist: what this room still needs, with the action for the current step. */
  function renderSteps() {
    const list = $(".room-steps");
    list.replaceChildren();
    const owner = settings.mode === "online" && !joinCode;
    const solo = game?.kind === "ai" || game?.kind === "practice";
    const showSteps = !!lobbyState && !(owner && solo);
    list.hidden = !showSteps;
    if (lobbyState && showSteps)
      for (const step of roomSteps(lobbyState)) {
        const item = document.createElement("li");
        item.className = step.done ? "done" : step.current ? "current" : "";
        if (step.current) item.setAttribute("aria-current", "step");
        const mark = document.createElement("span");
        mark.className = "mark";
        mark.textContent = step.done ? "✓" : step.current ? "●" : "○";
        item.append(mark, step.text);
        if (step.current && step.action === "copy-invite") {
          const copy = document.createElement("button");
          copy.dataset.act = "copy-invite";
          copy.textContent = "Sao chép link";
          item.append(copy);
          // While no friend has come, the owner can play the computer instead of waiting.
          if (networkOnline && !game && lobbyState.players[0]?.connected) {
            const solo = document.createElement("button");
            solo.className = "link";
            solo.dataset.act = "play-ai";
            solo.textContent = "Chưa thấy bạn? Đánh với máy trong lúc chờ";
            item.append(solo);
          }
        }
        list.append(item);
      }
    $(".solo-waiting").hidden = !(owner && solo && game?.phase === "lobby");
    const friend = lobbyState?.opponent;
    const friendName = friend?.connected
      ? displayName(friend.profile)
      : "Bạn của bạn";
    const them = friend?.connected ? friendName : "bạn ấy";
    const banner = $(".friend-banner");
    banner.hidden = !(
      owner &&
      solo &&
      lobbyState?.opponentScreen === "connected"
    );
    banner.querySelector("span")!.textContent =
      `${friendName} đã vào · đấu với ${them} sau trận này`;
    banner.querySelector("button")!.textContent = `Dừng để đấu với ${them}`;
  }

  // ---- starting and leaving a game ----------------------------------------

  function start(next: PlayMode) {
    mode = next;
    $(".view-choice").hidden = false;
    const normalView = $<HTMLOptionElement>('option[value="split"]');
    normalView.textContent = next.kind === "local2" ? "Chia đôi" : "Sau lưng";

    $<HTMLSelectElement>('[aria-label="Góc nhìn"]').value =
      next.kind === "local2" ? courtView : "split";
    stage ??= new Stage($<HTMLCanvasElement>("canvas"));
    $(".lobby").hidden = true;
    $(".game").hidden = false;
    session = new PickleballSession(stage, $(".hud"), next, {
      say: (slot, text) => toPhones({ k: "say", text }, slot),
      buzz: (slot, ms) => toPhones({ k: "buzz", ms }, slot),
      score: (text) => toPhones({ k: "score", text }),
      finished: toMenu,
    });
    if (next.kind === "local2") {
      stage.showCourt(courtView);
    }
    DEFAULT_CHARACTERS.forEach((id, side) => stage!.setCharacter(side, id));
    updatePause();
  }

  function toMenu() {
    if (game) conn.send({ type: "end-game" });
    clearSession();
  }
  function clearSession() {
    gameId = undefined;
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
    if (!session || !game) return;
    {
      const paused = !networkOnline || game.phase !== "playing";
      session.setPaused(paused);
      $(".paused").hidden = !paused;
      $(".hud").hidden = paused;
      $("[data-act=pause]").hidden = paused;
      const seconds = Math.ceil(
        Math.max(0, phaseEndsAt - performance.now()) / 1000,
      );
      $(".pause-actions").hidden = game.phase !== "paused";
      $("[data-act=resume]").hidden = !game.manualPause;
      $(".paused h2").textContent =
        game.phase === "countdown"
          ? `Bắt đầu trong ${Math.max(1, seconds)}`
          : "Tạm dừng";
      $(".paused p").textContent = !networkOnline
        ? "Máy tính mất kết nối. Đang nối lại…"
        : game.manualPause
          ? ""
          : game.phase === "countdown"
            ? "Cầm chắc điện thoại · chuẩn bị vào sân"
            : `Đang giữ điểm và vị trí · ${seconds} giây. Kiểm tra tay cầm rồi xác nhận Sẵn sàng trên điện thoại.`;
      $("[data-act=continue]").hidden =
        game.phase !== "paused" || !!game.manualPause || seconds > 0;
    }
  }
  $<HTMLSelectElement>('[aria-label="Góc nhìn"]').addEventListener(
    "change",
    (e) => {
      const view =
        (e.target as HTMLSelectElement).value === "side" ? "side" : "split";
      if (!mode) return;
      if (mode.kind !== "local2") {
        stage?.showCourt(
          view === "side"
            ? "side"
            : mode.kind === "online" && mode.side === 1
              ? "behind-1"
              : "behind-0",
        );
        return;
      }
      courtView = view;
      saveStored("court-view", view);
      stage?.showCourt(view);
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
    if (target.dataset.act === "copy-invite") return void copyInvite();
    if (target.dataset.act === "share-invite") {
      navigator
        .share?.({ title: "Motion Arcade", url: inviteUrl(hostCode!) })
        .catch(() => {});
      return;
    }
    if (target.dataset.act === "public") {
      conn.send({
        type: "set-visibility",
        visibility: (target as HTMLInputElement).checked ? "public" : "private",
      });
      return;
    }
    if (target.dataset.act === "play-ai") {
      conn.send({ type: "select-mode", kind: "ai", level: "normal" });
      return;
    }
    if (target.dataset.act === "wait-friend") {
      conn.send({ type: "end-game" });
      return;
    }
    if (target.dataset.act === "stop-for-friend") {
      toMenu();
      return;
    }
    if (
      target.dataset.act === "menu" &&
      confirm("Về phòng chờ và kết thúc trận này?")
    )
      toMenu();
    else if (target.dataset.act === "pause") conn.send({ type: "pause-game" });
    else if (target.dataset.act === "resume")
      conn.send({ type: "resume-game" });
    else if (target.dataset.act === "settings")
      $<HTMLDialogElement>(".settings").showModal();
    else if (target.dataset.act === "continue")
      conn.send({ type: "continue-wait" });
    else {
      const mode = selectMode(target);
      if (mode) conn.send(mode);
    }
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && game?.phase === "playing")
      conn.send({ type: "pause-game" });
  });

  // ---- phones --------------------------------------------------------------

  function onController(slot: number, msg: ControllerMsg) {
    const phone = phones[slot];
    if (!phone) return;
    if (
      session &&
      game?.soloSlot !== undefined &&
      slot !== game.soloSlot &&
      msg.k !== "pong"
    )
      return;
    if (session && mode?.kind === "online" && slot !== 0 && msg.k !== "pong")
      return;
    if (msg.k === "o") {
      phone.count++;
      session?.onOrientation(slot, msg.q);
    } else if (msg.k === "move") {
      session?.onMove(slot, msg.x, msg.y);
    } else if (msg.k === "pong") {
      phone.latency = (performance.now() - msg.t) / 2;
    } else if (msg.k === "swing") {
      if (session) return session.onSwing(slot, msg);
      sounds.swoosh(msg.power);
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
              settings: joinCode ? undefined : settings,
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

        if (msg.roomName) $(".room-title").textContent = msg.roomName;
        if (!joinCode || msg.pairCode) renderPairing(msg.code, msg.pairCode);
        if (joinCode && !joined && !hostCodeBeforeResume) {
          joined = true;
          conn.send({ type: "join-match", code: joinCode });
        }

        phones.length = 0;
        renderLobby();
      } else if (msg.type === "peer-joined") {
        phones[msg.slot] = { connected: true, rate: 0, count: 0 };
        renderLobby();
      } else if (msg.type === "peer-left") {
        if (phones[msg.slot]) phones[msg.slot].connected = false;
        renderLobby();
      } else if (msg.type === "opponent-left") {
        if (mode?.kind === "online") toMenu();
      } else if (msg.type === "from-opponent") {
        if (mode?.kind === "online") session?.onRemote(msg.data);
      } else if (msg.type === "error") {
        if (msg.reason === "session-expired") {
          returnToLobby("owner-timeout");
          return;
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

        if (msg.reason === "solo-unavailable")
          say("Đấu với máy và Tự tập cần đúng một điện thoại.", "bad");
        if (msg.reason === "match-not-found") returnToLobby("not-found");
        if (msg.reason === "room-ended") returnToLobby("ended");
        if (msg.reason === "match-full") returnToLobby("full");
      } else if (msg.type === "from-controller") {
        const data = parseControllerMsg(msg.data);
        if (data) onController(msg.slot, data);
      }
    },
    onClose() {
      networkOnline = false;
      session?.setPaused(true);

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
    if (session) stage?.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
