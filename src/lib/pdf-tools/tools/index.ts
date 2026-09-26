import { registerTool } from "../registry"
import { rotateTool } from "./rotate"

// Register every PDF tool here. Adding a tool = create the file, import it, and
// add one registerTool(...) line below.
let registered = false

export function ensureToolsRegistered(): void {
  if (registered) return
  registered = true
  registerTool(rotateTool)
}
