// Shared fonts, page defaults, and animations for the map and shop.
import { createGlobalStyle } from 'styled-components';
import { theme } from './theme.ts';

const VIETNAMESE = 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB';
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

const SUBSETS = [
  ['vietnamese', VIETNAMESE],
  ['latin-ext', LATIN_EXT],
  ['latin', LATIN],
] as const;

function fontFaces(family: string, file: string, weights: string): string {
  return SUBSETS.map(
    ([subset, range]) => `
      @font-face {
        font-family: '${family}';
        font-weight: ${weights};
        font-display: swap;
        src: url(/vendor/fonts/${file}-${subset}-wght-normal.woff2) format('woff2');
        unicode-range: ${range};
      }`,
  ).join('\n');
}

export const GlobalStyle = createGlobalStyle`
  ${fontFaces('Baloo 2', 'baloo-2', '400 800')}
  ${fontFaces('Nunito', 'nunito', '200 1000')}

  * { box-sizing: border-box; }

  html, body, #root { height: 100%; }

  body {
    margin: 0;
    background: ${theme.sky};
    color: ${theme.ink};
    font: 600 16px/1.45 ${theme.bodyFont};
  }

  h1, h2, h3 {
    margin: 0;
    font-family: ${theme.displayFont};
    font-weight: 800;
    line-height: 1.15;
  }

  a { color: inherit; }

  :focus-visible { outline: 3px solid ${theme.focus}; outline-offset: 2px; }

  button, input { font: inherit; color: inherit; }

  /* Shop items that move, wherever a character is drawn (see components/WearArt.tsx). */
  [data-wear] { transform-box: fill-box; }
  [data-wear='twinkle'] { transform-origin: 50% 50%; animation: wear-twinkle 1s ease-in-out infinite alternate; }
  [data-wear='float'] { animation: wear-float 1.6s ease-in-out infinite alternate; }
  [data-wear='flap-left'] { transform-origin: 100% 50%; animation: wear-flap .5s ease-in-out infinite alternate; }
  [data-wear='flap-right'] { transform-origin: 0% 50%; animation: wear-flap .5s ease-in-out infinite alternate; }
  [data-wear='beat'] { transform-origin: 0% 50%; animation: wear-beat 1.4s ease-in-out infinite alternate; }
  [data-wear='flutter'] { transform-origin: 0% 50%; animation: wear-flutter .45s ease-in-out infinite alternate; }
  [data-wear='shed'] { transform-origin: 50% 50%; animation: wear-shed 2.8s linear infinite; }
  [data-wear='pollen'] { animation: wear-pollen 4s ease-in-out infinite; }
  [data-wear='flicker'] { transform-origin: 50% 100%; animation: wear-flicker .35s ease-in-out infinite alternate; }
  [data-wear='rise'] { animation: wear-rise 2.2s linear infinite; }
  [data-wear='spin'] { transform-origin: 50% 50%; animation: wear-spin .7s linear infinite; }
  [data-wear='steam'] { animation: wear-steam 2.1s ease-out infinite; }
  [data-wear='drop'] { animation: wear-drop 3.2s ease-in infinite; }
  [data-wear='blink'] { transform-origin: center; animation: wear-blink 4s ease infinite; }
  [data-wear='wiggle'] { transform-origin: right bottom; animation: wear-wiggle 4s ease infinite; }
  [data-wear='bob'] { transform-origin: center bottom; animation: wear-bob 3.8s ease infinite; }
  [data-wear='sound'] { animation: wear-sound 2.8s ease infinite; }
  [data-wear='wave'] { transform-origin: left bottom; animation: wear-wave 3.2s ease infinite; }
  @keyframes wear-drop { 0%, 45% { opacity: 0; transform: translateY(-4px); } 60% { opacity: 1; } 78%, 100% { opacity: 0; transform: translateY(12px); } }
  @keyframes wear-blink { 68%, 73% { transform: scaleY(1); } 70% { transform: scaleY(.06); } }
  @keyframes wear-wiggle { 72%, 84% { transform: rotate(0); } 77% { transform: rotate(-19deg); } }
  @keyframes wear-bob { 66%, 87% { transform: scaleY(1); } 77% { transform: scaleY(.62); } 83% { transform: scaleY(1.04); } }
  @keyframes wear-sound { 40%, 68%, 90% { opacity: 1; } 50%, 78% { opacity: 0; } }
  @keyframes wear-wave { 50%, 70%, 90% { transform: rotate(0); } 60%, 80% { transform: rotate(-21deg); } }
  @keyframes wear-twinkle { from { opacity: .2; transform: scale(.6); } to { opacity: 1; transform: scale(1.15); } }
  @keyframes wear-float { to { transform: translateY(-2px); } }
  @keyframes wear-flap { to { transform: scaleX(.55); } }
  @keyframes wear-flutter { to { transform: scaleX(.74); } }
  @keyframes wear-beat { to { transform: scaleX(.84) rotate(-4deg); } }
  @keyframes wear-shed { from { transform: translateY(-3px) scale(.4); opacity: 0; } 25% { transform: translateY(0) scale(1.1); opacity: 1; } 50% { transform: translateY(5px) scale(.6); } 70% { transform: translateY(10px) scale(1); opacity: .9; } to { transform: translateY(18px) scale(.4); opacity: 0; } }
  @keyframes wear-pollen { from { transform: translate(-3px, 2px); opacity: 0; } 20% { opacity: 1; } 45% { transform: translate(2px, -4px); } 75% { opacity: 1; } to { transform: translate(5px, 7px); opacity: 0; } }
  @keyframes wear-flicker { to { transform: scale(1.06, 1.14); } }
  @keyframes wear-rise { from { transform: translateY(8px); opacity: 0; } 30% { opacity: 1; } to { transform: translateY(-34px); opacity: 0; } }
  @keyframes wear-spin { to { transform: rotate(360deg); } }
  @keyframes wear-steam { from { transform: translateY(3px); opacity: 0; } 40% { opacity: .9; } to { transform: translateY(-4px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { [data-wear] { animation: none; } }
`;
