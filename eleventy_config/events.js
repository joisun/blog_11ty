import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

function resolveCssImports(filePath, seen = new Set()) {
  const absPath = path.resolve(filePath)
  if (seen.has(absPath))
    return ''
  seen.add(absPath)

  const dir = path.dirname(absPath)
  const raw = fs.readFileSync(absPath, 'utf-8')
  return raw.replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (_, importPath) => {
    const target = path.resolve(dir, importPath)
    if (!fs.existsSync(target))
      return ''
    return resolveCssImports(target, seen)
  })
}

function bundleCss() {
  const entry = path.resolve('src/css/main.css')
  const outDir = path.resolve('_site/css')
  const outFile = path.join(outDir, 'main.css')

  let css = resolveCssImports(entry)
  // 生产环境移除注释与多余空白，保持 CSS 规则与 data URI 完整
  if (process.env.NODE_ENV === 'production') {
    css = css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\n{2,}/g, '\n')
      .trim()
  }

  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(outFile, css, 'utf-8')
}

export default function (eleventyConfig) {
  // 合并 CSS 并构建 Pagefind 搜索索引
  eleventyConfig.on('eleventy.after', () => {
    bundleCss()
    execSync(`pnpm pagefind --site _site --glob "**/*.html"`, { encoding: 'utf-8' })
  })
}
