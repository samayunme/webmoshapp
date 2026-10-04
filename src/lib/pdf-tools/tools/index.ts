import { registerTool } from "../registry"
import { deletePagesTool } from "./delete-pages"
import { imageToPdfTool } from "./image-to-pdf"
import { mergeTool } from "./merge"
import { organizeTool } from "./organize"
import { rotateTool } from "./rotate"
import { splitTool } from "./split"

// Register every PDF tool here. Adding a tool = create the file, import it, and
// add one registerTool(...) line below.
let registered = false

export function ensureToolsRegistered(): void {
  if (registered) return
  registered = true
  registerTool(mergeTool)
  registerTool(splitTool)
  registerTool(deletePagesTool)
  registerTool(rotateTool)
  registerTool(organizeTool)
  registerTool(imageToPdfTool)
}
