# Frontend Design Skills Guide (for any Claude Code session)

Purpose: build clean, intentional UI that does **not** look vibe-coded or like
the default AI aesthetic. This guide covers which skills and plugins to use for
which effect, how to install them, and how to work with them.

---

## 1. Install everything (one time)

Run these in a terminal. They are non-interactive.

```bash
# ── Skills: copy whole folders into ~/.claude/skills (personal, all projects) ──
T=~/.claude/skills; W=$(mktemp -d); mkdir -p "$T"
get() { git clone -q --depth 1 "https://github.com/$1.git" "$W/${1//\//_}" 2>/dev/null || true; cp -R "$W/${1//\//_}/$2" "$T/$3"; }

get nextlevelbuilder/ui-ux-pro-max-skill .claude/skills/ui-ux-pro-max  ui-ux-pro-max
get nextlevelbuilder/ui-ux-pro-max-skill .claude/skills/design-system  design-system
get nextlevelbuilder/ui-ux-pro-max-skill .claude/skills/ui-styling     ui-styling
get anthropics/skills skills/frontend-design frontend-design
get anthropics/skills skills/webapp-testing  webapp-testing
get anthropics/skills skills/theme-factory   theme-factory
get pbakaus/impeccable .claude/skills/impeccable impeccable
get dammyjay93/interface-design .claude/skills/interface-design interface-design
get emilkowalski/skill skills/emil-design-eng emil-design-eng
get Leonxlnx/taste-skill skills/taste-skill      design-taste-frontend
get Leonxlnx/taste-skill skills/redesign-skill   redesign-existing-projects
get Leonxlnx/taste-skill skills/soft-skill       high-end-visual-design
get Leonxlnx/taste-skill skills/minimalist-skill minimalist-ui
get freshtechbro/claudedesignskills .claude/skills/gsap-scrolltrigger gsap-scrolltrigger
# Optional, 3D only:
# for s in fundamentals geometry materials lighting textures loaders animation shaders postprocessing interaction; do get EnzeD/r3f-skills skills/r3f-$s r3f-$s; done
# get viettranx/3dviz-pro-max skills/3dviz-pro-max 3dviz-pro-max
# Optional, cinematic scroll video (needs paid AI video generation):
# get oso95/scroll-world skills/scroll-world scroll-world
rm -rf "$W"

# ── MCP servers ──
claude mcp add playwright -- npx @playwright/mcp@latest                      # real-browser screenshots and QA
npx shadcn@latest mcp init --client claude                                   # run inside a project that uses shadcn
claude mcp add --transport http context7 https://mcp.context7.com/mcp \
  --header "CONTEXT7_API_KEY: <your key>"                                    # up-to-date library docs
```

Alternatives (inside a session):
- **Marketplace plugins:**
  `/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill`, then
  `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill`.
  `/plugin install frontend-design@claude-plugins-official`.
- **Vercel CLI:** `npx skills add <owner/repo> -a claude-code`.

**Restart Claude Code after installing.** Skills load at startup. Check with
"list your available skills" and `/mcp`.

Notes:
- Requires git, Node 18+ and Python 3. On Windows, use Git Bash.
- Install each skill one way only. Duplicates can load a stale copy.

---

## 2. Which skill for which effect

| You want… | Use | How to invoke / what it does |
|---|---|---|
| **A direction and design system from scratch** (palette, type pairing, style, spacing) | `ui-ux-pro-max` | `python ~/.claude/skills/ui-ux-pro-max/scripts/search.py "<product> <industry> <mood>" --design-system --persist -p "<Name>" --output-dir <project>` writes `design-system/<name>/MASTER.md`. Treat its output as candidates, not orders. |
| **A landing or marketing page that looks award-level, not templated** | `design-taste-frontend` | Art direction from 247 curated gallery sites, strict no-slop house style, and a screenshot look-and-fix loop. Public pages only. |
| **An "expensive" agency feel** (type, spacing, shadows, card structure) | `high-end-visual-design` | Blocks cheap defaults. Pair it with `design-taste-frontend`. |
| **Calm editorial or minimal** (institutional, docs, content-heavy) | `minimalist-ui` | Warm monochrome, typographic contrast, flat bento grids, no gradients. |
| **Distinctive typography and aesthetic choices** | `frontend-design` (Anthropic) | Loads automatically for UI work; pushes away from default fonts and layouts. |
| **Dashboards, admin, SaaS, settings, data tables** | `interface-design` | Craft-first product UI: hierarchy, states, tokens. Not for marketing pages. |
| **Upgrading an existing site without breaking it** | `redesign-existing-projects` | Audits for generic AI patterns, then upgrades in place. |
| **Audit, polish, harden, responsive, accessibility, copy, empty/error states** | `impeccable` | Ask for a specific pass: "impeccable audit", "harden", "adapt", "polish", "animate", "distill". The best final gate before shipping. |
| **Tokens: primitive → semantic → component, dark mode, Tailwind mapping** | `design-system` | Use it when colours and spacing are scattered or hard-coded. |
| **Accessible components** (dialogs, menus, tabs, forms) on shadcn/Radix + Tailwind | `ui-styling` + **shadcn MCP** | The MCP searches and installs real registry components instead of hand-rolling them. |
| **Micro-interactions and motion that feel right** (buttons, toasts, drawers, transitions) | `emil-design-eng` | Easing, durations, interruptibility, "exit faster than enter". |
| **Scroll storytelling, pinning, parallax, timelines** | `gsap-scrolltrigger` | DOM choreography. Always provide a reduced-motion path. |
| **A quick theme for slides, docs, reports or one-off HTML** | `theme-factory` | Ten preset themes or one generated on the fly. |
| **Real 3D** (React Three Fiber) | `r3f-*` (11 skills) + `3dviz-pro-max` | `r3f-fundamentals` first. `3dviz-pro-max` for scene design and object fidelity. |
| **Scroll-scrubbed "fly through the world" video hero** | `scroll-world` | Needs paid video generation. Ask the user for budget first. |
| **Checking the result in a real browser** | **Playwright MCP** or `webapp-testing` | Screenshot every page at mobile, tablet and desktop. Inspect, don't assume. |
| **Current API docs** (Next, Tailwind, shadcn, Motion…) | **Context7 MCP** | Avoids outdated props and APIs. |

---

## 3. Workflow (any project)

1. **Read the project first:** stack and versions (`package.json`), existing
   tokens, fonts, components and brand assets. Keep the brand. Don't
   reinvent it.
2. **Set the direction:** run `ui-ux-pro-max --design-system`, then pick the
   matching taste skill (marketing → `design-taste-frontend` /
   `high-end-visual-design`; product → `interface-design`; quiet →
   `minimalist-ui`). Write the decisions down (`MASTER.md` or `DESIGN.md`).
3. **Tokens before pages:** use `design-system` to put every colour, size,
   radius and shadow in tokens. No raw hex values in components.
4. **Build:** use `ui-styling` with the shadcn MCP for primitives. Use one
   component system, not three mixed (MUI + SweetAlert + custom).
5. **Add motion last:** use `emil-design-eng`, plus `gsap-scrolltrigger` only
   where the story needs it.
6. **Gate:** run `impeccable` audit/harden/adapt, then screenshot with
   Playwright at 360, 768, 1280 and 1920 px, in light and dark, and with
   reduced motion. Fix, then screenshot again. Never report a screen you
   didn't look at.

---

## 4. Anti-"AI look" rules (apply always)

**Avoid:**
- Purple-to-blue gradients, glowing blobs, glassmorphism everywhere.
- Inter or system font on everything, with centred hero + three feature cards
  + CTA.
- Emoji as icons, random drop shadows, `rounded-2xl` on every element.
- Generic stock photos and "Lorem"-style copy.
- Animations on everything: fade-up on every section, bouncing, spinning,
  infinite loops.
- Inconsistent spacing and arbitrary values (`mt-[37px]`), or a different
  button style per page.

**Do:**
- **One clear idea per page,** with a real typographic hierarchy: one display
  face plus one text face, with sizes on a fluid `clamp()` scale.
- **A restrained palette:** one brand colour, one accent, neutrals with
  intent. Text contrast ≥ 4.5:1.
- **A spacing scale:** 4 or 8 px. Real grid alignment, generous whitespace,
  line length ≤ 75ch.
- **Real content and real photography,** with alt text. Use real data in
  tables and charts.
- **Every interactive state designed:** hover, focus-visible, active,
  disabled, loading, empty and error. Touch targets ≥ 44 px.
- **Purposeful motion:** 150–300 ms for UI, transform/opacity only, and
  honour `prefers-reduced-motion`.
- **Responsive by layout** (flex, grid, container queries), not duplicated
  mobile/desktop DOM.
- **Consistency over novelty:** the same component looks and behaves the same
  everywhere.

---

## 5. Prompt template to start a session

> Use the frontend design skills installed in this environment. First, read
> the project (stack, tokens, brand). Run `ui-ux-pro-max --design-system` and
> choose the matching taste skill for this surface (`design-taste-frontend` /
> `interface-design` / `minimalist-ui`). Define tokens before building. Use
> the shadcn MCP for primitives and `emil-design-eng` for motion. Finish with
> an `impeccable` audit and Playwright screenshots at 360/768/1280/1920, fixing
> everything you see. Follow the anti-"AI look" rules in this guide. Work on a
> new branch, don't push, and don't add a co-author line.
