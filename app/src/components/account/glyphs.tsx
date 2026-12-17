import type { ReactNode } from 'react';
import { motion, type Variants } from 'motion/react';
import { iconSpring } from '../icons/IconFrame';
import { rem } from '../../styles/scale';

/*
 * Glyphs for the account menu and the settings' sections: 24-unit line
 * drawings at the menus' icon size. Each makes one small move while its row
 * is pointed at (the row sets the "hover" variant), and the same move back.
 */

type GlyphProps = { size?: number };

function Glyph({ size = 15.2, children }: GlyphProps & { children: ReactNode }) {
  return (
    <svg
      width={rem(size)}
      height={rem(size)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ overflow: 'visible' }}
    >
      {children}
    </svg>
  );
}

const move = (hover: Record<string, number>): Variants => ({
  rest: { x: 0, y: 0, rotate: 0, scale: 1, transition: iconSpring },
  hover: { ...hover, transition: iconSpring },
});
const centred = { transformBox: 'fill-box', transformOrigin: 'center' } as const;

/** Settings: a cog that turns a little. */
export function SettingsGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <motion.g variants={move({ rotate: 45 })} style={centred}>
        <path d="M12 3.5l1.6 1.9 2.4-.6.7 2.4 2.3.9-.5 2.4 1.6 1.8-1.6 1.8.5 2.4-2.3.9-.7 2.4-2.4-.6L12 20.5l-1.6-1.9-2.4.6-.7-2.4-2.3-.9.5-2.4L3.9 12l1.6-1.8-.5-2.4 2.3-.9.7-2.4 2.4.6z" />
        <circle cx="12" cy="12" r="3" />
      </motion.g>
    </Glyph>
  );
}

/** Keyboard shortcuts: a keyboard whose space bar presses down. */
export function KeyboardGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <path d="M6.5 9.75h.01M9.5 9.75h.01M12.5 9.75h.01M15.5 9.75h.01M17.5 9.75h.01" />
      <motion.path d="M8.5 14h7" variants={move({ y: 0.8 })} />
    </Glyph>
  );
}

/** Usage: a gauge whose needle swings across. */
export function UsageGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <motion.path d="M12 12V7.5" variants={move({ rotate: 50 })} style={{ originX: '50%', originY: '100%' }} />
    </Glyph>
  );
}

/** Language: a globe that tilts. */
export function LanguageGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <motion.g variants={move({ rotate: -15 })} style={centred}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M3.5 12h17M12 3.5c2.3 2.3 3.4 5.2 3.4 8.5s-1.1 6.2-3.4 8.5c-2.3-2.3-3.4-5.2-3.4-8.5s1.1-6.2 3.4-8.5z" />
      </motion.g>
    </Glyph>
  );
}

/** Learn more: an "i" in a circle; the "i" lifts. */
export function InfoGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <motion.g variants={move({ y: -0.8 })}>
        <path d="M12 11v5.5" />
        <path d="M12 7.75h.01" strokeWidth={2} />
      </motion.g>
    </Glyph>
  );
}

/** Your data: a shield with a lock; the shield nods. */
export function DataGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <motion.g variants={move({ rotate: -8 })} style={centred}>
        <path d="M12 3.5l7 2.6v5.4c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6.1z" />
        <rect x="9.25" y="11" width="5.5" height="4.5" rx="1" />
        <path d="M10.5 11V9.75a1.5 1.5 0 0 1 3 0V11" />
      </motion.g>
    </Glyph>
  );
}

/** Upgrade plan: an arrow up in a circle; the arrow rises. */
export function UpgradeGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <motion.path d="M12 16.25v-8.5M8.5 11.25L12 7.75l3.5 3.5" variants={move({ y: -1 })} />
    </Glyph>
  );
}

/** Connect your agent: two plugs; one slides in to meet the other. */
export function AgentGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <path d="M13.5 6.5l4 4M17.5 4.5l2 2M15.5 12.5l1.25-1.25a3 3 0 0 0-4.25-4.25L11.25 8.25" />
      <motion.path d="M10.5 17.5l-4-4M6.5 19.5l-2-2M8.5 11.5L7.25 12.75a3 3 0 0 0 4.25 4.25l1.25-1.25" variants={move({ x: 0.8, y: -0.8 })} />
    </Glyph>
  );
}

/** Get apps and extensions: a laptop and a phone; the phone slides out. */
export function AppsGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <path d="M13 16.5H3.5a1 1 0 0 1-1-1V6a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 18.5 6v2" />
      <path d="M2.5 19.5h10.5" />
      <motion.rect x="15" y="10" width="6.5" height="10" rx="1.5" variants={move({ x: 0.9 })} />
    </Glyph>
  );
}

/** Demo: two people, the one in front stepping aside. */
export function DemoGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <circle cx="9" cy="8.5" r="3.25" />
      <path d="M3.5 19.5c.6-3.1 2.8-5 5.5-5s4.9 1.9 5.5 5" />
      <motion.g variants={move({ x: 0.9 })}>
        <path d="M15.5 5.6a3.25 3.25 0 0 1 0 5.8" />
        <path d="M17 14.8c1.9.6 3.2 2.3 3.5 4.7" />
      </motion.g>
    </Glyph>
  );
}

/** Log out: a door with an arrow that steps out. */
export function LogOutGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <path d="M10 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h4" />
      <motion.path d="M10 12h10M16.5 8.5L20 12l-3.5 3.5" variants={move({ x: 1 })} />
    </Glyph>
  );
}

/** Account: a person's head and shoulders; the head nods. */
export function AccountGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <motion.circle cx="12" cy="8.5" r="3.5" variants={move({ y: -0.6 })} />
      <path d="M5 19.5c.6-3.4 3.3-5.5 7-5.5s6.4 2.1 7 5.5" />
    </Glyph>
  );
}

/** Billing: a card; its stripe slides. */
export function BillingGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <motion.path d="M3 10h18M6.5 14.5h3" variants={move({ x: 0.6 })} />
    </Glyph>
  );
}

/** Appearance: a palette that tilts. */
export function AppearanceGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <motion.g variants={move({ rotate: -12 })} style={centred}>
        <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.9-.9 1.6-2-.3-1.2.4-2.2 1.7-2.2h2.2a3 3 0 0 0 3-3A8.5 8.5 0 0 0 12 3.5z" />
        <path d="M7.75 11h.01M10 7.5h.01M14 7.5h.01M16.5 10.5h.01" strokeWidth={2} />
      </motion.g>
    </Glyph>
  );
}

/** Feed and playback: a play button that nudges forward. */
export function PlaybackGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <motion.path d="M10.25 9.25v5.5l4.5-2.75z" variants={move({ x: 0.6 })} />
    </Glyph>
  );
}

/** Notifications: a bell that swings. */
export function NotificationsGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <motion.g variants={move({ rotate: 14 })} style={{ transformBox: 'fill-box', transformOrigin: '50% 0%' }}>
        <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" />
        <path d="M10.25 20.25a2 2 0 0 0 3.5 0" />
      </motion.g>
    </Glyph>
  );
}

/** Desktop app: a screen whose stand settles. */
export function DesktopGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <rect x="3" y="4.5" width="18" height="12" rx="1.75" />
      <motion.path d="M9 20h6M12 16.5V20" variants={move({ y: 0.6 })} />
    </Glyph>
  );
}

/** Developer: angle brackets that open out. */
export function DeveloperGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <motion.path d="M8.5 7.5L4 12l4.5 4.5" variants={move({ x: -0.8 })} />
      <motion.path d="M15.5 7.5L20 12l-4.5 4.5" variants={move({ x: 0.8 })} />
      <path d="M13.25 6l-2.5 12" />
    </Glyph>
  );
}

/** The magnifier in the settings' search field. */
export function FindGlyph(p: GlyphProps = {}) {
  return (
    <Glyph {...p}>
      <circle cx="10.75" cy="10.75" r="6.25" />
      <path d="M15.5 15.5l4.5 4.5" />
    </Glyph>
  );
}

/** A link that leaves the app: an arrow out of a box. */
export function OutGlyph(p: GlyphProps = {}) {
  return (
    <Glyph size={12} {...p}>
      <path d="M13.5 4.5h6v6M19.5 4.5l-8.5 8.5M17 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8.5A1.5 1.5 0 0 1 6 7h4" />
    </Glyph>
  );
}
