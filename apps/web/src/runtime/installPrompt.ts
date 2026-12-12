/**
 * installPrompt — when the page foot's one "Install app" control draws
 * (`components/compositions/Footer.tsx`).
 *
 * The site never asks: no banner, no dialog on arrival. The browser's own
 * offer (`beforeinstallprompt`: Chrome, Edge and the other Chromium browsers)
 * is held, which also keeps Android's own banner shut, and handed to the
 * kit's `st-install-prompt` around the foot's control (`srdtown/ui`, a chunk
 * only a browser that makes the offer ever fetches). It shows the control
 * while it holds the offer and spends it when the reader presses it. An
 * installed app gets no offer.
 *
 * iOS has no such event, only the Share menu's "Add to Home Screen". There the
 * foot draws a line of instruction behind the same words instead, with no
 * script at all (`footer.css`). Firefox and desktop Safari install from their
 * own menus and offer the page nothing: the control never draws.
 */

type OfferHost = { addEventListener: (type: string, listener: (event: Event) => void) => void }

/** The kit's install prompt module, or the part of it used here. */
type InstallKit = { holdInstallOffer: (event: Event) => unknown }

export function watchInstall(
  host: OfferHost = window,
  load: () => Promise<InstallKit> = () => import('./installKit')
): void {
  host.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    void load()
      .then((kit) => kit.holdInstallOffer(event))
      .catch(() => undefined)
  })
}
