import { defineMain } from '@storybook/svelte-vite/node'

export default defineMain({
  stories: ['../src/**/*.stories.svelte'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-docs'],
  framework: '@storybook/svelte-vite',
})
