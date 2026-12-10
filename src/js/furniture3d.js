import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FINISH_OPTIONS } from './catalog.js';

const _vec3 = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3(0, 0.45, 0);

const CAMERA_PRESETS = {
  iso: { pos: [2.75, 1.85, 3.05], target: [0, 0.45, 0] },
  front: { pos: [0, 1.15, 3.65], target: [0, 0.48, 0] },
  side: { pos: [3.65, 1.15, 0.05], target: [0, 0.48, 0] },
  top: { pos: [0.01, 4.1, 0.35], target: [0, 0.35, 0] },
  back: { pos: [0, 1.25, -3.65], target: [0, 0.48, 0] },
};

function detectSoftwareWebGL() {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createProceduralTextures(maxAnisotropy) {
  // 1. Subtle Boucle / Woven Fabric Texture
  const fabricCanvas = document.createElement('canvas');
  fabricCanvas.width = 256;
  fabricCanvas.height = 256;
  const fCtx = fabricCanvas.getContext('2d');
  fCtx.fillStyle = '#dcdcdc';
  fCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    for (let x = 0; x < 256; x += 3) {
      const n = ((Math.sin(x * 1.7 + y * 2.3) + Math.cos(x * 0.9 - y * 1.5)) * 0.5 + 1) * 16;
      const v = Math.max(175, Math.min(245, 200 + n));
      fCtx.fillStyle = `rgb(${v},${v},${v})`;
      fCtx.fillRect(x, y, 2, 2);
    }
  }
  const fabricTex = new THREE.CanvasTexture(fabricCanvas);
  fabricTex.colorSpace = THREE.SRGBColorSpace;
  fabricTex.wrapS = THREE.RepeatWrapping;
  fabricTex.wrapT = THREE.RepeatWrapping;
  fabricTex.repeat.set(6, 6);
  fabricTex.anisotropy = maxAnisotropy;

  // 2. Slate / Travertine Stone Texture
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = 256;
  stoneCanvas.height = 256;
  const sCtx = stoneCanvas.getContext('2d');
  sCtx.fillStyle = '#c8c8c8';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    sCtx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(40,40,45,0.18)';
    sCtx.lineWidth = 1 + (i % 3);
    sCtx.beginPath();
    const y0 = (i / 40) * 256;
    sCtx.moveTo(0, y0);
    sCtx.bezierCurveTo(85, y0 + Math.sin(i) * 14, 170, y0 - Math.cos(i) * 14, 256, y0 + 6);
    sCtx.stroke();
  }
  const stoneTex = new THREE.CanvasTexture(stoneCanvas);
  stoneTex.colorSpace = THREE.SRGBColorSpace;
  stoneTex.wrapS = THREE.RepeatWrapping;
  stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.repeat.set(2, 2);
  stoneTex.anisotropy = maxAnisotropy;

  // 3. Soft Contact Shadow Radial Texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const shCtx = shadowCanvas.getContext('2d');
  const grad = shCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 256, 256);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);

  return { fabricTex, stoneTex, shadowTex };
}

function createRoundedBoxGeometry(width, height, depth, radius = 0.04, smoothness = 4) {
  const shape = new THREE.Shape();
  const eps = 0.0001;
  const r = Math.min(radius, width * 0.45, depth * 0.45) - eps;
  const hw = width / 2 - r;
  const hd = depth / 2 - r;

  shape.absarc(-hw, -hd, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(hw, -hd, r, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(hw, hd, r, 0, Math.PI * 0.5, false);
  shape.absarc(-hw, hd, r, Math.PI * 0.5, Math.PI, false);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, height - radius * 2),
    bevelEnabled: true,
    bevelSegments: smoothness,
    steps: 1,
    bevelSize: radius,
    bevelThickness: radius,
    curveSegments: smoothness,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function registerPart(group, mesh, explodeOffset = [0, 0, 0]) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.basePos = mesh.position.clone();
  mesh.userData.explodeOffset = new THREE.Vector3(
    explodeOffset[0],
    explodeOffset[1],
    explodeOffset[2],
  );
  group.add(mesh);
  return mesh;
}

export class Furniture3DStudio {
  constructor(mountEl, fallbackEl) {
    this.mountEl = mountEl;
    this.fallbackEl = fallbackEl;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.disposed = false;
    this.frameId = 0;
    this.renderBusy = false;
    this.renderDirty = false;
    this.isTransitioningCamera = false;
    this.currentModelType = 'sofa';
    this.currentFinishId = 'black';
    this.targetExplode = 0;
    this.currentExplode = 0;
    this.autoRotate = !this.isSoftwareGl;
    this.showDimensions = false;
    this.clock = new THREE.Clock();

    this.materials = null;
    this.activeGroup = null;
    this.dimensionHelper = null;
    this.textures = null;

    this._init();
  }

  _init() {
    try {
      const width = Math.max(300, this.mountEl.clientWidth || 720);
      const height = Math.max(420, this.mountEl.clientHeight || 520);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x161619);
      this.scene.fog = new THREE.FogExp2(0x161619, 0.048);

      this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
      this.camera.position.set(...CAMERA_PRESETS.iso.pos);

      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
      this.renderer.setPixelRatio(
        this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
      );
      this.renderer.setSize(width, height);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.mountEl.innerHTML = '';
      this.mountEl.appendChild(this.renderer.domElement);

      this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this._stopLoop();
        if (this.fallbackEl) {
          this.fallbackEl.classList.remove('hidden');
          this.fallbackEl.classList.add('flex');
        }
      });

      this.renderer.domElement.addEventListener('webglcontextrestored', () => {
        if (this.fallbackEl) {
          this.fallbackEl.classList.add('hidden');
          this.fallbackEl.classList.remove('flex');
        }
        this._scheduleFrame();
      });

      // Mandatory Studio Environment Reflections (RoomEnvironment)
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTexture;
      pmrem.dispose();

      // Textures & PBR Materials
      const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
      this.textures = createProceduralTextures(maxAniso);
      this._createMaterials();

      // 3-Point Studio Lighting Rig
      this._setupLights();

      // Studio Stage Floor & Contact Shadow
      this._setupStage();

      // Orbit Controls
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = !this.isSoftwareGl;
      this.controls.dampingFactor = 0.06;
      this.controls.minDistance = 1.8;
      this.controls.maxDistance = 6.8;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
      this.controls.minPolarAngle = 0.12;
      this.controls.target.set(...CAMERA_PRESETS.iso.target);
      this.controls.autoRotate = this.autoRotate;
      this.controls.autoRotateSpeed = 1.35;

      this.controls.addEventListener('start', () => {
        this.isTransitioningCamera = false;
      });
      this.controls.addEventListener('change', () => {
        if (!this.autoRotate) {
          this.requestRender();
        }
      });

      // Handle Resize
      this._onResize = () => this._handleResize();
      window.addEventListener('resize', this._onResize);

      // Build initial furniture model
      this.setProduct(this.currentModelType, this.currentFinishId);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      this._scheduleFrame();
    } catch {
      if (this.fallbackEl) {
        this.fallbackEl.classList.remove('hidden');
        this.fallbackEl.classList.add('flex');
      }
    }
  }

  _createMaterials() {
    this.materials = {
      upholstery: new THREE.MeshStandardMaterial({
        color: 0x1a1a1d,
        map: this.textures.fabricTex,
        roughness: 0.88,
        metalness: 0.04,
      }),
      frame: new THREE.MeshPhysicalMaterial({
        color: 0x141416,
        roughness: 0.34,
        metalness: 0.82,
        clearcoat: 0.2,
      }),
      stone: new THREE.MeshStandardMaterial({
        color: 0x222226,
        map: this.textures.stoneTex,
        roughness: 0.56,
        metalness: 0.08,
      }),
      wood: new THREE.MeshStandardMaterial({
        color: 0x45464b,
        map: this.textures.stoneTex,
        roughness: 0.62,
        metalness: 0.05,
      }),
      chrome: new THREE.MeshPhysicalMaterial({
        color: 0xb0b3b8,
        roughness: 0.18,
        metalness: 0.94,
        anisotropy: 0.75,
      }),
      glow: new THREE.MeshStandardMaterial({
        color: 0xfefcf6,
        emissive: 0xfff3dd,
        emissiveIntensity: 1.5,
        roughness: 0.25,
        metalness: 0.0,
      }),
    };
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xdce6f7, 0x18181b, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.25);
    keyLight.position.set(3.8, 5.5, 4.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe4e4e7, 1.45);
    rimLight.position.set(-4.0, 3.2, -3.8);
    this.scene.add(rimLight);
  }

  _setupStage() {
    const plinthGeo = new THREE.CylinderGeometry(2.15, 2.22, 0.04, 64);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x1d1d22,
      roughness: 0.78,
      metalness: 0.14,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.022;
    plinth.receiveShadow = true;
    this.scene.add(plinth);
    this.stagePlinth = plinth;

    const ringGeo = new THREE.RingGeometry(2.08, 2.11, 72);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x3f3f46,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.001;
    this.scene.add(ring);
    this.stageRing = ring;

    const shadowGeo = new THREE.PlaneGeometry(3.4, 3.4);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.003;
    this.scene.add(contactShadow);
    this.contactShadow = contactShadow;
  }

  _disposeGroup(group) {
    if (!group) return;
    group.traverse((child) => {
      if (child.isMesh || child.isLineSegments) {
        if (child.geometry) child.geometry.dispose();
      }
    });
    this.scene.remove(group);
  }

  _applyFinishColors(finishId) {
    const finish = FINISH_OPTIONS[finishId] || FINISH_OPTIONS.black;
    this.currentFinishId = finish.id;

    this.materials.upholstery.color.setHex(finish.pbrColor);
    this.materials.frame.color.setHex(finish.metalColor);
    this.materials.stone.color.setHex(finish.stoneColor);

    if (finishId === 'white') {
      this.materials.wood.color.setHex(0xdedcd6);
    } else if (finishId === 'gray') {
      this.materials.wood.color.setHex(0x5a5c63);
    } else {
      this.materials.wood.color.setHex(0x202024);
    }
  }

  _buildFurnitureGroup(modelType) {
    const group = new THREE.Group();
    const { upholstery, frame, stone, wood, chrome, glow } = this.materials;

    if (modelType === 'sofa') {
      // Vektor L-Divan (11 distinct parts, bottom flush at y=0)
      const legPositions = [
        [-1.18, 0.06, -0.38],
        [0.0, 0.06, -0.38],
        [1.18, 0.06, -0.38],
        [-1.18, 0.06, 0.36],
        [0.35, 0.06, 0.36],
        [0.48, 0.06, 0.88],
        [1.18, 0.06, 0.88],
      ];
      legPositions.forEach(([x, y, z]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.12, 16), chrome);
        leg.position.set(x, y, z);
        registerPart(group, leg, [0, -0.18, 0]);
      });

      // Main chassis + chaise base
      const mainBase = new THREE.Mesh(createRoundedBoxGeometry(2.5, 0.16, 0.88, 0.03), frame);
      mainBase.position.set(0, 0.2, 0);
      registerPart(group, mainBase, [0, -0.05, 0]);

      const chaiseBase = new THREE.Mesh(createRoundedBoxGeometry(0.84, 0.16, 0.62, 0.03), frame);
      chaiseBase.position.set(0.83, 0.2, 0.68);
      registerPart(group, chaiseBase, [0.18, -0.05, 0.22]);

      // 3 Seat cushions + 1 chaise cushion
      [-0.78, 0.0, 0.81].forEach((xPos, idx) => {
        const isChaise = idx === 2;
        const depth = isChaise ? 1.44 : 0.82;
        const zPos = isChaise ? 0.34 : 0.04;
        const seat = new THREE.Mesh(
          createRoundedBoxGeometry(0.76, 0.16, depth, 0.045),
          upholstery,
        );
        seat.position.set(xPos, 0.36, zPos);
        registerPart(group, seat, [(idx - 1) * 0.12, 0.22, isChaise ? 0.15 : 0.05]);
      });

      // Backrest shell & 3 backrest cushions
      const backFrame = new THREE.Mesh(createRoundedBoxGeometry(2.5, 0.48, 0.16, 0.035), upholstery);
      backFrame.position.set(0, 0.52, -0.36);
      registerPart(group, backFrame, [0, 0.14, -0.35]);

      [-0.75, 0.0, 0.75].forEach((xPos, idx) => {
        const backCushion = new THREE.Mesh(
          createRoundedBoxGeometry(0.72, 0.36, 0.18, 0.05),
          upholstery,
        );
        backCushion.position.set(xPos, 0.61, -0.2);
        backCushion.rotation.x = -0.14;
        registerPart(group, backCushion, [(idx - 1) * 0.1, 0.36, -0.22]);
      });

      // Left & Right Armrests
      const leftArm = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.38, 0.9, 0.04), upholstery);
      leftArm.position.set(-1.18, 0.45, 0.0);
      registerPart(group, leftArm, [-0.36, 0.14, 0]);

      const rightArm = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.38, 0.9, 0.04), upholstery);
      rightArm.position.set(1.18, 0.45, 0.0);
      registerPart(group, rightArm, [0.36, 0.14, 0]);
    } else if (modelType === 'armchair') {
      // Solis Kreslo (8 distinct parts)
      const sledPointsL = [
        new THREE.Vector3(-0.36, 0.02, -0.34),
        new THREE.Vector3(-0.36, 0.02, 0.32),
        new THREE.Vector3(-0.36, 0.48, 0.28),
        new THREE.Vector3(-0.36, 0.48, -0.22),
        new THREE.Vector3(-0.36, 0.02, -0.34),
      ];
      const sledGeoL = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(sledPointsL, false, 'catmullrom', 0.12),
        48,
        0.018,
        12,
        false,
      );
      const sledL = new THREE.Mesh(sledGeoL, frame);
      registerPart(group, sledL, [-0.28, -0.12, 0]);

      const sledR = new THREE.Mesh(sledGeoL.clone(), frame);
      sledR.position.x = 0.72;
      registerPart(group, sledR, [0.28, -0.12, 0]);

      const crossBar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 12), frame);
      crossBar1.rotation.z = Math.PI / 2;
      crossBar1.position.set(0, 0.22, 0.18);
      registerPart(group, crossBar1, [0, -0.15, 0.12]);

      const crossBar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 12), frame);
      crossBar2.rotation.z = Math.PI / 2;
      crossBar2.position.set(0, 0.22, -0.22);
      registerPart(group, crossBar2, [0, -0.15, -0.12]);

      const seatShell = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.16, 0.68, 0.06), upholstery);
      seatShell.position.set(0, 0.34, 0.02);
      registerPart(group, seatShell, [0, 0.08, 0]);

      const seatCushion = new THREE.Mesh(
        createRoundedBoxGeometry(0.62, 0.15, 0.6, 0.065),
        upholstery,
      );
      seatCushion.position.set(0, 0.47, 0.05);
      registerPart(group, seatCushion, [0, 0.32, 0.1]);

      const backrest = new THREE.Mesh(createRoundedBoxGeometry(0.66, 0.56, 0.18, 0.07), upholstery);
      backrest.position.set(0, 0.68, -0.25);
      backrest.rotation.x = -0.22;
      registerPart(group, backrest, [0, 0.38, -0.28]);

      [-0.33, 0.33].forEach((xPos, i) => {
        const arm = new THREE.Mesh(createRoundedBoxGeometry(0.13, 0.24, 0.58, 0.055), upholstery);
        arm.position.set(xPos, 0.53, 0.02);
        registerPart(group, arm, [i === 0 ? -0.3 : 0.3, 0.2, 0]);
      });
    } else if (modelType === 'coffee-table') {
      // Monolit Jurnal Stoli (7 distinct parts)
      const slab = new THREE.Mesh(createRoundedBoxGeometry(1.5, 0.12, 0.88, 0.02), stone);
      slab.position.set(0, 0.38, 0);
      registerPart(group, slab, [0, 0.34, 0]);

      const subApron = new THREE.Mesh(createRoundedBoxGeometry(1.26, 0.05, 0.68, 0.01), frame);
      subApron.position.set(0, 0.295, 0);
      registerPart(group, subApron, [0, 0.14, 0]);

      // Twin architectural U-frames
      [-0.58, 0.58].forEach((xPos, idx) => {
        const endFrame = new THREE.Group();
        const barGeo = new THREE.BoxGeometry(0.04, 0.28, 0.04);
        const legA = new THREE.Mesh(barGeo, frame);
        legA.position.set(0, 0.15, -0.32);
        const legB = new THREE.Mesh(barGeo, frame);
        legB.position.set(0, 0.15, 0.32);
        const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.68), frame);
        bottomRail.position.set(0, 0.02, 0);
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.68), frame);
        topRail.position.set(0, 0.29, 0);
        endFrame.add(legA, legB, bottomRail, topRail);
        endFrame.position.set(xPos, 0, 0);
        endFrame.traverse((c) => {
          if (c.isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        endFrame.userData.basePos = endFrame.position.clone();
        endFrame.userData.explodeOffset = new THREE.Vector3(idx === 0 ? -0.32 : 0.32, -0.06, 0);
        group.add(endFrame);
      });

      const stretcher = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.036, 0.05), frame);
      stretcher.position.set(0, 0.02, 0);
      registerPart(group, stretcher, [0, -0.18, 0]);

      // Decorative sculptural stone bowl on top
      const bowlPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.08, 0.0),
        new THREE.Vector2(0.14, 0.04),
        new THREE.Vector2(0.15, 0.085),
        new THREE.Vector2(0.135, 0.085),
        new THREE.Vector2(0.08, 0.02),
        new THREE.Vector2(0.0, 0.02),
      ];
      const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 32), frame);
      bowl.position.set(-0.28, 0.44, 0.08);
      registerPart(group, bowl, [-0.1, 0.56, 0.06]);
    } else if (modelType === 'dining-chair') {
      // Forma Ovqatlanish Stuli (8 distinct parts)
      const legDefs = [
        { pos: [-0.23, 0.24, 0.22], rot: [0.07, 0, -0.06], exp: [-0.16, -0.16, 0.16] },
        { pos: [0.23, 0.24, 0.22], rot: [0.07, 0, 0.06], exp: [0.16, -0.16, 0.16] },
        { pos: [-0.23, 0.24, -0.22], rot: [-0.07, 0, -0.06], exp: [-0.16, -0.16, -0.16] },
        { pos: [0.23, 0.24, -0.22], rot: [-0.07, 0, 0.06], exp: [0.16, -0.16, -0.16] },
      ];
      legDefs.forEach((d) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.011, 0.48, 16), frame);
        leg.position.set(...d.pos);
        leg.rotation.set(...d.rot);
        registerPart(group, leg, d.exp);
      });

      const underCross = new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.03, 0.4, 0.01), frame);
      underCross.position.set(0, 0.45, 0);
      registerPart(group, underCross, [0, 0.05, 0]);

      const seatPan = new THREE.Mesh(createRoundedBoxGeometry(0.5, 0.045, 0.48, 0.02), wood);
      seatPan.position.set(0, 0.49, 0.01);
      registerPart(group, seatPan, [0, 0.24, 0.05]);

      [-0.17, 0.17].forEach((xPos, i) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 16), frame);
        post.position.set(xPos, 0.67, -0.22);
        post.rotation.x = -0.12;
        registerPart(group, post, [i === 0 ? -0.12 : 0.12, 0.28, -0.18]);
      });

      const backrest = new THREE.Mesh(createRoundedBoxGeometry(0.5, 0.24, 0.045, 0.02), wood);
      backrest.position.set(0, 0.84, -0.23);
      backrest.rotation.x = -0.14;
      registerPart(group, backrest, [0, 0.48, -0.32]);
    } else if (modelType === 'floor-lamp') {
      // Liniya Tor Sher Chiroq (7 distinct parts)
      const plinth = new THREE.Mesh(createRoundedBoxGeometry(0.38, 0.11, 0.28, 0.015), chrome);
      plinth.position.set(0, 0.055, 0);
      registerPart(group, plinth, [0, -0.14, 0]);

      const colL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.56, 0.04), frame);
      colL.position.set(-0.12, 0.89, 0);
      registerPart(group, colL, [-0.22, 0.12, 0]);

      const colR = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.56, 0.04), frame);
      colR.position.set(0.12, 0.89, 0);
      registerPart(group, colR, [0.22, 0.12, 0]);

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.035, 0.04), frame);
      topBar.position.set(0, 1.655, 0);
      registerPart(group, topBar, [0, 0.42, 0]);

      const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.04), frame);
      midBar.position.set(0, 0.34, 0);
      registerPart(group, midBar, [0, 0.04, 0]);

      const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.18, 24), glow);
      diffuser.position.set(0, 0.99, 0);
      registerPart(group, diffuser, [0, 0.22, 0.28]);

      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.08, 16), frame);
      topCap.position.set(0, 1.6, 0);
      registerPart(group, topCap, [0, 0.36, 0.28]);
    } else {
      // Krono Minimalist Konsol (10 distinct parts)
      const plinth = new THREE.Mesh(createRoundedBoxGeometry(1.94, 0.12, 0.42, 0.01), frame);
      plinth.position.set(0, 0.06, 0);
      registerPart(group, plinth, [0, -0.18, 0]);

      const carcass = new THREE.Mesh(createRoundedBoxGeometry(2.14, 0.5, 0.48, 0.015), wood);
      carcass.position.set(0, 0.37, 0);
      registerPart(group, carcass, [0, 0.04, -0.12]);

      const topSlab = new THREE.Mesh(createRoundedBoxGeometry(2.18, 0.05, 0.52, 0.012), stone);
      topSlab.position.set(0, 0.645, 0);
      registerPart(group, topSlab, [0, 0.36, 0]);

      // 4 Fluted Cabinet Doors + Handles
      [-0.78, -0.26, 0.26, 0.78].forEach((xPos, idx) => {
        const door = new THREE.Mesh(createRoundedBoxGeometry(0.5, 0.47, 0.03, 0.008), wood);
        door.position.set(xPos, 0.37, 0.255);
        registerPart(group, door, [(idx - 1.5) * 0.14, 0.08, 0.36]);

        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.18, 0.02), chrome);
        handle.position.set(xPos + (idx % 2 === 0 ? 0.19 : -0.19), 0.38, 0.278);
        registerPart(group, handle, [(idx - 1.5) * 0.14, 0.08, 0.48]);
      });
    }

    return group;
  }

  setProduct(modelType, finishId = this.currentFinishId) {
    this.currentModelType = modelType;
    this._applyFinishColors(finishId);

    this._disposeGroup(this.activeGroup);
    if (this.dimensionHelper) {
      this.scene.remove(this.dimensionHelper);
      this.dimensionHelper.geometry?.dispose();
      this.dimensionHelper = null;
    }

    this.activeGroup = this._buildFurnitureGroup(modelType);
    this.scene.add(this.activeGroup);

    // Build subtle dimension wireframe box helper
    const box = new THREE.Box3().setFromObject(this.activeGroup);
    this.dimensionHelper = new THREE.Box3Helper(box, 0xa1a1aa);
    this.dimensionHelper.visible = this.showDimensions;
    this.scene.add(this.dimensionHelper);

    this.currentExplode = 0;
    this.setExplode(this.targetExplode);
    this.requestRender();
  }

  setFinish(finishId) {
    this._applyFinishColors(finishId);
    this.requestRender();
  }

  setCameraPreset(presetKey) {
    const preset = CAMERA_PRESETS[presetKey] || CAMERA_PRESETS.iso;
    _targetCamPos.set(...preset.pos);
    _targetLookAt.set(...preset.target);
    this.isTransitioningCamera = true;
    this._scheduleFrame();
  }

  setExplode(percent) {
    this.targetExplode = Math.max(0, Math.min(1, percent / 100));
    this._scheduleFrame();
  }

  setAutoRotate(enabled) {
    this.autoRotate = Boolean(enabled);
    if (this.controls) {
      this.controls.autoRotate = this.autoRotate;
    }
    this._scheduleFrame();
  }

  setShowDimensions(visible) {
    this.showDimensions = Boolean(visible);
    if (this.dimensionHelper) {
      this.dimensionHelper.visible = this.showDimensions;
    }
    this.requestRender();
  }

  renderProductSnapshot(modelType, finishId = 'black') {
    if (!this.renderer || !this.scene || !this.camera) return '';
    const prevModel = this.currentModelType;
    const prevFinish = this.currentFinishId;
    const prevBg = this.scene.background.clone();
    const prevFog = this.scene.fog;
    const prevCamPos = this.camera.position.clone();
    const prevTarget = this.controls.target.clone();
    const prevPlinth = this.stagePlinth.visible;
    const prevRing = this.stageRing.visible;
    const prevDim = this.showDimensions;

    this.scene.background = new THREE.Color(0xe5e5e3);
    this.scene.fog = null;
    this.stagePlinth.visible = false;
    this.stageRing.visible = false;
    this.setShowDimensions(false);

    this.setProduct(modelType, finishId);
    this.camera.position.set(2.45, 1.38, 2.55);
    this.controls.target.set(0, 0.36, 0);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/jpeg', 0.9);

    // Restore studio state
    this.scene.background = prevBg;
    this.scene.fog = prevFog;
    this.stagePlinth.visible = prevPlinth;
    this.stageRing.visible = prevRing;
    this.camera.position.copy(prevCamPos);
    this.controls.target.copy(prevTarget);
    this.setShowDimensions(prevDim);
    this.setProduct(prevModel, prevFinish);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    return dataUrl;
  }

  _handleResize() {
    if (!this.renderer || !this.camera || !this.mountEl) return;
    const width = Math.max(300, this.mountEl.clientWidth);
    const height = Math.max(420, this.mountEl.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  _applyExplodeStep(delta) {
    this.currentExplode = THREE.MathUtils.damp(
      this.currentExplode,
      this.targetExplode,
      7.5,
      delta,
    );
    if (this.activeGroup) {
      this.activeGroup.children.forEach((child) => {
        if (child.userData.basePos && child.userData.explodeOffset) {
          _vec3
            .copy(child.userData.basePos)
            .addScaledVector(child.userData.explodeOffset, this.currentExplode);
          child.position.copy(_vec3);
        }
      });
    }
    return Math.abs(this.currentExplode - this.targetExplode) > 0.001;
  }

  _applyCameraStep(delta) {
    if (!this.isTransitioningCamera) return false;
    const alpha = 1 - Math.exp(-6.5 * delta);
    this.camera.position.lerp(_targetCamPos, alpha);
    this.controls.target.lerp(_targetLookAt, alpha);
    if (this.camera.position.distanceTo(_targetCamPos) < 0.02) {
      this.camera.position.copy(_targetCamPos);
      this.controls.target.copy(_targetLookAt);
      this.isTransitioningCamera = false;
    }
    return this.isTransitioningCamera;
  }

  _afterDraw(cb) {
    const gl = this.renderer.getContext();
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  requestRender() {
    if (this.disposed || !this.renderer) return;
    if (this.autoRotate || this.isTransitioningCamera) {
      this._scheduleFrame();
      return;
    }
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      const delta = Math.min(this.clock.getDelta(), 0.05);
      const stillExploding = this._applyExplodeStep(delta);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty || stillExploding) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) this._afterDraw(done);
      else done();
    });
  }

  _scheduleFrame() {
    if (this.disposed || !this.renderer) return;
    this._stopLoop();
    const tick = () => {
      if (this.disposed) return;
      const delta = Math.min(this.clock.getDelta(), 0.05);
      const stillExploding = this._applyExplodeStep(delta);
      const stillMovingCam = this._applyCameraStep(delta);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      if (this.autoRotate || stillExploding || stillMovingCam) {
        if (this.isSoftwareGl) {
          this._afterDraw(tick);
        } else {
          this.frameId = requestAnimationFrame(tick);
        }
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  _stopLoop() {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  }

  dispose() {
    this.disposed = true;
    this._stopLoop();
    window.removeEventListener('resize', this._onResize);
    this._disposeGroup(this.activeGroup);
    if (this.envTexture) this.envTexture.dispose();
    if (this.textures) {
      this.textures.fabricTex.dispose();
      this.textures.stoneTex.dispose();
      this.textures.shadowTex.dispose();
    }
    if (this.controls) this.controls.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}
