// Sky dome, stars, lighting presets and weather particles (snow / rain).
import * as THREE from 'three';

const PRESETS = {
  night: { top: 0x02040c, horizon: 0x16213a, hemiSky: 0xbfd3ff, hemiGround: 0x2a3a22, hemi: 1.15, sun: 0xfff6e8, sunI: 1.6, sunPos: [20, 80, 30], stars: true, crowdBright: 0.95, fog: null },
  day: { top: 0x2b6fd6, horizon: 0xbcd9f2, hemiSky: 0xd8ecff, hemiGround: 0x3d5a2a, hemi: 1.0, sun: 0xffffff, sunI: 2.4, sunPos: [-60, 90, 40], stars: false, crowdBright: 1.0, fog: null },
  sunset: { top: 0x1d2a5c, horizon: 0xff8a3d, hemiSky: 0xffd2a8, hemiGround: 0x3a2a22, hemi: 0.95, sun: 0xffb070, sunI: 2.0, sunPos: [-120, 25, -40], stars: false, crowdBright: 0.92, fog: null },
  snow: { top: 0x2a2f38, horizon: 0x8a929e, hemiSky: 0xdfe6f0, hemiGround: 0x7a8088, hemi: 1.2, sun: 0xf0f4ff, sunI: 1.2, sunPos: [20, 80, 30], stars: false, crowdBright: 0.88, fog: 0x9aa2ae },
  rain: { top: 0x0b0e14, horizon: 0x2b323d, hemiSky: 0xaab6c8, hemiGround: 0x22281f, hemi: 1.05, sun: 0xdde6ff, sunI: 1.3, sunPos: [20, 80, 30], stars: false, crowdBright: 0.85, fog: 0x2b323d },
};

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() } };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(700, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: this.uniforms,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vP; void main(){ float t = clamp(vP.y*1.6, 0.0, 1.0); gl_FragColor = vec4(mix(uHorizon, uTop, sqrt(t)), 1.0); \n#include <colorspace_fragment>\n }',
      }));
    sky.renderOrder = -10;
    scene.add(sky);
    this.sky = sky;

    // Stars
    const n = 1500, sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.9 + 0.1);
      sp[i * 3] = 650 * Math.sin(ph) * Math.cos(th);
      sp[i * 3 + 1] = 650 * Math.cos(ph);
      sp[i * 3 + 2] = 650 * Math.sin(ph) * Math.sin(th);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.8, depthWrite: false }));
    scene.add(this.stars);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.25);
    scene.add(this.hemi, this.sun, this.ambient);

    this.weather = null;
    this.mode = 'night';
  }

  apply(mode, stadium) {
    const p = PRESETS[mode] || PRESETS.night;
    this.mode = mode;
    this.uniforms.uTop.value.set(p.top);
    this.uniforms.uHorizon.value.set(p.horizon);
    this.hemi.color.set(p.hemiSky); this.hemi.groundColor.set(p.hemiGround); this.hemi.intensity = p.hemi;
    this.sun.color.set(p.sun); this.sun.intensity = p.sunI; this.sun.position.set(...p.sunPos);
    this.stars.visible = p.stars;
    if (stadium) {
      stadium.crowd.uniforms.uBright.value = p.crowdBright;
      stadium.setNight(mode === 'night' || mode === 'rain' || mode === 'snow');
    }
    if (this.weather) { this.scene.remove(this.weather); this.weather.geometry.dispose(); this.weather = null; }
    if (mode === 'snow' || mode === 'rain') this.makeWeather(mode);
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
