// lil-gui panel mirroring tuning.ts, with Copy settings, Reset, and live stats.
// Open with ?debug, a three-finger tap, or F1.

import GUI from 'lil-gui';
import { applyTuning, tuning } from '../config/tuning';
import { save } from '../core/save';

const SAVE_KEY = 'tuning';
const defaults = JSON.parse(JSON.stringify(tuning)) as typeof tuning;

/** Apply tuning the player saved from the panel earlier. */
export function loadSavedTuning(): void {
  const saved = save.get<Record<string, unknown> | null>(SAVE_KEY, null);
  if (saved) applyTuning(tuning as unknown as Record<string, unknown>, saved);
}

export interface DebugStats {
  fps: number;
  calls: number;
  triangles: number;
  tiles: number;
  dpr: number;
  speedKmh: number;
  mode: string;
  surface: string;
}

export class DebugPanel {
  private gui: GUI | null = null;
  readonly stats: DebugStats = { fps: 0, calls: 0, triangles: 0, tiles: 0, dpr: 1, speedKmh: 0, mode: '', surface: '' };
  /** World settings need a rebuild of the mountain. */
  onWorldChange: (() => void) | null = null;
  onCopied: (() => void) | null = null;

  get open(): boolean {
    return this.gui !== null;
  }

  toggle(): void {
    if (this.gui) {
      this.gui.destroy();
      this.gui = null;
    } else {
      this.build();
    }
  }

  private build(): void {
    const gui = new GUI({ title: 'PEAKFALL tuning', width: 300 });
    gui.domElement.style.zIndex = '50';
    const persist = () => save.set(SAVE_KEY, tuning);

    const statsFolder = gui.addFolder('Stats');
    for (const key of Object.keys(this.stats) as (keyof DebugStats)[]) {
      statsFolder.add(this.stats, key).listen().disable();
    }

    const actions = {
      copy: () => {
        const json = JSON.stringify(tuning, null, 2);
        void navigator.clipboard?.writeText(json).then(() => this.onCopied?.(), () => window.prompt('Copy:', json));
      },
      reset: () => {
        applyTuning(tuning as unknown as Record<string, unknown>, JSON.parse(JSON.stringify(defaults)));
        save.remove(SAVE_KEY);
        gui.controllersRecursive().forEach((c) => c.updateDisplay());
        this.onWorldChange?.();
      },
      close: () => this.toggle(),
    };
    gui.add(actions, 'copy').name('Copy settings');
    gui.add(actions, 'reset').name('Reset to defaults');
    gui.add(actions, 'close').name('Close');

    const addGroup = (name: string, obj: Record<string, unknown>, parent: GUI, isWorld: boolean) => {
      const folder = parent.addFolder(name);
      folder.close();
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'number') {
          const c = folder.add(obj, key);
          c.onFinishChange(() => {
            persist();
            if (isWorld) this.onWorldChange?.();
          });
        } else if (value && typeof value === 'object') {
          addGroup(key, value as Record<string, unknown>, folder, isWorld);
        }
      }
    };
    for (const [name, group] of Object.entries(tuning)) {
      addGroup(name, group as Record<string, unknown>, gui, name === 'world' || name === 'props');
    }
    this.gui = gui;
  }
}
