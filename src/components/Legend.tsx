import type { Heli } from '../types';
import { CATEGORY_META, CATEGORY_ORDER } from '../lib/categories';

interface LegendProps {
  helicopters: Heli[];
}

export function Legend({ helicopters }: LegendProps) {
  return (
    <div className="legend" aria-label="Helicopter categories">
      {CATEGORY_ORDER.map((category) => {
        const meta = CATEGORY_META[category];
        const count = helicopters.filter((heli) => !heli.lost && heli.category === category).length;
        return (
          <div className="legend-item" key={category} title={meta.description}>
            <span className="legend-dot" style={{ background: meta.color }} aria-hidden="true" />
            <span className="legend-label">{meta.shortLabel}</span>
            <span className="legend-count">{count}</span>
          </div>
        );
      })}
    </div>
  );
}
