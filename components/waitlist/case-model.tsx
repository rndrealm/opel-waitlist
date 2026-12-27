"use client";

import { useLoader, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, type RefObject } from "react";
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
  type Texture,
  type WebGLRenderer,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** The charging case, in metres: x across, y up, z to the front. Interior from the open-case drawing. */
export const CASE = { width: 0.087, length: 0.061 };

/** Moments of the packing scene, in seconds: [from, to]. */
export const PACK = {
  seconds: 5.4,
  /** The bud leaves the header for the middle of the page, turning to face the front. */
  travel: [0, 1.5],
  face: [0, 0.75],
  /** The other bud comes out from behind it, to the side. */
  pair: [0.45, 1.25],
  /** The case grows from behind the buds, and slides open while they turn over above it. */
  grow: [0.4, 1.75],
  hover: [0.6, 2.1],
  open: [1.4, 2.45],
  /** Magnets: slow to start, then a snap. */
  right: [2.5, 3.1],
  left: [2.65, 3.25],
  close: [3.4, 4.6],
  /** The closed case turns to its resting angle. */
  rest: [3.65, 5.3],
  /** The lid gives a hair as it lands. */
  squeeze: [4.5, 5.1],
} satisfies Record<string, number | [number, number]>;

/** Seen from above while open, lower and at an angle once closed (radians). */
const OPEN_VIEW = { pitch: 0.86, yaw: 0 };
const REST_VIEW = { pitch: 0.4, yaw: 0.42 };

/** How far the lid slides back, how high it rides over the buds, and how much it tips along its curve. */
const LID = { back: -0.0336, lift: 0.0105, tip: -0.12, squeeze: -0.0003 };

/** Where the model of the left bud sits in its well: barrel upright and leaning back, loop to the front. */
const SEAT = {
  position: new Vector3(0.0155, 0.0005, 0.009),
  rotation: new Quaternion()
    .setFromAxisAngle(new Vector3(1, 0, 0), MathUtils.degToRad(-25))
    .multiply(new Quaternion(Math.SQRT1_2, Math.SQRT1_2, 0, 0)),
};
/** Height above the well the buds hover at before they drop in. */
const HOVER = 0.026;
/** Where the buds wait side by side, in front of the growing case. Mirrored for the right one. */
const APART = new Vector3(0.0145, 0.004, 0.03);

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
export const smooth = (x: number, [a, b]: readonly [number, number]) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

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

/** Opens, tilts and scales the case for a moment in the scene. `unit` is world units per metre. */
export function poseCase(group: Group, time: number, unit: number) {
  const grown = smooth(time, PACK.grow);
  const rest = smooth(time, PACK.rest);
  group.visible = grown > 0;
  group.scale.setScalar(unit * Math.max(grown, 0.001));
  group.rotation.set(
    MathUtils.lerp(OPEN_VIEW.pitch, REST_VIEW.pitch, rest),
    MathUtils.lerp(OPEN_VIEW.yaw, REST_VIEW.yaw, rest),
    0,
  );
  const lid = group.getObjectByName("lid");
  if (!lid) return;
  const open = smooth(time, PACK.open) * (1 - smooth(time, PACK.close));
  const press = Math.sin(smooth(time, PACK.squeeze) * Math.PI);
  // Up first, then back; the other way round when it closes.
  lid.position.set(0, LID.lift * smooth(open, [0, 0.5]) + LID.squeeze * press, LID.back * open);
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
  const over = smooth(time, PACK.hover);
  const [from, to] = PACK[side];
  const drop = clamp01((time - from) / (to - from)) ** 3;

  spot.copy(anchor).applyQuaternion(SEAT.rotation).add(SEAT.position);
  spot.y += HOVER * (1 - drop);
  flipped.copy(SEAT.rotation);
  if (side === "right") {
    spot.x *= mirror;
    flipped.set(flipped.x, -flipped.y, -flipped.z, flipped.w);
  }
  spot.multiplyScalar(unit).applyQuaternion(box.quaternion).add(box.position);
  flipped.premultiply(box.quaternion);

  apart.copy(APART).multiplyScalar(unit);
  apart.x *= mirror;
  bud.position.lerp(apart, smooth(time, PACK.pair)).lerp(spot, over);
  bud.quaternion.slerp(front, smooth(time, PACK.face)).slerp(flipped, over);
}

/** Loaded only once it is needed; `box` stays empty until then. */
export function CaseModel({ box, onLoad }: { box: RefObject<Group | null>; onLoad: () => void }) {
  const { scene } = useLoader(GLTFLoader, "/dime-case.glb", (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const studio = useLoader(TextureLoader, "/case-studio.webp");
  const gl = useThree((state) => state.gl);

  useLayoutEffect(() => reflect(gl, studio, scene), [gl, scene, studio]);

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

  useEffect(() => onLoad(), [onLoad]);

  return (
    <group ref={box} visible={false}>
      <primitive object={model} />
    </group>
  );
}
