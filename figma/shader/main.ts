import { defineProperties } from "figma:shaders"

export default function Effect() {}

export function setup(device, frame) {
  var wgsl = `diagnostic(off,derivative_uniformity);

struct Uniforms {
  res: vec4f,
  paramsA: vec4f,
  paramsB: vec4f,
  ink: vec4f,
  paper: vec4f,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var inputTex: texture_2d<f32>;

struct VsIn {
  @location(0) pos: vec2f,
  @location(1) uv: vec2f,
};

struct VsOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs_main(in: VsIn) -> VsOut {
  var out: VsOut;
  out.position = vec4f(in.pos, 0.0, 1.0);
  out.uv = in.uv;
  return out;
}

fn hash11(p: f32) -> f32 {
  return fract(sin(p * 127.1 + 311.7) * 43758.5453123);
}

fn bayer4(px: i32, py: i32) -> f32 {
  let x = px & 3;
  let y = py & 3;
  let idx = y * 4 + x;
  let table = array<f32, 16>(
    0.0,  8.0,  2.0, 10.0,
    12.0, 4.0, 14.0,  6.0,
    3.0, 11.0,  1.0,  9.0,
    15.0, 7.0, 13.0,  5.0
  );
  return (table[idx] + 0.5) / 16.0;
}

fn sampleStraight(coord: vec2f) -> vec4f {
  let cuv = clamp(coord, vec2f(0.001), vec2f(0.999));
  let raw = textureSampleLevel(inputTex, samp, cuv, 0.0);
  let invA = 1.0 / max(raw.a, 0.0001);
  let rgb = clamp(raw.rgb * invA, vec3f(0.0), vec3f(1.0));
  let contrasted = clamp((rgb - vec3f(0.5)) * u.paramsA.z + vec3f(0.5), vec3f(0.0), vec3f(1.0));
  return vec4f(contrasted, raw.a);
}

fn lumaOf(c: vec3f) -> f32 {
  return dot(c, vec3f(0.2126, 0.7152, 0.0722));
}

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let dims = max(u.res.xy, vec2f(1.0));
  let cellPx = max(2.0, u.res.w);
  let mode = i32(round(u.paramsA.x));
  let intensity = clamp(u.paramsA.y, 0.0, 1.0);
  let phase = u.paramsA.w * 6.2831853;
  let useDuotone = u.paramsB.x > 0.5;
  let useTransparent = u.paramsB.y > 0.5;
  let focusProtect = clamp(u.paramsB.z, 0.0, 1.0);

  let origPremul = textureSampleLevel(inputTex, samp, clamp(uv, vec2f(0.0), vec2f(1.0)), 0.0);
  let base = sampleStraight(uv);
  var outRgb = base.rgb;
  var inkMask = 1.0;

  let fragPx = uv * dims;

  if (mode == 0) {
    // Bayer 1-Bit / Pixel Dithering
    let cellCoord = floor(fragPx / cellPx);
    let centerUv = (cellCoord + vec2f(0.5)) * cellPx / dims;
    let cellSample = sampleStraight(centerUv);
    let lum = lumaOf(cellSample.rgb);
    let bVal = bayer4(i32(cellCoord.x), i32(cellCoord.y)) - 0.5;
    let spread = 0.25 + intensity * 0.65;
    let bit = select(0.0, 1.0, lum + bVal * spread >= 0.5);
    inkMask = bit;
    outRgb = select(cellSample.rgb * bit, mix(u.paper.rgb, u.ink.rgb, bit), useDuotone);
  } else if (mode == 1) {
    // Rotated 22-deg Halftone Dot Screen
    let ang = 0.3839724 + phase * 0.25;
    let ca = cos(ang);
    let sa = sin(ang);
    let centered = fragPx - dims * 0.5;
    let rot = vec2f(centered.x * ca + centered.y * sa, -centered.x * sa + centered.y * ca);
    let gridIdx = floor(rot / cellPx);
    let localPos = (rot - (gridIdx + vec2f(0.5)) * cellPx) / cellPx;
    let rotCenter = (gridIdx + vec2f(0.5)) * cellPx;
    let unrotCenter = vec2f(rotCenter.x * ca - rotCenter.y * sa, rotCenter.x * sa + rotCenter.y * ca) + dims * 0.5;
    let cellSample = sampleStraight(unrotCenter / dims);
    let lum = lumaOf(cellSample.rgb);
    let paperLum = lumaOf(u.paper.rgb);
    let inkLum = lumaOf(u.ink.rgb);
    let density = select(lum, 1.0 - lum, useDuotone && (paperLum > inkLum));
    let radius = sqrt(clamp(density, 0.0, 1.0)) * (0.35 + intensity * 0.38);
    let dist = length(localPos);
    let aa = 1.25 / cellPx;
    let dotMask = 1.0 - smoothstep(radius - aa, radius + aa, dist);
    inkMask = dotMask;
    outRgb = select(mix(vec3f(0.04), cellSample.rgb, dotMask), mix(u.paper.rgb, u.ink.rgb, dotMask), useDuotone);
  } else if (mode == 2) {
    // VHS Analog Tape (NTSC YCbCr Chroma Bleed + Tracking Ribbon + Scanlines)
    let bandPos = fract(0.76 + u.paramsA.w);
    let bandDist = abs(uv.y - bandPos);
    let inRibbon = smoothstep(0.08, 0.0, bandDist) * intensity;
    let jitter = sin(uv.y * 90.0 + phase * 3.0) * 0.004 * intensity + inRibbon * 0.045 * sin(uv.y * 240.0 + phase * 7.0);
    let yUv = vec2f(uv.x + jitter, uv.y);
    let ySample = sampleStraight(yUv);
    var Y = lumaOf(ySample.rgb);

    // Low-pass horizontal chroma lag
    let lagStep = (0.006 + 0.024 * intensity) * (u.res.z);
    let c1 = sampleStraight(vec2f(yUv.x - lagStep * 0.5, uv.y)).rgb;
    let c2 = sampleStraight(vec2f(yUv.x - lagStep * 1.0, uv.y)).rgb;
    let c3 = sampleStraight(vec2f(yUv.x - lagStep * 1.6, uv.y)).rgb;
    let chromaAvg = (c1 + c2 + c3) / 3.0;
    let avgY = lumaOf(chromaAvg);
    let cr = chromaAvg.r - avgY;
    let cb = chromaAvg.b - avgY;

    let scan = select(1.0, 0.88, (i32(floor(fragPx.y / max(1.0, u.res.z))) & 1) == 1);
    Y = (0.05 + Y * 0.9) * scan + inRibbon * 0.18 * hash11(floor(fragPx.y) + phase * 10.0);

    let r = clamp(Y + cr, 0.0, 1.0);
    let b = clamp(Y + cb, 0.0, 1.0);
    let g = clamp((Y - 0.299 * r - 0.114 * b) / 0.587, 0.0, 1.0);
    let vhsCol = vec3f(r, g, b);
    let vLum = lumaOf(vhsCol);
    inkMask = smoothstep(0.06, 0.25, vLum);
    outRgb = select(vhsCol, mix(u.paper.rgb, u.ink.rgb, vLum), useDuotone);
  } else if (mode == 3) {
    // RGB Slice Glitch & CRT Tearing
    let sliceBand = floor(fragPx.y / (cellPx * 2.5));
    let rnd = hash11(sliceBand + floor(u.paramsA.w * 20.0) * 13.7);
    let trigger = step(1.0 - intensity * 0.55, rnd);
    let tearShift = (hash11(sliceBand * 3.1 + u.paramsA.w * 7.0) - 0.5) * 0.18 * intensity * trigger;
    let rgbSplit = (0.004 + 0.032 * intensity);

    let sR = sampleStraight(vec2f(uv.x + tearShift + rgbSplit, uv.y)).r;
    let sG = sampleStraight(vec2f(uv.x + tearShift, uv.y)).g;
    let sB = sampleStraight(vec2f(uv.x + tearShift - rgbSplit, uv.y)).b;
    let scan = select(1.0, 0.85, (i32(floor(fragPx.y / max(1.0, u.res.z))) & 1) == 0);
    let glitched = vec3f(sR, sG, sB) * scan;
    let gLum = lumaOf(glitched);
    inkMask = smoothstep(0.05, 0.22, gLum);
    outRgb = select(glitched, mix(u.paper.rgb, u.ink.rgb, gLum), useDuotone);
  } else {
    // Oscilloscope Luminance Wave Lines
    let rowIdx = floor(fragPx.y / cellPx);
    let rowCenterY = (rowIdx + 0.5) * cellPx;
    let sampleUv = vec2f(uv.x, rowCenterY / dims.y);
    let rowSample = sampleStraight(sampleUv);
    let lum = lumaOf(rowSample.rgb);
    let wave = sin(fragPx.x * (0.12 / max(1.0, u.res.z)) + phase + rowIdx * 0.45) * lum * cellPx * (0.3 + intensity * 0.85);
    let distToLine = abs((fragPx.y - rowCenterY) - wave);
    let strokeHalf = max(0.8 * u.res.z, cellPx * (0.08 + lum * 0.24));
    let lineMask = 1.0 - smoothstep(strokeHalf - 0.8, strokeHalf + 0.8, distToLine);
    inkMask = lineMask;
    outRgb = select(mix(vec3f(0.03), rowSample.rgb, lineMask), mix(u.paper.rgb, u.ink.rgb, lineMask), useDuotone);
  }

  var effectAlpha = base.a;
  if (useTransparent) {
    effectAlpha = base.a * clamp(inkMask, 0.0, 1.0);
    outRgb = select(outRgb, u.ink.rgb, useDuotone);
  }

  let effectPremul = vec4f(outRgb * effectAlpha, effectAlpha);

  // Subject Focus Protection Mask (keeps center subject clean when focusProtect > 0)
  if (focusProtect > 0.005) {
    let centeredUv = (uv - vec2f(0.5)) * vec2f(dims.x / min(dims.x, dims.y), dims.y / min(dims.x, dims.y));
    let radial = length(centeredUv);
    let innerR = 0.08 + focusProtect * 0.34;
    let outerR = innerR + 0.24;
    let effectWeight = smoothstep(innerR, outerR, radial);
    return mix(origPremul, effectPremul, effectWeight);
  }

  return effectPremul;
}
`
  frame.state.module = device.createShaderModule({ code: wgsl })
  frame.state.pipeline = null
  frame.state.pipelineFormat = null

  frame.state.quad = device.createBuffer({
    size: 6 * 4 * 4,
    usage: GPUBufferUsage.VERTEX,
    mappedAtCreation: true,
  })
  new Float32Array(frame.state.quad.getMappedRange()).set([
    -1, -1, 0, 1,
     1, -1, 1, 1,
    -1,  1, 0, 0,
    -1,  1, 0, 0,
     1, -1, 1, 1,
     1,  1, 1, 0,
  ])
  frame.state.quad.unmap()

  frame.state.uniforms = device.createBuffer({
    size: 80,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })

  frame.state.sampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
  })

  frame.state.placeholder = device.createTexture({
    size: [1, 1, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  })
  device.queue.writeTexture(
    { texture: frame.state.placeholder },
    new Uint8Array([0, 0, 0, 0]),
    { bytesPerRow: 4 },
    { width: 1, height: 1, depthOrArrayLayers: 1 },
  )
}

export function render(device, frame) {
  var p = frame.params || {}
  var width = Math.max(1, Number(frame.output.width) || 1)
  var height = Math.max(1, Number(frame.output.height) || 1)
  var renderScale = Number.isFinite(Number(frame.renderScale)) && Number(frame.renderScale) > 0
    ? Number(frame.renderScale)
    : 1

  var cellPt = Number.isFinite(Number(p.cellSize)) ? Number(p.cellSize) : 6
  var cellPx = Math.max(2, cellPt * renderScale)

  var mode = Number.isFinite(Number(p.mode)) ? Number(p.mode) : 0
  var intensity = (Number.isFinite(Number(p.intensity)) ? Number(p.intensity) : 75) / 100
  var contrastRaw = Number.isFinite(Number(p.contrast)) ? Number(p.contrast) : 20
  var contrastFactor = (259 * (contrastRaw + 255)) / (255 * (259 - contrastRaw))
  var phase = (Number.isFinite(Number(p.phase)) ? Number(p.phase) : 0) / 100

  var duotoneFlag = p.duotone === false ? 0 : 1
  var transparentFlag = p.transparentBg === true ? 1 : 0
  var focusProtect = (Number.isFinite(Number(p.focusProtect)) ? Number(p.focusProtect) : 0) / 100

  var ink = p.inkColor || {}
  var paper = p.paperColor || {}

  device.queue.writeBuffer(
    frame.state.uniforms,
    0,
    new Float32Array([
      width,
      height,
      renderScale,
      cellPx,
      mode,
      intensity,
      contrastFactor,
      phase,
      duotoneFlag,
      transparentFlag,
      focusProtect,
      0,
      Number.isFinite(Number(ink.r)) ? Number(ink.r) : 0.0,
      Number.isFinite(Number(ink.g)) ? Number(ink.g) : 0.902,
      Number.isFinite(Number(ink.b)) ? Number(ink.b) : 0.463,
      Number.isFinite(Number(ink.a)) ? Number(ink.a) : 1.0,
      Number.isFinite(Number(paper.r)) ? Number(paper.r) : 0.051,
      Number.isFinite(Number(paper.g)) ? Number(paper.g) : 0.067,
      Number.isFinite(Number(paper.b)) ? Number(paper.b) : 0.09,
      Number.isFinite(Number(paper.a)) ? Number(paper.a) : 1.0,
    ]),
  )

  var inputView = frame.input != null
    ? frame.input.createView()
    : frame.state.placeholder.createView()

  var outputFormat = frame.output.format
  if (frame.state.pipeline == null || frame.state.pipelineFormat !== outputFormat) {
    frame.state.pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: frame.state.module,
        entryPoint: "vs_main",
        buffers: [{
          arrayStride: 16,
          attributes: [
            { shaderLocation: 0, format: "float32x2", offset: 0 },
            { shaderLocation: 1, format: "float32x2", offset: 8 },
          ],
        }],
      },
      fragment: {
        module: frame.state.module,
        entryPoint: "fs_main",
        targets: [{ format: outputFormat }],
      },
      primitive: { topology: "triangle-list" },
    })
    frame.state.pipelineFormat = outputFormat
  }

  var bindGroup = device.createBindGroup({
    layout: frame.state.pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frame.state.uniforms } },
      { binding: 1, resource: frame.state.sampler },
      { binding: 2, resource: inputView },
    ],
  })

  var encoder = device.createCommandEncoder()
  var pass = encoder.beginRenderPass({
    colorAttachments: [{
      view: frame.output.createView(),
      loadOp: "clear",
      clearValue: { r: 0, g: 0, b: 0, a: 0 },
      storeOp: "store",
    }],
  })
  pass.setPipeline(frame.state.pipeline)
  pass.setBindGroup(0, bindGroup)
  pass.setVertexBuffer(0, frame.state.quad)
  pass.draw(6)
  pass.end()
  device.queue.submit([encoder.finish()])
}

defineProperties(Effect, {
  mode: {
    type: "number",
    label: "Engine",
    defaultValue: 0,
    control: "select",
    options: [
      { value: 0, label: "Bayer 1-Bit Dither" },
      { value: 1, label: "Rotated Halftone" },
      { value: 2, label: "VHS NTSC Chroma" },
      { value: 3, label: "RGB Slice Glitch" },
      { value: 4, label: "Oscilloscope Lines" },
    ],
  },
  cellSize: {
    type: "number",
    label: "Cell size",
    defaultValue: 6,
    control: "slider",
    min: 2,
    max: 32,
    step: 1,
    unit: "px",
  },
  intensity: {
    type: "number",
    label: "Intensity",
    defaultValue: 75,
    control: "slider",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
  },
  contrast: {
    type: "number",
    label: "Contrast",
    defaultValue: 20,
    control: "slider",
    min: -50,
    max: 80,
    step: 1,
  },
  duotone: {
    type: "boolean",
    label: "Duotone palette",
    defaultValue: true,
  },
  inkColor: {
    type: "color",
    label: "Ink color",
    defaultValue: { r: 0.0, g: 0.902, b: 0.463, a: 1.0 },
  },
  paperColor: {
    type: "color",
    label: "Paper color",
    defaultValue: { r: 0.051, g: 0.067, b: 0.09, a: 1.0 },
  },
  transparentBg: {
    type: "boolean",
    label: "Transparent paper",
    defaultValue: false,
  },
  focusProtect: {
    type: "number",
    label: "Protect center",
    defaultValue: 0,
    control: "slider",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
  },
  phase: {
    type: "number",
    label: "Phase / Seed",
    defaultValue: 0,
    control: "slider",
    min: 0,
    max: 100,
    step: 1,
  },
})
