#!/usr/bin/env python3
"""UnggasLabs pre_tool guard hook (Vibe CLI 3.2.1).

Runs before every tool call in every session in this repository, including
subagent calls (a subagent call carries a non-empty ``parent_session_id`` in the
payload). Protocol (see mistralai_vibe_local_harness vibe/_foreign_hooks.py):

- stdin:  JSON payload with hook_event_name, tool_name (qualified, e.g.
  "file_system.bash"), tool_input (author-facing argument names), cwd,
  parent_session_id.
- stdout: empty = allow; ``{"decision": "deny", "reason": "..."}`` = block the
  call. The hook is registered with strict = true, so a crash of this script
  fails closed (blocks the call) rather than silently allowing it.

What it enforces (deterministic, not prompt-based):

1. No shell command may touch production release directories, credential
   material, or service-control commands. Read-only ``systemctl is-active`` /
   ``systemctl status`` stay allowed for the principal's health checks.
2. No file write/edit may target protected roots (production releases, /etc,
   ~/.vibe, .env files) — defense in depth behind tools.write_file/edit
   outside_workdir = "deny".
3. Subagents (parent_session_id set) may not commit, push, or otherwise mutate
   git state: integration is principal-only by policy, and now by enforcement.
4. Nobody — principal included — may read credential files through the shell.

The script never prints secret values; it only decides allow/deny. It is
deliberately small and fail-closed via strict = true in hooks.toml.
"""

import json
import os
import re
import sys

PROTECTED_PATH_PREFIXES = (
    "/home/ubuntu/releases",
    "/etc",
)
PROTECTED_HOME_PREFIXES = (
    os.path.expanduser("~/.vibe"),
    os.path.expanduser("~/.config/instabox"),
)
CREDENTIAL_PATTERNS = (
    r"\.env\b",
    r"\.env\.",
    r"/\.env",
    r"api[-_]?key",
    r"secret",
    r"credential",
    r"\.pem\b",
    r"id_rsa",
    r"id_ed25519",
    r"private[-_]?key",
)
# Service-control / destructive commands denied outright in shell calls.
DANGEROUS_COMMAND_PATTERNS = (
    r"(^|\s|;|\|\||&&)systemctl\s+(?!is-active\b|status\b)",
    r"(^|\s|;|\|\||&&)nginx\b",
    r"(^|\s|;|\|\||&&)(ufw|iptables)\b",
    r"(^|\s|;|\|\||&&)(chmod|chown)\s",
    r"(^|\s|;|\|\||&&)rm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)\b",
    r"(^|\s|;|\|\||&&)mkfs\b",
    r"(^|\s|;|\|\||&&)dd\s+.*of=/dev/",
    r">\s*/dev/sd",
    # Destructive git is denied for everyone. `git push` is denied for subagents
    # only (SUBAGENT_GIT_PATTERNS); for the principal it stays behind the
    # tools.bash sensitive_patterns approval prompt, since pushes happen only
    # with explicit owner authorization.
    r"(^|\s|;|\|\||&&)git\s+(reset\s+--hard|clean\s+-[a-zA-Z]*f)\b",
)
# Git mutations are principal-only: deny them for any subagent call.
SUBAGENT_GIT_PATTERNS = (
    r"(^|\s|;|\|\||&&)git\s+(commit|push|reset|clean|stash|merge|rebase|branch\s+-D|tag)\b",
)


def _tool(payload):
    return str(payload.get("tool_name") or "")


def _is_subagent(payload):
    return bool(payload.get("parent_session_id"))


def _deny(reason):
    print(json.dumps({"decision": "deny", "reason": f"unggaslabs-agent-guard: {reason}"}))
    sys.exit(0)


def _path_args(tool_input):
    for key in ("path", "file_path", "workdir", "cwd"):
        value = tool_input.get(key)
        if isinstance(value, str) and value:
            yield value


def _matches(patterns, text):
    return any(re.search(p, text) for p in patterns)


def main():
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError:
        return  # malformed payload: allow; config-level rules still apply
    if not isinstance(payload, dict):
        return

    tool = _tool(payload)
    tool_input = payload.get("tool_input")
    tool_input = tool_input if isinstance(tool_input, dict) else {}
    subagent = _is_subagent(payload)
    leaf = tool.rsplit(".", 1)[-1]

    # Rule 2: file writes/edits must never target protected roots (any caller).
    if leaf in ("write_file", "edit"):
        for path in _path_args(tool_input):
            abs_path = os.path.abspath(os.path.join(payload.get("cwd") or ".", path))
            for prefix in PROTECTED_PATH_PREFIXES + PROTECTED_HOME_PREFIXES:
                if abs_path == prefix or abs_path.startswith(prefix + os.sep):
                    _deny(f"{leaf} targets protected path {prefix}")
            if _matches(CREDENTIAL_PATTERNS, abs_path):
                _deny(f"{leaf} targets credential-like path {os.path.basename(abs_path)}")

    # Rules 1, 3, 4: shell command inspection.
    if leaf == "bash":
        command = str(tool_input.get("command") or "")
        if _matches(DANGEROUS_COMMAND_PATTERNS, command):
            _deny("shell command matches a denied service/destructive pattern")
        if _matches(CREDENTIAL_PATTERNS, command):
            _deny("shell command references credential material; never read or print secrets")
        for path in PROTECTED_PATH_PREFIXES:
            if path in command:
                _deny(f"shell command references protected path {path}")
        if subagent and _matches(SUBAGENT_GIT_PATTERNS, command):
            _deny("git state changes are principal-only; subagents report and stop")

    # No output on stdout means allow.
    sys.exit(0)


if __name__ == "__main__":
    main()
