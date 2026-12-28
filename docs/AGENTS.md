# Rules for every agent on this project
1. Work only inside /home/claude/crokinole, in the folders your brief names. Scratch files go in /tmp/crok-<your role>.
2. A different project, "Stained Glass Destruction Derby", is in progress elsewhere. Never touch it. Do not call any mcp__remote-devices__* tool (the user's computer and its Blender), any mcp__Railway__* tool, or any Higgsfield tool. Do not deploy, publish or push. Do not start further agents.
3. Blender = the separate headless copy: `/home/claude/tools/bl/bin/python script.py` with `import bpy` (5.3.1). CPU only; keep renders small.
4. The shell reaches only an allowlist (package registries, GitHub). If a host is refused, do not look for a way round it: note it and carry on.
5. No assets of unknown licence. CC0 or made here. Record sources in docs/CREDITS.md. No real brands, logos or known characters.
6. Contracts: packages/shared/src/{types,protocol,api,constants}.ts and packages/client/src/contracts.ts. Additive changes only, reported to the integrator.
7. Two CPU cores shared by everyone: no watch modes left running, no render over about a minute, one browser at a time, kill only processes you started. Rendering tests: headless Chrome via Playwright with `--use-angle=swiftshader --enable-unsafe-swiftshader`, draw single frames.
8. Dev-page ports: board 5201, rooms-a 5202, rooms-b 5203, people 5204, game 5205, ui 5206, server 8801+.
9. Commit only your own paths: `git add <paths> && git -c user.name=Claude -c user.email=noreply@anthropic.com commit -m "..." -- <paths>`. Retry if the index is locked. Never reset, stash, checkout or clean.
10. LOOK at what you make: render it, read the image, compare with the brief, fix, repeat. Report honestly what falls short, and never call something verified that you did not check.

# Look
Photorealistic. Reference scene: neighbourhood bar at night, worn oak table, honey maple board, an ordinary man in his forties in a denim shirt seated exactly opposite, soft focus behind him, neon and rain. Filmic, restrained, no heavy bloom.
