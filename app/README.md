# app

Frontend components for MVP 2, the app (`../docs/11-app-mvp.md`). React + TypeScript + Vite, with [`motion`](https://motion.dev) for animation. The desktop shell (Electron or Tauri) is not chosen yet; these components run in either.

```bash
npm install
npm run dev        # playground at http://localhost:5173
npm run build      # type-check + production build into dist/
```

`src/main.tsx` is a component playground, not the app shell.

## Layout

```
src/
├─ styles/tokens.css            colours, sizes, font (one place to change the look)
├─ components/icons/            animated icons, one per file
│  └─ IconFrame.tsx             shared <svg> shell and helpers
└─ components/sidebar/
   └─ SidebarButton.tsx (+.css) one row in the sidebar's top section
```

## Conventions

- **Animated icons** don't listen for hover. Each defines motion variants named `rest` and `hover`; the parent sets `animate="hover"` or `"rest"` and the variants propagate. To add an icon, copy one, keep `IconFrame`, and animate parts with `variants`.
- To rotate or scale a group about the icon's centre, include `<FullBox />` in the group so its bounding box is the whole 24×24 icon.
- **Selection** is one shared pill (`layoutId`) per sidebar, so only one item is active and the pill slides between items. Wrap each sidebar in its own `LayoutGroup`.
- Colours and sizes come from `tokens.css`; components don't hard-code them.
- Animations respect the system's reduced-motion setting (`MotionConfig reducedMotion="user"`).
- Versions are pinned exactly in `package.json`.
