import type { PerspectiveCamera } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CameraAction, ThreeModule } from "./types";

// Keep using OrbitControls' target and limits, including after a pointer drag.
export function moveObjectCamera(
  THREE: ThreeModule,
  camera: PerspectiveCamera,
  controls: Pick<
    OrbitControls,
    "target" | "minDistance" | "maxDistance" | "update"
  >,
  action: CameraAction
) {
  const { target } = controls;
  const offset = new THREE.Vector3().copy(camera.position).sub(target);
  const orbit = new THREE.Spherical().setFromVector3(offset);
  const step = Math.PI / 12;

  switch (action) {
    case "lookLeft":
      orbit.theta += step;
      break;
    case "lookRight":
      orbit.theta -= step;
      break;
    case "lookUp":
      orbit.phi += step;
      break;
    case "lookDown":
      orbit.phi -= step;
      break;
    case "zoomIn":
      orbit.radius = Math.max(controls.minDistance, orbit.radius / 1.2);
      break;
    case "zoomOut":
      orbit.radius = Math.min(controls.maxDistance, orbit.radius * 1.2);
      break;
    case "panLeft":
    case "panRight":
    case "panUp":
    case "panDown": {
      const x = Number(action === "panRight") - Number(action === "panLeft");
      const y = Number(action === "panUp") - Number(action === "panDown");
      const shift = new THREE.Vector3(x, y, 0).applyEuler(camera.rotation);
      target.addScaledVector(shift, orbit.radius / 10);
    }
  }
  offset.setFromSpherical(orbit.makeSafe());
  camera.position.copy(target).addScaledVector(offset, 1);
  controls.update();
}
