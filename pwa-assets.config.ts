import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

/** Erzeugt App-Icons aus public/logo.svg: `npm run icons` */
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    apple: { ...minimal2023Preset.apple, padding: 0.15, resizeOptions: { background: '#1d6b4f' } },
    maskable: { ...minimal2023Preset.maskable, padding: 0.2, resizeOptions: { background: '#1d6b4f' } },
    transparent: { ...minimal2023Preset.transparent, padding: 0.05 },
  },
  images: ['public/logo.svg'],
});
