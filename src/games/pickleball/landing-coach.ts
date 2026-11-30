import type { CharacterDesign } from "../../shared/characters";
import { mountCoach } from "../../client/coach/mount";
import {
  coachFor,
  roomCoachFor,
  pickleballCoach,
  rallyBall,
  rallyTiming,
  scanAt,
} from "./coach-script";

const paper = "#f7efe0";
const ink = "#263c39";
const green = "#32644b";

function text(
  ctx: CanvasRenderingContext2D,
  content: string,
  x: number,
  y: number,
  size: number,
  color = ink,
) {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px system-ui`;
  ctx.textAlign = "center";
  ctx.fillText(content, x, y);
}

function finder(row: number, col: number) {
  return (
    row === 0 ||
    row === 6 ||
    col === 0 ||
    col === 6 ||
    (row >= 2 && row <= 4 && col >= 2 && col <= 4)
  );
}

function drawCode(ctx: CanvasRenderingContext2D, flash: number) {
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(58, 68, 296, 296);
  ctx.strokeStyle = flash > 0 ? `rgba(54,156,107,${flash})` : "#d8c6ac";
  ctx.lineWidth = flash > 0 ? 9 : 3;
  ctx.strokeRect(58, 68, 296, 296);
  ctx.fillStyle = "#233b38";
  // Sample pattern with the positioning marks of a QR code and no encoded destination.
  for (let row = 0; row < 29; row++) {
    for (let col = 0; col < 29; col++) {
      const marked =
        row < 8 && col < 8
          ? row < 7 && col < 7 && finder(row, col)
          : row < 8 && col >= 21
            ? row < 7 && col > 21 && finder(row, col - 22)
            : row >= 21 && col < 8
              ? row > 21 && col < 7 && finder(row - 22, col)
              : ((row * 19 + col * 73) ^ (row * col * 11)) % 9 < 4;
      if (marked) ctx.fillRect(90 + col * 8, 100 + row * 8, 8, 8);
    }
  }
  text(ctx, "Quét để vào phòng", 546, 151, 32);
  text(ctx, "JZK8", 546, 240, 83, green);
  text(ctx, "Mã phòng", 546, 290, 29);
}

function drawInvite(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  text(ctx, "Mời bạn", 384, 120, 44);
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(110, 170, 548, 86);
  ctx.strokeStyle = "#d8c6ac";
  ctx.lineWidth = 3;
  ctx.strokeRect(110, 170, 548, 86);
  text(ctx, "🔗 Sao chép link mời", 384, 226, 36, green);
  text(ctx, "Bạn mở link trên máy tính", 384, 330, 30);
}

function drawScan(ctx: CanvasRenderingContext2D, phase: number) {
  ctx.fillStyle = "#203333";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.strokeStyle = "#a4ead4";
  ctx.lineWidth = 7;
  for (const [x, y, dx, dy] of [
    [25, 96, 1, 1],
    [141, 96, -1, 1],
    [25, 221, 1, -1],
    [141, 221, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x! + 20 * dx!, y!);
    ctx.lineTo(x!, y!);
    ctx.lineTo(x!, y! + 22 * dy!);
    ctx.stroke();
  }
  ctx.fillStyle = "#7dffd7";
  ctx.fillRect(29, 102 + phase * 109, 108, 5);
  text(ctx, "Quét QR", 83, 273, 28, "#fffdf6");
}

function hex(value: number) {
  return `#${value.toString(16).padStart(6, "0")}`;
}

function circle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawLobby(ctx: CanvasRenderingContext2D, character: CharacterDesign) {
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  text(ctx, "Phòng chờ", 384, 100, 58);
  ctx.fillStyle = "#fffdf6";
  ctx.beginPath();
  ctx.roundRect(85, 142, 598, 222, 35);
  ctx.fill();
  circle(ctx, 221, 253, 79, "#e1edda");
  ctx.save();
  ctx.beginPath();
  ctx.arc(221, 253, 79, 0, Math.PI * 2);
  ctx.clip();
  circle(ctx, 221, 329, 62, hex(character.shirt));
  circle(ctx, 221, 236, 50, hex(character.hair));
  circle(ctx, 221, 254, 44, hex(character.skin));
  circle(ctx, 205, 249, 4, ink);
  circle(ctx, 237, 249, 4, ink);
  if (character.hairstyle === "bear" || character.hairstyle === "bunny") {
    circle(ctx, 187, 203, 20, hex(character.shirt));
    circle(ctx, 255, 203, 20, hex(character.shirt));
  }
  ctx.restore();
  text(ctx, character.name, 470, 238, 54);
  text(ctx, "✓ Đã vào phòng", 470, 298, 33, green);
}

function drawRacketIcon(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(84, 144);
  ctx.rotate(0.5);
  ctx.fillStyle = green;
  ctx.beginPath();
  ctx.roundRect(-31, -48, 62, 75, 24);
  ctx.fill();
  ctx.fillRect(-9, 21, 18, 42);
  ctx.restore();
}

function courtPoint(x: number, depth: number) {
  return [
    82 + depth * 136 + x * (604 - depth * 272),
    385 - depth * 300,
  ] as const;
}

function courtPath(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
) {
  ctx.beginPath();
  ctx.moveTo(...points[0]!);
  for (const point of points.slice(1)) ctx.lineTo(...point);
}

function courtLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  d1: number,
  x2: number,
  d2: number,
) {
  courtPath(ctx, [courtPoint(x1, d1), courtPoint(x2, d2)]);
  ctx.stroke();
}

function drawCourt(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#203c39";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = "#ba825c";
  courtPath(ctx, [
    [32, 413],
    [736, 413],
    [577, 65],
    [191, 65],
  ]);
  ctx.fill();
  courtPath(ctx, [
    courtPoint(0, 0),
    courtPoint(1, 0),
    courtPoint(1, 1),
    courtPoint(0, 1),
  ]);
  ctx.closePath();
  ctx.fillStyle = "#347b84";
  ctx.fill();
  ctx.strokeStyle = "#fff5d9";
  ctx.lineWidth = 4;
  ctx.stroke();
  for (const depth of [0.31, 0.69]) courtLine(ctx, 0, depth, 1, depth);
  courtLine(ctx, 0.5, 0, 0.5, 0.31);
  courtLine(ctx, 0.5, 0.69, 0.5, 1);
}

function drawNet(ctx: CanvasRenderingContext2D) {
  const [left, baseline] = courtPoint(0, 0.5);
  const [right] = courtPoint(1, 0.5);
  ctx.fillStyle = "rgba(20,44,44,.62)";
  ctx.fillRect(left - 7, baseline - 37, right - left + 14, 36);
  ctx.strokeStyle = "#b5d2cd";
  ctx.lineWidth = 1.5;
  for (let x = left; x < right; x += 12) {
    courtPath(ctx, [
      [x, baseline],
      [x, baseline - 36],
    ]);
    ctx.stroke();
  }
  for (const y of [baseline, baseline - 12, baseline - 24]) {
    courtPath(ctx, [
      [left, y],
      [right, y],
    ]);
    ctx.stroke();
  }
  ctx.strokeStyle = "#fff9e5";
  ctx.lineWidth = 5;
  courtPath(ctx, [
    [left - 12, baseline - 36],
    [right + 12, baseline - 36],
  ]);
  ctx.stroke();
  ctx.fillStyle = "#eee6d3";
  ctx.fillRect(left - 13, baseline - 40, 8, 46);
  ctx.fillRect(right + 5, baseline - 40, 8, 46);
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  depth: number,
  shirt: string,
  reach: number,
) {
  const [left, foot] = courtPoint(x, depth);
  const scale = 1 - depth * 0.34;
  ctx.save();
  ctx.translate(left, foot);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(22,42,38,.35)";
  ctx.beginPath();
  ctx.ellipse(0, 1, 27, 8, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = "#202d39";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  courtPath(ctx, [
    [-13, -3],
    [-7, -30],
    [8, -30],
    [13, -3],
  ]);
  ctx.stroke();
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.roundRect(-21, -63, 42, 39, 12);
  ctx.fill();
  circle(ctx, 0, -74, 18, "#ecc7a0");
  ctx.strokeStyle = "#ecc7a0";
  ctx.lineWidth = 8;
  courtPath(ctx, [
    [16, -53],
    [27 + reach * 9, -44 - reach * 9],
  ]);
  ctx.stroke();
  ctx.save();
  ctx.translate(29 + reach * 16, -48 - reach * 12);
  ctx.rotate(-0.28 - reach * 0.43);
  ctx.fillStyle = "#ecce83";
  ctx.beginPath();
  ctx.roundRect(-8, -18, 16, 22, 5);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawRally(
  ctx: CanvasRenderingContext2D,
  at: number,
  character: CharacterDesign,
) {
  drawCourt(ctx);
  const reach = (hit: number) => Math.max(0, 1 - Math.abs(at - hit) / 0.4);
  drawPlayer(ctx, 0.64, 0.86, "#eaa685", reach(rallyTiming.reply));
  drawNet(ctx);
  const playerReach = Math.max(
    reach(rallyTiming.forehand),
    reach(rallyTiming.lob),
  );
  drawPlayer(
    ctx,
    0.31 + Math.min(0.18, Math.max(0, at - rallyTiming.reply) * 0.15),
    0.15,
    hex(character.shirt),
    playerReach,
  );

  for (const delay of [0.08, 0.04, 0]) {
    const ball = rallyBall(at - delay);
    const [x, y] = courtPoint(ball.x, ball.depth);
    const height = ball.height * 185;
    if (!delay) circle(ctx, x, y, 7, "rgba(18,43,42,.38)");
    circle(
      ctx,
      x,
      y - height,
      delay ? 6 : 12,
      delay ? "rgba(255,231,133,.43)" : "#fff08d",
    );
    if (!delay) circle(ctx, x - 2.5, y - height - 3.5, 3, "#fffce4");
  }
}

type Choice = Parameters<typeof coachFor>[0];
const layoutFor = (choice: Choice) =>
  choice === "online" ? "far" : choice === "local2" ? "together" : "single";

/** The lesson inside a room, for the way of playing that room was made for. */
export function mountRoomCoach(
  section: HTMLElement,
  choice: NonNullable<Choice>,
  onError: () => void,
) {
  const coach = mountLandingCoach(section, onError);
  coach.show(roomCoachFor(choice), layoutFor(choice));
  return coach.dispose;
}

export function mountLandingCoach(section: HTMLElement, onError: () => void) {
  const coach = mountCoach(
    section,
    {
      script: pickleballCoach,
      drawComputer(surface, frame, character) {
        const flash =
          frame.id === "scan" ? Math.max(0, 1 - (frame.at - scanAt) / 0.26) : 0;
        const activeFlash = frame.at >= scanAt ? flash : 0;
        const flashFrame = Math.round(activeFlash * 15);
        const rallyFrame =
          frame.computer === "court" ? Math.floor(frame.at * 30) : 0;
        surface.paint(
          `${frame.computer}:${flashFrame}:${rallyFrame}`,
          (ctx) => {
            if (frame.computer === "invite") {
              drawInvite(ctx);
              return;
            }
            if (frame.computer === "code") {
              drawCode(ctx, flashFrame / 15);
              return;
            }
            if (frame.computer === "lobby") {
              drawLobby(ctx, character);
              return;
            }
            drawRally(ctx, frame.at, character);
          },
        );
      },
      drawPhone(surface, frame) {
        const scanFrame =
          frame.phone === "scan"
            ? Math.min(24, Math.floor((frame.at / scanAt) * 24))
            : 0;
        surface.paint(`${frame.phone}:${scanFrame}`, (ctx) => {
          if (frame.phone === "scan") {
            drawScan(ctx, scanFrame / 24);
            return;
          }
          ctx.fillStyle = frame.phone === "dark" ? "#101820" : paper;
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          if (frame.phone === "joined") {
            text(ctx, "✓", 83, 154, 66, green);
            text(ctx, "Đã vào", 83, 215, 27);
            text(ctx, "phòng", 83, 248, 27);
          } else if (frame.phone === "ready") {
            drawRacketIcon(ctx);
            text(ctx, "Sẵn sàng", 83, 251, 28, green);
          }
        });
      },
    },
    onError,
  );
  return {
    dispose: coach.dispose,
    play: (choice?: Choice) =>
      coach.setScript(coachFor(choice), layoutFor(choice)),
    show: coach.setScript,
  };
}
