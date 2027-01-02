// Sky dome (gradient, stadium-light glow, moon or sun, daytime clouds), stars, lighting
// presets, a reflection environment for glossy helmets, the shadow-casting key light,
// atmospheric haze and weather particles (snow / rain).
import * as THREE from 'three';
import { installScatter, ScatterFog } from './scatter.js';

installScatter();  // (before any material compiles: it swaps three's fog chunks)

// key = the main light: the sun, or the stadium's light banks at night (high and mostly overhead).
const PRESETS = {
  night: {
    top: 0x01030a, horizon: 0x0e1628, glow: 0xffd9a8, glowAmt: 0.55, hemiSky: 0xc9d8ff, hemiGround: 0x24361f, hemi: 0.9,
    key: 0xfff3e0, keyI: 2.1, keyPos: [18, 80, 26], amb: 0.12, stars: true, moon: true, clouds: 0, crowdBright: 0.95,
    haze: 0x1c2333, hazeMul: 1, env: { sky: 0x02050d, ground: 0x123a16, stands: 0.08, lights: 14, sun: 0 }, envI: 0.75, exposure: 1.12,
    // a real night sky (the Milky Way over a dark site), turned by rot; moon and stadium glow drawn on it
    photo: { sky: 'assets/sky/night_sky.jpg', env: 'assets/sky/night_env.jpg', rot: 0.18 },
    scatter: { mie: 0.12, warm: 0.45 },
  },
  day: {
    top: 0x2a6bd1, horizon: 0xb9d6f1, glow: 0xffffff, glowAmt: 0.0, hemiSky: 0xdcebff, hemiGround: 0x3d5a2a, hemi: 0.72,
    key: 0xfff4e4, keyI: 3.1, keyPos: [-60, 90, 40], amb: 0.06, stars: false, moon: false, clouds: 1, crowdBright: 1.0,
    haze: 0xb1b4bf, hazeMul: 1.5, env: { sky: 0x5a8fd8, ground: 0x2f6a2c, stands: 0.25, lights: 0, sun: 40 }, envI: 0.55, exposure: 1.15,
    // a real sky photo; the sun light comes from where the sun is in it (az: compass angle we turn it
    // to), but a little lower (32 degrees, not 48): an afternoon game, long shadows, and the press
    // box side's stands shading the far sideline
    photo: { sky: 'assets/sky/day_sky.jpg', env: 'assets/sky/day_env.jpg', sunU: 0.5952, sunEl: 0.8356, lightEl: 0.47, az: 2.8 },
    // High: the haze thins with height, goes blue with distance and glows toward the sun (mie)
    scatter: { mie: 0.3, warm: 0.15 },
    rays: { amt: 0.5, col: 0xfff2dc },  // High: sun shafts past the stands (world/post.js)
  },
  sunset: {
    top: 0x1a2658, horizon: 0xff8a3d, glow: 0xffb070, glowAmt: 0.25, hemiSky: 0xffd2a8, hemiGround: 0x3a2a22, hemi: 0.85,
    key: 0xffb070, keyI: 2.3, keyPos: [-120, 25, -40], amb: 0.1, stars: false, moon: false, clouds: 0.7, crowdBright: 0.92,
    haze: 0x98a1a2, hazeMul: 0.9, env: { sky: 0x6a4a6a, ground: 0x2a4a22, stands: 0.18, lights: 6, sun: 25 }, envI: 0.7, exposure: 1.12,
    // (the light comes from a little higher than the sun in the photo, 24 degrees instead of 14,
    // so the stands shade only the near end of the field instead of all of it)
    photo: { sky: 'assets/sky/evening_sky.jpg', env: 'assets/sky/evening_env.jpg', sunU: 0.6066, sunEl: 0.2459, lightEl: 0.42, az: -1.32 },
    scatter: { mie: 0.45, warm: 0.9 },
    rays: { amt: 0.8, col: 0xffc27a },
  },
  snow: {
    top: 0x252a33, horizon: 0x7d8693, glow: 0xffe8cc, glowAmt: 0.35, hemiSky: 0xdfe6f0, hemiGround: 0x7a8088, hemi: 1.05,
    key: 0xf0f4ff, keyI: 1.5, keyPos: [20, 80, 30], amb: 0.14, stars: false, moon: false, clouds: 0, crowdBright: 0.88,
    haze: 0x8d96a3, hazeMul: 2.4, env: { sky: 0x4a515c, ground: 0x8a9098, stands: 0.15, lights: 9, sun: 0 }, envI: 0.75, exposure: 1.05,
    scatter: { mie: 0.22, warm: 0.2 },
  },
  rain: {
    top: 0x080b10, horizon: 0x263040, glow: 0xffe0bb, glowAmt: 0.45, hemiSky: 0xaab6c8, hemiGround: 0x22281f, hemi: 0.95,
    key: 0xdde6ff, keyI: 1.7, keyPos: [20, 80, 30], amb: 0.12, stars: false, moon: false, clouds: 0, crowdBright: 0.85,
    haze: 0x252d3a, hazeMul: 2.0, env: { sky: 0x0b0f16, ground: 0x10301a, stands: 0.08, lights: 12, sun: 0 }, envI: 0.9, exposure: 1.1,
    scatter: { mie: 0.22, warm: 0.35 },
  },
};

const SKY_VERT = 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const SKY_FRAG = /* glsl */`
  uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGlow; uniform float uGlowAmt;
  uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uDisc; uniform float uHalo;
  uniform float uClouds; uniform float uTime; uniform vec3 uCloudCol;
  varying vec3 vP;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a*noise(p); p = p*2.03 + 17.0; a *= 0.5; } return v; }
  float fbm3(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a*noise(p); p = p*2.03 + 17.0; a *= 0.5; } return v * 1.14; }
  void main(){
    vec3 d = normalize(vP);
    float t = clamp(d.y * 1.6, 0.0, 1.0);
    vec3 c = mix(uHorizon, uTop, sqrt(t));
    c += uGlow * uGlowAmt * exp(-max(d.y, 0.0) * 4.5);          // stadium light glowing in the haze
    float sd = max(dot(d, uSunDir), 0.0);
    c += uSunCol * (smoothstep(0.99955, 0.9998, sd) * uDisc + pow(sd, 90.0) * uHalo + pow(sd, 8.0) * uHalo * 0.08);
    if (uClouds > 0.0 && d.y > 0.0) {
      // big fair-weather clouds: bright where they face the sun, grey underneath
      vec2 p = d.xz / (d.y + 0.2) * 0.85 + vec2(uTime * 0.004, uTime * 0.0015);
      float n = fbm(p);
      float cl = smoothstep(0.43, 0.68, n) * smoothstep(0.0, 0.22, d.y) * uClouds;
      vec2 toSun = normalize(uSunDir.xz + vec2(1e-4)) * 0.22;
      float lit = clamp(0.7 + (n - fbm3(p + toSun)) * 2.6, 0.45, 1.05);
      vec3 cc = uCloudCol * mix(0.7, 1.04, lit) * mix(0.86, 1.0, smoothstep(0.45, 0.8, n));
      c = mix(c, cc, cl * 0.96);
    }
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Sky photo: the upper half of an equirectangular image, turned about the vertical by uRot.
// Already tone-mapped, so it is drawn as it is. full = the image is a whole sphere (reflections).
// extra (night): the stadium's glow in the haze and the moon, as on the gradient sky.
// hdr (High, with bloom): the sun in the photo is made far brighter than white, so it blooms
// like the real thing (at sunP: where apply() turned the photo's sun to).
const PHOTO_FRAG = /* glsl */`
  uniform sampler2D uMap; uniform float uRot; uniform float uFull;
  uniform float uExtra; uniform vec3 uGlow; uniform float uGlowAmt;
  uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uDisc; uniform float uHalo;
  uniform vec3 uSunP; uniform float uHdr;
  varying vec3 vP;
  void main(){
    vec3 d = normalize(vP);
    float u = fract(atan(d.z, d.x) / 6.2831853 + 0.5 + uRot);
    float v = uFull > 0.5 ? asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5 : asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
    vec3 c = texture2D(uMap, vec2(u, v)).rgb;
    if (uExtra > 0.5) {
      c += uGlow * uGlowAmt * exp(-max(d.y, 0.0) * 4.5);
      float sd = max(dot(d, uSunDir), 0.0);
      c += uSunCol * (smoothstep(0.99955, 0.9998, sd) * uDisc + pow(sd, 90.0) * uHalo + pow(sd, 8.0) * uHalo * 0.08);
    }
    if (uHdr > 0.0) {
      float sp = max(dot(d, uSunP), 0.0);
      c *= 1.0 + uHdr * (smoothstep(0.9993, 0.99985, sp) * 7.0 + pow(sp, 900.0) * 1.2);
    }
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.uniforms = {
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uGlowAmt: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uDisc: { value: 0 }, uHalo: { value: 0 },
      uClouds: { value: 0 }, uTime: { value: 0 }, uCloudCol: { value: new THREE.Color(0xffffff) },
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(700, 32, 16),
      new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG }));
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    scene.add(sky);
    this.sky = sky;
    // the photo sky (day, sunset): drawn instead of the gradient sky once its image has loaded
    const gu = this.uniforms;
    this.photoU = {
      uMap: { value: null }, uRot: { value: 0 }, uFull: { value: 0 }, uExtra: { value: 0 },
      uGlow: gu.uGlow, uGlowAmt: gu.uGlowAmt, uSunDir: gu.uSunDir, uSunCol: gu.uSunCol, uDisc: gu.uDisc, uHalo: gu.uHalo,
      uSunP: { value: new THREE.Vector3(0, 1, 0) }, uHdr: { value: 0 },
    };
    this.hdr = false;
    this.photoSky = new THREE.Mesh(sky.geometry, new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: this.photoU, vertexShader: SKY_VERT, fragmentShader: PHOTO_FRAG,
    }));
    this.photoSky.renderOrder = -10;
    this.photoSky.frustumCulled = false;
    this.photoSky.visible = false;
    scene.add(this.photoSky);
    this.photos = {};

    // Stars
    const n = 1800, sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.9 + 0.1);
      sp[i * 3] = 650 * Math.sin(ph) * Math.cos(th);
      sp[i * 3 + 1] = 650 * Math.cos(ph);
      sp[i * 3 + 2] = 650 * Math.sin(ph) * Math.sin(th);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.75, depthWrite: false, fog: false, toneMapped: false }));
    scene.add(this.stars);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.2);
    scene.add(this.hemi, this.sun, this.sun.target, this.ambient);

    this.weather = null;
    this.mode = 'night';
    this.envRT = null;
    this.time = 0;
    this.gfx = null;
  }

  // Graphics profile: real shadows and haze strength.
  setProfile(gfx) {
    this.gfx = gfx;
    const s = this.sun;
    s.castShadow = !!gfx.shadows;
    if (gfx.shadows) {
      s.shadow.mapSize.set(gfx.shadowMap, gfx.shadowMap);
      const c = s.shadow.camera;
      c.left = -24; c.right = 24; c.top = 24; c.bottom = -24; c.near = 10; c.far = 220;
      c.updateProjectionMatrix();
      s.shadow.bias = -0.0004;
      s.shadow.normalBias = 0.03;
      s.shadow.radius = 2.5;
      if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; }
    }
  }

  apply(mode, stadium, home) {
    const p = PRESETS[mode] || PRESETS.night;
    this.mode = mode;
    this.preset = p;
    const u = this.uniforms;
    u.uTop.value.set(p.top); u.uHorizon.value.set(p.horizon); u.uGlow.value.set(p.glow); u.uGlowAmt.value = p.glowAmt;
    this.sunDir.set(...p.keyPos).normalize();
    const ph = p.photo, photoSun = ph && ph.sunU != null;
    // where the sun is drawn (the photo's own sun when there is one): the haze glows toward it
    const glowDir = this.sunDir.clone();
    if (photoSun) {
      const el = ph.lightEl || ph.sunEl;
      this.sunDir.set(Math.cos(el) * Math.cos(ph.az), Math.sin(el), Math.cos(el) * Math.sin(ph.az));
      this.photoU.uRot.value = ph.sunU - 0.5 - ph.az / (Math.PI * 2);
      this.photoU.uSunP.value.set(Math.cos(ph.sunEl) * Math.cos(ph.az), Math.sin(ph.sunEl), Math.cos(ph.sunEl) * Math.sin(ph.az));
      glowDir.copy(this.photoU.uSunP.value);
    } else {
      if (ph) this.photoU.uRot.value = ph.rot || 0;
      glowDir.copy(this.sunDir);
    }
    this.photoU.uExtra.value = ph && !photoSun ? 1 : 0;
    this.setHDR(this.hdr);
    this.showPhoto(ph);
    if (p.moon) { u.uSunDir.value.set(-0.45, 0.42, -0.79).normalize(); u.uSunCol.value.set(0xdfe8ff); u.uDisc.value = 1.4; u.uHalo.value = 0.25; }
    else if (p.env.sun) { u.uSunDir.value.copy(this.sunDir); u.uSunCol.value.set(p.key); u.uDisc.value = 6; u.uHalo.value = 0.6; }
    else { u.uDisc.value = 0; u.uHalo.value = 0; }
    u.uClouds.value = p.clouds;
    u.uCloudCol.value.set(mode === 'sunset' ? 0xffc9a0 : 0xffffff);
    this.hemi.color.set(p.hemiSky); this.hemi.groundColor.set(p.hemiGround); this.hemi.intensity = p.hemi;
    this.sun.color.set(p.key); this.sun.intensity = p.keyI;
    this.ambient.intensity = p.amb;
    this.stars.visible = p.stars && !this.photoSky.visible;  // (a night photo has its own stars)
    if (this.renderer) this.renderer.toneMappingExposure = p.exposure;
    const haze = this.gfx ? this.gfx.haze : 0.0016;
    const sc = this.gfx && this.gfx.scatter && p.scatter;
    this.scene.fog = sc ? new ScatterFog(p.haze, haze * p.hazeMul, glowDir, sc.mie, sc.warm) : new THREE.FogExp2(p.haze, haze * p.hazeMul);
    if (stadium) {
      stadium.crowd.uniforms.uBright.value = p.crowdBright;
      if (stadium.setOpenAir) stadium.setOpenAir(mode === 'day' || mode === 'sunset');
      stadium.setNight(mode === 'night' || mode === 'rain' || mode === 'snow');
      stadium.crowd.setFog(this.scene.fog);
    }
    this.buildReflections(p, home);
    if (this.weather) { this.scene.remove(this.weather); this.weather.geometry.dispose(); this.weather = null; }
    if (mode === 'snow' || mode === 'rain') this.makeWeather(mode);
  }

  // HDR output (High on a flat screen: the bloom sees values above white): the sun in a sky
  // photo is pushed far past white so it blooms. Off in VR, which has no bloom.
  setHDR(on) {
    this.hdr = on;
    const ph = this.preset && this.preset.photo;
    this.photoU.uHdr.value = on && ph && ph.sunU != null ? 1 : 0;
  }

  // The sun for the post-processing's light shafts: where it is drawn in the sky photo, while
  // that sky is on show (not in the locker room or the tunnel); null otherwise.
  raySun() {
    const p = this.preset;
    if (!p || !p.rays || !p.photo || p.photo.sunU == null || !this.photoSky.visible) return null;
    return this.photoU.uSunP.value;
  }

  // Share of the field in the sun (the stands shade it when the sun is low): players in the
  // shade get sky light instead of the sun.
  setFieldSun(share) {
    const p = this.preset;
    if (!p) return;
    this.sun.intensity = p.keyI * (0.22 + 0.78 * share);
    this.hemi.intensity = p.hemi * (1 + 0.35 * (1 - share));
  }

  // Load (once) and show a sky photo; the gradient sky stays up until it arrives.
  showPhoto(ph) {
    const want = ph ? ph.sky : null;
    this.photoWant = want;
    const ready = want && this.photos[want] && this.photos[want].sky;
    this.photoSky.visible = !!ready;
    this.sky.visible = !ready;
    if (ready) this.photoU.uMap.value = this.photos[want].sky;
    if (!want || this.photos[want]) return;
    const rec = this.photos[want] = { sky: null, env: null };
    const L = new THREE.TextureLoader();
    const prep = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; return t; };
    L.load(ph.sky, (t) => {
      rec.sky = prep(t);
      // (only swap if the sky is on show: not while a scene hides it, e.g. the game-day locker room)
      if (this.photoWant === want) { this.photoU.uMap.value = t; if (this.sky.visible) { this.photoSky.visible = true; this.sky.visible = false; this.stars.visible = false; } }
    });
    L.load(ph.env, (t) => {
      rec.env = prep(t);
      if (this.photoWant === want && this.preset) this.buildReflections(this.preset, this.home);
    });
  }

  // A tiny stand-in stadium rendered into a prefiltered environment map: sky, turf, stands and
  // a ring of light banks. Glossy helmets, facemasks and the ball reflect it.
  buildReflections(p, home) {
    if (!this.renderer || (this.gfx && !this.gfx.envMap)) { this.scene.environment = null; return; }
    const s = new THREE.Scene();
    const e = p.env;
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(e.sky) }, b: { value: new THREE.Color(p.horizon) } },
      vertexShader: SKY_VERT, fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(b, a, sqrt(clamp(vP.y*1.5,0.0,1.0))), 1.0); }',
    });
    const envPhoto = p.photo && this.photos[p.photo.sky] && this.photos[p.photo.sky].env;
    this.home = home;
    if (envPhoto) {
      skyMat.dispose();
      s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 24, 12), new THREE.ShaderMaterial({
        side: THREE.BackSide, toneMapped: false, vertexShader: SKY_VERT, fragmentShader: PHOTO_FRAG,
        uniforms: { uMap: { value: envPhoto }, uRot: { value: this.photoU.uRot.value }, uFull: { value: 1 } },
      })));
    } else s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 24, 12), skyMat));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: e.ground }));
    ground.position.y = -1.6;
    s.add(ground);
    const standCol = new THREE.Color(home ? home.primary : 0x777777).multiplyScalar(e.stands);
    const stands = new THREE.Mesh(new THREE.CylinderGeometry(70, 45, 34, 32, 1, true), new THREE.MeshBasicMaterial({ color: standCol, side: THREE.BackSide }));
    stands.position.y = 14;
    s.add(stands);
    if (e.lights) {
      const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.9).multiplyScalar(e.lights) });
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.BoxGeometry(9, 3.5, 1), lm);
        b.position.set(Math.sin(a) * 62, 44, Math.cos(a) * 62);
        b.lookAt(0, 0, 0);
        s.add(b);
      }
    }
    if (e.sun && !envPhoto) {
      const sun = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.key).multiplyScalar(e.sun) }));
      sun.position.copy(this.sunDir).multiplyScalar(85);
      s.add(sun);
    }
    const pm = new THREE.PMREMGenerator(this.renderer);
    const rt = pm.fromScene(s, 0.035, 0.1, 200);
    pm.dispose();
    s.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = p.envI;
  }

  makeWeather(kind) {
    const n = kind === 'snow' ? 2500 : 3000;
    this.wBox = { x: 36, y: 22, z: 36 };
    const geo = new THREE.BufferGeometry();
    if (kind === 'snow') {
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (Math.random() - 0.5) * this.wBox.x;
        pos[i * 3 + 1] = Math.random() * this.wBox.y;
        pos[i * 3 + 2] = (Math.random() - 0.5) * this.wBox.z;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.weather = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.9, depthWrite: false }));
    } else {
      const pos = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) {
        const x = (Math.random() - 0.5) * this.wBox.x, y = Math.random() * this.wBox.y, z = (Math.random() - 0.5) * this.wBox.z;
        pos.set([x, y, z, x + 0.03, y + 0.5, z], i * 6);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.weather = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fb4d0, transparent: true, opacity: 0.45, depthWrite: false }));
    }
    this.weather.frustumCulled = false;
    this.weatherKind = kind;
    this.scene.add(this.weather);
  }

  update(dt, center) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    // Key light (and its shadow box) follows the action. Snapped to shadow texels to stop shimmer.
    const s = this.sun;
    if (s.castShadow && this.gfx) {
      const texel = 48 / this.gfx.shadowMap;
      const cx = Math.round(center.x / texel) * texel, cz = Math.round(center.z / texel) * texel;
      s.target.position.set(cx, 0, cz);
      s.position.set(cx + this.sunDir.x * 120, this.sunDir.y * 120, cz + this.sunDir.z * 120);
    } else {
      s.target.position.set(0, 0, 0);
      s.position.copy(this.sunDir).multiplyScalar(100);
    }
    s.target.updateMatrixWorld();
    if (!this.weather) return;
    const arr = this.weather.geometry.attributes.position.array;
    const B = this.wBox;
    this.weather.position.set(center.x, 0, center.z);
    if (this.weatherKind === 'snow') {
      const t = performance.now() * 0.001;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * 1.1;
        arr[i] += Math.sin(t + i) * dt * 0.3;
        if (arr[i + 1] < 0) arr[i + 1] += B.y;
      }
    } else {
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= dt * 16; arr[i + 4] -= dt * 16;
        if (arr[i + 1] < 0) { arr[i + 1] += B.y; arr[i + 4] += B.y; }
      }
    }
    this.weather.geometry.attributes.position.needsUpdate = true;
  }
}
