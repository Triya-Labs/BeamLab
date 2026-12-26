import { checksPanel } from './checks';
import { diagramsPanel } from './diagrams';
import { handPanel } from './hand';
import { movingPanel } from './moving';
import { reportPanel } from './report';
import { sectionCutPanel } from './section-cut';
import { vibrationPanel } from './vibration';

/** Draws a tab into its element. `live` is true when the same tab is only being updated. */
export type Panel = (el: HTMLElement, live: boolean) => void;

export const PANELS: Record<string, Panel> = {
  diagrams: diagramsPanel,
  'section-cut': sectionCutPanel,
  checks: checksPanel,
  hand: handPanel,
  moving: movingPanel,
  vibration: vibrationPanel,
  report: reportPanel,
};
