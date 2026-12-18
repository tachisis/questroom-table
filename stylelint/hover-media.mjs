import stylelint from 'stylelint'

const ruleName = 'project/hover-media'
const messages = stylelint.utils.ruleMessages(ruleName, {
  rejected: ':hover selectors must be inside @media (hover: hover).',
})
const hoverSelector = /:hover\b/
const hoverMedia = /\(\s*hover\s*:\s*hover\s*\)/
const negatedMedia = /\bnot\b/

function isHoverMedia(node) {
  return (
    node.type === 'atrule' && node.name === 'media' && hoverMedia.test(node.params) && !negatedMedia.test(node.params)
  )
}

const ruleFunction = (primary) => (root, result) => {
  if (!stylelint.utils.validateOptions(result, ruleName, { actual: primary, possible: [true] })) return

  root.walkRules((rule) => {
    const selectorWithoutStrings = rule.selector.replace(/"[^"]*"|'[^']*'/g, '""')
    if (!hoverSelector.test(selectorWithoutStrings)) return

    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (isHoverMedia(parent)) return
    }

    stylelint.utils.report({
      message: messages.rejected,
      node: rule,
      result,
      ruleName,
      word: ':hover',
    })
  })
}

ruleFunction.ruleName = ruleName
ruleFunction.messages = messages

export default stylelint.createPlugin(ruleName, ruleFunction)
