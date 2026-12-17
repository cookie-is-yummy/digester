import { BoltGlyph, ClockGlyph, TemplateGlyph } from './glyphs';
import type { TemplateCardData } from './types';
import './TemplateCard.css';

export type TemplateCardProps = {
  template: TemplateCardData;
  onUse?: (id: string) => void;
};

/**
 * A ready-made rule or task to start from: its glyph on a tile, its title,
 * what it does, and when it would run (a clock for set times, a bolt for
 * when something happens). Only the tile is filled, as in the templates
 * the design was drawn from.
 */
export function TemplateCard({ template, onUse }: TemplateCardProps) {
  return (
    <button type="button" className="sd-template-card" onClick={() => onUse?.(template.id)}>
      <span className="sd-template-card__tile">
        <TemplateGlyph icon={template.icon} />
      </span>
      <span className="sd-template-card__body">
        <span className="sd-template-card__title">{template.title}</span>
        <span className="sd-template-card__text">{template.description}</span>
        <span className="sd-template-card__when">
          <span className="sd-template-card__when-icon">{template.timed ? <ClockGlyph /> : <BoltGlyph />}</span>
          {template.when}
        </span>
      </span>
    </button>
  );
}
