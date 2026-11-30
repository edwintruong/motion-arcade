import * as THREE from "three";
import {
  CHARACTER_DESIGNS,
  type CharacterDesign,
} from "../../shared/characters";
import { disposeCharacter, makeCharacter } from "../host/characters";
import { sample, type CoachScript } from "./timeline";

export interface ScreenSurface {
  paint(key: string, draw: (context: CanvasRenderingContext2D) => void): void;
}

/** Who is in the picture: one player, a friend far away, or two side by side. */
export type CoachLayout = "single" | "far" | "together";

export interface CoachVisuals<C, P, E> {
  /** The script shown first; the scene itself never reads it. */
  script: CoachScript<C, P, E>;
  drawComputer(
    surface: ScreenSurface,
    frame: ReturnType<typeof sample<C, P, E>>,
    character: CharacterDesign,
  ): void;
  drawPhone(
    surface: ScreenSurface,
    frame: ReturnType<typeof sample<C, P, E>>,
  ): void;
}

function screenSurface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is unavailable");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  let lastKey: string | undefined;
  return {
    texture,
    paint(key: string, draw: (context: CanvasRenderingContext2D) => void) {
      if (lastKey === key) return;
      context.clearRect(0, 0, width, height);
      draw(context);
      texture.needsUpdate = true;
      lastKey = key;
    },
  };
}

function box(width: number, height: number, depth: number, color: number) {
  return new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color, roughness: 0.84 }),
  );
}

export function createCoachScene<C, P, E>(visuals: CoachVisuals<C, P, E>) {
  const computer = screenSurface(768, 432);
  const phone = screenSurface(166, 340);
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "low-power",
  });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9efe1);
  scene.fog = new THREE.Fog(0xe9efe1, 12, 24);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48),
    new THREE.MeshStandardMaterial({ color: 0xdde5cf, roughness: 1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(new THREE.HemisphereLight(0xfff7eb, 0xbfb8a1, 2.1));
  const key = new THREE.DirectionalLight(0xfff2d9, 2.3);
  key.position.set(-3, 6, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.normalBias = 0.025;
  scene.add(key);

  function makeDesk() {
    const desk = new THREE.Group();
    const tabletop = box(3.08, 0.105, 0.86, 0xce9b66);
    tabletop.position.y = 0.75;
    tabletop.castShadow = true;
    tabletop.receiveShadow = true;
    desk.add(tabletop);
    for (const x of [-1.42, 1.42]) {
      for (const z of [-0.32, 0.32]) {
        const leg = box(0.11, 0.71, 0.11, 0xa97250);
        leg.position.set(x, 0.35, z);
        leg.castShadow = true;
        desk.add(leg);
      }
    }
    const stand = box(0.12, 0.29, 0.12, 0x273346);
    stand.position.set(0, 0.96, -0.16);
    const base = box(0.69, 0.05, 0.35, 0x273346);
    base.position.set(0, 0.824, -0.08);
    const monitor = box(2.91, 1.66, 0.105, 0x223044);
    monitor.position.set(0, 1.78, -0.18);
    monitor.castShadow = true;
    // Every computer shows the same match, so the screens share one picture.
    const display = new THREE.Mesh(
      new THREE.PlaneGeometry(2.78, 1.56375),
      new THREE.MeshBasicMaterial({ map: computer.texture, toneMapped: false }),
    );
    display.position.set(0, 1.8, -0.126);
    desk.add(stand, base, monitor, display);
    return desk;
  }
  const desk = makeDesk();
  desk.position.set(1.23, 0, -0.82);
  desk.rotation.y = -0.25;
  scene.add(desk);

  const overlay: THREE.Material[] = [];
  const outline = new THREE.LineBasicMaterial({
    color: 0xc6fff0,
    transparent: true,
    depthWrite: false,
  });
  /** A player holding a phone, its paddle drawn as a see-through outline. */
  function makePlayer(id: string) {
    const character = makeCharacter(id, {
      heldItem: "phone",
      bendableLegs: true,
    });
    character.setHeldItem("phone", { overlayPaddle: true });
    if (character.phoneScreen) {
      const material = character.phoneScreen.material;
      material.map = phone.texture;
      material.color.setHex(0xffffff);
      material.toneMapped = false;
    }
    character.paddle.traverse((object) => {
      object.castShadow = false;
      if (!(
        object instanceof THREE.Mesh &&
        object.material instanceof THREE.MeshStandardMaterial
      ))
        return;
      const material = object.material;
      material.transparent = true;
      material.depthWrite = false;
      material.color.setHex(0x88dbc4);
      overlay.push(material);
    });
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(character.paddleRim.geometry),
      outline,
    );
    edges.renderOrder = 1;
    character.paddleRim.add(edges);
    return character;
  }
  const pick = Math.floor(Math.random() * CHARACTER_DESIGNS.length);
  const design = CHARACTER_DESIGNS[pick]!;
  const friendDesign =
    CHARACTER_DESIGNS[(pick + 3) % CHARACTER_DESIGNS.length]!;
  const character = makePlayer(design.id);
  character.root.rotation.y = -0.88;
  scene.add(character.root);

  // The second player, and for far-apart play their own desk behind a wall.
  const friend = makePlayer(friendDesign.id);
  scene.add(friend.root);
  const farPlace = new THREE.Group();
  const farDesk = makeDesk();
  farDesk.position.set(5.3, 0, -4.1);
  farDesk.rotation.y = -0.25;
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.1, 7),
    new THREE.MeshStandardMaterial({
      color: 0xf3ead8,
      roughness: 0.9,
      transparent: true,
      opacity: 0.6,
    }),
  );
  wall.position.set(2.95, 0.55, -1.2);
  wall.rotation.y = -0.25;
  wall.castShadow = true;
  farPlace.add(farDesk, wall);
  scene.add(farPlace);
  const players = [character, friend];
  let layout: CoachLayout = "single";
  function setLayout(next: CoachLayout) {
    layout = next;
    friend.root.visible = next !== "single";
    farPlace.visible = next === "far";
    if (next === "far") {
      friend.root.position.set(3.75, 0, -2.75);
      friend.root.rotation.y = -0.88;
    } else {
      friend.root.position.set(-0.35, 0, 0.95);
      friend.root.rotation.y = -0.7;
    }
  }
  setLayout("single");

  const camera = new THREE.PerspectiveCamera(30, 2, 0.1, 35);
  return {
    canvas,
    resize(width: number, height: number) {
      camera.aspect = width / height;
      camera.fov = THREE.MathUtils.radToDeg(
        2 *
          Math.atan(
            Math.tan(THREE.MathUtils.degToRad(14)) *
              Math.max(1, 1.85 / camera.aspect),
          ),
      );
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    },
    render(frame: ReturnType<typeof sample<C, P, E>>) {
      const { pose } = frame;
      for (const player of players) {
        if (!player.root.visible) continue;
        player.torso.rotation.set(pose.torsoX, pose.torsoY, 0);
        player.shoulder.rotation.set(
          pose.shoulderX,
          pose.shoulderY,
          pose.shoulderZ,
        );
        player.elbow.rotation.x = pose.elbowX;
        player.hand.rotation.set(pose.wristX, pose.wristY, pose.wristZ);
        player.face.rotation.set(pose.headX, pose.headY, 0);
        player.freeShoulder.rotation.x = pose.freeArmX;
        player.legs[0]!.rotation.x = pose.leftLegX;
        player.legs[1]!.rotation.x = pose.rightLegX;
        player.knees[0]!.rotation.x = pose.leftKneeX;
        player.knees[1]!.rotation.x = pose.rightKneeX;
        player.paddle.visible = pose.paddleOpacity > 0;
      }
      character.root.position.set(-1.63 + pose.rootX, pose.rootY, 0.62);
      if (layout === "together")
        friend.root.position.set(-0.35 + pose.rootX, pose.rootY, 0.95);
      else if (layout === "far")
        friend.root.position.set(3.75 + pose.rootX, pose.rootY, -2.75);
      for (const material of overlay) material.opacity = pose.paddleOpacity;
      outline.opacity = Math.min(1, pose.paddleOpacity * 1.8);
      visuals.drawComputer(computer, frame, design);
      visuals.drawPhone(phone, frame);
      const sway = Math.sin(frame.progress * Math.PI * 2) * 0.025;
      if (layout === "far") {
        camera.position.set(-2.2 + sway, 4.4, 11.2);
        camera.lookAt(2.3, 1.0, -1.9);
      } else {
        camera.position.set(-3.42 + sway, 2.75, 6.45);
        camera.lookAt(0.22, 1.23, -0.19);
      }
      renderer.render(scene, camera);
    },
    setLayout,
    dispose() {
      for (const player of players) {
        scene.remove(player.root);
        disposeCharacter(player);
      }
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of materials) material.dispose();
      });
      key.shadow.dispose();
      computer.texture.dispose();
      phone.texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
