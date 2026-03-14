Output docs/assets/lastout-demo.gif
Set Shell "bash"
Set FontSize 18
Set Width 1100
Set Height 680
Set Theme "Catppuccin Mocha"
Set Padding 24

Type "./scripts/demo-shell"
Enter
Sleep 1s

Type "python docs/demo/bugtrace.py"
Enter
Sleep 1s

Type 'lastout -wc | docs/demo/mock-aichat "Find the bug and give me the exact fix."'
Enter
Sleep 2s

Type "lastout"
Enter
Sleep 1s

Type "lastout"
Enter
Sleep 2s
