/**
 * installKit — the kit's install prompt (`srdtown/ui/install-prompt`), one
 * step removed from the page script (`./installPrompt.ts`). The page script's
 * import of this tiny module names one short chunk list on every page, where
 * the kit's own would name the kit, its shared chunk and Lit; this module
 * fetches those only when a browser makes the offer.
 */
export function holdInstallOffer(event: Event): Promise<void> {
  return import('srdtown/ui/install-prompt').then((kit) => kit.holdInstallOffer(event))
}
