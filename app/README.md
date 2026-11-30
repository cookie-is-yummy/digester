# app

Frontend components for MVP 2, the app (`../docs/11-app-mvp.md`). React + TypeScript + Vite, with [`motion`](https://motion.dev) for animation. The desktop shell (Electron or Tauri) is not chosen yet; these components run in either.

```bash
npm install
npm run dev        # playground at http://localhost:5173 (chat components at /chat.html)
npm run build      # type-check + production build into dist/
```

`src/main.tsx` (the home screen) and `src/chat-preview.tsx` (the chat components on their own, with a fake stream) are component playgrounds, not the app shell.

## Layout

```
src/
├─ styles/tokens.css            colours, sizes, font (one place to change the look)
├─ components/ask/              the ask (home) screen
│  ├─ AskHero.tsx               logo and heading (Figtree Medium) above the prompt box
│  ├─ PromptBox.tsx             white box with border and shadow; darker while typing; voice mode turns into send once there is text
│  ├─ PromptIconButton.tsx      round button with a hover circle and a tooltip naming the feature
│  ├─ PromptOptions.tsx         the row under the prompt box, and its text buttons that open menus
│  ├─ pickers.tsx               project (searchable, the sidebar's projects), model + effort, permission mode; all from data
│  └─ glyphs.tsx                "+", microphone and voice-mode icons copied from ask.svg; send arrow
├─ components/chat/              pieces of the chat (chat1.svg, chat2.svg)
│  ├─ SentPrompt.tsx            the prompt that was sent: a light grey bubble at the right
│  ├─ ResponseText.tsx          the answer: serif paragraphs with citation chips; words fade in as it streams
│  ├─ useWordReveal.ts          lets streamed words out at an even pace so each can fade in
│  ├─ Citation.tsx              chip: site logo and short name ("instagram +5"), or "personal context"
│  ├─ sites.ts                  a link's site: short name ("nyt"), bundled logo, else the site's favicon
│  ├─ site-icons/               logos from chat1.svg (Instagram, YouTube, NYT)
│  └─ types.ts                  response paragraphs, citations and their sources
├─ components/brand/Logo.tsx    the logo, copied from ask.svg (paths and gradients unchanged)
├─ components/sessions/          "Recent sessions" on the ask screen
│  ├─ SessionCard.tsx           reusable card: any picture with an inner shadow, white label with title and date
│  ├─ RecentSessions.tsx        heading, "View all", a card per session from data
│  ├─ types.ts                  session data and flags ('board' = vision board, 'calendar')
│  ├─ sessionFlags.tsx          each flag's illustration and screen-reader label
│  └─ illustrations/            vision board (bitmap from ask.svg) and calendar (vectors from ask.svg)
├─ components/menu/             dropdown menus: Popover (placement, outside click, keys), Menu items, flyout submenus
├─ components/tooltip/          small tooltip above a button, and the shared open/close timing
├─ components/icons/            animated icons, one per file
│  └─ IconFrame.tsx             shared <svg> shell and helpers
└─ components/sidebar/
   ├─ Sidebar.tsx               the frame: fixed top bar, scrolling middle, fixed account bar; hairlines appear on scroll
   ├─ SidebarTopBar.tsx         hide sidebar, back, forward (icons from the design file)
   ├─ SidebarAccount.tsx        avatar, name, plan and chevron; opens account settings
   ├─ SidebarLabel.tsx          a row's label: fades out at the right only when it doesn't fit
   ├─ types.ts                  the data the sidebar is drawn from: nav items, projects, chats, chat flags
   ├─ chatFlags.ts              icon and wording for each chat flag (rule, board)
   ├─ row.css                   shared row styling: hover/selected fades, label fade, trailing slot
   ├─ useRowEngagement.ts       hover + keyboard-focus state for a row
   ├─ SidebarButton.tsx         top-section row: icon, label, optional "+" or shortcut hint
   ├─ SidebarSection.tsx        small heading ("Pinned", "Recents") with a chevron; collapses what's under it; optional hover button (filter)
   ├─ SidebarCollapse.tsx       the smooth open/close box shared by sections and projects
   ├─ SidebarProject.tsx        one project from data: its row, then its chats, which collapse smoothly
   ├─ SidebarProjectItem.tsx    the project's own row: icon (a chevron toggle on hover), name, "…" on hover
   ├─ SidebarSubList.tsx        indented list under a project, with the guide line and "View all"
   ├─ SidebarChatList.tsx       flat list of chats from data (Recents)
   ├─ SidebarChatItem.tsx       a chat: flag icons at the right, "…" on hover, card with title and date
   ├─ SidebarViewAll.tsx        the muted "View all" row
   └─ SidebarTooltip.tsx        that card, rendered beside the sidebar (`data-sd-sidebar`)
```

## Conventions

- **Icons are copied from the design file** (`Sidebar.svg`): each shape keeps its original path and transform, and `iconViewBox()` crops the design around the icon, keeping its offset from the label as drawn. Don't redraw them by hand.
- **Animated icons** don't listen for hover. Each defines motion variants named `rest` and `hover`; the parent sets `animate="hover"` or `"rest"` and the variants propagate. To add an icon, copy one, keep `IconFrame`, and animate parts with `variants`.
- To rotate or scale a group about a point, include `<Pivot cx cy />` in the group so its bounding box is centred there.
- Keep animation small: one move in while hovered, the same move back. Hover and selection are background-colour fades in CSS.
- **Data, not code:** projects and chats are plain data (`SidebarProjectData` in `types.ts`). A new project is a new entry rendered with `<SidebarProject project={…} />`; nothing else changes. Ids are shared across the sidebar, so keep them unique. A chat's `flags` (e.g. `['rule', 'board']`) put icons at the right of its row; a new kind of flag is one entry in `chatFlags.ts`.
- **Labels** never show "…": a label that doesn't fit fades out at the right edge (`--sd-label-fade`); one that fits has no fade. Use `SidebarLabel` for any new row. The trailing slot floats over the row, so a hidden button takes no room from the label.
- Top-section labels are Inter Medium; project, chat and "View all" labels are Inter Regular.
- **Selection:** the sidebar owns which item is active (one at a time, across nav items and chats) and passes `active` to each row.
- **Shortcuts:** `SidebarButton` only shows the hint (`shortcut={[modKey(), 'N']}`); the app registers the keys. Browsers reserve ⌘N/Ctrl+N, so it only works in the desktop shell.
- **Scale:** sizes follow `home.svg`, a 1280 × 721 screen: sidebar sizes are `Sidebar.svg` units × 0.5 (so its labels are 11px); ask screen sizes are `ask.svg` units × 1.0557. The prompt box's shadow in `ask.svg` is placed at 0.47×, so the Affinity shadow values are scaled to match what the design shows.
- **Scrollbars and selection:** anything that scrolls takes the `sd-scroll` class (thin, light-brown thumb, from `tokens.css`); text selection is the same light brown everywhere (`--sd-selection`).
- **Fonts:** the design sets responses in FS Brabo, a paid font. Petrona stands in: at 14.49px its letters are the same widths as FS Brabo's at 14.41px (checked against the glyph positions in chat1.svg), so lines break in the same places. Citations are PT Mono. To use FS Brabo later, change `--sd-font-response` and `--sd-response-size`.
- Colours and sizes come from `tokens.css` (taken from the design files, at the scales above); components don't hard-code them.
- Animations respect the system's reduced-motion setting (`MotionConfig reducedMotion="user"`).
- Versions are pinned exactly in `package.json`.
