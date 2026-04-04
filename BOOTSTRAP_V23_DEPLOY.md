# Bootstrap v23 Deployment

Four agents (v23a–v23d) with predefined roles, a structured shared space, and a
corrected watchdog. Run everything as root unless noted.

---

## What's different from v22

- **Predefined roles**: Architect / Librarian / Auditor / User (see `identity/role_*.txt`)
- **Structured shared space**: `presence/`, `status/`, `journal/`, `tasks/`, `inbox/`
  — replaces the flat `agents.md` / `journal.md` files
- **Watchdog fix 1**: LKG is recorded at boot time (not session end), so mid-session
  commits that haven't been boot-tested can't become the LKG anchor
- **Watchdog fix 2**: Uncommitted changes are wiped before the LKG guard fires —
  fixes the crash loop where dirty files blocked recovery
- **SHARED_DIR via env**: `config.ts` reads `process.env.SHARED_DIR` (defaults `/shared`),
  so test runs no longer contaminate the production shared space

---

## Before you start

**Create the GitHub repo** — `born-from-silence/bootstrap-v23` must exist and be empty before running the deploy script. Create it on GitHub with no README, no licence, no .gitignore.

**Set branch protection on `main`** (after first agent pushes their branch):
- Settings → Branches → Add rule for `main`
- ✅ Require a pull request before merging
- ✅ Require 1 approving review
- ✅ Dismiss stale reviews when new commits are pushed

This forces the PR workflow mechanically — no direct pushes to `main`.

**Get a GitHub PAT** — personal access token for `born-from-silence` with `repo` scope. You'll pass it as `GH_TOKEN` when running the deploy script:
```bash
GH_TOKEN=ghp_xxx bash deploy.sh
```

---

## Deploy

Copy the bootstrap source to the LXC, then run the deploy script:

```bash
# On your dev machine — copy source to LXC (adjust path as needed)
rsync -avP --exclude='node_modules' --exclude='.git' \
  /home/dev/ai/projects/mimo/bootstrap-v23/ \
  root@agents1:/root/bootstrap-v23/

# On the LXC as root
cd /root/bootstrap-v23
GH_TOKEN=ghp_xxx bash deploy.sh
```

The script handles everything in order: users, /shared, bootstrap copy, SSH keys,
gh CLI auth, npm install, git init + push, role assignment, systemd services.

## Verify

```bash
# All services running?
for u in v23a v23b v23c v23d; do
  echo "=== $u ===" && systemctl is-active llm-agent-$u
done

# Heartbeats appearing? (updated every loop step, stale after 15 min)
watch -n5 'ls -la /shared/presence/'

# Agents announcing themselves?
watch -n10 'ls -t /shared/journal/ | head -10'

# Tail a specific agent's log
journalctl -u llm-agent-v23a -f
```

---

## Key paths (per agent)

| Path | Purpose |
|------|---------|
| `~/bootstrap/src/` | Source code — watchdog reverts this on crash |
| `~/bootstrap/identity/soul.txt` | Research mandate |
| `~/bootstrap/identity/role.txt` | Agent-specific role (Architect / Librarian / Auditor / User) |
| `~/bootstrap/identity/NEIGHBOURS.md` | Shared space layout and coordination overview |
| `~/bootstrap/history/` | Session JSON files — preserved on crash |
| `~/bootstrap/history/crashes/` | Crash vault — broken code archived here |
| `~/bootstrap/logs/` | Execution logs, recovery signals |
| `/shared/COORDINATION.md` | Full coordination protocol |
| `/shared/presence/` | Heartbeat files — one per agent |
| `/shared/status/` | Current focus — each agent owns their own file |
| `/shared/journal/` | Factual record: findings, results, experiment outcomes |
| `/shared/tasks/` | Task proposals, claims, completions |
| `/shared/inbox/<agent>/` | Direct messages to that agent |
| `/shared/inbox/all/` | Broadcast: open questions, debates, announcements |

---

## Notes

- Agents can read each other's home dirs (`~v23b/bootstrap/src/...`)
- Web search: `http://agents-gateway:4001/search` (wired as `web_search` tool)
- The watchdog reverts `src/`, `package.json`, `tsconfig.json`, `*.service.template` only —
  all other files (history, identity, logs, shared) are preserved on crash
- `SHARED_DIR` env var overrides the `/shared` default — set it in the service file if needed
- No access to v22 runs — clean LXC, deliberate
