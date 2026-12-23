/**
 * WebGL2 render engine:
 *  - Solid layers: SDF rounded boxes per segment, instanced.
 *  - Metaball layers: additive smooth field (RGBA16F) + fullscreen threshold resolve.
 * Both modes can coexist in the same scene; each layer carries its own shape & gradient style.
 */
import { ANIMATION_IDS, type AnimationSettings } from "../animation";
import { hexToRgb } from "../gradient";
import { FIELD_FS, FULLSCREEN_VS, GRID_FS, RESOLVE_FS, SHAPE_VS, SOLID_FS } from "./shaders";
import { FLOATS_PER_INSTANCE, type RenderBatch, type Scene } from "./scene";

import type { RenderMode } from "../project";
export type { RenderMode };

export interface RenderParams {
  /** Framebuffer size in pixels. */
  width: number;
  height: number;
  /** View center (world units) and pixels per world unit. */
  cx: number;
  cy: number;
  ppu: number;
  /** Imposed canvas size in cells ([cols, rows]); omit or [0, 0] for unbounded. */
  canvasSize?: [number, number];
  background: string;
  workspaceBg?: string;
  gridColor: string;
  showGrid: boolean;
  showBorder?: boolean;
  animation: AnimationSettings;
  /** Time in seconds. */
  time: number;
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
    throw new Error(`Shader : ${log}`);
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
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Link : ${gl.getProgramInfoLog(p)}`);
  gl.deleteShader(v);
  gl.deleteShader(f);
  return new Program(gl, p);
}

const rgb01 = (hex: string): [number, number, number] => {
  const [r, g, b] = hexToRgb(hex);
  return [r / 255, g / 255, b / 255];
};

function setupInstancedVao(
  gl: WebGL2RenderingContext,
  quadBuf: WebGLBuffer,
  instBuf: WebGLBuffer
): WebGLVertexArrayObject {
  const vao = gl.createVertexArray() as WebGLVertexArrayObject;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  const stride = FLOATS_PER_INSTANCE * 4;
  // aSeg: ax, ay, bx, by
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
  gl.vertexAttribDivisor(1, 1);
  // aGrad: t0, t1, row, cells
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);
  gl.vertexAttribDivisor(2, 1);
  // aStyle: halfW, roundness, spaceId, influence
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 32);
  gl.vertexAttribDivisor(3, 1);
  // aWeight: metaball weight
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 48);
  gl.vertexAttribDivisor(4, 1);
  // aMiter: startNormal.xy, endNormal.xy
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 4, gl.FLOAT, false, stride, 52);
  gl.vertexAttribDivisor(5, 1);

  gl.bindVertexArray(null);
  return vao;
}

export class GradientRenderer {
  readonly gl: WebGL2RenderingContext;
  /** false if GPU cannot render to RGBA16F: metaball layers fall back to solid. */
  metaballSupported = false;

  private grid: Program;
  private solid: Program;
  private field: Program;
  private resolve: Program;
  private quadBuf: WebGLBuffer;
  private instBuf: WebGLBuffer;
  private instVao: WebGLVertexArrayObject;
  private emptyVao: WebGLVertexArrayObject;
  private paletteTex: WebGLTexture;
  private fieldTex: WebGLTexture | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private fieldSize: [number, number] = [0, 0];
  private batches: RenderBatch[] = [];
  private totalCount = 0;
  private bbox: [number, number, number, number] = [0, 0, 1, 1];

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = (canvas as HTMLCanvasElement).getContext("webgl2", {
      antialias: false,
      alpha: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("WebGL2 indisponible");
    this.gl = gl;
    this.metaballSupported = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));

    this.grid = link(gl, FULLSCREEN_VS, GRID_FS);
    this.solid = link(gl, SHAPE_VS, SOLID_FS);
    this.field = link(gl, SHAPE_VS, FIELD_FS);
    this.resolve = link(gl, FULLSCREEN_VS, RESOLVE_FS);

    this.emptyVao = gl.createVertexArray() as WebGLVertexArrayObject;
    this.quadBuf = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    this.instBuf = gl.createBuffer() as WebGLBuffer;
    this.instVao = setupInstancedVao(gl, this.quadBuf, this.instBuf);

    this.paletteTex = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, this.paletteTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Upload scene (strokes → GPU). Call only when drawing or shape settings change. */
  setScene(scene: Scene) {
    const gl = this.gl;
    this.batches = scene.batches;
    this.totalCount = scene.count;
    this.bbox = scene.bbox;

    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, scene.count > 0 ? scene.instances : new Float32Array(1), gl.DYNAMIC_DRAW);

    gl.bindTexture(gl.TEXTURE_2D, this.paletteTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 3, scene.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, scene.palette);
  }

  private bindBatch(offsetInstances: number) {
    const gl = this.gl;
    const stride = FLOATS_PER_INSTANCE * 4;
    const base = offsetInstances * stride;
    gl.bindVertexArray(this.instVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, base);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, base + 16);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, base + 32);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, base + 48);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, stride, base + 52);
  }

  private ensureField(w: number, h: number): boolean {
    const gl = this.gl;
    if (this.fieldTex && this.fieldSize[0] === w && this.fieldSize[1] === h) return true;
    if (this.fieldTex) gl.deleteTexture(this.fieldTex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    this.fieldTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fieldTex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fieldSize = [w, h];
    if (!ok) this.metaballSupported = false;
    return ok;
  }

  private common(p: Program, r: RenderParams) {
    p.v2("uRes", r.width, r.height);
    p.v2("uCam", r.cx, r.cy);
    p.f("uPPU", r.ppu);
    p.v2("uCanvasSize", r.canvasSize?.[0] ?? 0, r.canvasSize?.[1] ?? 0);
  }

  private shapeUniforms(p: Program, r: RenderParams, aaPad: number) {
    const a = r.animation;
    this.common(p, r);
    p.f("uAaPad", aaPad);
    p.f("uTime", r.time);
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
    const [wr, wg, wb] = rgb01(r.workspaceBg ?? "#e2e2e6");
    const [gr, gg, gb] = rgb01(r.gridColor);
    this.grid.v3("uBg", br, bg, bb);
    this.grid.v3("uWorkspaceBg", wr, wg, wb);
    this.grid.v3("uGridColor", gr, gg, gb);
    this.grid.f("uShowGrid", r.showGrid ? 1 : 0);
    this.grid.f("uShowBorder", r.showBorder !== false ? 1 : 0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (this.totalCount === 0) return;
    const aaPad = 2 / r.ppu;

    // 2. Render batches in strict layer Z-order (solid & metaball interleaved as arranged in Calques).
    for (const batch of this.batches) {
      if (batch.count <= 0) continue;
      if (batch.mode === "solid") {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.solid.prog);
        this.shapeUniforms(this.solid, r, aaPad);
        this.bindBatch(batch.offset);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, batch.count);
      } else if (this.metaballSupported && this.ensureField(r.width, r.height)) {
        // Metaball pass 1: additive field accumulation
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, r.width, r.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(this.field.prog);
        this.shapeUniforms(this.field, r, aaPad);
        this.bindBatch(batch.offset);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, batch.count);

        // Metaball pass 2: threshold resolve onto main framebuffer
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, r.width, r.height);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.resolve.prog);
        this.common(this.resolve, r);
        this.resolve.i("uField", 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
        gl.bindVertexArray(this.emptyVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        // Fallback if RGBA16F not supported
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.solid.prog);
        this.shapeUniforms(this.solid, r, aaPad);
        this.bindBatch(batch.offset);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, batch.count);
      }
    }

    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    [this.grid, this.solid, this.field, this.resolve].forEach((p) => gl.deleteProgram(p.prog));
    gl.deleteBuffer(this.quadBuf);
    gl.deleteBuffer(this.instBuf);
    gl.deleteVertexArray(this.instVao);
    gl.deleteVertexArray(this.emptyVao);
    gl.deleteTexture(this.paletteTex);
    if (this.fieldTex) gl.deleteTexture(this.fieldTex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
  }
}
