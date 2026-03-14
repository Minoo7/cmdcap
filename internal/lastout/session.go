package lastout

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type Env struct {
	SessionDir string
	RawLog     string
	ShellName  string
	Pwd        string
}

func LoadEnv() (Env, error) {
	sessionDir := os.Getenv("LASTOUT_SESSION_DIR")
	if sessionDir == "" {
		return Env{}, fmt.Errorf("LASTOUT_SESSION_DIR is required")
	}
	rawLog := os.Getenv("LASTOUT_RAW_LOG")
	if rawLog == "" {
		return Env{}, fmt.Errorf("LASTOUT_RAW_LOG is required")
	}
	return Env{
		SessionDir: sessionDir,
		RawLog:     rawLog,
		ShellName:  getenvDefault("LASTOUT_SHELL_NAME", "unknown"),
		Pwd:        os.Getenv("PWD"),
	}, nil
}

func getenvDefault(key, fallback string) string {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}
	return value
}

func (e Env) ensureRawLog() error {
	if err := os.MkdirAll(e.SessionDir, 0o755); err != nil {
		return err
	}
	if _, err := os.Stat(e.RawLog); os.IsNotExist(err) {
		file, createErr := os.Create(e.RawLog)
		if createErr != nil {
			return createErr
		}
		return file.Close()
	}
	return nil
}

func (e Env) sessionFile(name string) string { return filepath.Join(e.SessionDir, name) }
func (e Env) currentDirFile() string         { return e.sessionFile("current_dir") }
func (e Env) lastCompletedFile() string      { return e.sessionFile("last_completed") }
func (e Env) seqFile() string                { return e.sessionFile("seq") }
func (e Env) commandsRoot() string           { return filepath.Join(e.SessionDir, "commands") }

func fileSize(path string) (int64, error) {
	info, err := os.Stat(path)
	if os.IsNotExist(err) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return info.Size(), nil
}

func (e Env) nextSeq() (string, error) {
	current := 0
	if raw, err := os.ReadFile(e.seqFile()); err == nil {
		parsed, parseErr := strconv.Atoi(strings.TrimSpace(string(raw)))
		if parseErr != nil {
			return "", parseErr
		}
		current = parsed
	} else if !os.IsNotExist(err) {
		return "", err
	}
	current++
	if err := os.WriteFile(e.seqFile(), []byte(strconv.Itoa(current)), 0o644); err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", current), nil
}

func (e Env) commandDirForSeq(value string) string {
	padded := value
	if parsed, err := strconv.Atoi(value); err == nil {
		padded = fmt.Sprintf("%06d", parsed)
	}
	return filepath.Join(e.commandsRoot(), padded)
}

func (e Env) resolveCommandDir(target string) (string, error) {
	if target != "" {
		return e.commandDirForSeq(target), nil
	}
	raw, err := os.ReadFile(e.lastCompletedFile())
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(string(raw)), nil
}

func writeField(dir, name, value string) error {
	return os.WriteFile(filepath.Join(dir, name), []byte(value), 0o644)
}

func readField(dir, name string) (string, error) {
	raw, err := os.ReadFile(filepath.Join(dir, name))
	if err != nil {
		return "", err
	}
	return string(raw), nil
}

func readOptionalField(dir, name string) (string, error) {
	raw, err := os.ReadFile(filepath.Join(dir, name))
	if os.IsNotExist(err) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return string(raw), nil
}

func MarkStart(command string) error {
	env, err := LoadEnv()
	if err != nil {
		return err
	}
	if err := env.ensureRawLog(); err != nil {
		return err
	}
	if err := os.MkdirAll(env.commandsRoot(), 0o755); err != nil {
		return err
	}
	seq, err := env.nextSeq()
	if err != nil {
		return err
	}
	seqDir := env.commandDirForSeq(seq)
	if err := os.MkdirAll(seqDir, 0o755); err != nil {
		return err
	}
	size, err := fileSize(env.RawLog)
	if err != nil {
		return err
	}
	seqInt, _ := strconv.Atoi(seq)
	fields := map[string]string{
		"seq":        strconv.Itoa(seqInt),
		"start":      strconv.FormatInt(size, 10),
		"shell":      env.ShellName,
		"cwd":        env.Pwd,
		"command":    command,
		"started_at": time.Now().UTC().Format(time.RFC3339),
	}
	if IsHelperCommand(command) {
		fields["helper"] = "1"
	}
	for name, value := range fields {
		if err := writeField(seqDir, name, value); err != nil {
			return err
		}
	}
	return os.WriteFile(env.currentDirFile(), []byte(seqDir), 0o644)
}

func MarkEnd(exitCode string) error {
	env, err := LoadEnv()
	if err != nil {
		return err
	}
	if err := env.ensureRawLog(); err != nil {
		return err
	}
	currentRaw, err := os.ReadFile(env.currentDirFile())
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	seqDir := strings.TrimSpace(string(currentRaw))
	if _, err := os.Stat(seqDir); err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	size, err := fileSize(env.RawLog)
	if err != nil {
		return err
	}
	if err := writeField(seqDir, "end", strconv.FormatInt(size, 10)); err != nil {
		return err
	}
	if err := writeField(seqDir, "exit", exitCode); err != nil {
		return err
	}
	if err := writeField(seqDir, "ended_at", time.Now().UTC().Format(time.RFC3339)); err != nil {
		return err
	}
	helper, err := readOptionalField(seqDir, "helper")
	if err != nil {
		return err
	}
	if helper != "1" {
		if err := os.WriteFile(env.lastCompletedFile(), []byte(seqDir), 0o644); err != nil {
			return err
		}
	}
	if err := os.Remove(env.currentDirFile()); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

func Meta(sequence string) (string, error) {
	env, err := LoadEnv()
	if err != nil {
		return "", err
	}
	seqDir, err := env.resolveCommandDir(sequence)
	if err != nil {
		return "", err
	}
	fields := []string{"seq", "shell", "exit", "cwd", "started_at", "ended_at", "command"}
	lines := make([]string, 0, len(fields))
	for _, field := range fields {
		value, readErr := readField(seqDir, field)
		if readErr != nil {
			return "", readErr
		}
		lines = append(lines, fmt.Sprintf("%s=%s", field, value))
	}
	return strings.Join(lines, "\n") + "\n", nil
}

func Cleanup() error {
	sessionDir := os.Getenv("LASTOUT_SESSION_DIR")
	if sessionDir == "" {
		return fmt.Errorf("LASTOUT_SESSION_DIR is required")
	}
	return os.RemoveAll(sessionDir)
}

func PrintOutput(args []string) (string, error) {
	env, err := LoadEnv()
	if err != nil {
		return "", err
	}
	if err := env.ensureRawLog(); err != nil {
		return "", err
	}
	opts, err := ParsePrintArgs(args)
	if err != nil {
		return "", err
	}
	seqDir, err := env.resolveCommandDir(opts.Sequence)
	if err != nil {
		return "", err
	}
	startRaw, err := readField(seqDir, "start")
	if err != nil {
		return "", err
	}
	endRaw, err := readField(seqDir, "end")
	if err != nil {
		return "", err
	}
	start, err := strconv.ParseInt(strings.TrimSpace(startRaw), 10, 64)
	if err != nil {
		return "", err
	}
	end, err := strconv.ParseInt(strings.TrimSpace(endRaw), 10, 64)
	if err != nil {
		return "", err
	}
	if end <= start {
		return "", nil
	}
	raw, err := os.ReadFile(env.RawLog)
	if err != nil {
		return "", err
	}
	if start > int64(len(raw)) || end > int64(len(raw)) {
		return "", fmt.Errorf("capture offsets out of range")
	}
	output := SanitizeOutput(raw[start:end])
	if opts.WithCommand {
		command, err := readField(seqDir, "command")
		if err != nil {
			return "", err
		}
		return "$ " + command + "\n" + output, nil
	}
	return output, nil
}
