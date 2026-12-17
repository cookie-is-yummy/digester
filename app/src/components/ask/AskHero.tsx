import type { ReactNode } from 'react';
import { Logo } from '../brand/Logo';
import './AskHero.css';

export type AskHeroProps = {
  /** The line under the logo, e.g. "What you want, when you want it." */
  heading: ReactNode;
};

/** The logo and heading above the prompt box on the ask screen, as drawn in ask.svg. */
export function AskHero({ heading }: AskHeroProps) {
  return (
    <div className="sd-ask-hero">
      <Logo className="sd-ask-hero__logo" />
      <h1 className="sd-ask-hero__heading">{heading}</h1>
    </div>
  );
}
