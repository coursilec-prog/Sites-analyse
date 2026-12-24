/**
 * Vite plugin: shader programs without their comments, indentation and optional spaces, those of three
 * included. Same programs, about 2 Ko less to download once compressed.
 */
const lines = (glsl) =>
  glsl
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => line.replace(/\/\/.*$/, '').trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    // Preprocessor lines keep their spaces: some of them carry a meaning. So does the one of « a - -b ».
    .map((line) => (line.startsWith('#') ? line : line.replace(/([-+]) (?=\1)/g, '$1\t').replace(/ ?([-+*/=<>!&|?:;,(){}[\]]) ?/g, '$1').replace(/\t/g, ' ')))
    .join('\n');

/** Programs are put together from pieces: the line breaks around each of them stay. */
const squeeze = (glsl) => `${/^\s*\n/.test(glsl) ? '\n' : ''}${lines(glsl)}${/\n\s*$/.test(glsl) ? '\n' : ''}`;

const GLSL = /gl_FragColor|gl_Position|\bvec[234]\b|\bfloat\b|#include <|varying /;

export function squeezeGlsl() {
  return {
    name: 'squeeze-glsl',
    renderChunk(code) {
      const out = code.replace(/`((?:[^`\\]|\\.)*)`|"((?:[^"\\\n]|\\.)*)"/g, (whole, template, quoted) => {
        const text = template ?? quoted.replace(/\\t/g, ' ').replace(/\\n/g, '\n');
        // A template with an expression in it is left alone.
        if (!text.includes('\n') || !GLSL.test(text) || text.includes('${')) return whole;
        const out = squeeze(text);
        return template === undefined ? `"${out.replace(/\n/g, '\\n')}"` : `\`${out}\``;
      });
      return { code: out, map: null };
    },
  };
}
