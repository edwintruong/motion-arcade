import { guestProfile, rememberName, returnToLobby } from "../guest";
import type { GameInfo, LobbyState } from "../../shared/multiplayer";
import { CHARACTER_DESIGNS } from "../../shared/characters";
import {
  GENERIC_NAME,
  canReady,
  displayName,
  idleController,
  seatName as numberedSeat,
} from "../../shared/multiplayer";
import { readStored, saveStored } from "../storage";
import {
  ROOM_CODE_LENGTH,
  PAIR_CODE_LENGTH,
  isPairCode,
  type ErrorReason,
} from "../../shared/protocol";
import type { ControllerMsg, HostMsg } from "../../shared/messages";
import type { SwingKind } from "../../shared/gestures/swing";
import { connect, type Connection } from "../connection";
import { Sensors } from "./sensors";
import { modeLabel } from "../play-mode";
import { phoneHint } from "../room-steps";

const errorTitles: Partial<Record<ErrorReason, string>> = {
  "room-not-found": "Không tìm thấy phòng",
  "room-ended": "Phòng đã đóng",
  "room-full": "Phòng đã đầy",
  "pairing-required": "Cần QR trên máy tính của bạn",
};

const ERRORS: Partial<Record<ErrorReason, string>> = {
  "room-not-found":
    "Không có phòng nào dùng mã này. Kiểm tra lại mã trên máy tính.",
  "room-ended":
    "Máy tính đã đóng phòng này. Quét QR mới trên máy tính để vào lại.",
  "seat-taken": "Vị trí này đã có người. Chọn đúng vị trí trên máy tính.",
  "pairing-required":
    "Phòng này dùng QR riêng cho từng máy tính. Quét QR trên máy tính của bạn, hoặc bấm “Không quét được? Nhập mã” trên đó.",
  "already-in-room": "Hãy rời phòng hiện tại trước khi vào phòng khác.",
  "room-full": "Phòng này đã đủ điện thoại.",
  "bad-message": "Có lỗi xảy ra. Thử lại nhé.",
};
const KIND_NAMES: Record<SwingKind, string> = {
  forehand: "Thuận tay",
  backhand: "Trái tay",
  lob: "Lốp",
  smash: "Đập",
};

/** The phone: pairs with a room code, then becomes a motion controller. */
export function showController(app: HTMLElement) {
  app.className = "controller";
  app.innerHTML = `
    <h1>Motion Arcade</h1>
    <form data-screen="join">
      <label>Tên của bạn (không bắt buộc)<input name="guest" aria-label="Tên của bạn" maxlength="24" autocomplete="nickname" placeholder="Để trống cũng được"></label><p>Nhập mã đang hiện trên máy tính</p>
      <input name="code" maxlength="${PAIR_CODE_LENGTH}" autocomplete="off"
        autocapitalize="characters" spellcheck="false" aria-label="Mã phòng" />
      <button disabled>Vào phòng</button>
    </form>
    <section class="controller-settings" hidden>
      <p class="identity"></p>
      <p class="you-are">Bạn là <b></b> <button type="button" class="link" data-act="change-character">Đổi</button></p>
      <div class="character-grid">${CHARACTER_DESIGNS.map((c) => `<button data-character="${c.id}"><img src="/portraits/${c.id}.png" alt=""><span>${c.name}</span></button>`).join("")}</div>
      <details class="profile-options"><summary>⚙ Cài đặt</summary>
      <label>Tên người chơi<input aria-label="Tên người chơi" maxlength="24" /></label>
      <button data-act="input-settings" class="quiet">Đổi cách điều khiển</button>
      <button data-act="character-settings" class="quiet">Đổi nhân vật</button>
      <button data-act="recalibrate" class="quiet" hidden>Căn chỉnh lại</button>
      <label>Độ nhạy <input type="range" aria-label="Độ nhạy" min="0.6" max="1.6" step="0.1" value="1" /></label>
      <button data-act="hand" class="quiet"></button></details>
      <p class="readiness" aria-live="polite"></p>
      <p class="current-mode"></p>
      <div class="solo-choice" role="group" aria-label="Chơi một mình"><button type="button" data-solo="ai">Đấu với máy</button><button type="button" data-solo="practice">Tự tập</button></div>
      <button data-act="ready" disabled>Sẵn sàng</button>
    <section data-screen="enable" hidden>
      <details class="holding-guide"><summary>Cách cầm và căn chỉnh điện thoại</summary>
      <ol class="howto">
        <li>Cầm điện thoại như cán vợt, màn hình hướng sang bên, nắm thật chắc.</li>
        <li>Vung ngang để đánh, hất lên để lốp, chém xuống để đập.</li>
        <li>Dịch tay cầm điện thoại một đoạn ngắn sang trái/phải để chỉnh vị trí. Có thể hướng nhẹ đầu điện thoại; nhân vật vẫn tự chạy đón bóng, không cần đi lại trong phòng.</li>
        <li>Đứng xa người và đồ vật xung quanh.</li>
      </ol></details>
      <p class="sensor-help" role="status" hidden></p>
      <button data-act="enable">Bắt đầu</button>
      <button data-act="buttons" class="quiet">Dùng nút bấm</button>
    </section>
    <section data-screen="play" hidden>
      <p class="say"></p>
      <p class="last"></p>
      <div class="motion-feedback" aria-label="Điều khiển chuyển động">
        <span class="movement">Tự đón bóng</span>
        <div class="power"><i></i></div>
        <small>Dịch tay trái/phải để chỉnh vị trí · Không cần đi lại<br>Nhân vật luôn tự đón bóng<br>Vung nhẹ → bóng nhẹ · Vung nhanh → bóng mạnh</small>
      </div>
      <button data-act="choose-input" class="quiet">Đổi cách điều khiển</button>
      <button data-act="calibrate">Căn chỉnh</button>
    </section>
    <section data-screen="fallback" hidden>
      <p class="say"></p>
      <p class="why"></p>
      <button data-act="retry" class="quiet">Thử cảm biến lại</button>
      <div class="pads">
        <button data-swing="forehand">Thuận tay</button>
        <button data-swing="backhand">Trái tay</button>
        <button data-swing="lob">Lốp</button>
        <button data-swing="smash">Đập</button>
      </div>
    </section>
    </section>
    <section class="match-identity" hidden><strong></strong><span></span><output aria-label="Điểm số"></output></section>
    <section class="host-offline" role="status" hidden><h2>Máy tính mất kết nối</h2><p></p></section>
    <section class="room-error" role="alert" hidden><h2></h2><p></p>
      <button data-act="retry-code">Nhập mã khác</button><a href="/" class="back">Về trang chính</a>
    </section>
    <p class="waiting-turn" hidden>Đang có lượt chơi một người. Chờ về phòng chờ.</p>
    <strong class="countdown" role="status" hidden></strong>
    <button class="quiet" data-act="pause" hidden>Tạm dừng</button>
    <section class="phone-paused" hidden><h2>Đang tạm dừng</h2><button data-act="resume">Tiếp tục</button><button class="quiet" data-act="exit">Rời phòng</button></section>
    <button hidden class="leave-link" data-act="leave-room">Rời phòng</button><p class="status">Đang kết nối…</p>`;

  const $ = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel)!;

  const form = $<HTMLFormElement>("form");
  const input = $<HTMLInputElement>("input[name=code]");
  const joinButton = $<HTMLButtonElement>("form button");
  const status = $(".status");
  const say = (text: string, tone = "") => {
    status.textContent = text;
    status.className = `status ${tone}`;
  };
  const show = (screen: string) => {
    for (const el of app.querySelectorAll<HTMLElement>("[data-screen]"))
      el.hidden = el.dataset.screen !== screen;
  };

  let conn: Connection | undefined;
  let online = false;
  /** Where to return to after a reconnect: survives a page reload. */
  const cached = readStored("seat") as {
    code?: unknown;
    slot?: unknown;
    token?: unknown;
  } | null;
  let seat: { code: string; slot: number; token: string } | null =
    cached &&
    typeof cached.code === "string" &&
    (cached.slot === 0 || cached.slot === 1) &&
    typeof cached.token === "string"
      ? { code: cached.code, slot: cached.slot, token: cached.token }
      : null;
  const params = new URLSearchParams(location.search);
  const requestedCode = params.get("code");
  const linkCode = params.get("pair") || requestedCode;
  const requestedSlot =
    params.get("slot") === "1" ? 1 : params.get("slot") === "0" ? 0 : undefined;
  const requestedAnotherRoom =
    !!seat && !!requestedCode && seat.code !== requestedCode;
  const token = seat?.token ?? crypto.randomUUID();
  let profile = guestProfile();
  const guestInput = $<HTMLInputElement>("input[name=guest]");
  const guestName = readStored("guest-name", true);
  const rememberedName = typeof guestName === "string" ? guestName.trim() : "";
  guestInput.value = rememberedName;
  input.value = linkCode ?? "";
  let useLink = !!linkCode;
  let previewValid = !linkCode;
  let joining = false;
  app.classList.toggle("joining-room", !!linkCode);
  if (input.value) {
    input.hidden = true;
    $("form p").hidden = true;
  }
  // A QR or link goes straight in; the form is only for typing a code.
  form.hidden = useLink;
  if (useLink) say("Đang vào phòng…");
  let game: GameInfo | undefined;
  let lobbyState: LobbyState | undefined;
  let hostWaitUntil: number | undefined;
  let joinError = false;
  let countdownEnd = 0;
  const control = { ...idleController(), characterChosen: false };
  /** The character grid is open because the player asked to change. */
  let picking = false;
  let pairedToRoom = false;
  let sensorAttempt = 0;
  const nameInput = $<HTMLInputElement>('[aria-label="Tên người chơi"]');

  const sensitivityInput = $<HTMLInputElement>('[aria-label="Độ nhạy"]');
  nameInput.value = profile.name;

  sensitivityInput.value = String(profile.sensitivity);
  function renderSteps() {
    const sittingOut =
      game?.soloSlot !== undefined &&
      game.soloSlot !== seat?.slot &&
      game.phase !== "lobby";
    const phase = sittingOut ? undefined : game?.phase;
    $(".waiting-turn").hidden = !sittingOut;
    const countdown = phase === "countdown";
    const playing = phase === "playing";
    const paused = phase === "paused" && !!game?.manualPause;
    const hostAway = hostWaitUntil !== undefined;
    const available = pairedToRoom && online && !!lobbyState && !hostAway;
    const setup = available && !sittingOut && !countdown && !playing && !paused;
    $(".host-offline").hidden = !hostAway;
    updateHostWait();
    $(".match-identity").hidden = !(
      available &&
      playing &&
      control.input === "sensors"
    );
    // 0 pick a character, 1 start the controls, 2 swing once, 3 ready.
    const step =
      picking || !control.characterChosen
        ? 0
        : control.input === "none"
          ? 1
          : !canReady(control)
            ? 2
            : 3;
    app.classList.toggle("in-match", countdown || playing || paused);
    $(".controller-settings").hidden =
      !available || !(setup || countdown || playing);
    $(".character-grid").hidden = !setup || step !== 0;
    for (const section of [
      ".profile-options",
      ".identity",
      ".readiness",
      ".current-mode",
    ])
      $(section).hidden = !setup;
    $(".you-are").hidden = !setup || step === 0;
    $(".you-are b").textContent =
      CHARACTER_DESIGNS.find((c) => c.id === profile.character)?.name ?? "";
    for (const btn of app.querySelectorAll<HTMLButtonElement>(
      "[data-character]",
    )) {
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.character === profile.character),
      );
    }
    $(".current-mode").textContent = `Kiểu chơi · ${modeLabel(game)}`;
    // Playing alone: the phone can pick computer or practice before swinging to start.
    const solo = game?.kind === "ai" || game?.kind === "practice";
    $(".solo-choice").hidden = !(
      setup &&
      solo &&
      !control.ready &&
      game?.phase === "lobby" &&
      lobbyState?.modeSelector === seat?.slot
    );
    for (const btn of app.querySelectorAll<HTMLElement>("[data-solo]"))
      btn.setAttribute("aria-pressed", String(btn.dataset.solo === game?.kind));
    $("[data-act=recalibrate]").hidden = control.input !== "sensors";
    const ready = $<HTMLButtonElement>("[data-act=ready]");
    ready.hidden = !((setup && step === 3) || countdown);
    ready.disabled = !available || !canReady(control);
    ready.textContent = control.ready ? "Đã sẵn sàng · hủy" : "Sẵn sàng";
    $(".readiness").textContent = control.ready
      ? lobbyState
        ? phoneHint(lobbyState, seat?.slot ?? 0)
        : ""
      : step === 0
        ? "Chọn nhân vật của bạn."
        : step === 1
          ? "Bấm Bắt đầu rồi cho phép dùng cảm biến chuyển động."
          : step === 3
            ? cancelled
              ? "Bấm Sẵn sàng khi muốn chơi."
              : control.input === "buttons"
                ? "Bấm một nút đánh để sẵn sàng."
                : "Vung một cái để sẵn sàng."
            : control.input === "buttons"
              ? "Bấm một nút đánh thử để sẵn sàng."
              : "Chĩa điện thoại vào màn hình, vung một cái để sẵn sàng.";
    $("[data-act=leave-room]").hidden = !setup;
    $("[data-act=pause]").hidden = !(available && playing);
    $(".phone-paused").hidden = !(available && paused);
    $(".countdown").hidden = !(available && countdown);
    if (countdown) updateCountdown();
    if (pairedToRoom)
      show(
        available &&
          (playing ||
            // Until ready, the controls stay on screen: a swing or a tap is how to get ready.
            (setup &&
              (step === 1 || step === 2 || (step === 3 && !control.ready))))
          ? paired
          : "",
      );
  }
  function updateCountdown() {
    if (game?.phase === "countdown")
      $(".countdown").textContent = String(
        Math.max(1, Math.ceil((countdownEnd - performance.now()) / 1000)),
      );
  }
  function updateHostWait() {
    if (hostWaitUntil === undefined) return;
    const seconds = Math.max(
      0,
      Math.ceil((hostWaitUntil - performance.now()) / 1000),
    );
    $(".host-offline p").textContent = seconds
      ? `Đang giữ chỗ ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
      : "Đang chờ máy tính kết nối lại…";
  }
  setInterval(() => {
    updateCountdown();
    updateHostWait();
  }, 100);
  $("[data-act=retry-code]").onclick = () => {
    joinError = false;
    useLink = false;
    $(".room-error").hidden = true;
    input.value = "";
    input.hidden = false;
    previewValid = true;
    $("h1").textContent = "Motion Arcade";
    $("form p").hidden = false;
    form.hidden = false;
    show("join");
    refresh();
    input.focus();
  };
  function showRoomError(title: string, detail: string) {
    joinError = true;
    sensorAttempt++;
    sensors.stop();
    paired = "enable";
    Object.assign(control, idleController(), { characterChosen: false });
    $<HTMLButtonElement>("[data-act=enable]").disabled = false;
    $(".sensor-help").hidden = true;
    lobbyState = undefined;
    $(".match-identity output").textContent = "";
    pairedToRoom = false;
    game = undefined;
    hostWaitUntil = undefined;
    seat = null;
    saveStored("seat", null);
    show("");
    renderSteps();
    $(".room-error h2").textContent = title;
    $(".room-error p").textContent = detail;
    $(".room-error").hidden = false;
    say("");
  }
  $(".character-grid").addEventListener("click", (e) => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "button[data-character]",
    );
    if (!button || button.disabled) return;
    say("");
    profile.character = button.dataset.character!;
    saveStored("controller-profile", profile, true);
    control.characterChosen = true;
    picking = false;
    publishStatus();
  });
  $("[data-act=pause]").onclick = () => conn?.send({ type: "pause-game" });
  $("[data-act=resume]").onclick = () => conn?.send({ type: "resume-game" });
  $("[data-act=exit]").onclick = () => {
    if (confirm("Rời phòng và kết thúc lượt chơi?"))
      conn?.send({ type: "leave-room" });
  };
  function publishStatus() {
    control.ready = control.ready && canReady(control);
    renderSteps();
    if (online && pairedToRoom)
      conn?.send({
        type: "controller-status",
        profile,
        status: { ...control },
        modeId: game?.modeId,
      });
  }
  /** The player tapped "hủy": swinging should not make them ready again. */
  let cancelled = false;
  /**
   * A swing is the ready signal: the first test swing, and any swing in the
   * waiting room after readiness was lost (a new way of playing, a finished
   * match), unless the player has just cancelled.
   */
  function tested() {
    const first = !control.tested;
    control.tested = true;
    const readyAgain =
      !control.ready &&
      !cancelled &&
      (first || !game || game.phase === "lobby") &&
      canReady(control);
    if (readyAgain) control.ready = true;
    navigator.vibrate?.(25);
    if (first || readyAgain) publishStatus();
  }
  $("[data-act=ready]").addEventListener("click", () => {
    control.ready = !control.ready;
    cancelled = !control.ready;
    publishStatus();
  });
  $(".solo-choice").addEventListener("click", (event) => {
    const kind = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-solo]",
    )?.dataset.solo;
    if (kind !== "ai" && kind !== "practice") return;
    conn?.send({
      type: "select-mode",
      kind,
      level: kind === "ai" ? (game?.level ?? "normal") : undefined,
    });
  });
  for (const el of [nameInput, sensitivityInput])
    el.addEventListener("change", () => {
      rememberName(nameInput.value);
      profile = {
        ...profile,
        name: nameInput.value.trim() || "Người chơi",
        sensitivity: Number(sensitivityInput.value),
      };
      sensors.setSensitivity(profile.sensitivity);
      control.ready = false;
      saveStored("controller-profile", profile, true);
      publishStatus();
    });
  /** Which screen the phone is on once paired. */
  let paired: "enable" | "play" | "fallback" = "enable";
  const toHost = (data: ControllerMsg) => conn?.send({ type: "to-host", data });

  const sensors = new Sensors({
    onMove(movement) {
      if (!online || document.visibilityState !== "visible") return;
      toHost({ k: "move", ...movement });
      const { x, y } = movement;
      $(".movement").textContent =
        Math.hypot(x, y) < 0.08
          ? "Tự đón bóng"
          : `${y < -0.1 ? "↑ Tiến " : y > 0.1 ? "↓ Lùi " : ""}${x < -0.1 ? "← Trái" : x > 0.1 ? "→ Phải" : ""} · vẫn tự đón bóng`;
    },
    onOrientation: (q) => toHost({ k: "o", q }),
    onSwing(swing) {
      if (
        !online ||
        !pairedToRoom ||
        hostWaitUntil !== undefined ||
        control.input !== "sensors" ||
        document.hidden
      )
        return;
      if (!control.calibrated) {
        // Aim by where the phone pointed just before the swing began.
        control.calibrated = sensors.calibrate(500);
        if (!control.calibrated) return;
      }
      tested();
      toHost({ k: "swing", ...swing });
      $(".last").textContent =
        `${KIND_NAMES[swing.kind]} · lực ${Math.round(swing.power * 100)}%`;
      $(".motion-feedback .power i").style.width =
        `${Math.round(swing.power * 100)}%`;
    },
  });

  sensors.setSensitivity(profile.sensitivity);

  // --- pairing -----------------------------------------------------------
  const refresh = () => {
    joinButton.disabled =
      !online ||
      joinError ||
      !previewValid ||
      joining ||
      ![ROOM_CODE_LENGTH, PAIR_CODE_LENGTH].includes(input.value.trim().length);
  };
  input.addEventListener("input", refresh);
  guestInput.addEventListener("input", refresh);
  function joinRoom(c: Connection) {
    joining = true;
    refresh();
    say("Đang vào phòng…");
    const typed = guestInput.value.trim();
    if (typed) rememberName(typed);
    profile.name = typed || GENERIC_NAME;
    const code = input.value.trim().toUpperCase();
    if (isPairCode(code))
      c.send({ type: "pair-controller", code, token, profile });
    else
      c.send({ type: "join-room", code, slot: requestedSlot, token, profile });
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!joinButton.disabled && conn) joinRoom(conn);
  });

  // --- sensors -----------------------------------------------------------
  let wakeLock: { release(): Promise<void> } | undefined;
  const keepAwake = async () => {
    try {
      wakeLock = await (navigator as any).wakeLock?.request("screen");
    } catch {}
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      toHost({ k: "move", x: 0, y: 0 });
      control.ready = false;
      control.tested = false;
      control.calibrated = false;
      publishStatus();
      wakeLock?.release().catch(() => {});
    }
    if (document.visibilityState === "visible" && paired !== "enable")
      keepAwake();
  });

  function chooseInput() {
    sensorAttempt++;
    sensors.stop();
    paired = "enable";
    $<HTMLButtonElement>("[data-act=enable]").disabled = false;
    Object.assign(control, idleController(), {
      characterChosen: control.characterChosen,
    });
    publishStatus();
  }
  $("[data-act=input-settings]").onclick = () => {
    $<HTMLDetailsElement>(".profile-options").open = false;
    chooseInput();
  };
  const changeCharacter = () => {
    picking = true;
    control.ready = false;
    $<HTMLDetailsElement>(".profile-options").open = false;
    publishStatus();
  };
  $("[data-act=character-settings]").onclick = changeCharacter;
  $("[data-act=change-character]").onclick = changeCharacter;
  $("[data-act=retry]").addEventListener("click", chooseInput);
  $("[data-act=choose-input]").addEventListener("click", chooseInput);
  $("[data-act=enable]").addEventListener("click", async () => {
    $(".sensor-help").hidden = true;
    const attempt = ++sensorAttempt;
    const enable = $<HTMLButtonElement>("[data-act=enable]");
    enable.disabled = true;
    Object.assign(control, idleController(), {
      characterChosen: control.characterChosen,
    });
    publishStatus();
    say("Đang bật cảm biến…");
    const result = await sensors.start();
    if (attempt !== sensorAttempt) return;
    keepAwake();
    if (result === "ok") {
      paired = "play";
      control.input = "sensors";
    } else {
      enable.disabled = false;
      useButtons(
        result === "denied"
          ? "Chưa được cho phép dùng cảm biến, nên đang dùng nút bấm. Muốn vung thật: cho phép cảm biến trong cài đặt trang rồi bấm Thử cảm biến lại."
          : "Điện thoại chưa gửi được chuyển động (cần trang HTTPS, Safari trên iPhone hoặc Chrome trên Android), nên đang dùng nút bấm.",
      );
      say("");
      return;
    }
    enable.disabled = false;
    publishStatus();
    say("");
  });
  function useButtons(why = "Đang dùng nút bấm") {
    sensorAttempt++;
    $<HTMLButtonElement>("[data-act=enable]").disabled = false;
    sensors.stop();
    paired = "fallback";
    keepAwake();
    Object.assign(control, idleController(), {
      characterChosen: control.characterChosen,
      input: "buttons",
    });
    publishStatus();
    $(".why").textContent = why;
  }
  $("[data-act=buttons]").addEventListener("click", () => useButtons());
  const recalibrate = () => {
    control.calibrated = sensors.calibrate();
    $<HTMLDetailsElement>(".profile-options").open = false;
    publishStatus();
    navigator.vibrate?.(15);
  };
  $("[data-act=calibrate]").addEventListener("click", recalibrate);
  $("[data-act=recalibrate]").addEventListener("click", recalibrate);

  let leftHanded = profile.leftHanded;
  const handButton = $("[data-act=hand]");
  const applyHand = () => {
    sensors.setLeftHanded(leftHanded);
    handButton.textContent = leftHanded
      ? "Đang cầm tay trái · đổi sang tay phải"
      : "Đang cầm tay phải · đổi sang tay trái";
  };
  handButton.addEventListener("click", () => {
    leftHanded = !leftHanded;
    profile.leftHanded = leftHanded;
    saveStored("controller-profile", profile, true);
    control.ready = false;
    publishStatus();
    applyHand();
  });
  applyHand();

  for (const pad of app.querySelectorAll<HTMLElement>("[data-swing]"))
    pad.addEventListener("click", () => {
      if (!online || !pairedToRoom) return;
      tested();
      toHost({
        k: "swing",
        power: Math.min(1, 0.6 * profile.sensitivity),
        kind: pad.dataset.swing as SwingKind,
      });
    });

  setInterval(() => {
    if (control.input === "sensors" && !sensors.healthy()) {
      chooseInput();
      say(
        "Cảm biến tạm ngừng. Bật lại quyền nếu cần, căn chỉnh và thử vung trước khi tiếp tục.",
      );
    }
  }, 1000);
  screen.orientation?.addEventListener("change", () => {
    control.calibrated = false;
    control.ready = false;
    control.tested = false;
    publishStatus();
  });
  $("[data-act=leave-room]").addEventListener("click", () => {
    if (!confirm("Rời phòng và về sảnh?")) return;
    sensors.stop();
    conn?.send({ type: "leave-room" });
  });
  // --- network -----------------------------------------------------------
  conn = connect({
    onOpen(c) {
      online = true;
      if (joinError) return;
      if (seat) c.send({ type: "join-room", ...seat });
      else if (useLink) joinRoom(c);
      else say("");
      refresh();
    },
    onMessage(msg) {
      if (msg.type === "room-preview") {
        previewValid = true;
        $("h1").textContent = msg.name;
        say("");
        refresh();
        return;
      }
      if (msg.type === "room-closed") {
        sensors.stop();
        if (msg.reason === "left") returnToLobby(msg.reason);
        else showRoomError(errorTitles["room-ended"]!, ERRORS["room-ended"]!);
        return;
      }
      if (msg.type === "room-joined") {
        lobbyState = undefined;
        pairedToRoom = true;
        app.classList.remove("joining-room");
        $(".room-error").hidden = true;
        $("h1").textContent = "Motion Arcade";
        joining = false;
        seat = { code: msg.code, slot: msg.slot, token };
        if (msg.profile) {
          profile = {
            ...profile,
            name: msg.profile.name,
            character: msg.profile.character,
          };
          saveStored("controller-profile", profile, true);
          nameInput.value = profile.name;
        }
        $(".controller-settings").hidden = false;
        // The room already gave this phone a character nobody else has.
        control.characterChosen = true;
        picking = false;
        $(".identity").textContent =
          `Người chơi ${msg.slot + 1} · ${msg.slot === 0 ? "Cam" : "Xanh"} · Phòng ${msg.code}`;
        $(".identity").dataset.slot = String(msg.slot);
        control.ready = false;
        publishStatus();
        saveStored("seat", seat);

        say(
          requestedAnotherRoom
            ? `Bạn vẫn ở phòng ${msg.code}. Bấm Rời phòng trước khi vào phòng khác.`
            : `Đã kết nối phòng ${msg.code}`,
          "ok",
        );
      } else if (msg.type === "host-away") {
        control.ready = false;
        hostWaitUntil = performance.now() + 60_000;
        renderSteps();
      } else if (msg.type === "lobby-state") {
        const returningToLobby =
          game?.phase !== "lobby" && msg.state.game?.phase === "lobby";
        const modeChanged =
          game?.modeId !== msg.state.game?.modeId ||
          game?.kind !== msg.state.game?.kind ||
          game?.level !== msg.state.game?.level;
        game = msg.state.game;
        lobbyState = msg.state;
        hostWaitUntil =
          msg.state.hostWaitMs === undefined
            ? undefined
            : performance.now() + msg.state.hostWaitMs;
        const side =
          game?.kind === "online"
            ? game.side
            : game?.soloSlot === undefined
              ? seat?.slot
              : 0;
        $(".match-identity").dataset.side = String(side ?? 0);
        $(".match-identity span").textContent =
          side === 1 ? "Bên Xanh" : "Bên Cam";
        if (game?.phase === "countdown")
          countdownEnd = performance.now() + game.countdownMs;
        const others = [
          ...msg.state.players.filter((p) => p.slot !== seat?.slot),
          msg.state.opponent,
        ];
        for (const btn of app.querySelectorAll<HTMLButtonElement>(
          "[data-character]",
        )) {
          btn.disabled = others.some(
            (p) =>
              (p?.connected || p?.disconnected) &&
              p?.profile.character === btn.dataset.character,
          );
          btn.title = btn.disabled ? "Đã có người chọn" : "";
        }
        const own = msg.state.players[seat?.slot ?? 0];
        if (
          own &&
          (own.profile.name !== profile.name ||
            own.profile.character !== profile.character)
        ) {
          profile.name = own.profile.name;
          profile.character = own.profile.character;
          nameInput.value = profile.name;
          saveStored("controller-profile", profile, true);
        }
        $(".match-identity strong").textContent = displayName(profile);
        if (own) {
          const seatName = numberedSeat((seat?.slot ?? 0) + 1);
          $(".identity").textContent = [
            ...(own.profile.name === seatName ? [] : [own.profile.name]),
            seatName,
            `Phòng ${seat?.code ?? ""}`,
          ].join(" · ");
        }
        if (
          own &&
          !own.status.ready &&
          control.ready &&
          game?.phase !== "playing" &&
          (game?.phase === "paused" || !game || returningToLobby || modeChanged)
        )
          control.ready = false;
        if (returningToLobby || modeChanged) cancelled = false;
        renderSteps();
        if (msg.state.game?.phase === "playing") {
          $<HTMLDetailsElement>(".profile-options").open = false;
          app.scrollTop = 0;
        }
      } else if (msg.type === "peer-left") {
        showRoomError(
          "Phòng đã đóng",
          "Máy tính đã rời phòng. Quét QR mới trên máy tính để vào lại.",
        );
      } else if (msg.type === "error") {
        if (msg.reason === "character-taken") {
          picking = true;
          control.ready = false;
          say("Nhân vật này đã có người chọn. Hãy chọn nhân vật khác.", "bad");
          renderSteps();
          return;
        }
        joining = false;
        if (!pairedToRoom)
          showRoomError(
            errorTitles[msg.reason] ?? "Chưa vào được phòng",
            ERRORS[msg.reason] ?? "Kiểm tra mã trên máy tính rồi thử lại.",
          );
        else say(ERRORS[msg.reason] ?? "Có lỗi xảy ra. Thử lại nhé.", "bad");
      } else if (msg.type === "from-host") {
        const data = msg.data as HostMsg | null;
        if (typeof data !== "object" || data === null) return;
        if (data.k === "ping") toHost({ k: "pong", t: data.t });
        else if (data.k === "buzz")
          navigator.vibrate?.(Math.min(500, Number(data.ms) || 0));
        else if (data.k === "score" && typeof data.text === "string")
          $(".match-identity output").textContent = data.text.slice(0, 50);
        else if (data.k === "say")
          for (const el of app.querySelectorAll(".say"))
            el.textContent = String(data.text).slice(0, 200);
      }
    },
    onClose() {
      online = false;
      joining = false;
      pairedToRoom = false;
      lobbyState = undefined;
      game = undefined;
      previewValid = !useLink;
      control.ready = false;
      control.tested = false;
      control.calibrated = false;
      publishStatus();
      $(".movement").textContent = "Mất kết nối · dừng điều khiển";
      refresh();
      say("Mất kết nối. Đang nối lại…", "bad");
    },
  });
}
