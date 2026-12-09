import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { ProjectFile } from "../core/project";
import { downloadBlob, stamp } from "./download";
import { createExporter, loopDuration } from "./frame";

/** MP4 (H.264) via WebCodecs : 2 boucles de l'animation à 30 fps. */
export async function exportMP4(project: ProjectFile, onProgress?: (p: number) => void) {
  if (typeof VideoEncoder === "undefined") {
    throw new Error("Export MP4 indisponible : ce navigateur ne gère pas WebCodecs (utilisez Chrome, Edge ou Safari récents).");
  }
  const fps = 30;
  const loop = loopDuration(project);
  const duration = loop * (loop < 3 ? 2 : 1);
  const frames = Math.round(duration * fps);
  const ex = createExporter(project, 64, 1280);

  const config: VideoEncoderConfig = {
    codec: "avc1.640028",
    width: ex.width,
    height: ex.height,
    bitrate: 8_000_000,
    framerate: fps,
  };
  const support = await VideoEncoder.isConfigSupported(config);
  if (!support.supported) {
    ex.dispose();
    throw new Error("Encodeur H.264 non supporté pour cette taille.");
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width: ex.width, height: ex.height },
    fastStart: "in-memory",
  });
  let failure: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      failure = e;
    },
  });
  encoder.configure(config);

  try {
    for (let i = 0; i < frames; i++) {
      if (failure) throw failure;
      const canvas = ex.render((i / fps) % Math.max(loop, 1e-3));
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();
      onProgress?.((i + 1) / frames);
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    await encoder.flush();
    muxer.finalize();
    downloadBlob(new Blob([target.buffer], { type: "video/mp4" }), `gradient-grid-${stamp()}.mp4`);
  } finally {
    ex.dispose();
    if (encoder.state !== "closed") encoder.close();
  }
}
