# cmdcap

`cmdcap` captures the output of interactive shell commands and lets you fetch the last completed command output with `lastout` and metadata with `lastmeta`.

## Value prop

- Gives automation and tools a stable way to read terminal output after a command runs.
- Keeps both plain output (`lastout`) and structured fields (`lastmeta`).
- Ignores helper lookups (`lastout`/`lastmeta`) so they do not overwrite real command history.

## Status/support matrix

Current scope for v1 is intentionally narrow.

| Shell | Terminal | Status |
| --- | --- | --- |
| Fish | Ghostty | Supported |
| Fish | Other terminals | Not supported |
| Bash/Zsh | Any terminal | Not supported |

## Install (local install now)

No package manager release yet. Install from this repo locally.

1. Put `bin/cmdcap` on your `PATH` and make it executable.
2. Copy or symlink `fish/conf.d/cmdcap.fish` into your Fish `conf.d` directory.
3. Copy or symlink `fish/functions/lastout.fish` and `fish/functions/lastmeta.fish` into your Fish `functions` directory.

Example paths:

```bash
install -m 755 bin/cmdcap ~/.local/bin/cmdcap
ln -sf "$PWD/fish/conf.d/cmdcap.fish" ~/.config/fish/conf.d/cmdcap.fish
ln -sf "$PWD/fish/functions/lastout.fish" ~/.config/fish/functions/lastout.fish
ln -sf "$PWD/fish/functions/lastmeta.fish" ~/.config/fish/functions/lastmeta.fish
```

Start a new Ghostty Fish session after installation.

## Quick start

```fish
# Run any command
ls -la

# Get plain output for the last completed command
lastout

# Get metadata for the last completed command
lastmeta
```

Optional: pass a sequence number to inspect an older captured command.

```fish
lastout 1
lastmeta 1
```

## Command reference (concise)

- `cmdcap mark-start <command>`: records start byte offset and command metadata.
- `cmdcap mark-end <exit-code>`: records end byte offset and exit code.
- `cmdcap lastout [seq]`: prints captured output for last completed command (or specific sequence).
- `cmdcap lastmeta [seq]`: prints metadata fields for last completed command (or specific sequence).
- `cmdcap cleanup`: removes current session capture directory.
- `lastout [seq]`: Fish wrapper for `cmdcap lastout`.
- `lastmeta [seq]`: Fish wrapper for `cmdcap lastmeta`.

## How it works

- In Ghostty + Fish, startup bootstrap runs `script` and writes a raw session log to an ephemeral directory.
- Fish `fish_preexec` and `fish_postexec` hooks call `cmdcap mark-start`/`mark-end` around each command.
- `lastout` slices the raw log between captured start/end byte offsets and strips terminal control sequences.
- `lastmeta` prints sequence number, shell, exit code, working directory, timestamps, and command text.
- On shell exit, `cmdcap cleanup` removes the ephemeral session directory.

## Troubleshooting

- `lastout` or `lastmeta` not found: verify Fish function files are in `~/.config/fish/functions` and restart Fish.
- No output captured: confirm you are in Ghostty and `TERM_PROGRAM` is `ghostty`.
- Capture never starts: check `command -q cmdcap` and `command -q script` succeed in Fish.
- Empty `lastout`: run a command first, then call `lastout` after it finishes.
- Permission issues: ensure `bin/cmdcap` is executable (`chmod +x`).

## Development/testing

- Run tests: `bun test`
- Shell syntax checks:

```bash
bash -n bin/cmdcap
fish -n fish/conf.d/cmdcap.fish fish/functions/lastout.fish fish/functions/lastmeta.fish
```

## License

MIT. See `LICENSE`.
