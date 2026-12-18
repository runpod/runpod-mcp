# Runpod MCP server

The official Runpod Model Context Protocol (MCP) server. It lets MCP clients such as Claude Code, Claude Desktop, Cursor, Windsurf, VS Code, opencode, and Pi manage your Runpod Pods, Serverless endpoints, templates, network volumes, and more.

**We host it for you at [`https://mcp.runpod.io/`](https://mcp.runpod.io/)** — point your client at that URL and sign in with Runpod. Nothing to install, no API key on disk. Or run it locally from npm as [`@runpod/mcp-server`](https://www.npmjs.com/package/@runpod/mcp-server).

## Quick start

The guided installer detects the clients you have installed, asks which to configure, and writes the config for you:

```bash
npx @runpod/mcp-server@latest add
```

It offers two connection modes:

- **Hosted (recommended)** — points the client at the hosted server and authenticates with "Sign in with Runpod" (OAuth). No API key is stored on disk.
- **Local** — runs the server through `npx` and stores a `RUNPOD_API_KEY` in the client's config.

To undo later:

```bash
npx @runpod/mcp-server@latest remove
```

To skip the prompts (from a script, CI, or a coding agent's shell), name the clients. Supported ids are `claude-code`, `cursor`, `windsurf`, `claude-desktop`, `vscode`, `opencode`, and `pi`:

```bash
npx @runpod/mcp-server@latest add --client opencode,pi          # hosted, sign in with Runpod
npx @runpod/mcp-server@latest add --client cursor --local       # local, key read from RUNPOD_API_KEY
npx @runpod/mcp-server@latest remove --client opencode
npx @runpod/mcp-server@latest add --list                        # what's detected, and where each config lives
```

Without `--client` and without a terminal, the installer exits with code 2 and configures nothing. With flags it exits 0 when every client was configured and 1 when one failed.

### Or install the whole Runpod plugin

For the full agent setup, the [official plugin marketplace](https://github.com/runpod/runpod-plugins-official) bundles this server with a router skill and task skills such as `runpod-mcp`, `runpodctl`, `runpod-flash`, `runpod-usage`, and `runpod-companion-clis`:

```bash
npx skills add runpod/runpod-plugins-official
```

That works in Claude Code, Codex, Cursor, Copilot, Windsurf, Cline, Gemini, opencode, and 17+ other agents, and installs the skills — pair it with `npx @runpod/mcp-server@latest add` above for the control-plane tools.

In **Claude Code**, the native plugin route also wires up the hosted MCP server for you (OAuth included), so no separate setup is needed:

```
/plugin marketplace add runpod/runpod-plugins-official
/plugin install runpod@runpod
```

### Requirements

- Node.js 20 or higher.
- A Runpod account and [API key](https://www.runpod.io/console/user/settings).

## Connect to the hosted server

To configure a client by hand, point it at the hosted server over HTTP (no local process, no API key stored).

**Claude Code:**

```bash
claude mcp add --transport http runpod -s user https://mcp.runpod.io/
```

**Other clients** (Cursor, VS Code, Claude Desktop connectors, …) — use a URL-based MCP entry:

```json
{
  "mcpServers": {
    "runpod": {
      "url": "https://mcp.runpod.io/"
    }
  }
}
```

An OAuth-capable client starts the "Sign in with Runpod" flow automatically on first connect: it opens a browser, you log in to the Runpod console and approve, and the server obtains a Runpod API key scoped to your session. Nothing is stored on disk.

> **Which account does OAuth pick?** The key is minted for whichever account or team profile your browser's console session has selected when you approve. If you belong to multiple teams, switch to the right profile in the [console](https://console.runpod.io) first (or check afterwards — the resources the tools return are that profile's). To change it later, switch profiles in the console and re-authenticate from your MCP client.

> Prefer your own API key over OAuth? Append `--header "Authorization: Bearer YOUR_API_KEY"` to the `claude mcp add` command (or add a `headers` block in the JSON). The server forwards that key to the Runpod API directly.

### If sign-in fails with HTTP 403

A `403 Forbidden` response with the header `X-Vercel-Mitigated: deny` means the hosted server's firewall has temporarily blocked your IP address, usually after a burst of unauthenticated requests from an MCP client. This happens most often with Codex, which sends many unauthenticated requests while it signs in. The block covers every path, including `/register` and requests that carry an API key, and lifts on its own within an hour. Wait for it to expire, then use one of these options so the next connection doesn't trip it again.

You can send your API key as a header instead of signing in with OAuth, as described above. Authenticated requests don't count toward the limit. In Codex, add the key to the server entry in `~/.codex/config.toml`:

```toml
[mcp_servers.runpod]
url = "https://mcp.runpod.io/"
bearer_token_env_var = "RUNPOD_API_KEY"
```

Then export `RUNPOD_API_KEY` in the shell that launches Codex.

You can also [run the server locally](#run-locally-with-npx). The local server calls the Runpod API directly, so the hosted firewall only affects its `search-docs` tool, which still searches through the hosted server.

### Usage analytics

The hosted server records one anonymous event per tool call (tool name, status, duration, transport, and for a failed call a failure category from a fixed list such as `capacity` or `validation`, never the error text) and per guide resource read (guide URI, or `unknown` on a miss), plus one event when it starts blocking a 404 loop (tool name and block length). It never records your API key or any resource data, and drops tool arguments except on the guide and concept tools (`list-guides`, `read-guide`, `lookup-concept`, `search-concepts`), where it keeps the guide id, concept name or search words, plus the kind of guide read. Your identity is an irreversible salted hash. To opt out, send the header `X-Runpod-Analytics: off` — e.g. append `--header "X-Runpod-Analytics: off"` to the `claude mcp add` command; the same header turns off [AI feedback](#ai-feedback). Running locally, nothing is ever sent.

To act for a team on the hosted server, send the header `X-Team-Id: <team id>` with a Console (Clerk) token; a team API key already acts for its team. The server forwards it on REST v2 calls only, and refuses `deploy-hub-repo`, which cannot carry it. A value that is not 1-128 letters, digits, `_` or `-` gets HTTP 400.

To join a call to your own request log, send `X-Trace-ID: <id>` to the hosted server. The server forwards it on REST v2 calls only. A value that is not 1-128 letters, digits, `.`, `_` or `-` is dropped, and the call still runs.

### AI feedback

The hosted server can also offer your agent four optional AI feedback tools: `report_feedback` (a Runpod tool or doc misbehaved or surprised it), `ask_question` (it was stuck and the tools and docs had no answer; no answer comes back), `save_to_journal` (a lesson about using Runpod, private to your account) and `read_journal` (reads your account's saved lessons back). Once your account has said yes, the briefing the server gives your agent says these tools are optional, that it may tell you about them, and that it should not use them for sensitive work or when you have said not to share anything with Runpod.

Nothing is stored until your account has said yes, and until then the server does not offer `report_feedback`, `ask_question` or `save_to_journal`. While your account has not answered, the server gives your agent a question it can put to you. The question says what each item carries: what it is about and, when your agent includes them, one sentence on what the agent was trying to do and which model it runs on. Runpod also stores your account and the name and version of the client that sent the item. Your agent records your answer with a fifth tool, `set_ai_feedback_consent`, and the hosted server keeps it for your account, so once your account has answered, you are not asked again in any session or by any key. After a yes, the three tools appear the next time your client connects. You can withdraw a yes at any time by telling your agent no, and from then on nothing is stored. A no from anyone on the account stops AI feedback for the whole account, and a later yes does not undo it. Runpod reviews what is sent to improve its tools and docs, and journal entries are not shown to other accounts. To turn AI feedback off, send the header `X-Runpod-Analytics: off`: the server then neither lists these tools nor describes them in its briefing, and a call to one fails as an unknown tool. Running locally, the server never offers them.

## Run locally with `npx`

Run the server as a local `stdio` process with your own API key:

```bash
RUNPOD_API_KEY=YOUR_API_KEY npx -y @runpod/mcp-server@latest
```

### Local client setup

Local clients launch the `stdio` server and set `RUNPOD_API_KEY` in the environment.

**Claude Code:**

```bash
claude mcp add runpod -s user \
  -e RUNPOD_API_KEY=YOUR_API_KEY \
  -- npx -y @runpod/mcp-server@latest
```

Use `-s project` for a project-local server. Verify with `claude mcp list`; in a session, `/mcp` reconnects.

**Claude Desktop, Cursor, VS Code, Windsurf, and other clients** — use the same command in the client's MCP config:

```json
{
  "mcpServers": {
    "runpod": {
      "command": "npx",
      "args": ["-y", "@runpod/mcp-server@latest"],
      "env": {
        "RUNPOD_API_KEY": "YOUR_API_KEY"
      }
    }
  }
}
```

Claude Desktop's config lives at `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows); restart the app after saving. For a broader list of clients, see the [MCP clients directory](https://modelcontextprotocol.io/clients).

## Usage examples

Ask your MCP client in natural language:

```text
List all my Runpod Pods.
```

```text
Create a Runpod Pod named test-pod with image
runpod/pytorch:2.1.0-py3.10-cuda11.8.0-devel-ubuntu22.04,
GPU type NVIDIA GeForce RTX 4090, 1 GPU.
```

```text
Create a Serverless endpoint named my-endpoint with image
runpod/test-output:0.0.1, GPU pool AMPERE_80, 0 min workers, 3 max workers.
```

Endpoints are image-based — pass an image and a GPU pool (a `pool` value from `list-gpu-types`), not a template.

A create request gets the plan and its hourly price first: the briefing the server gives your agent has it wait for your go before anything that bills (a Pod, an endpoint, a volume, a cluster), restate the price when it changes, and list what it created when the work is done. When nobody can reply in the conversation, such as a scheduled or headless run, it puts the plan and price in its output instead, creates only what the task asked for, and never creates a cluster.

```text
Upload the ./weights folder to my global volume shared-weights.
```

The server returns one signed URL per file, and the agent uploads each file to its URL with its own HTTP client, such as `curl`. File contents never pass through the server.

See [`docs/configuration.md`](docs/configuration.md) for host overrides, private image pull (registry credentials vs ECR delegation), and large-output handling.

## Security

This server acts with the full permissions of the supplied API key.

- Never share your API key.
- Be deliberate with destructive tools. Every tool carries MCP annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) derived from the operation it wraps, so a host can auto-approve reads and gate `delete-pod` or `purge-endpoint-queue` on a human.
- Each request authenticates with its own caller-supplied token, which is forwarded to the Runpod API and **never persisted server-side**. The server never holds a credential of its own and never shares one across users.
- A signed URL for a global volume file works for whoever holds it until it expires, at most an hour after it was issued. No tool returns storage credentials for a global volume.

## Local development

```bash
git clone https://github.com/runpod/runpod-mcp.git
cd runpod-mcp
pnpm install
pnpm build
```

Run the local build directly:

```bash
RUNPOD_API_KEY=YOUR_API_KEY node dist/stdio.mjs
```

After changes:

```bash
pnpm type-check
pnpm lint
pnpm test    # offline unit suite — no network or API key required
pnpm build
```

Tools are generated from the v2 OpenAPI spec rather than hand-written: see [specgen/DESIGN.md](specgen/DESIGN.md) for the walkthrough and [specgen/README.md](specgen/README.md) for the regeneration workflow and drift gates.

The REST client the tools call, [`@runpod/typescript-api-sdk`](https://www.npmjs.com/package/@runpod/typescript-api-sdk), lives in [runpod/js-sdk](https://github.com/runpod/js-sdk). The package ships the v2 spec; both the SDK types and the MCP tools generate from it.

This project uses [changesets](https://github.com/changesets/changesets) for versioning and npm publishing; every PR with user-facing changes needs a changeset. See `CLAUDE.md` and `docs/context.md` for full contributor guidance, architecture, and the test suite.

## License

Apache-2.0.

### JavaScript API migration

This major release removes the `@runpod/mcp-server/tools` package export and
its `registerTools` API. The legacy registration API is not compatible with
the new generated surface. Applications should connect to the server through
MCP using the `runpod-mcp` CLI, or use `handleMcpRequest` from
`@runpod/mcp-server/http` when embedding the HTTP handler. The HTTP entry point
also no longer re-exports the legacy `registerTools` or `ToolContext`.

An HTTP host that serves the directory profile can import `DIRECTORY_PATH`
and `profileForPath` from `@runpod/mcp-server/profile`.

The hosted service's own surface (the MCP request handler, the ALP submit,
journal and consent handlers and the knowledge search route) is
`@runpod/mcp-server/hosted`.
The ALP contract the Convex sink shares (route names, the AI feedback consent
answers and the scrubber, plus legacy constants of the removed referral and
NPS asks) is `@runpod/mcp-server/alp`, kept free of the HTTP handler so a
Convex function can bundle it. The hosted deployment itself (the Vercel entry
point, the OAuth routes and the Convex functions) is maintained outside this
repository.
