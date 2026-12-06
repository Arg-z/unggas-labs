# Infrastructure

Two machines, two jobs, no overlap. This split is mandatory.

| Host | Role | Runs tests? |
|---|---|---|
| AWS Lightsail | Permanent source development, bug fixes, documentation, Git operations, existing production hosting | **No** |
| InstaBox `muse-2` | Every unit, integration, browser, numerical, performance, Lighthouse, security, visual, staging and rollback workload | **Yes — exclusively** |

**Never fall back to the AWS host for testing**, not even for a "quick" typecheck. The AWS host is
small, hosts live production, and a test build there can evict the running service. If InstaBox is
unreachable, report the blocker; do not relocate the tests.

Machine identifiers, credentials and access details are deliberately absent from this file. They
live in protected local configuration. Read them there.

---

## 1. AWS Lightsail — source and production

This is the machine where the repository is developed and where production runs.

**Observed capacity:** 2 vCPU, ~2 GiB RAM, 58 GB root disk. Small. Treat it accordingly: no
`pnpm test:e2e`, no Lighthouse, no numerical runs.

**Production topology**

```
nginx (unggaslabs.tech, TLS by Certbot)
  └── proxy_pass http://127.0.0.1:3000
        └── systemd unit unggaslabs.service
              WorkingDirectory=/home/ubuntu/releases/current   (symlink)
              ExecStart=/usr/local/bin/node server.js
              DynamicUser=yes, PrivateTmp=yes, NoNewPrivileges=yes
```

Releases are versioned directories, switched by a symlink. A new build never overwrites the active
release.

```bash
ls -la /home/ubuntu/releases
readlink -f /home/ubuntu/releases/current
systemctl status unggaslabs --no-pager
curl -sI http://127.0.0.1:3000/ | head -1
```

**Source checkout:** `/home/ubuntu/unggas-labs`, remote `origin`, branch per mission.

**Real commands on this host**

```bash
cd /home/ubuntu/unggas-labs
git status --porcelain -b
git fetch origin
node -v && pnpm -v
pnpm install --frozen-lockfile     # only when dependencies actually change
pnpm typecheck                     # cheap, safe on this host
```

**Do not** on this host: run Playwright, run Lighthouse, run the numerical verification suite,
build into a staging directory that production serves, restart `unggaslabs.service`, edit nginx, or
merge to `main` — none of these without explicit owner authorization in the live conversation.

---

## 2. InstaBox `muse-2` — the test host

**Observed capacity:** 4 vCPU, 8 GiB RAM, 20 GiB persistent data disk mounted at `/data`, 16 GiB
root disk. Template `agent-browser` (Debian 13). Persistent disk survives suspend/resume.

### 2.1 Access

Access goes through the **REST-backed `instabox` CLI** (`~/.local/bin/instabox`, Go, static
binary). This is the authorized integration. **Do not migrate these operations to MCP** and do not
build a parallel SSH-only path — the CLI is what the project uses and documents.

Credentials are stored in protected local configuration, not in this repository. The CLI reads the
API key from its own config path on the calling host; the standard environment variable is
`INSTABOX_API_KEY`. Set it from local config in the shell, never in a committed file:

```bash
export INSTABOX_API_KEY="$(cat ~/.config/instabox/api-key)"
instabox whoami
```

Reference the sandbox by its **name**, not by a copied identifier:

```bash
instabox ls                       # find the sandbox named muse-2
instabox ls --json                # full spec, state, storage and runtime detail
```

### 2.2 Commands actually used by this project

```bash
# Identity and inventory
instabox whoami                   # signed-in user, plan, allowed sandbox sizes
instabox version
instabox ls [--json]
instabox get muse-2 [--json]
instabox disk muse-2 [--json]     # per-mount used / size / free / inode level
instabox usage [--json]           # sandbox, snapshot and storage counts against plan limits
instabox metrics muse-2 [--since 1h]
instabox logs muse-2 [--tail N]

# Remote execution — the primary interface
instabox exec muse-2 --timeout 600 -- 'cd /data/home/unggas-labs && pnpm test'
instabox exec muse-2 --cwd /data/home/unggas-labs --env NEXT_DIST_DIR=.next-prod -- pnpm build
instabox exec muse-2 --stream -- 'cd /data/home/unggas-labs && pnpm exec playwright test'

# Background jobs
instabox exec --background muse-2 -- 'cd /data/home/unggas-labs && pnpm test:e2e'
instabox jobs ls muse-2
instabox jobs logs muse-2 <job>
instabox jobs wait muse-2 <job>
instabox jobs kill muse-2 <job>

# Introspection
instabox ps muse-2 [--all] [--json]       # processes inside the sandbox
instabox history muse-2 [--limit N]       # past commands
instabox output muse-2 [<command-id>]     # output of an earlier command

# Files
instabox files muse-2 [PATH] [--json]
instabox push muse-2 LOCAL [REMOTE]
instabox pull muse-2 REMOTE [LOCAL]
instabox cp -r muse-2:/path ./local

# Interactive / tunnels
instabox ssh muse-2 [-- command]
instabox port-forward muse-2 3200:3200
instabox port ls [muse-2] [--json]

# Lifecycle (only when the sandbox is not running)
instabox start muse-2 | instabox wake muse-2
instabox restart muse-2
```

`instabox exec` runs the command through a shell on the sandbox. Quote the whole command as one
argument. Prefer `--timeout` sized to the work: a full three-browser Playwright inventory takes
about 15 minutes.

### 2.3 Storage layout

| Mount | Size | Purpose |
|---|---|---|
| `/data` | 20 GiB, persistent | `/data/home` = the user's home, all repositories and caches; `/data/workspace` = user scratch |
| `/` | 16 GiB | OS, `/var`, apt cache |
| `/tmp` | tmpfs, RAM-backed | Run logs and throwaway profiles. Everything here disappears on restart |

Consequences worth remembering:

- `/data` is the only mount that survives a suspend. Keep repositories, evidence and caches there.
- `/tmp` is RAM. A 800 MB staging checkout in `/tmp` costs RAM *and* disappears.
- `du` under `/data/home` over-reports: pnpm installs hardlink into the content-addressable store,
  so the same bytes appear under several `node_modules`. Trust `df`, not the sum of `du`.

**Reclaiming space** — delete only what is clearly reproducible: package-manager caches, rebuildable
dist directories (`NEXT_DIST_DIR` outputs), stale clones whose commits are on `origin`, throwaway
browser profiles, `/tmp` scratch. Never delete `.git`, installed browser engines, an active
`node_modules`, a scientific virtual environment, committed evidence or any unidentified file.

```bash
df -hT / /data /tmp
du -x -h -d1 /data/home | sort -h | tail
git -C /data/home/unggas-labs worktree list
git worktree remove --force <path>      # remove a worktree properly, never with rm -rf
```

### 2.4 Checkouts on the sandbox

| Path | Purpose |
|---|---|
| `/data/home/unggas-labs` | Primary checkout on the mission branch. Holds `node_modules` and the pnpm store link. |
| `/data/home/unggas-p3` | Secondary Git worktree, used for staging and rollback rehearsal. Detached or on a tag. |
| `/data/home/preserved/` | Preservation bundles. Do not delete blindly. |

Both are worktrees of one repository; `git worktree list` is the authority.

Ports used on the sandbox:

| Port | Use |
|---|---|
| 3000 | `pnpm dev` |
| 3100 | Playwright `webServer` (`.next-dev`, E2E fixtures) |
| 3200 | Isolated staging / rollback rehearsal (`.next-prod`) |

Bind test servers to `127.0.0.1` unless a browser outside the sandbox must reach them. A server on
`0.0.0.0` is reachable from the network — stop it when the rehearsal ends.

### 2.5 Test toolchain on the sandbox

```bash
node -v                 # v24.x
pnpm -v                 # 12.x
python3 -V              # 3.13
pnpm exec playwright --version
ls ~/.cache/ms-playwright        # chromium-*, chromium_headless_shell-*, firefox-*, webkit-*, ffmpeg-*
```

Installed browser engines are a required dependency. Do not delete them to save space; reinstalling
costs a download of roughly a gigabyte.

The numerical verification suite needs NumPy and SciPy, which are **not** in the system Python. Use
the dedicated environment:

```bash
/data/home/.venvs/scientific-qa/bin/python -c "import numpy, scipy; print(numpy.__version__, scipy.__version__)"
/data/home/.venvs/scientific-qa/bin/python scripts/qa/reference_verify.py
```

Recreate it if it is missing:

```bash
python3 -m venv /data/home/.venvs/scientific-qa
/data/home/.venvs/scientific-qa/bin/python -m pip install numpy scipy
```

### 2.6 Graphical desktop and visual QA

The sandbox has a real X desktop. Use it for headed-browser and visual work.

| Component | Detail |
|---|---|
| Xvnc | display `:1`, VNC on `127.0.0.1:5901` (localhost only), 24-bit |
| Window manager | `xfce4-session` |
| Automation | `xdotool` (mouse/keyboard/window), `xrandr` (geometry) |
| Capture | `scrot`, or ImageMagick `import -window root` |

```bash
export DISPLAY=:1
xrandr                                    # list modes; current mode may be small
xrandr -s 1920x1080                       # resize before a desktop-width capture
xdotool getdisplaygeometry
xdotool search --name "Chromium" windowactivate --sync
scrot -o /tmp/shot.png
```

**Computer Use.** Native Computer Use is reachable through the CLI and should be preferred when it
works:

```bash
instabox computer-use tools muse-2 --json
instabox computer-use call muse-2 <tool> '{"arg":"value"}' --out /tmp/out.png
```

When Computer Use is unavailable or cannot express the interaction, fall back to the Xvnc +
headed Chromium + `xdotool` + screenshot workflow above. Both paths are legitimate; a screenshot you
actually captured is evidence, a visual claim you did not check is not.

Playwright's headed Chromium lives at `~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome`.
Export it when a tool wants an explicit browser path:

```bash
export CHROME_PATH="$(ls -d ~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome | head -1)"
```

---

## 3. Operating rules

1. Test on InstaBox. Source, document and commit on AWS.
2. Identify the sandbox by name; keep identifiers and credentials out of the repository.
3. Use the `instabox` CLI. Do not migrate to MCP, and do not add a second transport.
4. Stop what you start. Leave no listener behind on 3000, 3100 or 3200.
5. Check `df` before a large build; reclaim only reproducible artifacts.
6. Never delete `.git`, browser engines, active `node_modules`, scientific environments or committed
   evidence.
7. If a machine is unreachable, report it as a blocker. Do not silently relocate the work.
