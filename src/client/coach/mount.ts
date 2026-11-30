import { createCoachScene, type CoachLayout, type CoachVisuals } from "./scene";
import { advance, sample, seek, type CoachScript } from "./timeline";

export function mountCoach<C, P, E>(
  section: HTMLElement,
  visuals: CoachVisuals<C, P, E>,
  onError: () => void,
) {
  const viewport = section.querySelector<HTMLElement>(".coach-viewport")!;
  const caption = section.querySelector<HTMLElement>(".coach-caption")!;
  const controls = section.querySelector<HTMLElement>(".coach-controls")!;
  let script = visuals.script;
  const scene = createCoachScene(visuals);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  // The whole script stays readable beside the picture; the scene playing is marked.
  let dots: HTMLButtonElement[] = [];
  const steps = document.createElement("ol");
  steps.className = "coach-steps";
  function makeDots() {
    dots = script.map((scene, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "coach-dot";
      dot.setAttribute("aria-label", `Bước ${index + 1}: ${scene.caption}`);
      const number = document.createElement("span");
      number.className = "coach-number";
      number.textContent = String(index + 1);
      const text = document.createElement("span");
      text.textContent = scene.caption;
      dot.append(number, text);
      dot.addEventListener("click", () => navigate(index), options);
      return dot;
    });
    steps.replaceChildren(
      ...dots.map((dot) => {
        const item = document.createElement("li");
        item.append(dot);
        return item;
      }),
    );
  }
  makeDots();
  const pause = document.createElement("button");
  pause.type = "button";
  pause.className = "quiet coach-pause";
  controls.replaceChildren(steps, pause);
  viewport.replaceChildren(scene.canvas);

  let playback = { time: 0, paused: false };
  let frame = sample(script, playback.time);
  let request: number | undefined;
  let last: number | undefined;
  let visible = false;
  let disposed = false;
  let selected = -1;
  let drawnAt: number | undefined;
  let width = 0;
  let height = 0;

  function updateControls() {
    if (selected !== frame.index) {
      dots[selected]?.removeAttribute("aria-current");
      dots[frame.index]!.setAttribute("aria-current", "step");
      caption.textContent = frame.caption;
      selected = frame.index;
    }
    pause.hidden = motion.matches;
    pause.textContent = playback.paused ? "Chạy tiếp" : "Tạm dừng";
  }

  function stop() {
    if (request !== undefined) cancelAnimationFrame(request);
    request = undefined;
    last = undefined;
  }

  function draw() {
    if (drawnAt === playback.time || !width || !height) return;
    try {
      scene.render(frame);
      drawnAt = playback.time;
    } catch {
      fail();
    }
  }

  function synchronize() {
    stop();
    updateControls();
    if (!visible || document.hidden || disposed) return;
    draw();
    if (!motion.matches && !playback.paused && !disposed)
      request = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    request = undefined;
    const next = advance(
      script,
      playback,
      last === undefined ? 0 : Math.min(0.1, (now - last) / 1000),
    );
    last = now;
    playback.time = next.time;
    frame = next.frame;
    if (selected !== frame.index) updateControls();
    draw();
    if (!disposed) request = requestAnimationFrame(tick);
  }

  function navigate(index: number) {
    playback.time = seek(script, index, motion.matches);
    frame = sample(script, playback.time);
    synchronize();
  }

  pause.addEventListener(
    "click",
    () => {
      playback.paused = !playback.paused;
      synchronize();
    },
    options,
  );
  motion.addEventListener("change", () => navigate(frame.index), options);
  document.addEventListener("visibilitychange", synchronize, options);
  scene.canvas.addEventListener("webglcontextlost", fail, options);

  const intersection = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? false;
    synchronize();
  });
  intersection.observe(viewport);

  const resize = new ResizeObserver((entries) => {
    const rect = entries[0]?.contentRect;
    if (!rect || !rect.width || !rect.height) return;
    if (width === rect.width && height === rect.height) return;
    width = rect.width;
    height = rect.height;
    drawnAt = undefined;
    scene.resize(width, height);
    synchronize();
  });
  resize.observe(viewport);
  navigate(0);

  /** Shows another script from its first step, keeping the scene. */
  function setScript(next: CoachScript<C, P, E>, layout: CoachLayout) {
    if (next === script || disposed) return;
    scene.setLayout(layout);
    script = next;
    selected = -1;
    drawnAt = undefined;
    makeDots();
    navigate(0);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    intersection.disconnect();
    resize.disconnect();
    listeners.abort();
    scene.dispose();
    controls.replaceChildren();
  }

  function fail() {
    dispose();
    onError();
  }

  return { dispose, setScript };
}
