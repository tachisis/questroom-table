import selectorParser from 'postcss-selector-parser'
import stylelint from 'stylelint'

const ruleName = 'project/nested-descendants'
const messages = stylelint.utils.ruleMessages(ruleName, {
  rejected: (selector) => `Flat descendant selector "${selector}": nest it under the owning block.`,
})

// Only top-level descendant combinators count: `.a .b`, `.a > .b .c`. Child `>` and sibling `+ ~` stay flat,
// and combinators inside :not() / :has() / :is() arguments are not looked at.
function findFlatDescendant(selectorList) {
  let found = null
  selectorParser((selectors) => {
    for (const selector of selectors.nodes) {
      if (selector.nodes.some((node) => node.type === 'combinator' && node.value.trim() === '')) {
        found = selector.toString().trim()
        return
      }
    }
  }).processSync(selectorList)
  return found
}

const ruleFunction = (primary) => (root, result) => {
  if (!stylelint.utils.validateOptions(result, ruleName, { actual: primary, possible: [true] })) return

  root.walkRules((rule) => {
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type === 'rule') return
      if (parent.type === 'atrule' && /keyframes$/i.test(parent.name)) return
    }

    const selector = findFlatDescendant(rule.selector)
    if (!selector) return

    stylelint.utils.report({
      message: messages.rejected(selector),
      node: rule,
      result,
      ruleName,
      word: selector,
    })
  })
}

ruleFunction.ruleName = ruleName
ruleFunction.messages = messages

export default stylelint.createPlugin(ruleName, ruleFunction)
