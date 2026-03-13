import { describe, expect, it } from "bun:test"
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const scriptPath = resolve(import.meta.dir, "../../bin/cmdcap")
const fishConfigPath = resolve(import.meta.dir, "../../fish/conf.d/cmdcap.fish")
const fishLastoutPath = resolve(import.meta.dir, "../../fish/functions/lastout.fish")

const run = (cmd: string[], env: Record<string, string>, cwd?: string) =>
  Bun.spawnSync({
    cmd,
    cwd,
    env: {
      ...process.env,
      ...env,
    },
    stdout: "pipe",
    stderr: "pipe",
  })

describe("cmdcap", () => {
  it("returns exact output for the last completed command", () => {
    const root = mkdtempSync(join(tmpdir(), "cmdcap-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })
    writeFileSync(rawLog, "prompt> printf hello\\n")

    const env = {
      HOME: root,
      CMDCAP_SESSION_DIR: sessionDir,
      CMDCAP_RAW_LOG: rawLog,
      CMDCAP_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    const startResult = run([scriptPath, "mark-start", "printf hello"], env, projectDir)
    expect(startResult.exitCode).toBe(0)

    appendFileSync(rawLog, "hello\\n")

    const endResult = run([scriptPath, "mark-end", "0"], env, projectDir)
    expect(endResult.exitCode).toBe(0)

    const outputResult = run([scriptPath, "lastout"], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe("hello\\n")

    const metaResult = run([scriptPath, "lastmeta"], env, projectDir)
    expect(metaResult.exitCode).toBe(0)
    const meta = metaResult.stdout.toString()
    expect(meta).toContain("seq=1")
    expect(meta).toContain("shell=fish")
    expect(meta).toContain("exit=0")
    expect(meta).toContain(`cwd=${projectDir}`)
    expect(meta).toContain("command=printf hello")

    rmSync(root, { recursive: true, force: true })
  })

  it("does not let helper commands replace the previous captured command", () => {
    const root = mkdtempSync(join(tmpdir(), "cmdcap-helper-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })
    writeFileSync(rawLog, "prompt> ls /nope\n")

    const env = {
      HOME: root,
      CMDCAP_SESSION_DIR: sessionDir,
      CMDCAP_RAW_LOG: rawLog,
      CMDCAP_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    expect(run([scriptPath, "mark-start", "ls /nope"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, '"/nope": No such file or directory (os error 2)\n')
    expect(run([scriptPath, "mark-end", "1"], env, projectDir).exitCode).toBe(0)

    expect(run([scriptPath, "mark-start", "lastout"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, '"/nope": No such file or directory (os error 2)\n')
    expect(run([scriptPath, "mark-end", "0"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath, "lastout"], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe('"/nope": No such file or directory (os error 2)\n')

    const metaResult = run([scriptPath, "lastmeta"], env, projectDir)
    expect(metaResult.exitCode).toBe(0)
    const meta = metaResult.stdout.toString()
    expect(meta).toContain("exit=1")
    expect(meta).toContain("command=ls /nope")

    rmSync(root, { recursive: true, force: true })
  })

  it("strips terminal escape sequences from lastout", () => {
    const root = mkdtempSync(join(tmpdir(), "cmdcap-ansi-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })

    const env = {
      HOME: root,
      CMDCAP_SESSION_DIR: sessionDir,
      CMDCAP_RAW_LOG: rawLog,
      CMDCAP_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    writeFileSync(rawLog, "prompt> fake\n")
    expect(run([scriptPath, "mark-start", "fake"], env, projectDir).exitCode).toBe(0)
    appendFileSync(
      rawLog,
      '\u001b[31mboom\u001b[0m\r\n\u001b]133;A;click_events=1\u0007\u001b[2 qnext\n',
    )
    expect(run([scriptPath, "mark-end", "1"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath, "lastout"], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe("boom\nnext\n")

    rmSync(root, { recursive: true, force: true })
  })

  it("cleans up the ephemeral session directory", () => {
    const root = mkdtempSync(join(tmpdir(), "cmdcap-cleanup-"))
    const sessionDir = join(root, "session")
    mkdirSync(sessionDir, { recursive: true })
    writeFileSync(join(sessionDir, "raw.log"), "prompt> true\\n")

    const result = run(
      [scriptPath, "cleanup"],
      {
        HOME: root,
        CMDCAP_SESSION_DIR: sessionDir,
      },
    )

    expect(result.exitCode).toBe(0)
    expect(existsSync(sessionDir)).toBe(false)

    rmSync(root, { recursive: true, force: true })
  })

  it("ships fish hooks for Ghostty sessions", () => {
    const fishConfig = readFileSync(fishConfigPath, "utf8")

    expect(fishConfig).toContain('"$TERM_PROGRAM" != "ghostty"')
    expect(fishConfig).toContain("script -q")
    expect(fishConfig).toContain("set -l script_flush_flag")
    expect(fishConfig).toContain("status fish-path")
    expect(fishConfig).toContain("script -q $script_flush_flag")
    expect(fishConfig).toContain("fish_preexec")
    expect(readFileSync(fishLastoutPath, "utf8")).toContain("cmdcap lastout")
  })
})
