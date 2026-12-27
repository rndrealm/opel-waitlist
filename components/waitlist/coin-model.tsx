"use client";

import { Canvas, useFrame, useLoader, useThree, type RootState } from "@react-three/fiber";
import {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  type PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  TextureLoader,
  Vector3,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { introPlaying, revealPage } from "@/lib/intro";
import { CASE, CaseModel, PACK, poseBud, poseCase, reflect, smooth } from "./case-model";

const COIN_PX = 98;
/** Middle of the coin, and of the bud it becomes, from the top of the page. Matches the still images in coin.tsx. */
const homeCentre = (pageHeight: number) => Math.min(140, pageHeight * 0.18);
/** The model has a radius of 1, so this many world units make one CSS pixel. */
const PX = 2 / COIN_PX;

const CAMERA_Z = 11.6;

/** Resting pose, matched to dime.png so the swap from image to model is not noticeable. */
const REST = { pitch: -0.1, yaw: 0.58 };

/**
 * How far the coin has turned, in degrees, after each digit: a full code is one full
 * turn. Steps are uneven so the coin never stops edge-on, where it is only a sliver.
 */
const TURN_STOPS = [0, 35, 65, 95, 155, 185, 212, 240, 270, 360];
/** Lower damping = more wobble. */
const SPRING = { stiffness: 120, damping: 15 };
/**
 * Complete code: in the header, the coin becomes the bud, `px` tall (at most `share` of the page).
 * Matches the still image in coin.tsx.
 */
const REWARD = { seconds: 1.9, px: 160, share: 0.2 };

/**
 * Page intro: the coin flies in, then from `merge` on it becomes the speaker of the bud. `fill` is the starting size relative to the shorter side of the screen
 * (under 1 keeps the whole coin visible),
 * `hold` the beat before it moves, `reveal` when the page starts to appear (seconds).
 */
const INTRO = {
  seconds: 3.6,
  hold: 0.2,
  spin: 1.2,
  travel: 3.6,
  merge: 0.95,
  reveal: 2.8,
  fill: 0.85,
  turns: 1,
  skipSpeed: 4,
};

/**
 * The left earbud, in metres. `grille` is the centre of the speaker, the circle the coin turns into:
 * the bud is scaled so that circle is exactly the size of the coin.
 */
const BUD = { grille: new Vector3(0, 0.007455, 0.0102), radius: 0.003463, top: 0.013894, height: 0.02774, yaw: 0.5 };
const BUD_SCALE = 1 / BUD.radius;
/** Puts the centre of the speaker at the centre of the coin. */
const BUD_OFFSET = BUD.grille.clone().multiplyScalar(-BUD_SCALE);
/** The speaker is the other side of the coin. How far the coin settles into the bud as it flips over. */
const SPEAKER_PARTS = ["speaker_grille_L", "speaker_backing_L"];
const FLIP_DEPTH = -0.19;
/** Turning point, in coin radii: the middle of the bud, so it stays centred as it turns. */
const BUD_PIVOT_Z = -0.0055 * BUD_SCALE;

/** Enter: the coin leaves the bud (`release`, a share of the time), then flies to the header with a full turn. */
const DOCK = { seconds: 1.7, release: 0.6, fly: 0.35, turns: 1 };

/**
 * Sent: the buds go into their case in the middle of the page (`centre`, a share of its height). `px` is the
 * width of the case, at most `wide` / `tall` of the page. The camera steps back, as the case is much bigger than a coin.
 */
const STAGE = { px: 440, wide: 0.8, tall: 0.5, centre: 0.47, camera: 90, rewind: 5 };

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
/** Smooth 0 → 1 as `x` goes from `a` to `b`. */
const ease = (x: number, a = 0, b = 1) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

type Props = {
  digits: number;
  /** The code is complete: turn the coin into the bud. */
  rewarded: boolean;
  /** The details are sent: put the buds in their case. */
  packed: boolean;
  landing: boolean;
  /** Element the bud fills while `landing`. */
  landingSlot: RefObject<HTMLElement | null>;
  /** Called once the coin can be drawn; returns whether to play the intro. */
  onReady: (introMs: number) => boolean;
};

export default function CoinModel(props: Props) {
  return (
    <ImageFallback>
      <Canvas
        dpr={[1, 2]}
        // Only draws while the coin is moving; Dime requests the frames it needs.
        frameloop="demand"
        camera={{ position: [0, 0, CAMERA_Z] }}
        style={{ pointerEvents: "none" }}
        gl={{ toneMapping: NeutralToneMapping }}
        onCreated={addReflections}
      >
        <Suspense fallback={null}>
          <Dime {...props} />
        </Suspense>
      </Canvas>
    </ImageFallback>
  );
}

function Dime({ digits, rewarded, packed, landing, landingSlot, onReady }: Props) {
  const { scene } = useLoader(GLTFLoader, "/dime.glb", (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const { body, speaker, twin } = useBud();
  const invalidate = useThree((state) => state.invalidate);
  // Load the case while the details are filled in, then keep it: a restart plays the scene backwards.
  const [caseWanted, setCaseWanted] = useState(rewarded);
  if (rewarded && !caseWanted) setCaseWanted(true);
  const unit = useRef<Group>(null);
  const budRef = useRef<Group>(null);
  const flip = useRef<Group>(null);
  const speakerRef = useRef<Group>(null);
  const pose = useRef<Group>(null);
  const twinRef = useRef<Group>(null);
  const box = useRef<Group>(null);
  const motion = useRef({
    angle: 0,
    velocity: 0,
    reward: rewarded ? 1 : 0,
    frames: 0,
    intro: INTRO.seconds,
    skipped: false,
    dock: landing ? 0 : 1,
    pack: 0,
  });

  // Wake the render loop whenever there is something new to animate.
  useEffect(() => invalidate(), [invalidate, digits, rewarded, packed, landing]);

  useFrame(({ camera, size, gl }, delta) => {
    if (!pose.current || !unit.current || !budRef.current || !flip.current || !speakerRef.current) return;
    const m = motion.current;
    // Clamp: the first frame after a pause reports the whole pause as its delta.
    const dt = Math.min(delta, 1 / 30);

    // The first frame uploads textures; report ready once it has been drawn.
    if (m.frames < 2 && ++m.frames === 2) {
      if (onReady(INTRO.seconds * 2000)) m.intro = 0;
    } else if (m.intro < INTRO.seconds) {
      // The page was revealed early (click or key): hurry home.
      if (m.intro < INTRO.reveal && !introPlaying()) m.skipped = true;
      m.intro = Math.min(m.intro + dt * (m.skipped ? INTRO.skipSpeed : 1), INTRO.seconds);
      if (m.intro >= INTRO.reveal) revealPage();
    }
    const t = Math.min(m.intro / INTRO.spin, 1);
    const move = Math.max(0, (Math.min(m.intro, INTRO.travel) - INTRO.hold) / (INTRO.travel - INTRO.hold));
    const arrived = 1 - (1 - move * move) ** 3; // gentle start, long settle
    const spin = (1 - t * t * (3 - 2 * t)) * INTRO.turns * Math.PI * 2;
    const fill = (Math.min(size.width, size.height) * INTRO.fill) / COIN_PX;

    // Where the coin lives right now: the landing slot, the header, or on its way between them.
    m.dock = Math.min(Math.max(m.dock + (landing ? -dt : dt) / DOCK.seconds, 0), 1);
    const docking = m.dock !== (landing ? 0 : 1);
    const docked = ease(m.dock, DOCK.fly);

    // On the way back to the landing screen the bud stays whole, then hands over to the landing one.
    if (m.dock === 0) m.reward = 0;
    else if (!landing) m.reward = clamp01(m.reward + (rewarded ? dt : -dt) / REWARD.seconds);
    const rewarding = !landing && m.reward !== (rewarded ? 1 : 0);
    const reward = ease(m.reward, 0, 0.7);
    const budPx = Math.min(REWARD.px, size.height * REWARD.share);
    // The speaker sits above the middle of the bud: move up by that much so the bud ends up centred.
    const headerY = homeCentre(size.height) - (0.5 - (BUD.top - BUD.grille.y) / BUD.height) * budPx * reward;
    const headerScale = 1 + ((2 * BUD.radius * budPx) / BUD.height / COIN_PX - 1) * reward;

    let homeY = headerY;
    let homeScale = headerScale;
    if (docked < 1 && landingSlot.current) {
      const slot = landingSlot.current.getBoundingClientRect();
      const perMetre = slot.height / BUD.height;
      const slotY = slot.top - gl.domElement.getBoundingClientRect().top + (BUD.top - BUD.grille.y) * perMetre;
      const slotScale = (2 * BUD.radius * perMetre) / COIN_PX;
      homeY = slotY + (headerY - slotY) * docked;
      homeScale = slotScale + (headerScale - slotScale) * docked;
    }

    // How far the coin has become the bud: the bud grows out from behind it, the coin
    // flips over in its socket to show the speaker, then the whole bud turns to its resting angle.
    const merged = Math.max(
      Math.min(clamp01((m.intro - INTRO.merge) / (INTRO.seconds - INTRO.merge)), 1 - m.dock / DOCK.release),
      clamp01((m.reward - 0.15) / 0.85),
    );
    const grown = ease(merged, 0, 0.36);
    const flipped = ease(merged, 0.34, 0.72);
    const budYaw = ease(merged, 0.62, 1) * BUD.yaw;
    flip.current.rotation.y = flipped * Math.PI;
    flip.current.position.z = flipped * FLIP_DEPTH;
    speakerRef.current.visible = flipped > 0;
    budRef.current.visible = grown > 0;
    budRef.current.scale.setScalar(Math.max(grown, 0.001));
    // Kept behind the coin until it is big enough to show around it.
    budRef.current.position.z = -0.5 * (1 - grown);
    unit.current.rotation.set(0, budYaw, 0);
    unit.current.position.set(-Math.sin(budYaw) * BUD_PIVOT_Z, 0, (1 - Math.cos(budYaw)) * BUD_PIVOT_Z);
    // In the bud the coin faces straight ahead; in the header it rests at an angle.
    const coinFront = Math.max(docked * (1 - ease(m.reward, 0, 0.3)), 1 - ease(m.intro, INTRO.hold, INTRO.spin));
    const dockSpin = ease(m.dock, DOCK.release - 0.05) * DOCK.turns * Math.PI * 2;

    // Into the case. Waits for the case to load; plays back quickly when the flow is restarted.
    if (packed && box.current) m.pack = Math.min(m.pack + dt, PACK.seconds);
    else if (!packed) m.pack = Math.max(m.pack - dt * STAGE.rewind, 0);
    const packing = m.pack !== (packed ? PACK.seconds : 0) && box.current !== null;
    const staged = smooth(m.pack, PACK.travel);
    const casePx = Math.min(STAGE.px, size.width * STAGE.wide, size.height * STAGE.tall);
    const stageScale = (casePx / (CASE.width * BUD_SCALE)) * PX;
    if (twinRef.current) {
      twinRef.current.visible = m.pack > PACK.pair[0];
      twinRef.current.scale.setScalar(Math.max(smooth(m.pack, [PACK.pair[0], PACK.pair[0] + 0.5]), 0.001));
      twinRef.current.position.copy(unit.current.position).setZ(unit.current.position.z - 6);
      twinRef.current.quaternion.copy(unit.current.quaternion);
    }
    if (box.current) {
      poseCase(box.current, m.pack, BUD_SCALE);
      if (m.pack > 0) {
        poseBud(unit.current, box.current, m.pack, BUD_SCALE, BUD.grille, "left");
        if (twinRef.current) poseBud(twinRef.current, box.current, m.pack, BUD_SCALE, BUD.grille, "right");
      }
    }

    frameCoin(camera as PerspectiveCamera, size, {
      scale: homeScale * (fill / homeScale) ** (1 - arrived) * (stageScale / homeScale) ** staged,
      y: size.height / 2 + (homeY + (size.height * STAGE.centre - homeY) * staged - size.height / 2) * arrived,
      distance: CAMERA_Z * (STAGE.camera / CAMERA_Z) ** staged,
    });

    const target = (-TURN_STOPS[digits] * Math.PI) / 180;
    // Hidden inside the bud: go straight to the new angle instead of unwinding the last code.
    if (!pose.current.visible) {
      m.angle = target;
      m.velocity = 0;
    }
    m.velocity += ((target - m.angle) * SPRING.stiffness - m.velocity * SPRING.damping) * dt;
    m.angle += m.velocity * dt;
    const turning = Math.abs(target - m.angle) > 0.001 || Math.abs(m.velocity) > 0.001;
    if (!turning) {
      m.angle = target;
      m.velocity = 0;
    }
    pose.current.rotation.set(REST.pitch * coinFront, REST.yaw * coinFront + m.angle + spin + dockSpin, 0);
    pose.current.visible = flipped < 1;

    if (m.frames < 2 || m.intro < INTRO.seconds || docking || rewarding || packing || turning) invalidate();
  });

  return (
    <>
      <group ref={unit}>
        <group ref={budRef}>
          <primitive object={body} scale={BUD_SCALE} position={BUD_OFFSET} />
        </group>
        <group ref={flip}>
          <group ref={speakerRef} rotation-y={Math.PI} position-z={FLIP_DEPTH}>
            <primitive object={speaker} scale={BUD_SCALE} position={BUD_OFFSET} />
          </group>
          <group ref={pose}>
            <primitive object={scene} />
          </group>
        </group>
      </group>
      <group ref={twinRef} visible={false}>
        <group scale-x={-1}>
          <primitive object={twin} scale={BUD_SCALE} position={BUD_OFFSET} />
        </group>
      </group>
      {/* Fetched while the details are filled in, so it is there by the time they are sent. */}
      {caseWanted && (
        <Suspense fallback={null}>
          <CaseModel box={box} onLoad={invalidate} />
        </Suspense>
      )}
    </>
  );
}

/**
 * The bud in two pieces: the body, and the speaker that rides on the back of the coin. `twin` is a whole one, for the other ear.
 * It has its own studio, as polished steel needs different reflections than the coin.
 */
function useBud() {
  const { scene } = useLoader(GLTFLoader, "/dime-bud.glb", (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const studio = useLoader(TextureLoader, "/bud-studio.webp");
  const gl = useThree((state) => state.gl);

  useLayoutEffect(() => reflect(gl, studio, scene), [gl, scene, studio]);

  return useMemo(() => {
    const body = scene.clone();
    const speaker = new Group();
    for (const name of SPEAKER_PARTS) {
      const part = body.getObjectByName(name);
      if (part) speaker.add(part);
    }
    return { body, speaker, twin: scene.clone() };
  }, [scene]);
}

/**
 * Puts the coin at a page position and size by shifting and zooming the picture rather
 * than moving the coin, so its perspective is the same full screen as in the header.
 */
function frameCoin(
  camera: PerspectiveCamera,
  { width, height }: { width: number; height: number },
  { scale, y, distance }: { scale: number; y: number; distance: number },
) {
  camera.position.z = distance;
  camera.fov = (Math.atan((height * PX) / 2 / distance) * 360) / Math.PI;
  camera.zoom = scale;
  camera.setViewOffset(width, height, 0, height / 2 - y, width, height);
}

/**
 * Metal is only as good as what it reflects. A dark studio with a few soft panels
 * keeps the flat areas bright and the relief, rim and edge dark, so the coin
 * stands out on the white page. Position, size and brightness of each panel:
 */
const STUDIO: { walls: number; panels: { at: [number, number, number]; size: number; light: number }[] } = {
  walls: 0.24,
  panels: [
    { at: [5, 0.8, 2.6], size: 6.5, light: 1.45 }, // what the face reflects at rest
    { at: [-1.5, 0.5, 5.5], size: 5, light: 1.05 }, // the face when it turns to the front
    { at: [-1.5, 5, 3], size: 4, light: 1.8 }, // highlight on top of the relief
    { at: [-5, 1, 0], size: 5, light: 1 }, // glint on the ridged edge
  ],
};

function addReflections({ gl, scene }: RootState) {
  const studio = new Scene();
  studio.background = new Color().setScalar(STUDIO.walls);
  const plane = new PlaneGeometry();
  const materials = STUDIO.panels.map(({ at, size, light }) => {
    const material = new MeshBasicMaterial({ color: new Color().setScalar(light), side: DoubleSide });
    const panel = new Mesh(plane, material);
    panel.position.set(...at);
    panel.scale.setScalar(size);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
    return material;
  });

  const generator = new PMREMGenerator(gl);
  scene.environment = generator.fromScene(studio, 0.03).texture;

  generator.dispose();
  plane.dispose();
  materials.forEach((material) => material.dispose());
}

/** If WebGL or the model fails, render nothing: the image underneath stays visible. */
class ImageFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
