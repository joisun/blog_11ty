import fs from 'node:fs'
import path from 'node:path'
import { kml } from '@tmcw/togeojson'
import { DOMParser } from '@xmldom/xmldom'
import {
  normalizeHikeCheckins,
  resolveHikeCount,
  resolveHikeLatestDate,
} from './utils/hike.js'

function elevationToColor(t) {
  const clamped = Math.max(0, Math.min(1, t))
  const stops = [
    [34, 197, 94], // 低海拔：绿 (#22c55e)
    [245, 158, 11], // 中海拔：琥珀黄 (#f59e0b)
    [239, 68, 68], // 高海拔：红 (#ef4444)
  ]
  const scaled = clamped * (stops.length - 1)
  const idx = Math.min(stops.length - 2, Math.floor(scaled))
  const frac = scaled - idx
  const c0 = stops[idx]
  const c1 = stops[idx + 1]
  const r = Math.round(c0[0] + (c1[0] - c0[0]) * frac)
  const g = Math.round(c0[1] + (c1[1] - c0[1]) * frac)
  const b = Math.round(c0[2] + (c1[2] - c0[2]) * frac)
  return `rgb(${r},${g},${b})`
}

function generateTrackSvg(kmlPath) {
  const xml = fs.readFileSync(kmlPath, 'utf-8')
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  const geojson = kml(doc)

  const coords = geojson.features
    .filter(f => f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString')
    .flatMap((f) => {
      if (f.geometry.type === 'MultiLineString')
        return f.geometry.coordinates.flat()
      return f.geometry.coordinates
    })

  if (coords.length < 2)
    return null

  const lngs = coords.map(c => c[0])
  const lats = coords.map(c => c[1])
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)

  const padding = 10
  const width = 200 - padding * 2
  const height = 120 - padding * 2
  const rangeX = maxLng - minLng || 1
  const rangeY = maxLat - minLat || 1

  const scale = Math.min(width / rangeX, height / rangeY)
  const offsetX = padding + (width - rangeX * scale) / 2
  const offsetY = padding + (height - rangeY * scale) / 2

  const toPoint = c => `${(offsetX + (c[0] - minLng) * scale).toFixed(1)},${(offsetY + (maxLat - c[1]) * scale).toFixed(1)}`

  const validEles = coords.map(c => c[2]).filter(e => typeof e === 'number' && Number.isFinite(e))
  const hasElevation = validEles.length >= 2 && Math.max(...validEles) > Math.min(...validEles)

  if (!hasElevation) {
    const points = coords.map(toPoint).join(' ')
    return `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/></svg>`
  }

  // 抽稀到约 240 个点，避免列表页 30+ 卡片 HTML 体积过大
  const maxPoints = 240
  const sampled = []
  if (coords.length <= maxPoints) {
    sampled.push(...coords)
  }
  else {
    const step = (coords.length - 1) / (maxPoints - 1)
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(coords[Math.round(i * step)])
    }
  }

  const minEle = Math.min(...validEles)
  const spanEle = Math.max(...validEles) - minEle
  const buckets = 12
  const segments = []
  let curBucket = -1
  let curPoints = []

  const flush = () => {
    if (curPoints.length < 2)
      return
    const color = elevationToColor(curBucket / (buckets - 1))
    segments.push(`<polyline class="track-seg" points="${curPoints.join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`)
  }

  sampled.forEach((c, idx) => {
    const ele = typeof c[2] === 'number' && Number.isFinite(c[2]) ? c[2] : minEle
    const t = (ele - minEle) / spanEle
    const bucket = Math.min(buckets - 1, Math.max(0, Math.floor(t * buckets)))
    const pt = toPoint(c)
    if (idx === 0) {
      curBucket = bucket
      curPoints = [pt]
      return
    }
    if (bucket === curBucket) {
      curPoints.push(pt)
    }
    else {
      curPoints.push(pt)
      flush()
      curBucket = bucket
      curPoints = [pt]
    }
  })
  flush()

  return `<svg class="has-elevation" viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${segments.join('')}</svg>`
}

export default function (eleventyConfig) {
  // 统一的文章集合（按发布日期倒序）
  eleventyConfig.addCollection('posts', collection =>
    collection.getFilteredByGlob('src/posts/**/*.md')
      .sort((a, b) => b.date - a.date))

  // 收集所有标签
  eleventyConfig.addCollection('tagList', (collection) => {
    const tagsSet = new Set()
    collection.getAll().forEach((item) => {
      if (!item.data.tags)
        return
      item.data.tags.filter(tag => !['post', 'posts', 'all'].includes(tag)).forEach(tag => tagsSet.add(tag))
    })
    return [...tagsSet].sort()
  })

  // 徒步记录列表（优先使用 checkins 条数；否则未填 count 默认按 1 次已走过处理，count: 0 表示收藏/计划线路）
  const getHikeItems = collection =>
    collection.getAll()
      .filter(item => item.data.layout === 'map-post.njk')
      .map((item) => {
        const checkins = normalizeHikeCheckins(item.data.checkins)
        item.data.hikeCheckins = checkins
        item.data.hikeCount = resolveHikeCount(item.data.count, checkins)
        item.data.hikeLatestDate = resolveHikeLatestDate(item.date, checkins)
        const dir = path.dirname(item.inputPath)
        const md = fs.readFileSync(item.inputPath, 'utf-8')
        const match = md.match(/```map\s*\n(.+?\.kml)\s*\n```/)
        const kmlFile = match?.[1]
        if (kmlFile) {
          const kmlPath = path.join(dir, kmlFile)
          if (fs.existsSync(kmlPath)) {
            item.data.trackSvg = generateTrackSvg(kmlPath)
          }
        }
        return item
      })
      .sort((a, b) => {
        const doneDiff = Number(b.data.hikeCount > 0) - Number(a.data.hikeCount > 0)
        return doneDiff !== 0 ? doneDiff : b.data.hikeLatestDate - a.data.hikeLatestDate
      })

  eleventyConfig.addCollection('hikeList', getHikeItems)

  // 徒步汇总统计与地区列表
  eleventyConfig.addCollection('hikeStats', (collection) => {
    const hikes = getHikeItems(collection)
    const locationsSet = new Set()
    let completedRoutes = 0
    let plannedRoutes = 0
    let multiRoutes = 0
    let totalCheckins = 0
    let totalDistance = 0
    let totalElevation = 0

    for (const item of hikes) {
      const count = item.data.hikeCount
      if (item.data.location)
        locationsSet.add(item.data.location)

      if (count === 0) {
        plannedRoutes += 1
        continue
      }

      completedRoutes += 1
      if (count >= 2)
        multiRoutes += 1

      totalCheckins += count
      totalDistance += (Number(item.data.distance) || 0) * count
      totalElevation += (Number(item.data.elevation) || 0) * count
    }

    return {
      totalRoutes: hikes.length,
      completedRoutes,
      plannedRoutes,
      multiRoutes,
      totalCheckins,
      totalDistance: Number(totalDistance.toFixed(1)),
      totalElevation: Math.round(totalElevation),
      locations: [...locationsSet].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    }
  })
}
