/**
 * iPhone and iPad: a USDZ file made in the page, handed to the viewer of the system by a link `rel="ar"`.
 * The recipe is the one of <model-viewer> 4.4 (features/ar.ts), which WebKit describes in
 * HTMLAnchorElement::isSystemPreviewLink: the first child of the link must be an image, the address may
 * be a `blob:`, and what follows `#` is read by the viewer.
 */
import type { SceneParams } from '../types';
import type { ArFile, ArFileOptions } from './index';
import { bakeForViewer, usdzOf } from './usdz';

/** Sent to the link when the button of the banner is touched. */
const TAPPED = '_apple_ar_quicklook_button_tapped';
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/** What follows `#` in the address: no pinching at real size, and the banner of the viewer. */
export function viewerHints(real: boolean, banner: ArFileOptions['banner']): string {
  const hints: Array<[string, string]> = real ? [['allowsContentScaling', '0']] : [];
  if (banner) hints.push(['callToAction', banner.action], ['checkoutTitle', banner.title], ['checkoutSubtitle', banner.subtitle], ['price', banner.price]);
  return hints.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&');
}

export async function quickLookFile(params: SceneParams, options: ArFileOptions): Promise<ArFile> {
  const baked = bakeForViewer(params);
  const bytes = await usdzOf(baked);
  const { denominator } = baked;
  baked.dispose();
  const url = URL.createObjectURL(new Blob([bytes], { type: 'model/vnd.usdz+zip' }));
  const hints = viewerHints(denominator === 1, options.banner);

  const link = document.createElement('a');
  link.rel = 'ar';
  link.href = hints ? `${url}#${hints}` : url;
  link.download = 'maquette.usdz';
  link.style.display = 'none';
  const image = document.createElement('img');
  image.src = PIXEL;
  image.alt = '';
  link.append(image);
  link.addEventListener('message', (event) => {
    if ((event as MessageEvent).data === TAPPED) options.banner?.onAction();
  });
  // The banner only answers to a link that is in the page.
  document.body.append(link);

  return {
    bytes: bytes.length,
    denominator,
    open: () => link.click(),
    dispose() {
      link.remove();
      URL.revokeObjectURL(url);
    },
  };
}
