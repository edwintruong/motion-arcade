import {
  deviceOrientationToQuat,
  yawCalibration,
} from "../../shared/gestures/orientation";
import { SwingDetector, type DetectedSwing } from "../../shared/gestures/swing";
import { MovementDetector } from "../../shared/gestures/movement";
import { IDENTITY, mul, type Quat } from "../../shared/quat";

export interface SensorHandlers {
  onOrientation(q: Quat): void;
  onSwing(swing: DetectedSwing): void;
  onMove?(movement: { x: number; y: number }): void;
}

export type SensorStart = "ok" | "denied" | "unavailable";

type Permissioned = { requestPermission?: () => Promise<string> };

/** The phone's motion sensors, turned into calibrated orientation and swings. */
export class Sensors {
  private raw: Quat = IDENTITY;
  /** Recent raw orientations, so a swing can be aimed by where it started. */
  private history: { t: number; q: Quat }[] = [];
  private calibration: Quat | null = null;
  private detector = new SwingDetector();
  private lastSent = 0;
  private movement = new MovementDetector();
  private listeners?: AbortController;
  private sensitivity = 1;
  private leftHanded = false;
  private orientationAt = -Infinity;
  private motionAt = -Infinity;

  setSensitivity(value: number) {
    this.sensitivity = Math.max(0.6, Math.min(1.6, value));
  }
  healthy() {
    return (
      performance.now() - Math.min(this.orientationAt, this.motionAt) < 2000
    );
  }
  stop() {
    this.listeners?.abort();
    this.listeners = undefined;
    this.calibration = null;
    this.history = [];
    this.orientationAt = this.motionAt = -Infinity;
    this.detector = new SwingDetector({ leftHanded: this.leftHanded });
    this.movement = new MovementDetector();
  }

  constructor(private handlers: SensorHandlers) {}

  setLeftHanded(leftHanded: boolean) {
    this.leftHanded = leftHanded;
    this.detector.setLeftHanded(leftHanded);
  }

  /**
   * Whatever the phone pointed at `before` milliseconds ago becomes
   * "straight at the screen": a first swing is aimed where it started.
   */
  calibrate(before = 0) {
    if (!this.healthy()) return false;
    const at = performance.now() - before;
    const aimed =
      before > 0
        ? ([...this.history].reverse().find((h) => h.t <= at) ??
          this.history[0])
        : undefined;
    this.calibration = yawCalibration(aimed?.q ?? this.raw);
    if (!this.calibration) return false;
    this.movement.calibrate(this.current());
    this.handlers.onMove?.({ x: 0, y: 0 });
    return true;
  }

  /** Must be called from a tap: iOS only asks for permission then. */
  async start(): Promise<SensorStart> {
    this.stop();
    if (
      !window.isSecureContext ||
      !("DeviceMotionEvent" in window) ||
      !("DeviceOrientationEvent" in window)
    )
      return "unavailable";
    const listeners = new AbortController();
    this.listeners = listeners;
    const { signal } = listeners;
    try {
      // Request both synchronously in the tap's activation, before awaiting either.
      const permissions = [DeviceMotionEvent, DeviceOrientationEvent].map(
        (api) => {
          const permissioned = api as Permissioned;
          return permissioned.requestPermission
            ? permissioned.requestPermission.call(api)
            : Promise.resolve("granted");
        },
      );
      if (
        (await Promise.all(permissions)).some((result) => result !== "granted")
      )
        return "denied";
    } catch {
      return "denied";
    }

    if (signal.aborted) return "unavailable";
    const options = { signal };
    window.addEventListener(
      "deviceorientation",
      (e) => {
        if (e.alpha === null || e.beta === null || e.gamma === null) return;
        if (![e.alpha, e.beta, e.gamma].every(Number.isFinite)) return;
        this.orientationAt = performance.now();
        this.raw = deviceOrientationToQuat(e.alpha, e.beta, e.gamma);
        this.history.push({ t: this.orientationAt, q: this.raw });
        while (this.history[0]!.t < this.orientationAt - 1500)
          this.history.shift();

        const now = performance.now();
        if (now - this.lastSent < 33) return; // ~30 Hz is plenty for drawing
        this.lastSent = now;
        this.handlers.onOrientation(this.current());
        if (document.visibilityState === "visible")
          this.handlers.onMove?.(this.movement.update(this.current(), now));
      },
      options,
    );
    window.addEventListener(
      "devicemotion",
      (e) => {
        const r = e.rotationRate;
        if (!r || r.alpha === null || r.beta === null || r.gamma === null)
          return;
        if (![r.alpha, r.beta, r.gamma].every(Number.isFinite)) return;
        const now = performance.now();
        this.motionAt = now;
        const speed = Math.hypot(r.beta, r.gamma, r.alpha);
        this.movement.motion(speed, now);
        if (speed >= 180) this.handlers.onMove?.({ x: 0, y: 0 });
        if (document.visibilityState !== "visible") return;
        const a = e.acceleration; // Gravity-free; do not turn gravity into sideways motion.
        if (a && a.x !== null && a.y !== null && a.z !== null)
          this.movement.acceleration(this.current(), [a.x, a.y, a.z], now);
        const swing = this.detector.push({
          t: now,
          // The browser names rates by axis: beta = x, gamma = y, alpha = z.
          rate: [
            r.beta * this.sensitivity,
            r.gamma * this.sensitivity,
            r.alpha * this.sensitivity,
          ],
          q: this.current(),
        });
        if (swing) this.handlers.onSwing(swing);
      },
      options,
    );

    // Desktop browsers have the APIs but never fire them.
    await new Promise((r) => setTimeout(r, 1200));
    if (signal.aborted) return "unavailable";
    const ok = this.healthy();
    if (!ok) this.stop();
    return ok ? "ok" : "unavailable";
  }

  private current(): Quat {
    return this.calibration ? mul(this.calibration, this.raw) : this.raw;
  }
}
