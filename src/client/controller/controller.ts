import { guestProfile, rememberName, returnToLobby } from "../guest";
import { mountHelp } from "../help";
import { CHARACTER_DESIGNS } from "../../shared/characters";
import {
  canReady,
  defaultProfile,
  idleController,
  parseProfile,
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

const ERRORS: Partial<Record<ErrorReason, string>> = {
  "room-not-found": "Không tìm thấy phòng. Kiểm tra lại mã trên máy tính.",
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
      <button disabled>Vào phòng</button>
    </form>
    <section class="controller-settings" hidden>
      <p class="identity"></p>
      <details class="profile-options" open><summary>Tùy chỉnh tay cầm</summary>
      <label>Tên người chơi<input aria-label="Tên người chơi" maxlength="24" /></label>
      <label>Nhân vật<select aria-label="Nhân vật">${CHARACTER_DESIGNS.map((c) => `<option value="${c.id}">${c.name}</option>`).join("")}</select></label>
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
    <button class="quiet" data-act="leave-room">Rời phòng · về sảnh</button><p class="status">Đang kết nối…</p>`;

  const $ = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
  mountHelp(app, "controller", true);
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
  const pairCode = params.get("pair");
  const requestedSlot =
    params.get("slot") === "1" ? 1 : params.get("slot") === "0" ? 0 : undefined;
  const requestedAnotherRoom =
    !!seat && !!requestedCode && seat.code !== requestedCode;
  const token = seat?.token ?? crypto.randomUUID();
  let profile = guestProfile();
  const guestInput = $<HTMLInputElement>("input[name=guest]");
  const guestName = readStored("guest-name", true);
  guestInput.value = typeof guestName === "string" ? guestName : "";
  input.value = pairCode ?? requestedCode ?? "";
  const control = idleController();
  let pairedToRoom = false;
  let sensorAttempt = 0;
  const nameInput = $<HTMLInputElement>('[aria-label="Tên người chơi"]');
  const characterInput = $<HTMLSelectElement>('[aria-label="Nhân vật"]');
  const sensitivityInput = $<HTMLInputElement>('[aria-label="Độ nhạy"]');
  nameInput.value = profile.name;
  characterInput.value = profile.character;
  sensitivityInput.value = String(profile.sensitivity);
  function publishStatus() {
    control.ready = control.ready && canReady(control);
    $<HTMLButtonElement>("[data-act=ready]").disabled =
      !online || !pairedToRoom || !canReady(control);
    $("[data-act=ready]").textContent = control.ready
      ? "Đã sẵn sàng · hủy"
      : "Sẵn sàng";
    $(".readiness").textContent = control.ready
      ? "Đã sẵn sàng · chờ người còn lại"
      : control.input === "none"
        ? "Chọn cách điều khiển."
        : control.input === "sensors" && !control.calibrated
          ? "Chĩa vào màn hình rồi bấm Căn chỉnh."
          : !control.tested
            ? "Thử một cú đánh trước khi sẵn sàng."
            : "Tay cầm đã kiểm tra · bấm Sẵn sàng.";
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
      publishStatus();
    }
  }
  $("[data-act=ready]").addEventListener("click", () => {
    control.ready = !control.ready;
    publishStatus();
  });
  for (const el of [nameInput, characterInput, sensitivityInput])
    el.addEventListener("change", () => {
      rememberName(nameInput.value);
      profile = {
        ...profile,
        name: nameInput.value.trim() || "Người chơi",
        character: characterInput.value,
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
      tested();
      toHost({ k: "swing", ...swing });
      navigator.vibrate?.(25);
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
      !guestInput.value.trim() ||
      ![ROOM_CODE_LENGTH, PAIR_CODE_LENGTH].includes(input.value.trim().length);
  };
  input.addEventListener("input", refresh);
  guestInput.addEventListener("input", refresh);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (joinButton.disabled) return;
    say("Đang vào phòng…");
    rememberName(guestInput.value);
    profile.name = guestInput.value.trim();
    if (isPairCode(input.value))
      conn!.send({ type: "pair-controller", code: input.value, token });
    else
      conn!.send({
        type: "join-room",
        code: input.value,
        slot: requestedSlot,
        token,
        profile,
      });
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
    show(paired);
    $<HTMLButtonElement>("[data-act=enable]").disabled = false;
    Object.assign(control, idleController());
    publishStatus();
  }
  $("[data-act=retry]").addEventListener("click", chooseInput);
  $("[data-act=choose-input]").addEventListener("click", chooseInput);
  $("[data-act=enable]").addEventListener("click", async () => {
    const attempt = ++sensorAttempt;
    const enable = $<HTMLButtonElement>("[data-act=enable]");
    enable.disabled = true;
    Object.assign(control, idleController());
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
    show(paired);
    enable.disabled = false;
    publishStatus();
    say("");
  });
  $("[data-act=buttons]").addEventListener("click", () => {
    sensorAttempt++;
    $<HTMLButtonElement>("[data-act=enable]").disabled = false;
    sensors.stop();
    paired = "fallback";
    show(paired);
    keepAwake();
    Object.assign(control, idleController(), { input: "buttons" });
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
      else if (pairCode && guestInput.value.trim())
        c.send({ type: "pair-controller", code: pairCode, token });
      else if (requestedCode && guestInput.value.trim())
        c.send({
          type: "join-room",
          code: requestedCode,
          slot: requestedSlot,
          profile,
          token,
        });
      else say("");
      refresh();
    },
    onMessage(msg) {
      if (msg.type === "room-closed") {
        sensors.stop();
        returnToLobby(msg.reason);
        return;
      }
      if (msg.type === "room-joined") {
        pairedToRoom = true;
        seat = { code: msg.code, slot: msg.slot, token };
        if (msg.profile) {
          profile = {
            ...profile,
            name: msg.profile.name,
            character: msg.profile.character,
          };
          saveStored("controller-profile", profile, true);
          nameInput.value = profile.name;
          characterInput.value = profile.character;
        }
        $(".controller-settings").hidden = false;
        $(".identity").textContent =
          `Người chơi ${msg.slot + 1} · ${msg.slot === 0 ? "Cam" : "Xanh"} · Phòng ${msg.code}`;
        $(".identity").dataset.slot = String(msg.slot);
        control.ready = false;
        publishStatus();
        saveStored("seat", seat);
        show(paired);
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
        const own = msg.state.players[seat?.slot ?? 0];
        if (own && own.profile.name !== profile.name) {
          profile.name = own.profile.name;
          nameInput.value = profile.name;
          saveStored("controller-profile", profile, true);
        }
        if (own)
          $(".identity").textContent =
            `${own.profile.name} · Người chơi ${(seat?.slot ?? 0) + 1} · Phòng ${seat?.code ?? ""}`;
        if (own && !own.status.ready && control.ready) {
          control.ready = false;
          publishStatus();
        }
        if (msg.state.game?.phase === "playing") {
          $(".readiness").textContent = "Đang trong trận";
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
        if (seat) {
          // The room we tried to return to is gone.
          seat = null;
          sessionStorage.removeItem("seat");
          show("join");
        }
        say(ERRORS[msg.reason] ?? "Có lỗi xảy ra. Thử lại nhé.", "bad");
        input.select();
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
