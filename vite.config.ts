import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import { GAME } from './src/game/game.ts'

// The name is text: «&» or «<» in it must not become markup
const gameTitle = GAME.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;')

// https://vite.dev/config/
export default defineConfig({
  base: '/questroom-table/',
  plugins: [
    svelte(),
    // The tab title in index.html comes from the game data
    { name: 'game-title', transformIndexHtml: (html) => html.replaceAll('%GAME_NAME%', () => gameTitle) },
  ],
})
