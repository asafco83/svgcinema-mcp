# svgcinema-mcp

[![SVGcinema MCP server](https://mcprush.com/badge/svgcinema-mcp/card.svg)](https://mcprush.com/to/svgcinema-mcp?ref=badge)

The MCP server for the **SVGcinema desktop app**, the free animated SVG editor for Windows, macOS and Linux. Your AI
app (Claude Desktop, Claude Code, the ChatGPT desktop app and Codex, the Gemini CLI, Cursor, VS Code with GitHub
Copilot, or any app that speaks MCP) draws, keyframes, morphs, rigs and exports in SVGcinema, as real layers you can
keep editing: animated SVG, Lottie, MP4, GIF and still images. No API key: the AI app uses its own subscription.

<!-- mcp-name: io.github.asafco83/svgcinema -->

## You need

- **The SVGcinema desktop app**, free: [svgcinema.com/downloads](https://www.svgcinema.com/downloads/) (on Windows
  also in the Microsoft Store). The MCP server is in the desktop app; the editor on svgcinema.com doesn't have one.
- **Node.js 18 or later**, for `npx`, the Claude Code plugin and the Gemini CLI extension. Claude Desktop's
  extension (`svgcinema.mcpb`) needs nothing else: Claude runs it.

## Set it up

Any AI app that starts a command:

```json
{ "mcpServers": { "svgcinema": { "command": "npx", "args": ["-y", "svgcinema-mcp"] } } }
```

Claude Code: `claude mcp add --scope user svgcinema -- npx -y svgcinema-mcp`

Claude Desktop: download [svgcinema.mcpb](https://www.svgcinema.com/editor/downloads/svgcinema.mcpb) and open it (or drag it
onto Settings › Extensions).

This repository is also a **Claude plugin**: the server, started from `index.js` here, plus a skill on how to work in
SVGcinema. In a terminal:

```
claude plugin install svgcinema --marketplace asafco83/svgcinema-mcp
```

And a **Gemini CLI extension**: `gemini extensions install https://github.com/asafco83/svgcinema-mcp`.

## How it works

It finds SVGcinema wherever it is installed (the Microsoft Store, the installer, the Linux packages, an AppImage that
has been opened once, and on a Mac any copy Spotlight knows, portable ones too) and runs the app's own MCP server, `svgcinema --mcp`. That
answers your AI app at once and opens SVGcinema only when a tool is used. Your steps show in SVGcinema's Agent panel,
and a whole session is one undo step.

- A portable copy on Windows or Linux is reached while it is open. To start it closed, set `SVGCINEMA_EXE` to the
  program in the server's settings (SVGcinema's Agent panel also gives each AI app a setting with its exact path).
- `npx -y svgcinema-mcp --where` prints the program it found.
- Not installed: the server still answers. It lists SVGcinema's tools (`tools.json`, the app's own list) and one
  more, `svgcinema_setup`, and every call answers how to get the app.

## What it runs and connects to

- **Runs:** the SVGcinema program installed on your computer, with `--mcp`, and passes the AI app's messages to it
  and back. On a Mac it also asks Spotlight (`mdfind`) where SVGcinema is installed.
- **Reads:** `mcp.json` in SVGcinema's settings folder (or beside a portable copy), which the app writes with its
  program path and port.
- **Connects:** only to SVGcinema on your own computer (`http://127.0.0.1`, port 39270 unless the app chose
  another), and only when the program can't be started but the app is already open.
- **Sends nothing anywhere else:** no network requests beyond `127.0.0.1`, no analytics. Everything stays on your
  computer.

78 tools: shapes, SVG import, booleans and path tools, keyframes and presets, bones and IK, mesh pins, masks,
symbols, filters, sound, state machines and themes, and export. More: [svgcinema.com/agent](https://www.svgcinema.com/agent/#mcp).

## License

This bridge is open source under the MIT license: see [LICENSE](LICENSE). Its source is in
[asafco83/svgcinema-mcp](https://github.com/asafco83/svgcinema-mcp). The SVGcinema desktop app it connects to is free
to use but not open source: its own terms are at https://www.svgcinema.com/licence/.
