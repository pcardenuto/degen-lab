const PANEL_WIDTH = 296
const RELAUNCH_COMMAND = '26e4b9c8-84aa-4e6c-8bd0-151e77c19ceb'

type AsciiPayload = {
  lines: string[]
  cols: number
  rows: number
  cellW: number
  cellH: number
  fontSize: number
  fgHex: string
  bgHex: string
  transparentBg: boolean
  colorGrid: string[][] | null
}

type UiMessage =
  | { type: 'resize'; height: number }
  | { type: 'request-selection' }
  | {
      type: 'apply-png'
      bytes: Uint8Array
      width: number
      height: number
      engineLabel: string
      placement: 'Beside' | 'Overlay'
      sourceId: string | null
    }
  | {
      type: 'apply-svg'
      svg: string
      width: number
      height: number
      engineLabel: string
      placement: 'Beside' | 'Overlay'
      sourceId: string | null
    }
  | {
      type: 'apply-ascii-text'
      ascii: AsciiPayload
      width: number
      height: number
      engineLabel: string
      placement: 'Beside' | 'Overlay'
      sourceId: string | null
    }

function hexToRgbNorm(hex: string): RGB {
  const clean = hex.replace('#', '').slice(0, 6)
  const num = Number.parseInt(clean || '000000', 16)
  if (!Number.isFinite(num)) return { r: 0, g: 0, b: 0 }
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  }
}

function clampDim(val: number): number {
  return Number.isFinite(val) ? Math.max(4, Math.min(4096, Math.round(val))) : 400
}

async function resolveMonoFont(): Promise<FontName> {
  const candidates: FontName[] = [
    { family: 'Roboto Mono', style: 'Bold' },
    { family: 'JetBrains Mono', style: 'Bold' },
    { family: 'Source Code Pro', style: 'Bold' },
    { family: 'Courier New', style: 'Bold' },
    { family: 'Inter', style: 'Bold' },
    { family: 'Inter', style: 'Regular' },
  ]
  for (const font of candidates) {
    try {
      await figma.loadFontAsync(font)
      return font
    } catch (_err) {
      // Try next candidate
    }
  }
  const available = await figma.listAvailableFontsAsync()
  const first = available[0]?.fontName ?? { family: 'Inter', style: 'Regular' }
  await figma.loadFontAsync(first)
  return first
}

async function sendSelectionToUi(): Promise<void> {
  const selection = figma.currentPage.selection
  if (selection.length === 0) {
    figma.ui.postMessage({
      type: 'selection-empty',
      message: 'No layer selected — previewing studio sample',
    })
    return
  }

  const node = selection[0]
  if (!('exportAsync' in node)) {
    figma.ui.postMessage({
      type: 'selection-invalid',
      message: 'Selected layer cannot be rasterized',
    })
    return
  }

  const w = Math.max(1, Math.round(node.width))
  const h = Math.max(1, Math.round(node.height))
  const exportWidth = Math.min(720, Math.max(180, w))

  try {
    const pngBytes = await node.exportAsync({
      format: 'PNG',
      constraint: { type: 'WIDTH', value: exportWidth },
    })
    figma.ui.postMessage({
      type: 'selection-image',
      id: node.id,
      name: node.name,
      width: w,
      height: h,
      bytes: pngBytes,
    })
  } catch (_err) {
    figma.ui.postMessage({
      type: 'selection-invalid',
      message: 'Could not capture selected layer preview',
    })
  }
}

async function resolveSourceNode(sourceId: string | null): Promise<SceneNode | null> {
  if (sourceId) {
    const byId = await figma.getNodeByIdAsync(sourceId)
    if (byId && 'x' in byId) {
      return byId
    }
  }
  const sel = figma.currentPage.selection
  return sel.length > 0 ? sel[0] : null
}

function placeOutputNode(
  output: FrameNode | RectangleNode,
  sourceNode: SceneNode | null,
  targetW: number,
  targetH: number,
  placement: 'Beside' | 'Overlay'
): void {
  if (sourceNode && placement === 'Overlay' && sourceNode.parent) {
    const parent = sourceNode.parent
    if ('children' in parent && 'insertChild' in parent) {
      const idx = parent.children.indexOf(sourceNode)
      const insertAt = idx >= 0 ? idx + 1 : parent.children.length
      parent.insertChild(insertAt, output)

      if ('layoutMode' in parent && parent.layoutMode !== 'NONE') {
        output.layoutPositioning = 'ABSOLUTE'
      }
      output.resize(targetW, targetH)
      output.x = sourceNode.x
      output.y = sourceNode.y
      return
    }
  }

  figma.currentPage.appendChild(output)
  output.resize(targetW, targetH)

  if (sourceNode) {
    const abs = sourceNode.absoluteTransform
    const absX = abs[0][2]
    const absY = abs[1][2]
    if (placement === 'Overlay') {
      output.x = Math.round(absX)
      output.y = Math.round(absY)
    } else {
      output.x = Math.round(absX + sourceNode.width + 40)
      output.y = Math.round(absY)
    }
  } else {
    const center = figma.viewport.center
    output.x = Math.round(center.x - targetW / 2)
    output.y = Math.round(center.y - targetH / 2)
  }
}

function attachRelaunchAndSelect(node: FrameNode | RectangleNode, label: string): void {
  try {
    node.setRelaunchData({ [RELAUNCH_COMMAND]: `Edit with DEGEN // LAB (${label})` })
  } catch (_err) {
    // Ignore if unsupported on node type
  }
  figma.currentPage.selection = [node]
}

async function handleApplyPng(msg: Extract<UiMessage, { type: 'apply-png' }>): Promise<void> {
  const sourceNode = await resolveSourceNode(msg.sourceId)
  const targetW = clampDim(sourceNode ? sourceNode.width : msg.width)
  const targetH = clampDim(sourceNode ? sourceNode.height : msg.height)

  const image = figma.createImage(msg.bytes)
  const rect = figma.createRectangle()
  const baseName = sourceNode ? sourceNode.name : 'Sample'
  rect.name = `DEGEN // ${msg.engineLabel} — ${baseName}`

  const fill: ImagePaint = {
    type: 'IMAGE',
    scaleMode: 'FILL',
    imageHash: image.hash,
  }
  rect.fills = [fill]

  placeOutputNode(rect, sourceNode, targetW, targetH, msg.placement)
  attachRelaunchAndSelect(rect, msg.engineLabel)

  figma.ui.postMessage({
    type: 'apply-done',
    message: `Applied ${msg.engineLabel} PNG layer`,
  })
}

async function handleApplySvg(msg: Extract<UiMessage, { type: 'apply-svg' }>): Promise<void> {
  const sourceNode = await resolveSourceNode(msg.sourceId)
  const targetW = clampDim(sourceNode ? sourceNode.width : msg.width)
  const targetH = clampDim(sourceNode ? sourceNode.height : msg.height)

  const svgFrame = figma.createNodeFromSvg(msg.svg)
  const baseName = sourceNode ? sourceNode.name : 'Sample'
  svgFrame.name = `DEGEN // ${msg.engineLabel} (Vector) — ${baseName}`
  svgFrame.clipsContent = true

  placeOutputNode(svgFrame, sourceNode, targetW, targetH, msg.placement)
  attachRelaunchAndSelect(svgFrame, msg.engineLabel)

  figma.ui.postMessage({
    type: 'apply-done',
    message: `Created editable ${msg.engineLabel} vector frame`,
  })
}

async function handleApplyAsciiText(msg: Extract<UiMessage, { type: 'apply-ascii-text' }>): Promise<void> {
  const sourceNode = await resolveSourceNode(msg.sourceId)
  const targetW = clampDim(sourceNode ? sourceNode.width : msg.width)
  const targetH = clampDim(sourceNode ? sourceNode.height : msg.height)
  const font = await resolveMonoFont()

  const frame = figma.createFrame()
  const baseName = sourceNode ? sourceNode.name : 'Sample'
  frame.name = `DEGEN // ASCII (Editable Text) — ${baseName}`
  frame.clipsContent = true

  if (msg.ascii.transparentBg) {
    frame.fills = []
  } else {
    const bgPaint: SolidPaint = {
      type: 'SOLID',
      color: hexToRgbNorm(msg.ascii.bgHex),
    }
    frame.fills = [bgPaint]
  }

  const textNode = figma.createText()
  textNode.fontName = font
  const fullText = msg.ascii.lines.join('\n')
  textNode.characters = fullText

  const scaleFactor = targetW / Math.max(1, msg.ascii.cols * msg.ascii.cellW)
  const scaledFontSize = Math.max(4, Number((msg.ascii.fontSize * scaleFactor).toFixed(2)))
  const scaledLineHeight = Math.max(4, Number((msg.ascii.cellH * scaleFactor).toFixed(2)))

  textNode.fontSize = scaledFontSize
  textNode.lineHeight = { unit: 'PIXELS', value: scaledLineHeight }

  const defaultPaint: SolidPaint = {
    type: 'SOLID',
    color: hexToRgbNorm(msg.ascii.fgHex),
  }
  textNode.fills = [defaultPaint]

  if (msg.ascii.colorGrid) {
    let cursor = 0
    for (let y = 0; y < msg.ascii.lines.length; y++) {
      const row = msg.ascii.lines[y]
      const rowColors = msg.ascii.colorGrid[y] || []
      let runStart = 0
      let curColor = rowColors[0] || msg.ascii.fgHex
      for (let x = 1; x <= row.length; x++) {
        const nextColor = x < row.length ? rowColors[x] || msg.ascii.fgHex : ''
        if (nextColor !== curColor) {
          if (row.slice(runStart, x).trim().length > 0) {
            const p: SolidPaint = { type: 'SOLID', color: hexToRgbNorm(curColor) }
            textNode.setRangeFills(cursor + runStart, cursor + x, [p])
          }
          runStart = x
          curColor = nextColor
        }
      }
      cursor += row.length + 1
    }
  }

  frame.appendChild(textNode)
  textNode.x = 0
  textNode.y = 0

  placeOutputNode(frame, sourceNode, targetW, targetH, msg.placement)
  attachRelaunchAndSelect(frame, 'ASCII Text')

  figma.ui.postMessage({
    type: 'apply-done',
    message: 'Created editable ASCII typography frame',
  })
}

try {
  figma.root.setRelaunchData({ [RELAUNCH_COMMAND]: 'Open DEGEN // LAB Studio' })
} catch (_err) {
  // Ignore if relaunch registration fails
}

figma.showUI(__html__, { width: PANEL_WIDTH, height: 560 })

figma.on('selectionchange', () => {
  void sendSelectionToUi()
})

figma.ui.onmessage = async (message: UiMessage) => {
  if (message.type === 'resize') {
    figma.ui.resize(PANEL_WIDTH, Math.max(240, Math.min(860, Math.round(message.height))))
    return
  }
  if (message.type === 'request-selection') {
    await sendSelectionToUi()
    return
  }
  try {
    if (message.type === 'apply-png') {
      await handleApplyPng(message)
    } else if (message.type === 'apply-svg') {
      await handleApplySvg(message)
    } else if (message.type === 'apply-ascii-text') {
      await handleApplyAsciiText(message)
    }
  } catch (err) {
    const text = err instanceof Error ? err.message : 'Failed to create layer'
    figma.ui.postMessage({ type: 'apply-error', message: text })
  }
}

void sendSelectionToUi()
