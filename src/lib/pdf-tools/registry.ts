import type { PdfTool, PdfToolId, ToolContext, ToolOutput } from "./types"

const registry = new Map<PdfToolId, PdfTool>()

export function registerTool(tool: PdfTool): void {
  registry.set(tool.id, tool)
}

export function getTool(id: string): PdfTool | undefined {
  return registry.get(id as PdfToolId)
}

export function listTools(): PdfTool[] {
  return [...registry.values()]
}

/**
 * Common entry point: validate options, then run the tool. Adding a tool never
 * changes this function.
 */
export async function runTool(
  toolId: string,
  ctx: Omit<ToolContext, "options"> & { options: unknown },
): Promise<ToolOutput> {
  const tool = getTool(toolId)
  if (!tool) throw new Error(`Unknown PDF tool: ${toolId}`)

  if (ctx.inputs.length < tool.minInputs) {
    throw new Error(`${tool.label} needs at least ${tool.minInputs} file(s).`)
  }
  if (ctx.inputs.length > tool.maxInputs) {
    throw new Error(`${tool.label} accepts at most ${tool.maxInputs} file(s).`)
  }

  const options = tool.optionsSchema.parse(ctx.options ?? {})
  return tool.run({ ...ctx, options })
}
