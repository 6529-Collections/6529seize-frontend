import * as THREE from "three";
import { getCmsRoomPreset } from "@/lib/profile-cms/runtime/threeD";
import { createRoomNavigation } from "@/components/profile-cms/three-d/roomNavigation";
import { moveObjectCamera } from "@/components/profile-cms/three-d/objectNavigation";
import type { CameraAction } from "@/components/profile-cms/three-d/types";

function objectViewer() {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 0, 4);
  const controls = {
    minDistance: 1.2,
    maxDistance: 10,
    target: new THREE.Vector3(),
    update: jest.fn(() => true),
  };
  const move = (action: CameraAction) =>
    moveObjectCamera(THREE, camera, controls, action);
  return { camera, controls, move };
}

it("orbits a 3D object around the current target without moving the target", () => {
  const { camera, controls, move } = objectViewer();
  move("lookLeft");
  expect(camera.position.x).toBeGreaterThan(0);
  move("lookRight");
  expect(camera.position.x).toBeCloseTo(0);
  move("lookUp");
  expect(camera.position.y).toBeLessThan(0);
  move("lookDown");
  expect(camera.position.y).toBeCloseTo(0);
  expect(camera.position.z).toBeCloseTo(4);
  expect(controls.target.lengthSq()).toBe(0);
  expect(controls.update).toHaveBeenCalledTimes(4);
});

it("pans in screen space after rotation and zooms within the drag limits", () => {
  const { camera, controls, move } = objectViewer();
  camera.rotation.y = Math.PI / 2;
  move("panRight");
  expect(controls.target.z).toBeCloseTo(-0.4);
  expect(camera.position.z).toBeCloseTo(3.6);
  move("panLeft");
  move("panUp");
  expect(controls.target.y).toBeCloseTo(0.4);
  expect(camera.position.y).toBeCloseTo(0.4);
  move("panDown");
  for (let i = 0; i < 20; i++) move("zoomIn");
  expect(camera.position.z).toBeCloseTo(controls.minDistance);
  for (let i = 0; i < 20; i++) move("zoomOut");
  expect(camera.position.z).toBeCloseTo(controls.maxDistance);
});

it("stops a held movement key when focus moves away from the canvas", () => {
  const camera = new THREE.PerspectiveCamera();
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  document.body.append(canvas);
  const navigation = createRoomNavigation({
    THREE,
    camera,
    canvas,
    preset: getCmsRoomPreset("wall"),
    prefersReducedMotion: true,
  });
  try {
    expect(canvas).not.toHaveFocus();
    canvas.focus();
    const initial = camera.position.z;
    canvas.dispatchEvent(
      new KeyboardEvent("keydown", { key: "w", bubbles: true })
    );
    navigation.update(0.05);
    const moved = camera.position.z;
    expect(moved).toBeLessThan(initial);
    canvas.blur();
    navigation.update(0.05);
    expect(camera.position.z).toBeCloseTo(moved);
  } finally {
    navigation.dispose();
    canvas.remove();
  }
});

it("looks around a room using individual steps with the same pitch limits as dragging", () => {
  const camera = new THREE.PerspectiveCamera();
  const canvas = document.createElement("canvas");
  const navigation = createRoomNavigation({
    THREE,
    camera,
    canvas,
    preset: getCmsRoomPreset("wall"),
    prefersReducedMotion: true,
  });
  try {
    const initial = camera.rotation.y;
    navigation.moveCamera("lookLeft");
    navigation.update(0);
    expect(camera.rotation.y).toBeGreaterThan(initial);
    navigation.moveCamera("lookRight");
    for (let i = 0; i < 12; i++) navigation.moveCamera("lookUp");
    navigation.update(0);
    expect(camera.rotation.y).toBeCloseTo(initial);
    expect(camera.rotation.x).toBeCloseTo(Math.PI / 2.8);
    for (let i = 0; i < 12; i++) navigation.moveCamera("lookDown");
    navigation.update(0);
    expect(camera.rotation.x).toBeCloseTo(-Math.PI / 2.8);
  } finally {
    navigation.dispose();
  }
});
