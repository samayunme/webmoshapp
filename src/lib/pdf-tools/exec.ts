import { spawn } from "node:child_process"
import { env } from "@/lib/env"

export interface RunCommandOptions {
  signal?: AbortSignal
  cwd?: string
  /** Address-space cap (MB) applied via `ulimit -v`. Default 1500. */
  memLimitMb?: number
  /** CPU niceness (higher = lower priority). Default 15. */
  nice?: number
}

export class CommandError extends Error {
  constructor(
    message: string,
    readonly code: number | null,
    readonly stderr: string,
  ) {
    super(message)
    this.name = "CommandError"
  }
}

/**
 * Run an external CLI tool at low priority with a memory cap, so a heavy job
 * can never starve the dashboard or Postgres. Wrapped in a shell that applies
 * `ulimit -v` + `nice` before exec'ing the real command; `ulimit` failures on
 * dev machines (macOS) are ignored — the real limits apply in the Linux image.
 */
export function runCommand(
  cmd: string,
  args: string[],
  opts: RunCommandOptions = {},
): Promise<{ stdout: Buffer; stderr: string }> {
  const memKb = (opts.memLimitMb ?? 1500) * 1024
  const niceN = opts.nice ?? 15
  const script = `ulimit -v ${memKb} 2>/dev/null || true; exec nice -n ${niceN} "$@"`

  return new Promise((resolve, reject) => {
    const child = spawn("bash", ["-c", script, "pdf-tool", cmd, ...args], {
      cwd: opts.cwd,
      signal: opts.signal,
      stdio: ["ignore", "pipe", "pipe"],
    })

    const stdout: Buffer[] = []
    let stderr = ""
    child.stdout.on("data", (d: Buffer) => stdout.push(d))
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString()
    })

    child.on("error", (err) => reject(err))
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout: Buffer.concat(stdout), stderr })
      } else {
        reject(
          new CommandError(
            `${cmd} exited with code ${code}`,
            code,
            stderr.slice(0, 2000),
          ),
        )
      }
    })
  })
}

export const JOB_TIMEOUT_MS = env.PDF_TOOLS_JOB_TIMEOUT * 1000
