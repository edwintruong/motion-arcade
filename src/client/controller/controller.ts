import { guestProfile, rememberName, returnToLobby } from "../guest";
import type { GameInfo } from "../../shared/multiplayer";
import { CHARACTER_DESIGNS } from "../../shared/characters";
import { canReady, idleController } from "../../shared/multiplayer";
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

const ERRORS: Partial<Record<ErrorReason, string>> = {
  "room-not-found": "Phòng đã đóng. Kiểm tra lại mã trên máy tính.",
  "seat-taken": "Vị trí này đã có người. Chọn đúng vị trí trên máy tính.",
  "pairing-required": "Dùng mã ghép cá nhân trên máy tính của bạn (8 ký tự).",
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
      <label>Tên của bạn<input name="guest" aria-label="Tên của bạn" required maxlength="24" autocomplete="nickname"></label><p>Nhập mã phòng hoặc mã ghép cá nhân đang hiện trên máy tính</p>
      <input name="code" maxlength="${PAIR_CODE_LENGTH}" autocomplete="off"
        autocapitalize="characters" spellcheck="false" aria-label="Mã phòng" />
      <button disabled>Vào sân</button>
    </form>
    <section class="controller-settings" hidden>
      <p class="identity"></p>
      <ol class="steps"><li>Nhân vật</li><li>Điều khiển</li><li>Vung thử</li><li>Sẵn sàng</li></ol>
      <div class="character-grid">${CHARACTER_DESIGNS.map((c) => `<button data-character="${c.id}"><img src="/portraits/${c.id}.png" alt=""><span>${c.name}</span></button>`).join("")}</div>
      <details class="profile-options"><summary>⚙ Cài đặt</summary>
      <label>Tên người chơi<input aria-label="Tên người chơi" maxlength="24" /></label>
      <button data-act="input-settings" class="quiet">Đổi cách điều khiển</button>
      <button data-act="character-settings" class="quiet">Đổi nhân vật</button>
      <label>Độ nhạy <input type="range" aria-label="Độ nhạy" min="0.6" max="1.6" step="0.1" value="1" /></label>
      <button data-act="hand" class="quiet"></button></details>
      <p class="readiness" aria-live="polite">Chọn cách điều khiển và thử một cú đánh.</p>
      <button data-act="ready" disabled>Sẵn sàng</button>
    </section>
    <section data-screen="enable" hidden>
      <p>Điện thoại sẽ là cây vợt của bạn.</p>
      <details class="holding-guide"><summary>Cách cầm và căn chỉnh điện thoại</summary>
      <ol class="howto">
        <li>Cầm điện thoại như cán vợt, màn hình hướng sang bên, nắm thật chắc.</li>
        <li>Chĩa đầu điện thoại vào màn hình máy tính rồi bấm <b>Căn chỉnh</b>.</li>
        <li>Vung ngang để đánh, hất lên để lốp, chém xuống để đập.</li>
        <li>Dịch tay cầm điện thoại một đoạn ngắn sang trái/phải để chỉnh vị trí. Có thể hướng nhẹ đầu điện thoại; nhân vật vẫn tự chạy đón bóng, không cần đi lại trong phòng.</li>
        <li>Đứng xa người và đồ vật xung quanh.</li>
      </ol></details>
      <p class="sensor-help">Dùng HTTPS. Trên iPhone, mở bằng Safari và chọn Cho phép khi được hỏi. Android: mở bằng Chrome.</p>
      <button data-act="enable">Bật cảm biến chuyển động</button>
      <button data-act="buttons" class="quiet">Dùng nút bấm</button>
    </section>
    <section data-screen="play" hidden>
      <p class="seat"></p>
      <p class="say"></p>
      <p class="last"></p>
      <div class="motion-feedback" aria-label="Điều khiển chuyển động">
        <span class="movement">Tự đón bóng</span>
        <div class="power"><i></i></div>
        <small>Dịch tay trái/phải để chỉnh vị trí · Không cần đi lại<br>Nhân vật luôn tự đón bóng<br>Vung nhẹ → bóng nhẹ · Vung nhanh → bóng mạnh</small>
      </div>
      <button data-act="choose-input" class="quiet">Đổi cách điều khiển</button>
      <button data-act="calibrate">Căn chỉnh<small>Chĩa điện thoại vào màn hình rồi bấm</small></button>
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
    <p class="waiting-turn" hidden>Đang có lượt chơi một người. Chờ về phòng chờ.</p>
    <strong class="countdown" role="status" hidden></strong>
    <button data-act="pause" aria-label="Tạm dừng" hidden>⏸</button>
    <section class="phone-paused" hidden><h2>Đang tạm dừng</h2><button data-act="resume">Tiếp tục</button><button data-act="exit">Rời phòng</button></section>
    <a href="/" class="back" hidden>Về sảnh</a>
    <button hidden class="quiet" data-act="leave-room">Rời phòng · về sảnh</button><p class="status">Đang kết nối…</p>`;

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
  guestInput.value = typeof guestName === "string" ? guestName : "";
  input.value = linkCode ?? "";
  let previewValid = !linkCode;
  let joining = false;
  if (input.value) {
    input.hidden = true;
    $("form p").hidden = true;
  }
  if (!guestInput.value) guestInput.focus();
  let game: GameInfo | undefined;
  let countdownEnd = 0;
  const control = idleController();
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
    const setup =
      pairedToRoom && !sittingOut && !countdown && !playing && !paused;
    const step = !control.characterChosen
      ? 0
      : control.input === "none"
        ? 1
        : !canReady(control)
          ? 2
          : 3;
    app.classList.toggle("in-match", countdown || playing || paused);
    $(".controller-settings").hidden = !setup && !countdown;
    $(".character-grid").hidden = !setup || step !== 0;
    for (const section of [
      ".steps",
      ".profile-options",
      ".identity",
      ".readiness",
    ])
      $(section).hidden = !setup;
    app.querySelectorAll(".steps li").forEach((el, index) => {
      el.className =
        index < step || control.ready
          ? "done"
          : index === step
            ? "current"
            : "";
      if (index === step) el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
    });
    for (const btn of app.querySelectorAll<HTMLButtonElement>(
      "[data-character]",
    ))
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.character === profile.character),
      );
    const ready = $<HTMLButtonElement>("[data-act=ready]");
    ready.hidden = !((setup && step === 3) || countdown);
    ready.disabled = !online || !pairedToRoom || !canReady(control);
    ready.textContent = control.ready ? "Đã sẵn sàng · hủy" : "Sẵn sàng";
    $(".readiness").textContent = control.ready
      ? "Đã sẵn sàng · chờ bắt đầu"
      : step === 0
        ? "Chọn nhân vật của bạn."
        : step === 1
          ? "Chọn cách điều khiển."
          : step === 3
            ? "Tốt lắm! Bấm Sẵn sàng."
            : control.input === "sensors" && !control.calibrated
              ? "Chĩa vào màn hình rồi bấm Căn chỉnh."
              : control.input === "buttons"
                ? "Bấm thử một cú đánh."
                : "Vung thử một lần.";
    $("[data-act=leave-room]").hidden = !setup;
    $("[data-act=pause]").hidden = !playing;
    $(".phone-paused").hidden = !paused;
    $(".countdown").hidden = !countdown;
    if (countdown) updateCountdown();
    if (pairedToRoom)
      show(playing || (setup && (step === 1 || step === 2)) ? paired : "");
  }
  function updateCountdown() {
    if (game?.phase === "countdown")
      $(".countdown").textContent = String(
        Math.max(1, Math.ceil((countdownEnd - performance.now()) / 1000)),
      );
  }
  setInterval(updateCountdown, 100);
  $(".character-grid").addEventListener("click", (e) => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "button[data-character]",
    );
    if (!button || button.disabled) return;
    say("");
    profile.character = button.dataset.character!;
    saveStored("controller-profile", profile, true);
    control.characterChosen = true;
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
      });
  }
  function tested() {
    if (!control.tested) {
      control.tested = true;
      navigator.vibrate?.(25);
      publishStatus();
    }
  }
  $("[data-act=ready]").addEventListener("click", () => {
    control.ready = !control.ready;
    publishStatus();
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
        control.input !== "sensors" ||
        document.hidden
      )
        return;
      if (!control.calibrated) return;
      if (!control.tested) tested();
      else navigator.vibrate?.(25);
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
      !previewValid ||
      joining ||
      !guestInput.value.trim() ||
      ![ROOM_CODE_LENGTH, PAIR_CODE_LENGTH].includes(input.value.trim().length);
  };
  input.addEventListener("input", refresh);
  guestInput.addEventListener("input", refresh);
  function joinRoom(c: Connection) {
    joining = true;
    refresh();
    say("Đang vào phòng…");
    rememberName(guestInput.value);
    profile.name = guestInput.value.trim();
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
  $("[data-act=character-settings]").onclick = () => {
    control.characterChosen = false;
    $<HTMLDetailsElement>(".profile-options").open = false;
    chooseInput();
  };
  $("[data-act=retry]").addEventListener("click", chooseInput);
  $("[data-act=choose-input]").addEventListener("click", chooseInput);
  $("[data-act=enable]").addEventListener("click", async () => {
    const attempt = ++sensorAttempt;
    const enable = $<HTMLButtonElement>("[data-act=enable]");
    enable.disabled = true;
    Object.assign(control, idleController(), {
      characterChosen: control.characterChosen,
    });
    publishStatus();
    say("Đang bật cảm biến…");
    const result = await sensors.start();
    if (attempt !== sensorAttempt) {
      sensors.stop();
      return;
    }
    keepAwake();
    if (result === "ok") {
      paired = "play";
      control.input = "sensors";
    } else {
      paired = "enable";
      $(".sensor-help").textContent =
        result === "denied"
          ? "Chưa được cấp quyền. Kiểm tra quyền của trang trong trình duyệt rồi thử lại; hoặc chọn Dùng nút bấm."
          : "Chưa nhận đủ hướng và chuyển động. Kiểm tra HTTPS, mở bằng Safari trên iPhone hoặc Chrome trên Android; thử lại hoặc chọn Dùng nút bấm.";
    }
    enable.disabled = false;
    publishStatus();
    say("");
  });
  $("[data-act=buttons]").addEventListener("click", () => {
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
    $(".why").textContent = "Đang dùng nút bấm";
  });
  $("[data-act=calibrate]").addEventListener("click", () => {
    control.calibrated = sensors.calibrate();
    control.ready = false;
    control.tested = false;
    publishStatus();
    navigator.vibrate?.(15);
  });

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
    sensors.stop();
    conn?.send({ type: "leave-room" });
  });
  // --- network -----------------------------------------------------------
  conn = connect({
    onOpen(c) {
      online = true;
      if (seat) c.send({ type: "join-room", ...seat });
      else if (linkCode && guestInput.value.trim()) joinRoom(c);
      else if (linkCode) c.send({ type: "lookup-room", code: linkCode });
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
        returnToLobby(msg.reason);
        return;
      }
      if (msg.type === "room-joined") {
        pairedToRoom = true;
        $(".back").hidden = true;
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
        $(".identity").textContent =
          `Người chơi ${msg.slot + 1} · ${msg.slot === 0 ? "Cam" : "Xanh"} · Phòng ${msg.code}`;
        $(".identity").dataset.slot = String(msg.slot);
        control.ready = false;
        publishStatus();
        saveStored("seat", seat);
        $(".seat").textContent = `Bạn là Người chơi ${msg.slot + 1}`;
        say(
          requestedAnotherRoom
            ? `Bạn vẫn ở phòng ${msg.code}. Bấm Rời phòng trước khi vào phòng khác.`
            : `Đã kết nối phòng ${msg.code}`,
          "ok",
        );
      } else if (msg.type === "host-away") {
        control.ready = false;
        publishStatus();
        say("Máy tính mất kết nối · đang giữ vị trí trong 60 giây.");
      } else if (msg.type === "lobby-state") {
        const returningToLobby =
          game?.phase !== "lobby" && msg.state.game?.phase === "lobby";
        game = msg.state.game;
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
        if (own)
          $(".identity").textContent =
            `${own.profile.name} · Người chơi ${(seat?.slot ?? 0) + 1} · Phòng ${seat?.code ?? ""}`;
        if (
          own &&
          !own.status.ready &&
          control.ready &&
          game?.phase !== "playing" &&
          (game?.phase === "paused" || !game || returningToLobby)
        )
          control.ready = false;
        renderSteps();
        if (msg.state.game?.phase === "playing") {
          $<HTMLDetailsElement>(".profile-options").open = false;
          app.scrollTop = 0;
        }
      } else if (msg.type === "peer-left") {
        // The computer closed the room.
        seat = null;
        pairedToRoom = false;
        $(".controller-settings").hidden = true;
        sessionStorage.removeItem("seat");
        show("join");
        say("Máy tính đã rời phòng. Nhập mã phòng mới.", "bad");
      } else if (msg.type === "error") {
        if (msg.reason === "character-taken") {
          Object.assign(control, idleController(), { characterChosen: false });
          paired = "enable";
          sensors.stop();
          say("Nhân vật này đã có người chọn. Hãy chọn nhân vật khác.", "bad");
          renderSteps();
          return;
        }
        joining = false;
        if (seat && !pairedToRoom) {
          // The room we tried to return to is gone.
          seat = null;
          sessionStorage.removeItem("seat");
          show("join");
        }
        if (linkCode && !pairedToRoom) {
          previewValid = false;
          form.hidden = true;
        }
        refresh();
        say(ERRORS[msg.reason] ?? "Có lỗi xảy ra. Thử lại nhé.", "bad");
        $(".back").hidden = false;
        if (!input.hidden) input.select();
      } else if (msg.type === "from-host") {
        const data = msg.data as HostMsg | null;
        if (typeof data !== "object" || data === null) return;
        if (data.k === "ping") toHost({ k: "pong", t: data.t });
        else if (data.k === "buzz")
          navigator.vibrate?.(Math.min(500, Number(data.ms) || 0));
        else if (data.k === "say")
          for (const el of app.querySelectorAll(".say"))
            el.textContent = String(data.text).slice(0, 200);
      }
    },
    onClose() {
      online = false;
      joining = false;
      pairedToRoom = false;
      game = undefined;
      previewValid = !linkCode;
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
