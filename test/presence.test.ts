import { describe, expect, it, vi } from 'vitest';

const trays: { image: unknown; tip: string }[] = [];

vi.mock('electron', () => ({
  Menu: { buildFromTemplate: () => ({}) },
  nativeImage: {
    createFromPath: () => ({
      resize: () => ({ toBitmap: () => Buffer.alloc(32 * 32 * 4) }),
    }),
    // The icon is blank here: a picture with a painted pixel is the one with the dot.
    createFromBitmap: (pixels: Buffer) => ({
      name: pixels.some((byte) => byte > 0) ? 'dotted' : 'plain',
    }),
  },
  Tray: class {
    state = { image: null as unknown, tip: '' };
    constructor(image: unknown) {
      this.state.image = image;
      trays.push(this.state);
    }
    setImage(image: unknown) {
      this.state.image = image;
    }
    setToolTip(tip: string) {
      this.state.tip = tip;
    }
    setContextMenu() {}
    on() {}
    destroy() {}
  },
}));

const { Presence } = await import('../src/main/presence.js');

describe('a meeting has opened in the browser', () => {
  it.each([
    [false, ['minimize']],
    [true, ['hide']],
  ])('with the tray %s, the window only does: %s', (tray, expected) => {
    const presence = new Presence({ icon: '', show: () => undefined, quit: () => undefined });
    presence.setTray(tray);
    const done: string[] = [];
    presence.stepAside({ hide: () => done.push('hide'), minimize: () => done.push('minimize') });
    expect(done).toEqual(expected);
  });
});

describe('something waits', () => {
  const name = (image: unknown) => (image as { name: string }).name;

  it('puts a red dot on the tray icon and says what in its tooltip, also on a tray made later', () => {
    const presence = new Presence({ icon: '', show: () => undefined, quit: () => undefined });
    presence.setAttention('2 unread messages');
    presence.setTray(true);
    const [tray] = trays.slice(-1);
    if (!tray) throw new Error('No tray.');
    expect([name(tray.image), tray.tip]).toEqual([
      'dotted',
      'Meety Nexus Desktop: 2 unread messages',
    ]);
    presence.setAttention('');
    expect([name(tray.image), tray.tip]).toEqual(['plain', 'Meety Nexus Desktop']);
  });
});
