import {
  displayName,
  type LobbyPlayer,
  type LobbyState,
} from "../shared/multiplayer";

export interface RoomStep {
  /** What the step waits for: the phones scanning, the invite, or the readiness swing. */
  id:
    | "scan"
    | "scan-second"
    | "invite"
    | "friend-phone"
    | "ready"
    | "friend-ready";
  text: string;
  done: boolean;
  /** The first step that is not done yet. */
  current: boolean;
  /** A button shown on the step's line while it is current. */
  action?: "copy-invite";
  /** What a phone that is already ready is waiting for during this step. */
  wait?: string;
}

type Draft = Omit<RoomStep, "current">;

const ready = (p?: LobbyPlayer) => !!p?.connected && p.status.ready;

function drafts(state: LobbyState): Draft[] {
  const [own, second] = state.players;
  if (state.opponentScreen !== undefined) {
    const opponent = state.opponent;
    const friendIn = state.opponentScreen !== "waiting";
    if (state.guest) {
      const name = opponent?.connected
        ? displayName(opponent.profile)
        : "đối thủ";
      const busy = "Chủ phòng đang đánh với máy · chờ chút";
      return [
        {
          id: "scan",
          text: "Quét QR bằng điện thoại của bạn",
          done: !!own?.connected,
        },
        {
          id: "ready",
          text: "Vung thử trên điện thoại để sẵn sàng",
          done: ready(own),
        },
        state.opponentBusy
          ? { id: "friend-ready", text: busy, done: false, wait: `${busy}.` }
          : {
              id: "friend-ready",
              text: `Chờ ${name} sẵn sàng → bắt đầu`,
              done: ready(own) && ready(opponent),
              wait: `Chờ ${name} sẵn sàng.`,
            },
      ];
    }
    return [
      {
        id: "scan",
        text: "Quét QR bằng điện thoại của bạn",
        done: !!own?.connected,
      },
      {
        id: "invite",
        text: "Gửi link cho bạn",
        done: friendIn,
        action: "copy-invite",
        wait: "Chờ bạn của bạn mở link trên máy tính.",
      },
      {
        id: "friend-phone",
        text: "Bạn mở link trên máy tính, rồi quét QR của họ",
        done: friendIn && !!opponent?.connected,
        wait: "Chờ bạn của bạn quét QR trên máy tính của họ.",
      },
      {
        id: "ready",
        text: "Cả hai vung thử → bắt đầu",
        done: ready(own) && ready(opponent),
        wait: `Chờ ${opponent ? displayName(opponent.profile) : "bạn"} sẵn sàng.`,
      },
    ];
  }
  const kind = state.game?.kind;
  if (kind === "ai" || kind === "practice")
    return [
      {
        id: "scan",
        text: "Quét QR bằng điện thoại",
        done: state.players.some((p) => p.connected),
      },
      {
        id: "ready",
        text: "Vung thử trên điện thoại để sẵn sàng → bắt đầu",
        done: state.players.some(ready),
      },
    ];
  return [
    { id: "scan", text: "Người chơi 1 quét QR", done: !!own?.connected },
    {
      id: "scan-second",
      text: "Người chơi 2 quét cùng QR",
      done: !!second?.connected,
      wait: "Chờ người chơi 2 quét QR.",
    },
    {
      id: "ready",
      text: "Cả hai vung thử → bắt đầu",
      done: ready(own) && ready(second),
    },
  ];
}

/** The waiting room's checklist, for this room's way of playing. */
export function roomSteps(state: LobbyState): RoomStep[] {
  const list = drafts(state);
  const current = list.findIndex((step) => !step.done);
  return list.map((step, index) => ({ ...step, current: index === current }));
}

/** One line for a phone that has done its own part. */
export function phoneHint(state: LobbyState, ownSlot: number): string {
  const steps = roomSteps(state);
  const step = steps.find((s) => s.current);
  if (!step) return "Sắp bắt đầu…";
  // Once everyone is in, name whoever still has to swing.
  if (step.wait && step.id !== "ready") return step.wait;
  const other = [
    ...state.players.filter((p) => p.slot !== ownSlot && p.connected),
    ...(state.opponent?.connected ? [state.opponent] : []),
  ].find((p) => !p.status.ready);
  return other ? `Chờ ${displayName(other.profile)} sẵn sàng.` : "Sắp bắt đầu…";
}
