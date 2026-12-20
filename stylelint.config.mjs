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
    // colors, fonts and radii come from the tokens in src/app.css (see AGENTS.md)
    'color-no-hex': true,
    'color-named': 'never',
    'function-disallowed-list': ['rgb', 'rgba', 'hsl', 'hsla'],
    'declaration-property-value-disallowed-list': {
      'font-family': ['/^(?!var\\(--font-)/'],
      font: ['/^(?!.*var\\(--font-|inherit$)/'],
      '/^border(-[a-z]+)*-radius$/': ['/\\d(px|rem|em)/'],
    },
    'project/hover-media': true,
    'project/media-at-file-end': true,
    'project/nested-descendants': true,
  },
  overrides: [
    {
      files: ['**/*.svelte'],
      customSyntax: 'postcss-html',
    },
    {
      // the tokens themselves are defined here
      files: ['src/app.css'],
      rules: {
        'color-no-hex': null,
        'declaration-property-value-disallowed-list': null,
      },
    },
  ],
  ignoreFiles: ['dist/**', 'storybook-static/**'],
}
