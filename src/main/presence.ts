import { Menu, Tray, nativeImage, type BrowserWindow, type NativeImage } from 'electron';
import { paintDot } from './attention.js';

const trayName = 'Meety Nexus Desktop';
const traySide = 32;
/** The size of the tray picture in points. */
const traySize = () => (process.platform === 'darwin' ? 16 : traySide);

/** Where the program is when its window is closed. By default closing the window quits it. With
 * the tray chosen, the window only hides, calls still ring, and the tray brings it back or quits. */
export class Presence {
  readonly #icon: string;
  readonly #show: () => void;
  readonly #quit: () => void;
  #tray: Tray | null = null;
  #quitting = false;
  /** What waits, for the tooltip; empty when nothing does: then the icon has no dot. */
  #attention = '';
  #images: { plain: NativeImage; dotted: NativeImage } | null = null;

  constructor({ icon, show, quit }: { icon: string; show: () => void; quit: () => void }) {
    this.#icon = icon;
    this.#show = show;
    this.#quit = quit;
  }

  get inTray() {
    return this.#tray !== null;
  }

  /** Closing hides the window while the tray is there, and closes it when the program quits. */
  attach(window: BrowserWindow) {
    window.on('close', (event) => {
      if (!this.#quitting && this.#tray) {
        event.preventDefault();
        window.hide();
      }
    });
  }

  /** Makes room for a meeting that has just opened in the browser: the system does not let the
   * browser come to the front by itself while this window has the focus. */
  stepAside(window: Pick<BrowserWindow, 'hide' | 'minimize'>) {
    if (this.inTray) window.hide();
    else window.minimize();
  }

  /** The program is quitting: windows may close. */
  quitting() {
    this.#quitting = true;
  }

  /** A red dot on the tray icon while something waits, and what in its tooltip. */
  setAttention(text: string) {
    if (text === this.#attention) return;
    this.#attention = text;
    this.#showAttention();
  }

  #showAttention() {
    if (!this.#tray) return;
    const images = this.#trayImages();
    this.#tray.setImage(this.#attention ? images.dotted : images.plain);
    this.#tray.setToolTip(this.#attention ? `${trayName}: ${this.#attention}` : trayName);
  }

  #trayImages() {
    if (!this.#images) {
      const pixels = nativeImage
        .createFromPath(this.#icon)
        .resize({ width: traySide, height: traySide })
        .toBitmap();
      // The menu bar of macOS is about 22 points high: there the pixels are drawn at twice the
      // density, 16 points.
      const size = { width: traySide, height: traySide, scaleFactor: traySide / traySize() };
      const plain = nativeImage.createFromBitmap(pixels, size);
      const dotted = nativeImage.createFromBitmap(paintDot(pixels, traySide), size);
      this.#images = { plain, dotted };
    }
    return this.#images;
  }

  setTray(on: boolean) {
    if (on && !this.#tray) {
      const tray = new Tray(this.#trayImages().plain);
      tray.setToolTip(trayName);
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: 'Show', click: this.#show },
          { type: 'separator' },
          { label: 'Quit', click: this.#quit },
        ]),
      );
      tray.on('click', this.#show);
      this.#tray = tray;
      this.#showAttention();
    } else if (!on && this.#tray) {
      this.#tray.destroy();
      this.#tray = null;
      // Without the tray, a hidden window could not be reached any more.
      this.#show();
    }
  }
}
