package lastout

import (
	"fmt"
	"regexp"
	"strings"
)

type PrintOptions struct {
	Sequence    string
	WithCommand bool
}

var helperCommandPattern = regexp.MustCompile(`^lastout(?:\s+(-wc|--with-command|[0-9]+))*$`)
var ansiCSI = regexp.MustCompile(`\x1b\[[0-?]*[ -/]*[@-~]`)
var ansiSingle = regexp.MustCompile(`\x1b[@-_]`)
var ansiOSC = regexp.MustCompile(`\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)`)
var spinnerPattern = regexp.MustCompile(`^\s*[\x{2800}-\x{28ff}].*Generating\.{0,3}\s*$`)

func IsHelperCommand(command string) bool {
	return helperCommandPattern.MatchString(strings.TrimSpace(command))
}

func ParsePrintArgs(args []string) (PrintOptions, error) {
	var opts PrintOptions
	for _, arg := range args {
		switch arg {
		case "-wc", "--with-command":
			opts.WithCommand = true
		default:
			if opts.Sequence != "" {
				return PrintOptions{}, fmt.Errorf("unexpected argument: %s", arg)
			}
			opts.Sequence = arg
		}
	}
	return opts, nil
}

func SanitizeOutput(data []byte) string {
	text := ansiOSC.ReplaceAllString(string(data), "")
	text = ansiCSI.ReplaceAllString(text, "")
	text = ansiSingle.ReplaceAllString(text, "")
	text = strings.ReplaceAll(text, "\r\n", "\n")
	hadTrailingNewline := strings.HasSuffix(text, "\n")

	var lines []string
	current := make([]rune, 0, len(text))
	for _, ch := range text {
		switch ch {
		case '\r':
			current = current[:0]
		case '\n':
			lines = append(lines, string(current))
			current = current[:0]
		default:
			current = append(current, ch)
		}
	}
	if len(current) > 0 {
		lines = append(lines, string(current))
	}

	cleaned := make([]string, 0, len(lines))
	for _, line := range lines {
		if spinnerPattern.MatchString(line) {
			continue
		}
		cleaned = append(cleaned, line)
	}

	out := strings.Join(cleaned, "\n")
	if hadTrailingNewline && out != "" {
		out += "\n"
	}
	return out
}
