"use client";

import { useLoader, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState, type RefObject } from "react";
import {
  EquirectangularReflectionMapping,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PMREMGenerator,
  Quaternion,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  Texture,
  type WebGLRenderer,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** The charging case, in metres: x across, y up, z to the front. Interior from the open-case drawing. */
export const CASE = { width: 0.087, length: 0.061 };

/**
 * Moments of the packing scene, in seconds: [from, to]. They overlap on purpose: each move is still settling as the
 * next one starts, so nothing ever stops until the lid is home.
 */
export const PACK = {
  seconds: 3.2,
  /** The bud leaves the header for the middle of the page, turning to face the front. */
  travel: [0, 1.7],
  face: [0, 0.9],
  /** The other bud slides out from behind it. */
  pair: [0.15, 1.25],
  /** The open case comes up to meet them, fading in, while they turn over above their wells. */
  rise: [0.5, 1.7],
  appear: [0.5, 1.15],
  turn: [0.45, 1.75],
  /** Magnets take over: slow to start, then home. The second bud follows just behind. */
  drop: [1.12, 1.62],
  stagger: 0.035,
  /** The lid is already on its way as they land, and the case tips back with it. */
  close: [1.56, 3],
  rest: [1.56, 3.2],
} satisfies Record<string, number | [number, number]>;

/** Pitch of the case (radians): seen from above while open, lower once closed. Always level. */
const OPEN_PITCH = 0.86;
const REST_PITCH = 0.4;

/** How far the lid slides back, how high it rides over the buds, and how much it tips along its curve. */
const LID = { back: -0.0336, lift: 0.0105, tip: -0.12 };

/** Where the model of the left bud sits in its well: barrel upright and leaning back, loop to the front. */
const SEAT = {
  position: new Vector3(0.0155, 0.0005, 0.009),
  rotation: new Quaternion()
    .setFromAxisAngle(new Vector3(1, 0, 0), MathUtils.degToRad(-25))
    .multiply(new Quaternion(Math.SQRT1_2, Math.SQRT1_2, 0, 0)),
};
/** Height above the well the buds hover at before they drop in. */
const HOVER = 0.026;
/** How far the case gives as each bud lands (metres), and how fast it springs back. */
const GIVE = { depth: 0.0011, speed: 17, settle: 9 };
/** Where the case comes from: a little lower (metres) and smaller. */
const ENTER = { below: 0.02, scale: 0.94 };
/** Where the buds pass side by side on their way to the wells. Mirrored for the right one. */
const APART = new Vector3(0.0108, 0.004, 0.03);

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const smooth = (x: number, [a, b]: readonly [number, number]) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/** Like a spring without bounce: a soft start, then a long settle. Most of the way there after a third of the time. */
export const glide = (x: number, [a, b]: readonly [number, number]) => {
  const t = clamp01((x - a) / (b - a)) * 10;
  return Math.min((1 - (1 + t + (t * t) / 2) * Math.exp(-t)) / 0.99723, 1);
};

/** Opacity of the case. Fades it as one object: the inside never shows through the shell. */
const fade = { value: 1 };
function fadeAsOne(model: Group) {
  model.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    node.material.onBeforeCompile = (shader) => {
      shader.uniforms.fade = fade;
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "uniform float fade;\nvoid main() {")
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor *= fade;");
    };
    node.material.needsUpdate = true;
  });
}

/** When a bud touches down. */
const landing = (side: "left" | "right") => PACK.drop[1] + (side === "right" ? PACK.stagger : 0);

/** The small dip of the case as the buds land in it. */
const give = (time: number) =>
  (["left", "right"] as const).reduce((sum, side) => {
    const t = Math.max(time - landing(side), 0);
    return sum - GIVE.depth * Math.sin(t * GIVE.speed) * Math.exp(-t * GIVE.settle);
  }, 0);

/** Turns a panorama into reflections for every metal part of `model`. */
export function reflect(gl: WebGLRenderer, studio: Texture, model: Group) {
  const panorama = studio.clone();
  panorama.mapping = EquirectangularReflectionMapping;
  panorama.colorSpace = SRGBColorSpace;
  panorama.needsUpdate = true;
  const generator = new PMREMGenerator(gl);
  const target = generator.fromEquirectangular(panorama);
  generator.dispose();
  panorama.dispose();
  model.traverse((node) => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) node.material.envMap = target.texture;
  });
  return () => target.dispose();
}

/** Brings in, closes and tilts the case for a moment in the scene. `unit` is world units per metre. */
export function poseCase(group: Group, time: number, unit: number) {
  const risen = glide(time, PACK.rise);
  fade.value = smooth(time, PACK.appear);
  group.visible = fade.value > 0;
  group.scale.setScalar(unit * MathUtils.lerp(ENTER.scale, 1, risen));
  group.position.y = (give(time) - ENTER.below * (1 - risen)) * unit;
  group.rotation.x = MathUtils.lerp(OPEN_PITCH, REST_PITCH, glide(time, PACK.rest));
  const lid = group.getObjectByName("lid");
  if (!lid) return;
  const open = 1 - glide(time, PACK.close);
  // Slides forward over the buds, then down.
  lid.position.set(0, LID.lift * smooth(open, [0, 0.5]), LID.back * open);
  lid.rotation.x = LID.tip * open;
}

const flipped = new Quaternion();
const front = new Quaternion();
const spot = new Vector3();
const apart = new Vector3();

/**
 * Moves a bud from wherever `bud` is now towards its well. `anchor` is the point of the bud model, in metres,
 * that sits at the origin of its group. The right bud mirrors the left.
 */
export function poseBud(bud: Group, box: Group, time: number, unit: number, anchor: Vector3, side: "left" | "right") {
  const mirror = side === "right" ? -1 : 1;
  const over = glide(time, PACK.turn);
  const to = landing(side);
  const drop = clamp01((time - to) / (PACK.drop[1] - PACK.drop[0]) + 1) ** 2.4;

  spot.copy(anchor).applyQuaternion(SEAT.rotation).add(SEAT.position);
  spot.y += HOVER * (1 - drop);
  flipped.copy(SEAT.rotation);
  if (side === "right") {
    spot.x *= mirror;
    flipped.set(flipped.x, -flipped.y, -flipped.z, flipped.w);
  }
  spot.multiplyScalar(unit).applyQuaternion(box.quaternion);
  // Hovers above where the case will be, and belongs to the case once it is in.
  spot.addScaledVector(box.position, drop);
  flipped.premultiply(box.quaternion);

  apart.copy(APART).multiplyScalar(unit);
  apart.x *= mirror;
  bud.position.lerp(apart, glide(time, PACK.pair)).lerp(spot, over);
  bud.quaternion.slerp(front, glide(time, PACK.face)).slerp(flipped, over);
}

/** Loaded only once it is needed; `box` stays empty until then. */
export function CaseModel({ box, onLoad }: { box: RefObject<Group | null>; onLoad: () => void }) {
  const { scene } = useLoader(GLTFLoader, "/dime-case.glb", (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const studio = useLoader(TextureLoader, "/case-studio.webp");
  const gl = useThree((state) => state.gl);

  useLayoutEffect(() => reflect(gl, studio, scene), [gl, scene, studio]);
  useLayoutEffect(() => fadeAsOne(scene), [scene]);

  const model = useMemo(() => {
    const base = scene.clone();
    const lid = new Group();
    lid.name = "lid";
    for (const name of ["lid_shell", "lid_lining"]) {
      const part = base.getObjectByName(name);
      if (part) lid.add(part);
    }
    base.add(lid);
    return base;
  }, [scene]);

  // Compiled ahead of time: doing it as the case first shows would freeze the scene halfway.
  const camera = useThree((state) => state.camera);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      for (const value of Object.values(node.material))
        if (value instanceof Texture && !value.isRenderTargetTexture) gl.initTexture(value);
    });
    gl.compileAsync(model, camera).then(() => current && setReady(true));
    return () => {
      current = false;
    };
  }, [camera, gl, model, scene]);
  useEffect(() => {
    if (ready) onLoad();
  }, [onLoad, ready]);

  if (!ready) return null;
  return (
    <group ref={box} visible={false}>
      <primitive object={model} />
    </group>
  );
}
