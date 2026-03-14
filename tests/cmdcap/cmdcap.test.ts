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

const scriptPath = resolve(import.meta.dir, "../../bin/lastout")
const fishConfigPath = resolve(import.meta.dir, "../../fish/conf.d/lastout.fish")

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

describe("lastout", () => {
  it("returns exact output for the last completed command", () => {
    const root = mkdtempSync(join(tmpdir(), "lastout-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })
    writeFileSync(rawLog, "prompt> printf hello\n")

    const env = {
      HOME: root,
      LASTOUT_SESSION_DIR: sessionDir,
      LASTOUT_RAW_LOG: rawLog,
      LASTOUT_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    expect(run([scriptPath, "--internal", "mark-start", "printf hello"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, "hello\n")
    expect(run([scriptPath, "--internal", "mark-end", "0"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe("hello\n")

    const metaResult = run([scriptPath, "--internal", "meta"], env, projectDir)
    expect(metaResult.exitCode).toBe(0)
    const meta = metaResult.stdout.toString()
    expect(meta).toContain("seq=1")
    expect(meta).toContain("shell=fish")
    expect(meta).toContain("exit=0")
    expect(meta).toContain(`cwd=${projectDir}`)
    expect(meta).toContain("command=printf hello")

    rmSync(root, { recursive: true, force: true })
  })

  it("includes the original command with --with-command", () => {
    const root = mkdtempSync(join(tmpdir(), "lastout-with-command-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })
    writeFileSync(rawLog, "prompt> bun test\n")

    const env = {
      HOME: root,
      LASTOUT_SESSION_DIR: sessionDir,
      LASTOUT_RAW_LOG: rawLog,
      LASTOUT_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    expect(run([scriptPath, "--internal", "mark-start", "bun test"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, "1 fail\n")
    expect(run([scriptPath, "--internal", "mark-end", "1"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath, "--with-command"], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe("$ bun test\n1 fail\n")

    rmSync(root, { recursive: true, force: true })
  })

  it("supports -wc shorthand for including the original command", () => {
    const root = mkdtempSync(join(tmpdir(), "lastout-wc-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })
    writeFileSync(rawLog, "prompt> python app.py\n")

    const env = {
      HOME: root,
      LASTOUT_SESSION_DIR: sessionDir,
      LASTOUT_RAW_LOG: rawLog,
      LASTOUT_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    expect(run([scriptPath, "--internal", "mark-start", "python app.py"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, "Traceback...\n")
    expect(run([scriptPath, "--internal", "mark-end", "1"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath, "-wc"], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe("$ python app.py\nTraceback...\n")

    rmSync(root, { recursive: true, force: true })
  })

  it("does not let pure helper lookups replace the previous captured command", () => {
    const root = mkdtempSync(join(tmpdir(), "lastout-helper-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })
    writeFileSync(rawLog, "prompt> ls /nope\n")

    const env = {
      HOME: root,
      LASTOUT_SESSION_DIR: sessionDir,
      LASTOUT_RAW_LOG: rawLog,
      LASTOUT_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    expect(run([scriptPath, "--internal", "mark-start", "ls /nope"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, '"/nope": No such file or directory (os error 2)\n')
    expect(run([scriptPath, "--internal", "mark-end", "1"], env, projectDir).exitCode).toBe(0)

    expect(run([scriptPath, "--internal", "mark-start", "lastout"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, '"/nope": No such file or directory (os error 2)\n')
    expect(run([scriptPath, "--internal", "mark-end", "0"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe('"/nope": No such file or directory (os error 2)\n')

    const metaResult = run([scriptPath, "--internal", "meta"], env, projectDir)
    expect(metaResult.exitCode).toBe(0)
    const meta = metaResult.stdout.toString()
    expect(meta).toContain("exit=1")
    expect(meta).toContain("command=ls /nope")

    rmSync(root, { recursive: true, force: true })
  })

  it("treats piped lastout as a normal new command", () => {
    const root = mkdtempSync(join(tmpdir(), "lastout-pipe-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })
    writeFileSync(rawLog, "prompt> echo bajskorv\n")

    const env = {
      HOME: root,
      LASTOUT_SESSION_DIR: sessionDir,
      LASTOUT_RAW_LOG: rawLog,
      LASTOUT_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    expect(run([scriptPath, "--internal", "mark-start", "echo bajskorv"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, "bajskorv\n")
    expect(run([scriptPath, "--internal", "mark-end", "0"], env, projectDir).exitCode).toBe(0)

    expect(run([scriptPath, "--internal", "mark-start", "lastout | aichat"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, "some llm output\n")
    expect(run([scriptPath, "--internal", "mark-end", "0"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe("some llm output\n")

    const metaResult = run([scriptPath, "--internal", "meta"], env, projectDir)
    expect(metaResult.exitCode).toBe(0)
    const meta = metaResult.stdout.toString()
    expect(meta).toContain("command=lastout | aichat")

    rmSync(root, { recursive: true, force: true })
  })

  it("collapses carriage-return spinner updates to final text", () => {
    const root = mkdtempSync(join(tmpdir(), "lastout-cr-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })

    const env = {
      HOME: root,
      LASTOUT_SESSION_DIR: sessionDir,
      LASTOUT_RAW_LOG: rawLog,
      LASTOUT_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    writeFileSync(rawLog, "prompt> llm\n")
    expect(run([scriptPath, "--internal", "mark-start", "lastout | aichat"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, "\r\u280b Generating\r\u2819 Generating..\r\u2839 Generating...\rFinal answer line\n")
    expect(run([scriptPath, "--internal", "mark-end", "0"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe("Final answer line\n")

    rmSync(root, { recursive: true, force: true })
  })

  it("strips terminal escape sequences from lastout", () => {
    const root = mkdtempSync(join(tmpdir(), "lastout-ansi-"))
    const sessionDir = join(root, "session")
    const rawLog = join(sessionDir, "raw.log")
    const projectDir = join(root, "project")
    mkdirSync(sessionDir, { recursive: true })
    mkdirSync(projectDir, { recursive: true })

    const env = {
      HOME: root,
      LASTOUT_SESSION_DIR: sessionDir,
      LASTOUT_RAW_LOG: rawLog,
      LASTOUT_SHELL_NAME: "fish",
      PWD: projectDir,
    }

    writeFileSync(rawLog, "prompt> fake\n")
    expect(run([scriptPath, "--internal", "mark-start", "fake"], env, projectDir).exitCode).toBe(0)
    appendFileSync(rawLog, '\u001b[31mboom\u001b[0m\r\n\u001b]133;A;click_events=1\u0007\u001b[2 qnext\n')
    expect(run([scriptPath, "--internal", "mark-end", "1"], env, projectDir).exitCode).toBe(0)

    const outputResult = run([scriptPath], env, projectDir)
    expect(outputResult.exitCode).toBe(0)
    expect(outputResult.stdout.toString()).toBe("boom\nnext\n")

    rmSync(root, { recursive: true, force: true })
  })

  it("cleans up the ephemeral session directory", () => {
    const root = mkdtempSync(join(tmpdir(), "lastout-cleanup-"))
    const sessionDir = join(root, "session")
    mkdirSync(sessionDir, { recursive: true })
    writeFileSync(join(sessionDir, "raw.log"), "prompt> true\n")

    const result = run(
      [scriptPath, "--internal", "cleanup"],
      {
        HOME: root,
        LASTOUT_SESSION_DIR: sessionDir,
      },
    )

    expect(result.exitCode).toBe(0)
    expect(existsSync(sessionDir)).toBe(false)

    rmSync(root, { recursive: true, force: true })
  })

  it("ships fish hooks for Ghostty sessions", () => {
    const fishConfig = readFileSync(fishConfigPath, "utf8")

    expect(fishConfig).toContain('"$TERM_PROGRAM" != "ghostty"')
    expect(fishConfig).toContain("command -q lastout")
    expect(fishConfig).toContain("script -q")
    expect(fishConfig).toContain("set -l script_flush_flag")
    expect(fishConfig).toContain("status fish-path")
    expect(fishConfig).toContain("script -q $script_flush_flag")
    expect(fishConfig).toContain("lastout --internal mark-start")
    expect(fishConfig).toContain("lastout --internal mark-end")
  })
})
