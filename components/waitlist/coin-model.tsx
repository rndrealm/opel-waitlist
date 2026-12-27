"use client";

import { Canvas, useFrame, useLoader, useThree, type RootState } from "@react-three/fiber";
import { Component, Suspense, useEffect, useRef, type ReactNode } from "react";
import {
  Color,
  DoubleSide,
  type Group,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  type PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { introPlaying, revealPage } from "@/lib/intro";

const COIN_PX = 98;
/** Centre of the coin from the top of the page, matching the image: 77px + 98px / 2. */
const HOME_Y = 126;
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
const TOSS = { seconds: 1, px: 190, turns: 4, scale: 0.6 };

/**
 * Page intro. `fill` is the starting size relative to the shorter side of the screen
 * (under 1 keeps the whole coin visible),
 * `hold` the beat before it moves, `reveal` when the page starts to appear (seconds).
 */
const INTRO = { seconds: 1.7, hold: 0.2, reveal: 1.15, fill: 0.85, turns: 1, skipSpeed: 4 };

type Props = { digits: number; tossed: boolean; /** Called once the coin can be drawn; returns whether to play the intro. */
  onReady: (introMs: number) => boolean };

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

function Dime({ digits, tossed, onReady }: Props) {
  const { scene } = useLoader(GLTFLoader, "/dime.glb", (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const invalidate = useThree((state) => state.invalidate);
  const toss = useRef<Group>(null);
  const pose = useRef<Group>(null);
  const motion = useRef({ angle: 0, velocity: 0, toss: 0, frames: 0, intro: INTRO.seconds, skipped: false });

  // Wake the render loop whenever there is something new to animate.
  useEffect(() => invalidate(), [invalidate, digits, tossed]);

  useFrame(({ camera, size }, delta) => {
    if (!toss.current || !pose.current) return;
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
    const t = m.intro / INTRO.seconds;
    const move = Math.max(0, (m.intro - INTRO.hold) / (INTRO.seconds - INTRO.hold));
    const arrived = 1 - (1 - move * move) ** 3; // gentle start, long settle
    const spin = (1 - t * t * (3 - 2 * t)) * INTRO.turns * Math.PI * 2;
    const fill = (Math.min(size.width, size.height) * INTRO.fill) / COIN_PX;
    frameCoin(camera as PerspectiveCamera, size, {
      scale: fill ** (1 - arrived),
      y: size.height / 2 + (HOME_Y - size.height / 2) * arrived,
    });

    const target = (-TURN_STOPS[digits] * Math.PI) / 180;
    const returning = !tossed && m.toss > 0;
    if (returning) {
      // Back from a toss: start at rest instead of unwinding the last code.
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
    pose.current.rotation.set(REST.pitch, REST.yaw + m.angle + spin, 0);

    m.toss = tossed ? Math.min(m.toss + dt / TOSS.seconds, 1) : 0;
    const p = m.toss;
    const eased = p * p * (3 - 2 * p);
    toss.current.position.y = eased * TOSS.px * PX;
    toss.current.rotation.x = -eased * TOSS.turns * Math.PI * 2;
    toss.current.scale.setScalar(1 - eased * (1 - TOSS.scale));
    toss.current.visible = p < 1;

    if (m.frames < 2 || m.intro < INTRO.seconds || turning || (tossed && p < 1)) invalidate();
  });

  return (
    <group ref={toss}>
      <group ref={pose}>
        <primitive object={scene} />
      </group>
    </group>
  );
}

/**
 * Puts the coin at a page position and size by shifting and zooming the picture rather
 * than moving the coin, so its perspective is the same full screen as in the header.
 */
function frameCoin(
  camera: PerspectiveCamera,
  { width, height }: { width: number; height: number },
  { scale, y }: { scale: number; y: number },
) {
  camera.fov = (Math.atan((height * PX) / 2 / CAMERA_Z) * 360) / Math.PI;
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
