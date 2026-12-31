import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeHighlight from 'rehype-highlight'
const input = ['# Example', '', '$x^2$', '', '```js', 'const value = 42', '```', '', '<script>alert(1)</script>'].join('\n')
const html = renderToStaticMarkup(React.createElement(ReactMarkdown, { remarkPlugins: [remarkGfm, remarkMath], rehypePlugins: [rehypeKatex, rehypeHighlight] }, input))
assert.match(html, /katex/)
assert.match(html, /hljs-keyword/)
assert.doesNotMatch(html, /<script>/)
console.log('Chat markdown rendering tests passed')