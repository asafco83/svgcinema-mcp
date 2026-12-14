---
name: svgcinema
description: Draw, animate and export in the SVGcinema desktop app (animated SVG, Lottie, video, GIF) through its MCP tools. Use when the user asks for an animation, an animated SVG or Lottie file, a looping graphic, or changes to their SVGcinema project.
---

# SVGcinema

SVGcinema is a free animated SVG editor for Windows, macOS and Linux. Its desktop app has an MCP server, `svgcinema`,
and everything you make there is ordinary layers and keyframes that the user keeps editing in the app.

## How to work

1. **Read the guide first:** call the `help` tool and read all of it. It explains how the tools fit together, the
   order to use them in and the rules for each kind of artwork, and it follows the user's current settings.
2. **One session, one undo step:** call `start_session` with the task, make the changes, then `finish_session` with
   a one-line summary. Everything in between is one step the user can undo in SVGcinema.
3. **Look before and after:** `get_scene` shows the open project (layers, timing, selection); `get_layer` shows one
   layer in full. Check your result and fix what's wrong before you finish.
4. **Deliver the file when asked:** `set_export` changes the export settings of each kind (animated SVG with JS or
   CSS, Lottie, video, GIF or animated WebP, still images), `export` writes a file of that kind, `save_project` saves
   the `.SVGcinema` project, and `open_export` opens the Export window for the user to check and export.

SVGcinema opens by itself on the first tool call, and the user sees each step in its Agent panel.

## What the tools cover

Shapes and imported SVG artwork, layers and groups, booleans and path tools, keyframes on any property, animation
presets (including text that plays letter by letter), wiggle and loop, morphing, motion paths, bones with IK and mesh
pins, symbols and instances, masks, filters, sound for videos, interactive states and flows (clicks, hover,
variables, conditions), themes and tokens, and every export setting.

## If SVGcinema isn't installed

If a tool answers that the desktop app wasn't found (or `svgcinema_setup` is the only tool that works), tell the user
to install the free app from https://www.svgcinema.com/downloads/ (on Windows also in the Microsoft Store), open it
once, and try again. The editor on svgcinema.com has no MCP server; only the desktop app does.
