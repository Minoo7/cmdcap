package main

import (
	"fmt"
	"os"

	core "github.com/Minoo7/lastout/internal/lastout"
)

func usage() {
	fmt.Print(`Usage: lastout [--with-command|-wc] [seq]

Print the captured output of the last completed interactive command.

Options:
  -wc, --with-command  Include the original command as a prefixed line
  -h, --help           Show this help
`)
}

func main() {
	args := os.Args[1:]
	if len(args) > 0 && args[0] == "--internal" {
		if err := runInternal(args[1:]); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	if len(args) > 0 {
		switch args[0] {
		case "-h", "--help", "help":
			usage()
			return
		}
	}
	out, err := core.PrintOutput(args)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Print(out)
}

func runInternal(args []string) error {
	if len(args) == 0 {
		return fmt.Errorf("lastout --internal: missing subcommand")
	}
	switch args[0] {
	case "mark-start":
		command := ""
		if len(args) > 1 {
			command = args[1]
		}
		return core.MarkStart(command)
	case "mark-end":
		exitCode := "0"
		if len(args) > 1 {
			exitCode = args[1]
		}
		return core.MarkEnd(exitCode)
	case "meta":
		seq := ""
		if len(args) > 1 {
			seq = args[1]
		}
		out, err := core.Meta(seq)
		if err != nil {
			return err
		}
		fmt.Print(out)
		return nil
	case "cleanup":
		return core.Cleanup()
	default:
		return fmt.Errorf("lastout --internal: unknown subcommand: %s", args[0])
	}
}
