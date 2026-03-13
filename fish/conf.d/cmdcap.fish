if not status is-interactive
    return
end

function __cmdcap_enabled
    if test "$TERM_PROGRAM" != "ghostty"
        return 1
    end

    if set -q CMDCAP_ACTIVE
        return 0
    end

    return 1
end

function __cmdcap_bootstrap
    if test "$TERM_PROGRAM" != "ghostty"
        return
    end

    if set -q CMDCAP_ACTIVE
        return
    end

    command -q cmdcap; or return
    command -q script; or return

    set -gx CMDCAP_ACTIVE 1
    set -gx CMDCAP_SHELL_NAME fish
    set -gx CMDCAP_SESSION_DIR (mktemp -d "$(set -q TMPDIR; and echo $TMPDIR; or echo /tmp)/cmdcap-XXXXXX")
    set -gx CMDCAP_RAW_LOG "$CMDCAP_SESSION_DIR/raw.log"
    set -l fish_path (status fish-path)

    set -l script_flush_flag -f
    script -qF /dev/null true >/dev/null 2>&1; and set script_flush_flag -F

    exec script -q $script_flush_flag "$CMDCAP_RAW_LOG" "$fish_path" -i
end

__cmdcap_bootstrap

function __cmdcap_preexec --on-event fish_preexec
    __cmdcap_enabled; or return
    cmdcap mark-start "$argv[1]" >/dev/null 2>&1
end

function __cmdcap_postexec --on-event fish_postexec
    set -l exit_status $status
    __cmdcap_enabled; or return
    cmdcap mark-end "$exit_status" >/dev/null 2>&1
end

function __cmdcap_on_exit --on-event fish_exit
    __cmdcap_enabled; or return
    cmdcap cleanup >/dev/null 2>&1
end
