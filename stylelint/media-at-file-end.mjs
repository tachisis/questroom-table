import stylelint from 'stylelint'

const ruleName = 'project/media-at-file-end'
const messages = stylelint.utils.ruleMessages(ruleName, {
  nested: '@media must be top-level, not nested inside another rule or at-rule.',
  afterMedia: 'Everything except other @media blocks must come before @media blocks.',
  duplicate: (condition) => `Duplicate @media (${condition}); use one unified block at the end of the file.`,
})

const ruleFunction = (primary) => (root, result) => {
  if (!stylelint.utils.validateOptions(result, ruleName, { actual: primary, possible: [true] })) return

  root.walkAtRules('media', (atRule) => {
    if (atRule.parent === root) return

    stylelint.utils.report({
      message: messages.nested,
      node: atRule,
      result,
      ruleName,
    })
  })

  let hasTopLevelMedia = false
  const mediaConditions = new Set()

  for (const node of root.nodes) {
    if (node.type === 'comment') continue

    if (node.type === 'atrule' && node.name === 'media') {
      hasTopLevelMedia = true
      const condition = node.params.trim().replace(/\s+/g, ' ')

      if (mediaConditions.has(condition)) {
        stylelint.utils.report({
          message: messages.duplicate(condition),
          node,
          result,
          ruleName,
        })
      } else {
        mediaConditions.add(condition)
      }

      continue
    }

    if (hasTopLevelMedia) {
      stylelint.utils.report({
        message: messages.afterMedia,
        node,
        result,
        ruleName,
      })
    }
  }
}

ruleFunction.ruleName = ruleName
ruleFunction.messages = messages

export default stylelint.createPlugin(ruleName, ruleFunction)
