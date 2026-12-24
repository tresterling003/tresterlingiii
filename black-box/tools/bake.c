/* Light baking kernel for tools/bake.mjs. Direct light plus two diffuse bounces, four light groups.
   cc -O3 -march=native -fopenmp -ffast-math bake.c -lm -o bake;  ./bake in.bin out.bin */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
typedef struct { float lo[3]; int a; float hi[3]; int n; } Node; /* n > 0: leaf of n triangles from a. n = 0: children a, a+1 */
typedef struct { float group, hall, kind, power, pos[3], u[3], v[3]; } Light; /* kind 0 shade, 1 down, 2 bulb, 3 area */
static V sub(V a, V b) { return (V){a.x - b.x, a.y - b.y, a.z - b.z}; }
static V cross(V a, V b) { return (V){a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }

static int nt, total, verts, aw, nl, rays, split;
static float *tri, *alb, *src; static V *pos, *nor; static uint8_t *use; static Light *lights;
static float *E, *D, *B; static Node *nodes; static int nn, *ord; static float *cen; static V *P0, *E1, *E2;

static int cmpAxis; static int cmp(const void *a, const void *b) { float d = cen[*(int *)a * 3 + cmpAxis] - cen[*(int *)b * 3 + cmpAxis]; return d < 0 ? -1 : d > 0; }
static void build(int id, int a, int n) {
  Node *N = &nodes[id]; float cl[3] = {1e9, 1e9, 1e9}, ch[3] = {-1e9, -1e9, -1e9};
  for (int k = 0; k < 3; k++) { N->lo[k] = 1e9; N->hi[k] = -1e9; }
  for (int i = a; i < a + n; i++) { float *t = tri + ord[i] * 9; for (int k = 0; k < 9; k++) { if (t[k] < N->lo[k % 3]) N->lo[k % 3] = t[k]; if (t[k] > N->hi[k % 3]) N->hi[k % 3] = t[k]; } for (int k = 0; k < 3; k++) { float c = cen[ord[i] * 3 + k]; if (c < cl[k]) cl[k] = c; if (c > ch[k]) ch[k] = c; } }
  if (n <= 4) { N->a = a; N->n = n; return; }
  int ax = 0; for (int k = 1; k < 3; k++) if (ch[k] - cl[k] > ch[ax] - cl[ax]) ax = k;
  /* spatial middle, or the median when that is lopsided */
  float mid = (cl[ax] + ch[ax]) / 2; int i = a, j = a + n - 1;
  while (i <= j) { if (cen[ord[i] * 3 + ax] < mid) i++; else { int t = ord[i]; ord[i] = ord[j]; ord[j--] = t; } }
  int l = i - a; if (l < n / 16 || l > n - n / 16 || !l || l == n) { cmpAxis = ax; qsort(ord + a, n, sizeof(int), cmp); l = n / 2; }
  int c = nn; nn += 2; N->a = c; N->n = 0; build(c, a, l); build(c + 1, a + l, n - l);
}
static int hit(V o, V d, float tmax, float *T, float *U, float *W, int any) {
  V inv = {1 / d.x, 1 / d.y, 1 / d.z}; int st[64], sp = 0, best = -1; st[sp++] = 0;
  while (sp) {
    Node *N = &nodes[st[--sp]];
    float a = (N->lo[0] - o.x) * inv.x, b = (N->hi[0] - o.x) * inv.x, c = (N->lo[1] - o.y) * inv.y, e = (N->hi[1] - o.y) * inv.y, f = (N->lo[2] - o.z) * inv.z, g = (N->hi[2] - o.z) * inv.z;
    float t0 = fmaxf(fmaxf(fminf(a, b), fminf(c, e)), fminf(f, g)), t1 = fminf(fminf(fmaxf(a, b), fmaxf(c, e)), fmaxf(f, g));
    if (t1 < fmaxf(t0, 0) || t0 > tmax) continue;
    if (!N->n) { int ax = 0; float ex = 0; for (int k = 0; k < 3; k++) { float q = N->hi[k] - N->lo[k]; if (q > ex) { ex = q; ax = k; } }
      Node *L = &nodes[N->a], *R = L + 1; float s = (L->lo[ax] + L->hi[ax] - R->lo[ax] - R->hi[ax]) * (ax == 0 ? d.x : ax == 1 ? d.y : d.z);
      if (s < 0) { st[sp++] = N->a + 1; st[sp++] = N->a; } else { st[sp++] = N->a; st[sp++] = N->a + 1; } continue; }
    for (int i = N->a; i < N->a + N->n; i++) {
      V p = cross(d, E2[i]); float det = dot(E1[i], p); if (fabsf(det) < 1e-12f) continue; float id = 1 / det; V s = sub(o, P0[i]); float u = dot(s, p) * id; if (u < 0 || u > 1) continue;
      V q = cross(s, E1[i]); float v = dot(d, q) * id; if (v < 0 || u + v > 1) continue; float t = dot(E2[i], q) * id; if (t <= 1e-5f || t >= tmax) continue;
      if (any) return 1; tmax = t; best = i; *T = t; *U = u; *W = v;
    }
  }
  return any ? 0 : best;
}
static float rnd(uint32_t *s) { *s += 0x6d2b79f5; uint32_t t = *s; t = (t ^ t >> 15) * (t | 1); t ^= t + (t ^ t >> 7) * (t | 61); return (t ^ t >> 14) / 4294967296.f; }

static void direct(int k) {
  uint32_t sd = k * 7 + 1; V N = nor[k], P = {pos[k].x + N.x * .004f, pos[k].y + N.y * .004f, pos[k].z + N.z * .004f};
  for (int i = 0; i < nl; i++) { Light *L = &lights[i]; int kind = L->kind; if (split && (P.z > 5.8f) != (L->hall > .5f)) continue;
    V lu = {L->u[0], L->u[1], L->u[2]}, lv = {L->v[0], L->v[1], L->v[2]}, ln = cross(lu, lv); float area = sqrtf(dot(ln, ln)); if (area > 0) ln = (V){ln.x / area, ln.y / area, ln.z / area};
    int S = rays < 100 ? (kind == 3 ? 16 : 6) : kind == 3 ? 48 : 24; float sum = 0;
    for (int s = 0; s < S; s++) { V q;
      if (kind == 3) { float a = ((s % 8) + rnd(&sd)) / 8, b = ((s / 8) + rnd(&sd)) / (S / 8); q = (V){L->pos[0] + a * lu.x + b * lv.x, L->pos[1] + a * lu.y + b * lv.y, L->pos[2] + a * lu.z + b * lv.z}; }
      else { float a = rnd(&sd) * 6.283f, c = rnd(&sd) * 2 - 1, r = kind == 1 ? .045f : kind == 2 ? .05f : .055f, w = sqrtf(1 - c * c); q = (V){L->pos[0] + cosf(a) * w * r, L->pos[1] + c * r * (kind == 1 ? .1f : 1), L->pos[2] + sinf(a) * w * r}; }
      V d = sub(q, P); float d2 = dot(d, d), l = sqrtf(d2), cs = dot(d, N) / l, e; if (cs <= 0 || l < .02f) continue; d = (V){d.x / l, d.y / l, d.z / l};
      if (kind == 3) { float c2 = -dot(d, ln); if (c2 <= 0) continue; e = c2 * area * (.55f + .9f * fmaxf(0, d.y)); }
      else if (kind == 1) { if (d.y <= 0) continue; e = powf(d.y, 2.2f) * 1.5f; }
      else if (kind == 0) { float u = (fabsf(d.y) - .62f) / .16f; e = .75f + 1.3f * fminf(1, fmaxf(0, u)); }
      else e = 1;
      if (!hit(P, d, l - (kind == 3 ? .06f : kind == 2 ? .075f : .02f), 0, 0, 0, 1)) sum += e * cs / fmaxf(d2, .012f);
    }
    float v = sum / S * L->power; int g = k * 4 + (int)L->group; D[g] += v; E[g] += v;
  }
}
static void gather(int k) {
  uint32_t sd = 77; V N = nor[k], P = {pos[k].x + N.x * .004f, pos[k].y + N.y * .004f, pos[k].z + N.z * .004f};
  V t = fabsf(N.x) > .9f ? (V){0, 1, 0} : (V){1, 0, 0}; t = cross(N, t); float l = sqrtf(dot(t, t)); t = (V){t.x / l, t.y / l, t.z / l}; V b = cross(N, t);
  float o1 = rnd(&sd), o2 = rnd(&sd), acc[4] = {0}; int inside = 0;
  for (int s = 0; s < rays; s++) {
    float u = (s + o1) / rays, a = (s * .6180339887f + o2) * 6.2831853f, r = sqrtf(u), z = sqrtf(1 - u), x = cosf(a) * r, y = sinf(a) * r, T, U, W;
    V d = {t.x * x + b.x * y + N.x * z, t.y * x + b.y * y + N.y * z, t.z * x + b.z * y + N.z * z}; int i = hit(P, d, 40, &T, &U, &W, 0); if (i < 0) continue;
    if (T < .05f && dot(cross(E1[i], E2[i]), d) > 0) { inside++; continue; }
    int f = ord[i]; float *q = src + f * 6, wa = 1 - U - W, rho = alb[f];
    if (q[0] >= 0) { float *A = B + (int)q[0] * 4, *C = B + (int)q[2] * 4, *F = B + (int)q[4] * 4; for (int g = 0; g < 4; g++) acc[g] += rho * (A[g] * wa + C[g] * U + F[g] * W); }
    else { float lx = -1 - (q[0] * wa + q[2] * U + q[4] * W), ly = q[1] * wa + q[3] * U + q[5] * W; float *A = B + (verts + (int)ly * aw + (int)lx) * 4; for (int g = 0; g < 4; g++) acc[g] += rho * A[g]; }
  }
  if (inside > rays * .3f) use[k] = 3;
  int m = rays - inside; if (m < 1) m = 1; for (int g = 0; g < 4; g++) D[k * 4 + g] = acc[g] / m;
}
int main(int c, char **v) {
  if (c < 3) return 2; FILE *f = fopen(v[1], "rb"); int h[7]; if (!f || fread(h, 4, 7, f) != 7) return 3; nt = h[0]; total = h[1]; verts = h[2]; aw = h[3]; nl = h[4]; rays = h[5]; split = h[6];
#define RD(p, n) p = malloc((size_t)(n)); if (fread(p, 1, (size_t)(n), f) != (size_t)(n)) return 4;
  RD(tri, nt * 36L) RD(alb, nt * 4L) RD(src, nt * 24L) RD(pos, total * 12L) RD(nor, total * 12L) RD(lights, nl * sizeof(Light)) RD(use, total) fclose(f);
  E = calloc(total * 4L, 4); D = calloc(total * 4L, 4); B = calloc(total * 4L, 4); ord = malloc(nt * 4L); cen = malloc(nt * 12L); nodes = malloc(nt * 2L * sizeof(Node)); P0 = malloc(nt * 12L); E1 = malloc(nt * 12L); E2 = malloc(nt * 12L);
  for (int i = 0; i < nt; i++) { ord[i] = i; for (int k = 0; k < 3; k++) cen[i * 3 + k] = (tri[i * 9 + k] + tri[i * 9 + 3 + k] + tri[i * 9 + 6 + k]) / 3; }
  nn = 1; build(0, 0, nt);
  for (int i = 0; i < nt; i++) { V *t = (V *)(tri + ord[i] * 9); P0[i] = t[0]; E1[i] = sub(t[1], t[0]); E2[i] = sub(t[2], t[0]); }
#pragma omp parallel for schedule(dynamic, 512)
  for (int k = 0; k < total; k++) if (use[k]) direct(k);
  for (int b = 0; b < 2; b++) {
    memcpy(B, D, total * 16L); memset(D, 0, total * 16L);
#pragma omp parallel for schedule(dynamic, 512)
    for (int k = 0; k < total; k++) if (use[k]) gather(k);
    for (long i = 0; i < total * 4L; i++) E[i] += D[i];
  }
  f = fopen(v[2], "wb"); fwrite(E, 16, total, f); fwrite(use, 1, total, f); fclose(f); return 0;
}
