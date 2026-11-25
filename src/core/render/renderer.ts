/**
 * WebGL2 render engine: one SDF rounded box per instance (segment or bead).
 * Gradient, spaces and all animations are computed in the fragment shader.
 * When metaball mode is active and bead count <= METABALL_MAX, a fullscreen
 * SDF fusion pass replaces the instanced approach.
 */
import { ANIMATION_IDS, type AnimationSettings } from "../animation";
import { GRADIENT_SPACE_IDS, hexToRgb, type GradientSpace } from "../gradient";
import { MAX_RADIUS } from "../metaball";
import { FULLSCREEN_VS, GRID_FS, METABALL_FS, SHAPE_VS, SOLID_FS } from "./shaders";
import { FLOATS_PER_INSTANCE, SEG_TEX_COLS, type Scene } from "./scene";

import type { RenderMode } from "../project";
export type { RenderMode };

/** Max beads for the fullscreen metaball pass; above this, fall back to instanced. */
const METABALL_MAX = 2000;

export interface RenderParams {
  /** Framebuffer size in pixels. */
  width: number;
  height: number;
  /** View center (world units) and pixels per world unit. */
  cx: number;
  cy: number;
  ppu: number;
  background: string;
  gridColor: string;
  showGrid: boolean;
  /** Thickness in cells (0.1 → 1). */
  thickness: number;
  /** 0 → 1 */
  roundness: number;
  mode: RenderMode;
  space: GradientSpace;
  animation: AnimationSettings;
  /** Time in seconds. */
  time: number;
  /** Metaball fusion strength (smin K). */
  sminK?: number;
}

class Program {
  private locs = new Map<string, WebGLUniformLocation | null>();
  constructor(readonly gl: WebGL2RenderingContext, readonly prog: WebGLProgram) {}
  loc(name: string): WebGLUniformLocation | null {
    if (!this.locs.has(name)) this.locs.set(name, this.gl.getUniformLocation(this.prog, name));
    return this.locs.get(name) ?? null;
  }
  f(name: string, v: number) {
    this.gl.uniform1f(this.loc(name), v);
  }
  i(name: string, v: number) {
    this.gl.uniform1i(this.loc(name), v);
  }
  v2(name: string, x: number, y: number) {
    this.gl.uniform2f(this.loc(name), x, y);
  }
  v3(name: string, x: number, y: number, z: number) {
    this.gl.uniform3f(this.loc(name), x, y, z);
  }
  v4(name: string, x: number, y: number, z: number, w: number) {
    this.gl.uniform4f(this.loc(name), x, y, z, w);
  }
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type) as WebGLShader;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader: ${log}`);
  }
  return sh;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram() as WebGLProgram;
  const v = compile(gl, gl.VERTEX_SHADER, vs);
  const f = compile(gl, gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Link: ${gl.getProgramInfoLog(p)}`);
  gl.deleteShader(v);
  gl.deleteShader(f);
  return new Program(gl, p);
}

const rgb01 = (hex: string): [number, number, number] => {
  const [r, g, b] = hexToRgb(hex);
  return [r / 255, g / 255, b / 255];
};

export class GradientRenderer {
  readonly gl: WebGL2RenderingContext;
  private grid: Program;
  private solid: Program;
  private metaball: Program;
  private vao: WebGLVertexArrayObject;
  private quadBuf: WebGLBuffer;
  private instBuf: WebGLBuffer;
  private emptyVao: WebGLVertexArrayObject;
  private paletteTex: WebGLTexture;
  private segTex: WebGLTexture;
  private count = 0;
  private segTexCount = 0;
  private bbox: [number, number, number, number] = [0, 0, 1, 1];

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = (canvas as HTMLCanvasElement).getContext("webgl2", {
      antialias: false,
      alpha: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;

    // Check for RGBA32F texture support (needed for metaball data texture)
    const extFloat = gl.getExtension("EXT_color_buffer_float");
    // OES_texture_float_linear is optional; we use NEAREST so it's not needed

    this.grid = link(gl, FULLSCREEN_VS, GRID_FS);
    this.solid = link(gl, SHAPE_VS, SOLID_FS);
    this.metaball = link(gl, FULLSCREEN_VS, METABALL_FS);

    this.emptyVao = gl.createVertexArray() as WebGLVertexArrayObject;
    this.vao = gl.createVertexArray() as WebGLVertexArrayObject;
    this.quadBuf = gl.createBuffer() as WebGLBuffer;
    this.instBuf = gl.createBuffer() as WebGLBuffer;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    const stride = FLOATS_PER_INSTANCE * 4;
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 32);
    gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);

    this.paletteTex = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, this.paletteTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Segment data texture for metaball fullscreen pass (RGBA32F)
    this.segTex = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, this.segTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Upload scene (strokes → GPU). Call only when the drawing changes. */
  setScene(scene: Scene) {
    const gl = this.gl;
    this.count = scene.count;
    this.bbox = scene.bbox;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, scene.instances, gl.DYNAMIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, this.paletteTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 3, scene.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, scene.palette);

    // Upload segment data texture for metaball pass
    if (scene.segTex && scene.count > 0 && scene.count <= METABALL_MAX) {
      this.segTexCount = scene.count;
      gl.bindTexture(gl.TEXTURE_2D, this.segTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SEG_TEX_COLS, scene.count, 0, gl.RGBA, gl.FLOAT, scene.segTex);
    } else {
      this.segTexCount = 0;
    }
  }

  private common(p: Program, r: RenderParams) {
    p.v2("uRes", r.width, r.height);
    p.v2("uCam", r.cx, r.cy);
    p.f("uPPU", r.ppu);
  }

  private shapeUniforms(p: Program, r: RenderParams, pad: number) {
    const a = r.animation;
    this.common(p, r);
    p.f("uHalfW", r.thickness * 0.5);
    p.f("uPad", pad);
    p.f("uRoundness", r.mode === "metaball" ? 1 : r.roundness);
    p.f("uTime", r.time);
    p.i("uSpace", GRADIENT_SPACE_IDS[r.space]);
    p.v4("uBBox", this.bbox[0], this.bbox[1], this.bbox[2], this.bbox[3]);
    p.i("uAnim", ANIMATION_IDS[a.type]);
    p.v4("uAnimP", a.speed, a.intensity, a.direction, a.frequency);
    p.f("uLoop", a.loop ? 1 : 0);
    p.i("uPalette", 1);
    this.gl.activeTexture(this.gl.TEXTURE1);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.paletteTex);
  }

  render(r: RenderParams) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, r.width, r.height);
    gl.disable(gl.BLEND);

    // 1. Background + grid
    gl.useProgram(this.grid.prog);
    this.common(this.grid, r);
    const [br, bg, bb] = rgb01(r.background);
    const [gr, gg, gb] = rgb01(r.gridColor);
    this.grid.v3("uBg", br, bg, bb);
    this.grid.v3("uGridColor", gr, gg, gb);
    this.grid.f("uShowGrid", r.showGrid ? 1 : 0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (this.count === 0) return;

    const useFullscreenMetaball = r.mode === "metaball" && this.segTexCount > 0 && this.segTexCount <= METABALL_MAX;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    if (useFullscreenMetaball) {
      // 2b. Metaball fullscreen pass with SDF fusion
      const p = this.metaball;
      gl.useProgram(p.prog);
      this.common(p, r);
      p.f("uHalfW", r.thickness * 0.5);
      p.f("uSminK", (r.sminK ?? 0.3) * 2.0); // scale strength for visual impact
      p.i("uSegCount", this.segTexCount);
      p.f("uTime", r.time);
      p.i("uSpace", GRADIENT_SPACE_IDS[r.space]);
      p.v4("uBBox", this.bbox[0], this.bbox[1], this.bbox[2], this.bbox[3]);
      const a = r.animation;
      p.i("uAnim", ANIMATION_IDS[a.type]);
      p.v4("uAnimP", a.speed, a.intensity, a.direction, a.frequency);
      p.f("uLoop", a.loop ? 1 : 0);
      // Bind segment data texture to unit 0
      p.i("uSegTex", 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.segTex);
      // Bind palette to unit 1
      p.i("uPalette", 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.paletteTex);
      // Draw fullscreen triangle
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      // 2a. Instanced rendering (solid or metaball fallback)
      const beads = r.mode === "metaball";
      const pad = (beads ? MAX_RADIUS : r.thickness * 0.5) + 2 / r.ppu;
      gl.useProgram(this.solid.prog);
      this.shapeUniforms(this.solid, r, pad);
      gl.bindVertexArray(this.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    }

    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    [this.grid, this.solid, this.metaball].forEach((p) => gl.deleteProgram(p.prog));
    gl.deleteBuffer(this.quadBuf);
    gl.deleteBuffer(this.instBuf);
    gl.deleteVertexArray(this.vao);
    gl.deleteVertexArray(this.emptyVao);
    gl.deleteTexture(this.paletteTex);
    gl.deleteTexture(this.segTex);
  }
}
