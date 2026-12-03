// Configuration Vercel partagée : redirections des anciennes URL du site Wix et en têtes
// Utilisée par build.mjs (copie dans la sortie) et par tools/deploy.mjs (déploiement)
const old = [
  ['/séance-découverte', '/seance-decouverte'],
  ['/mentions-légales', '/mentions-legales'],
  ['/post/sport-après-50-ans-comment-rester-en-forme-sans-se-blesser', '/blog/sport-apres-50-ans'],
];

export const redirects = [
  ...old.flatMap(([source, destination]) => {
    const enc = encodeURI(source);
    return enc === source ? [[source, destination]] : [[source, destination], [enc, destination]];
  }),
  ['/post/:slug*', '/blog'],
  ['/blog-feed.xml', '/blog'],
  ['/blog/categories/:slug*', '/blog'],
];

export const vercelConfig = (extra = {}) => ({
  ...extra,
  cleanUrls: true,
  trailingSlash: false,
  redirects: redirects.map(([source, destination]) => ({ source, destination, permanent: true })),
  headers: [
    { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    { source: '/assets/(img|fonts)/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }] },
  ],
});
