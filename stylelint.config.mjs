/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-standard'],
  plugins: ['./stylelint/hover-media.mjs', './stylelint/media-at-file-end.mjs', './stylelint/nested-descendants.mjs'],
  rules: {
    // Svelte scoping escape hatch
    'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['global'] }],
    'value-keyword-case': ['lower', { ignoreKeywords: ['currentColor'] }],
    // Safari 17 still needs -webkit-backdrop-filter; -webkit-mask-composite: xor is the old syntax of mask-composite
    'property-no-vendor-prefix': [
      true,
      { ignoreProperties: ['-webkit-backdrop-filter', '-webkit-mask', '-webkit-mask-composite'] },
    ],
    // compares unrelated elements across components (.profile-tile svg vs .status-message svg)
    'no-descending-specificity': null,
    'project/hover-media': true,
    'project/media-at-file-end': true,
    'project/nested-descendants': true,
  },
  overrides: [
    {
      files: ['**/*.svelte'],
      customSyntax: 'postcss-html',
    },
  ],
  ignoreFiles: ['dist/**', 'storybook-static/**'],
}
