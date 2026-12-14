import { definePreview } from '@storybook/svelte-vite'
import addonA11y from '@storybook/addon-a11y'
import addonDocs from '@storybook/addon-docs'
import '../src/app.css'

export default definePreview({
  addons: [addonA11y(), addonDocs()],
  parameters: {
    backgrounds: { disable: true },
  },
})
