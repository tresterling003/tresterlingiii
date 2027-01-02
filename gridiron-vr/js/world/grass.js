// GPU-instanced grass: thousands of real blades in a patch round the camera, one draw call.
// Each blade is an instance of one small strip; the vertex shader places it. Blades are fixed
// in the world (a blade's spot wraps round the patch as you move, so nothing swims), take the
// colour of the painted field under them (white on the yard lines, the logo's colours on the
// logo), lean and sway a little in the wind, and shrink to nothing at the patch's edge, where
// the flat turf takes over. Only on the field itself. High: 18,000 blades in a 20 m patch;
// Quest: 4,500 simpler ones in 12 m; none on Low.
import * as THREE from 'three';

export function buildGrass(gfx, fieldTex, L, W) {
  const count = gfx.grass || 0;
  if (!count) return null;
  const size = gfx.name === 'high' ? 20 : 12;
  // one blade: a tapered strip, 3 segments (x: -0.5..0.5 across, y: 0..1 up)
  const bp = [], bi = [];
  const seg = gfx.name === 'high' ? 3 : 2;
  for (let j = 0; j <= seg; j++) {
    const y = j / seg, w = 1 - y * 0.85;
    bp.push(-0.5 * w, y, 0, 0.5 * w, y, 0);
  }
  for (let j = 0; j < seg; j++) { const a = j * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(bp.length / 3).fill([0, 1, 0]).flat(), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(bp.length / 3 * 2).fill(0), 2));
  geo.setIndex(bi);
  const off = new Float32Array(count * 2), rnd = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    off[i * 2] = Math.random() * size; off[i * 2 + 1] = Math.random() * size;
    rnd[i * 3] = Math.random(); rnd[i * 3 + 1] = Math.random(); rnd[i * 3 + 2] = Math.random();
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 3));
  geo.instanceCount = count;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);

  const U = {
    uSize: { value: size }, uTime: { value: 0 }, uField: { value: new THREE.Vector2(L, W) },
    uSunMask: { value: null }, uSunRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uSunOn: { value: 0 },
  };
  const mat = gfx.turfPBR
    ? new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.85, metalness: 0, envMapIntensity: 0.4, side: THREE.DoubleSide })
    : new THREE.MeshLambertMaterial({ map: fieldTex, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aOff; attribute vec3 aRnd;
        uniform float uSize; uniform float uTime; uniform vec2 uField;
        varying float vBlade; varying vec2 vGround;`)
      .replace('#include <begin_vertex>', `
        // wrap the blade's spot round the camera: fixed in the world, always near you
        vec2 cam = cameraPosition.xz;
        vec2 gp = aOff + uSize * floor((cam - aOff) / uSize + 0.5);
        float fade = 1.0 - smoothstep(uSize * 0.28, uSize * 0.48, length(gp - cam));
        // on the field only (length along z, width along x)
        fade *= step(abs(gp.x), uField.y * 0.5 + 1.5) * step(abs(gp.y), uField.x * 0.5 + 1.5);
        float h = mix(0.028, 0.055, aRnd.x) * fade;
        float ang = aRnd.y * 6.2831853;
        vec2 across = vec2(cos(ang), sin(ang));
        // lean (its own, plus the wind) grows with height
        vec2 lean = vec2(sin(ang * 3.0), cos(ang * 2.0)) * 0.35 + vec2(sin(uTime * 1.7 + gp.x * 0.6 + gp.y * 0.4), 0.0) * 0.18;
        float y = position.y;
        vec3 transformed = vec3(gp.x, 0.012, gp.y)
          + vec3(across.x, 0.0, across.y) * position.x * 0.006
          + vec3(lean.x, 0.0, lean.y) * h * y * y
          + vec3(0.0, h * y, 0.0);
        vBlade = y * (0.85 + 0.3 * aRnd.z);
        vGround = gp;
        // the painted field's colour under the blade (uv_vertex already ran: overwrite it)
        #ifdef USE_MAP
          vMapUv = vec2((gp.y + uField.x * 0.5) / uField.x, (gp.x + uField.y * 0.5) / uField.y);
        #endif`)
      ;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vBlade; varying vec2 vGround;
        uniform sampler2D uSunMask; uniform vec4 uSunRect; uniform float uSunOn;`)
      // blades are lit like the turf under them, from either side (no flipped back-face normal)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal); nonPerturbedNormal = normal;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= mix(0.62, 1.08, vBlade);       // darker down in the thatch`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if (uSunOn > 0.5) reflectedLight.directDiffuse *= texture2D(uSunMask, (vGround - uSunRect.xy) / uSunRect.zw).r;`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = !!gfx.shadows;
  mesh.onBeforeRender = () => { U.uTime.value = performance.now() / 1000; };
  mesh.userData.grass = U;
  mesh.setSunMask = (m) => {
    U.uSunOn.value = m ? 1 : 0;
    U.uSunMask.value = m ? m.tex : null;
    if (m) U.uSunRect.value.set(...m.rect);
  };
  return mesh;
}
