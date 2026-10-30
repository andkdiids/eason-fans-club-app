import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import ts from 'typescript'

const root = process.cwd()
const scanRoots = ['app', 'src']
const technicalCopy = /(?:服务端|服务器|客户端|\bserver\b|\bclient\b|User\.points|\bpayload\b|\bPrisma\b|\bdatabase\b|\bDB\b|\bAPI(?:\s+request)?\b|\bHTTP\s*500\b|\bUnmatched Route\b|ecfc:\/\/\/|\brequest\b|\bresponse\b|\broute\b|\bendpoint\b|\bJWT\b|\btoken\b|\bversionCode\b|\bpackage\b|\bdebug\b|\bdevelopment\b|\bproduction\b|\bfallback\b|\bmock\b|\bcache\b|\blocal storage\b|\bAsyncStorage\b|Prisma|数据库|接口|原始数据|JSON\s*(?:parse|解析))/iu

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(fullPath)
    return entry.isFile() && entry.name.endsWith('.tsx') ? [fullPath] : []
  })
}

function visibleStrings(node: ts.Node): string[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text]
  if (ts.isConditionalExpression(node)) return [...visibleStrings(node.whenTrue), ...visibleStrings(node.whenFalse)]
  if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(node.operatorToken.kind)) {
    return visibleStrings(node.right)
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isSatisfiesExpression(node)) {
    return visibleStrings(node.expression)
  }
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)]
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap((element) => visibleStrings(element))
  if (ts.isObjectLiteralExpression(node)) {
    const copyProps = new Set(['title', 'message', 'label', 'description', 'subtitle', 'helperText', 'emptyText', 'loadingLabel', 'errorMessage'])
    return node.properties.flatMap((property) => {
      if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name) || !copyProps.has(property.name.text)) return []
      return visibleStrings(property.initializer)
    })
  }
  return []
}

function renderedCopy(file: string) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const copies: string[] = []
  const visibleProps = new Set(['accessibilityLabel', 'accessibilityHint', 'placeholder', 'title', 'message', 'label', 'description', 'subtitle', 'helperText', 'emptyText', 'loadingLabel', 'errorMessage'])
  const uiSetter = /^(?:setError|set.*Error|setNotice|set.*Notice|setMessage|set.*Message|setSuccess|set.*Success)$/u

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && node.getText(source).trim()) copies.push(node.getText(source).trim())
    if (ts.isJsxExpression(node) && node.expression) copies.push(...visibleStrings(node.expression))
    if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(source)
      if (visibleProps.has(name) && ts.isJsxExpression(node.initializer)) copies.push(...visibleStrings(node.initializer.expression!))
      if (visibleProps.has(name) && ts.isStringLiteral(node.initializer)) copies.push(node.initializer.text)
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(source)
      if (callee === 'Alert.alert' || uiSetter.test(callee.split('.').at(-1) || '')) {
        for (const argument of node.arguments.slice(0, callee === 'Alert.alert' ? 2 : 1)) copies.push(...visibleStrings(argument))
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return copies
}

test('ordinary user-visible copy does not expose implementation details', () => {
  const files = scanRoots.flatMap((directory) => sourceFiles(path.join(root, directory)))
    .filter((file) => path.relative(root, file).replaceAll('\\', '/') !== 'app/cantonese/debug.tsx')
  const violations = files.flatMap((file) => renderedCopy(file)
    .filter((copy) => technicalCopy.test(copy))
    .map((copy) => `${path.relative(root, file)}: ${copy}`))

  assert.deepEqual(violations, [], `Technical terms found in rendered UI copy:\n${violations.join('\n')}`)
})

test('prescription page does not render internal balance or operation details', () => {
  const file = path.join(root, 'app', 'checkin.tsx')
  const copy = renderedCopy(file).join('\n')
  assert.match(copy, /当前医保余额/u)
  assert.doesNotMatch(copy, /挂号与处方是两个独立操作/u)
  assert.doesNotMatch(copy, /User\.points|不在客户端累加流水|服务端日期/u)
})
