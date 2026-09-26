// Register every PDF tool here. Each import runs registerTool(...) as a side
// effect. Adding a tool = create the file, then add one import line below.
// Tools are added in the Phase 1 tool commits (merge, split, rotate, …).

let registered = false

export function ensureToolsRegistered(): void {
  if (registered) return
  registered = true
  // import("./merge"), import("./split"), … added in later commits.
}
