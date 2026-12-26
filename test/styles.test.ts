import { readFileSync } from 'node:fs';

describe('the stylesheet of the windows', () => {
  it("names only this program's own classes, so that none applies to the views of the web client", () => {
    // The main window shows the views of the communication client with this stylesheet: a class such as
    // `.picker` once turned the client's people picker into the grid of the window for choosing a screen.
    const css = readFileSync(
      new URL('../src/renderer/styles.css', import.meta.url),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//gu, '');
    const selectors = css.match(/[^{}]+(?=\{)/gu) ?? [];
    const classes = new Set(
      selectors.flatMap((selector) => selector.match(/\.[a-z][\w-]*/giu) ?? []),
    );
    expect(classes.size).toBeGreaterThan(0);
    expect([...classes].filter((name) => !/^\.(desktop|screen-picker)(-|$)/u.test(name))).toEqual(
      [],
    );
  });
});
