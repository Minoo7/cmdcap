if not status is-interactive
    return
end

function __lastout_enabled
    if test "$TERM_PROGRAM" != "ghostty"
        return 1
    end

    if set -q LASTOUT_ACTIVE
        return 0
    end

    return 1
end

function __lastout_bootstrap
    if test "$TERM_PROGRAM" != "ghostty"
        return
    end

    if set -q LASTOUT_ACTIVE
        return
    end

    command -q lastout; or return
    command -q script; or return

    set -gx LASTOUT_ACTIVE 1
    set -gx LASTOUT_SHELL_NAME fish
    set -gx LASTOUT_SESSION_DIR (mktemp -d "$(set -q TMPDIR; and echo $TMPDIR; or echo /tmp)/lastout-XXXXXX")
    set -gx LASTOUT_RAW_LOG "$LASTOUT_SESSION_DIR/raw.log"
    set -l fish_path (status fish-path)

    set -l script_flush_flag -f
    script -qF /dev/null true >/dev/null 2>&1; and set script_flush_flag -F

    exec script -q $script_flush_flag "$LASTOUT_RAW_LOG" "$fish_path" -i
end

__lastout_bootstrap

function __lastout_preexec --on-event fish_preexec
    __lastout_enabled; or return
    lastout --internal mark-start "$argv[1]" >/dev/null 2>&1
end

function __lastout_postexec --on-event fish_postexec
    set -l exit_status $status
    __lastout_enabled; or return
    lastout --internal mark-end "$exit_status" >/dev/null 2>&1
end

function __lastout_on_exit --on-event fish_exit
    __lastout_enabled; or return
    lastout --internal cleanup >/dev/null 2>&1
end
