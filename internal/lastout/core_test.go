package lastout

import "testing"

func TestIsHelperCommand(t *testing.T) {
	tests := []struct {
		name    string
		command string
		want    bool
	}{
		{name: "plain lastout", command: "lastout", want: true},
		{name: "with flag", command: "lastout -wc", want: true},
		{name: "with sequence", command: "lastout 1", want: true},
		{name: "pipeline", command: "lastout | aichat", want: false},
		{name: "different command", command: "python app.py", want: false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := IsHelperCommand(tt.command)
			if got != tt.want {
				t.Fatalf("IsHelperCommand(%q) = %v, want %v", tt.command, got, tt.want)
			}
		})
	}
}

func TestSanitizeOutput(t *testing.T) {
	input := "\x1b[31mboom\x1b[0m\r\n\x1b]133;A;click_events=1\x07\x1b[2 qnext\n"
	got := SanitizeOutput([]byte(input))
	want := "boom\nnext\n"
	if got != want {
		t.Fatalf("SanitizeOutput() = %q, want %q", got, want)
	}
}

func TestSanitizeOutputCollapsesSpinner(t *testing.T) {
	input := "\r\u280b Generating\r\u2819 Generating..\r\u2839 Generating...\rFinal answer line\n"
	got := SanitizeOutput([]byte(input))
	want := "Final answer line\n"
	if got != want {
		t.Fatalf("SanitizeOutput() = %q, want %q", got, want)
	}
}

func TestParsePrintArgs(t *testing.T) {
	tests := []struct {
		name        string
		args        []string
		wantSeq     string
		wantWithCmd bool
		wantErr     bool
	}{
		{name: "default", args: nil, wantSeq: "", wantWithCmd: false},
		{name: "with command long", args: []string{"--with-command"}, wantSeq: "", wantWithCmd: true},
		{name: "with command short and seq", args: []string{"-wc", "2"}, wantSeq: "2", wantWithCmd: true},
		{name: "unexpected extra", args: []string{"1", "2"}, wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := ParsePrintArgs(tt.args)
			if tt.wantErr {
				if err == nil {
					t.Fatal("expected error, got nil")
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if got.Sequence != tt.wantSeq || got.WithCommand != tt.wantWithCmd {
				t.Fatalf("ParsePrintArgs(%v) = %+v, want seq=%q withCommand=%v", tt.args, got, tt.wantSeq, tt.wantWithCmd)
			}
		})
	}
}
