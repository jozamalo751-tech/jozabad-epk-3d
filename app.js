import * as THREE from 'three';

const canvas = document.getElementById('canvas');
const journey = document.getElementById('journey');
const progressFill = document.getElementById('progress-fill');
const scrollPrompt = document.getElementById('scroll-prompt');
const loadError = document.getElementById('load-error');
const chapters = document.querySelectorAll('.chapter');

let renderer = null;
let scene = null;
let camera = null;
let animationFrameId = 0;
let scrollProgress = 0;
let targetScrollProgress = 0;
let lastTime = performance.now();
let elapsed = 0;

/** @type {THREE.Points | null} */
let stars = null;
/** @type {THREE.Mesh | null} */
let coreOrb = null;
/** @type {THREE.Mesh | null} */
let outerRing = null;
/** @type {THREE.Mesh | null} */
let innerRing = null;
/** @type {{ light: THREE.PointLight; offset: number }[]} */
let lights = [];

const CHAPTER_RANGES = [
  { id: 0, start: 0, end: 0.12 },
  { id: 1, start: 0.18, end: 0.32 },
  { id: 2, start: 0.35, end: 0.5 },
  { id: 3, start: 0.53, end: 0.68 },
  { id: 4, start: 0.71, end: 0.85 },
  { id: 5, start: 0.88, end: 1 },
];

const CAMERA_PATH = [
  { p: 0, pos: [0, 0, 12], look: [0, 0, 0] },
  { p: 0.15, pos: [0, 1.5, 8], look: [0, 0, 0] },
  { p: 0.35, pos: [4, 2, 6], look: [0, 0, 0] },
  { p: 0.55, pos: [-3, 3, 5], look: [0, 0.5, 0] },
  { p: 0.75, pos: [0, 4, 7], look: [0, 0, 0] },
  { p: 1, pos: [0, 0.5, 10], look: [0, 0, 0] },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpArray(a, b, t) {
  return a.map((v, i) => lerp(v, b[i], t));
}

function getCameraState(progress) {
  let i = 0;
  while (i < CAMERA_PATH.length - 2 && CAMERA_PATH[i + 1].p < progress) i++;

  const a = CAMERA_PATH[i];
  const b = CAMERA_PATH[i + 1];
  const range = b.p - a.p;
  const t = range > 0 ? (progress - a.p) / range : 0;
  const ease = t * t * (3 - 2 * t);

  return {
    pos: lerpArray(a.pos, b.pos, ease),
    look: lerpArray(a.look, b.look, ease),
  };
}

function updateScroll() {
  if (!journey) return;

  const maxScroll = journey.offsetHeight - window.innerHeight;
  targetScrollProgress = maxScroll > 0 ? window.scrollY / maxScroll : 0;

  if (progressFill) {
    progressFill.style.width = `${targetScrollProgress * 100}%`;
  }

  if (scrollPrompt) {
    scrollPrompt.classList.toggle('is-hidden', targetScrollProgress > 0.04);
  }

  chapters.forEach((chapter) => {
    const id = Number(chapter.dataset.chapter);
    const range = CHAPTER_RANGES.find((r) => r.id === id);
    if (!range) return;

    const inRange =
      targetScrollProgress >= range.start && targetScrollProgress <= range.end;
    chapter.classList.toggle('is-visible', inRange);
  });
}

function initScene() {
  if (!canvas) throw new Error('Canvas no encontrado');

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.028);

  camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.1,
    200
  );

  const starCount = 3000;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 80;
    starPos[i * 3 + 1] = (Math.random() - 0.5) * 80;
    starPos[i * 3 + 2] = (Math.random() - 0.5) * 80;
  }

  stars = new THREE.Points(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.BufferAttribute(starPos, 3)
    ),
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.08,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    })
  );
  scene.add(stars);

  coreOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.8, 64, 64),
    new THREE.MeshStandardMaterial({
      color: 0x0a0a12,
      emissive: 0x334466,
      emissiveIntensity: 0.4,
      metalness: 0.9,
      roughness: 0.2,
    })
  );
  scene.add(coreOrb);

  outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.02, 16, 120),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.15,
    })
  );
  outerRing.rotation.x = Math.PI / 3;
  scene.add(outerRing);

  innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.4, 0.015, 16, 80),
    new THREE.MeshBasicMaterial({
      color: 0x8899bb,
      transparent: true,
      opacity: 0.25,
    })
  );
  innerRing.rotation.x = Math.PI / 2.2;
  innerRing.rotation.y = Math.PI / 4;
  scene.add(innerRing);

  scene.add(new THREE.AmbientLight(0x223344, 0.5));

  lights = [
    { light: new THREE.PointLight(0x6688aa, 8, 40), offset: 0 },
    { light: new THREE.PointLight(0x445566, 6, 35), offset: 2 },
    { light: new THREE.PointLight(0xaabbcc, 5, 30), offset: 4 },
  ].map(({ light, offset }) => {
    scene.add(light);
    return { light, offset };
  });
}

function animate(time) {
  animationFrameId = requestAnimationFrame(animate);
  if (!renderer || !scene || !camera) return;

  const delta = (time - lastTime) / 1000;
  lastTime = time;
  elapsed += delta;

  scrollProgress += (targetScrollProgress - scrollProgress) * Math.min(delta * 4, 1);

  const cam = getCameraState(scrollProgress);
  camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
  camera.lookAt(cam.look[0], cam.look[1], cam.look[2]);

  if (coreOrb) {
    coreOrb.rotation.y += delta * 0.15;
    coreOrb.scale.setScalar(1 + scrollProgress * 0.3);
  }

  if (outerRing) {
    outerRing.rotation.z += delta * 0.08;
    outerRing.rotation.y += delta * 0.05;
  }

  if (innerRing) {
    innerRing.rotation.z -= delta * 0.12;
    innerRing.rotation.x += delta * 0.04;
  }

  if (stars) {
    stars.rotation.y += delta * 0.01;
  }

  lights.forEach(({ light, offset }) => {
    const t = elapsed + offset;
    light.position.set(
      Math.sin(t * 0.3) * 6,
      Math.cos(t * 0.2) * 3,
      Math.sin(t * 0.25) * 6
    );
    light.intensity = 4 + scrollProgress * 6 + Math.sin(t) * 2;
  });

  if (scene.fog) {
    scene.fog.density = 0.028 + scrollProgress * 0.015;
  }

  renderer.render(scene, camera);
}

function onResize() {
  if (!camera || !renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}

function showLoadError() {
  document.body.classList.add('no-3d');
  if (loadError) loadError.hidden = false;
}

function init() {
  if (window.location.protocol === 'file:') {
    showLoadError();
  }

  window.addEventListener('scroll', updateScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  updateScroll();

  try {
    initScene();
    lastTime = performance.now();
    animationFrameId = requestAnimationFrame(animate);
  } catch (err) {
    console.error('Error 3D:', err);
    showLoadError();
  }
}

init();

window.addEventListener('beforeunload', () => {
  cancelAnimationFrame(animationFrameId);
  renderer?.dispose();
  coreOrb?.geometry?.dispose();
  coreOrb?.material?.dispose();
  outerRing?.geometry?.dispose();
  outerRing?.material?.dispose();
  innerRing?.geometry?.dispose();
  innerRing?.material?.dispose();
  stars?.geometry?.dispose();
  stars?.material?.dispose();
});
