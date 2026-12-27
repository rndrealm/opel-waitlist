"use client";

import { Canvas, useFrame, useLoader, useThree, type RootState } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  AnimationMixer,
  Box3,
  Color,
  DoubleSide,
  type Group,
  LoopOnce,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const MODEL = "/dime-case.glb";
/** The modelled squeeze moves the lid ~0.4 mm: exaggerate it so it reads at card size. */
const SQUEEZE_GAIN = 6;
/** Idle turn, radians per second. */
const SPIN = 0.3;

type Props = {
  /** Visible: animate every frame. Hidden: draw only on demand. */
  active: boolean;
  /** Bump to play the squeeze. */
  squeeze: number;
  /** Fires once the model has actually been drawn. */
  onReady?: () => void;
  /** WebGL or the model failed. */
  onFail?: () => void;
};

const loadMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

/** Start fetching and parsing the model ahead of the card. */
export function preloadCase() {
  useLoader.preload(GLTFLoader, MODEL, loadMeshopt);
}

/** The dime case, slowly turning; squeezes when asked. Transparent: the page draws its backdrop and shadow. */
export default function CaseModel(props: Props) {
  return (
    <Fallback onFail={props.onFail}>
      <Canvas
        dpr={[1, 2]}
        // Layout size, not on-screen box: it lives on a card that tilts and flips.
        resize={{ offsetSize: true }}
        frameloop={props.active ? "always" : "demand"}
        camera={{ fov: 22, position: [0, 0.11, 0.24] }}
        gl={{ toneMapping: NeutralToneMapping, alpha: true }}
        onCreated={addReflections}
      >
        <Suspense fallback={null}>
          <Case {...props} />
        </Suspense>
      </Canvas>
    </Fallback>
  );
}

function Case({ active, squeeze, onReady }: Props) {
  const gltf = useLoader(GLTFLoader, MODEL, loadMeshopt);
  const camera = useThree((state) => state.camera);
  const turn = useRef<Group>(null);

  const { mixer, action, parts } = useMemo(() => {
    const root = gltf.scene;
    // Centre it, resting on the floor.
    const box = new Box3().setFromObject(root);
    const centre = box.getCenter(new Vector3());
    root.position.set(-centre.x, -box.min.y, -centre.z);
    const mixer = new AnimationMixer(root);
    const action = mixer.clipAction(gltf.animations[0]).setLoop(LoopOnce, 1);
    // Rest pose of the moving parts, to scale the squeeze from.
    const parts = ["base", "lid_slide"].flatMap((name) => {
      const o = root.getObjectByName(name);
      return o ? [{ o, position: o.position.clone(), quaternion: o.quaternion.clone() }] : [];
    });
    return { mixer, action, parts };
  }, [gltf]);

  useEffect(() => {
    camera.lookAt(0, 0.01, 0);
  }, [camera]);

  useEffect(() => {
    if (squeeze) action.reset().play();
  }, [squeeze, action]);

  const offset = useMemo(() => new Quaternion(), []);
  // Ready after two drawn frames: shaders compiled, environment on, nothing left to pop in.
  const frames = useRef(0);
  useFrame((_, delta) => {
    if (frames.current < 2 && ++frames.current === 2) onReady?.();
    const dt = Math.min(delta, 1 / 30);
    if (active && turn.current) turn.current.rotation.y += SPIN * dt;
    if (!action.isRunning()) return;
    mixer.update(dt);
    // The mixer writes the modelled pose; push it further from rest.
    for (const { o, position, quaternion } of parts) {
      o.position.sub(position).multiplyScalar(SQUEEZE_GAIN).add(position);
      offset.copy(quaternion).invert().multiply(o.quaternion);
      offset.set(offset.x * SQUEEZE_GAIN, offset.y * SQUEEZE_GAIN, offset.z * SQUEEZE_GAIN, offset.w).normalize();
      o.quaternion.copy(quaternion).multiply(offset);
    }
  });

  return (
    <>
      <group ref={turn} rotation-y={0.5}>
        <primitive object={gltf.scene} />
      </group>
    </>
  );
}

/** A dark studio with soft panels, as for the coin: polished steel needs something to reflect. */
const PANELS: { at: [number, number, number]; size: number; light: number }[] = [
  { at: [5, 3, 3], size: 7, light: 1.5 },
  { at: [-3, 4, 4], size: 6, light: 1.2 },
  { at: [0, 6, -2], size: 6, light: 1.4 },
  { at: [-5, 1, -1], size: 5, light: 0.9 },
  { at: [1, 2, 6], size: 5, light: 1 },
];

function addReflections({ gl, scene }: RootState) {
  const studio = new Scene();
  studio.background = new Color().setScalar(0.3);
  const plane = new PlaneGeometry();
  const materials = PANELS.map(({ at, size, light }) => {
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

/** If WebGL or the model fails, render nothing and tell the page, which shows a still instead. */
class Fallback extends Component<{ children: ReactNode; onFail?: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
