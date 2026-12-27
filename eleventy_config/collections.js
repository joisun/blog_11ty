import fs from 'node:fs'
import path from 'node:path'
import { kml } from '@tmcw/togeojson'
import { DOMParser } from '@xmldom/xmldom'
import dayjs from 'dayjs'
import {
  extractElevationProfile,
  extractTrackOverview,
  normalizeHikeCheckins,
  resolveHikeCount,
  resolveHikeLatestDate,
  resolveHikeRegion,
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

function parseKmlCoords(kmlPath) {
  const xml = fs.readFileSync(kmlPath, 'utf-8')
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  const geojson = kml(doc)

  return geojson.features
    .filter(f => f.geometry?.type === 'LineString' || f.geometry?.type === 'MultiLineString')
    .flatMap((f) => {
      if (f.geometry.type === 'MultiLineString')
        return f.geometry.coordinates.flat()
      return f.geometry.coordinates
    })
}

function generateTrackSvg(coords) {
  if (!coords || coords.length < 2)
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
  // 统一的文章集合（排除徒步轨迹页，按发布日期倒序）
  eleventyConfig.addCollection('posts', collection =>
    collection.getFilteredByGlob('src/posts/**/*.md')
      .filter(item => item.data.layout !== 'map-post.njk')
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
  const kmlCache = new Map()
  const getKmlParsed = (kmlPath) => {
    if (kmlCache.has(kmlPath))
      return kmlCache.get(kmlPath)
    const coords = parseKmlCoords(kmlPath)
    const result = {
      svg: generateTrackSvg(coords),
      overview: extractTrackOverview(coords),
      eleProfile: extractElevationProfile(coords),
    }
    kmlCache.set(kmlPath, result)
    return result
  }

  const getHikeItems = collection =>
    collection.getAll()
      .filter(item => item.data.layout === 'map-post.njk')
      .map((item) => {
        const checkins = normalizeHikeCheckins(item.data.checkins)
        const { region, area } = resolveHikeRegion(item.data.location, item.data.province)
        item.data.hikeCheckins = checkins
        item.data.hikeCount = resolveHikeCount(item.data.count, checkins)
        item.data.hikeLatestDate = resolveHikeLatestDate(item.date, checkins)
        item.data.hikeRegion = region
        item.data.hikeArea = area
        const dir = path.dirname(item.inputPath)
        const md = fs.readFileSync(item.inputPath, 'utf-8')
        const match = md.match(/```map\s*\n(.+?\.kml)\s*\n```/)
        const kmlFile = match?.[1]
        if (kmlFile) {
          const kmlPath = path.join(dir, kmlFile)
          if (fs.existsSync(kmlPath)) {
            const parsed = getKmlParsed(kmlPath)
            item.data.trackSvg = parsed.svg
            item.data.trackOverview = parsed.overview
            item.data.eleProfile = parsed.eleProfile
          }
        }
        return item
      })
      .sort((a, b) => {
        const doneDiff = Number(b.data.hikeCount > 0) - Number(a.data.hikeCount > 0)
        return doneDiff !== 0 ? doneDiff : b.data.hikeLatestDate - a.data.hikeLatestDate
      })

  eleventyConfig.addCollection('hikeList', getHikeItems)

  // 徒步足迹总图轻量化数据（输出至 /hikes/overview.json）
  eleventyConfig.addCollection('hikeOverviewData', (collection) => {
    return getHikeItems(collection)
      .filter(item => item.data.trackOverview)
      .map((item) => {
        const count = item.data.hikeCount
        const status = count === 0 ? 'planned' : (count >= 2 ? 'multi' : 'done')
        const latestDuration = item.data.duration || item.data.hikeCheckins?.[0]?.duration || ''
        return {
          title: item.data.title,
          url: item.url,
          status,
          count,
          date: dayjs(item.data.hikeLatestDate).format('YYYY-MM-DD'),
          location: item.data.location || '',
          region: item.data.hikeRegion,
          area: item.data.hikeArea,
          distance: Number(item.data.distance) || 0,
          elevation: Number(item.data.elevation) || 0,
          duration: latestDuration,
          center: item.data.trackOverview.center,
          bounds: item.data.trackOverview.bounds,
          points: item.data.trackOverview.points,
        }
      })
  })

  // 徒步汇总统计与两级地区列表
  eleventyConfig.addCollection('hikeStats', (collection) => {
    const hikes = getHikeItems(collection)
    const locationsSet = new Set()
    const regionMap = new Map()
    let completedRoutes = 0
    let plannedRoutes = 0
    let multiRoutes = 0
    let totalCheckins = 0
    let totalDistance = 0
    let totalElevation = 0

    for (const item of hikes) {
      const count = item.data.hikeCount
      const region = item.data.hikeRegion || '其他'
      if (item.data.location)
        locationsSet.add(item.data.location)

      if (!regionMap.has(region)) {
        regionMap.set(region, {
          name: region,
          total: 0,
          completed: 0,
          locations: new Set(),
        })
      }
      const regionEntry = regionMap.get(region)
      regionEntry.total += 1
      if (item.data.location)
        regionEntry.locations.add(item.data.location)

      if (count === 0) {
        plannedRoutes += 1
        continue
      }

      regionEntry.completed += 1
      completedRoutes += 1
      if (count >= 2)
        multiRoutes += 1

      totalCheckins += count
      totalDistance += (Number(item.data.distance) || 0) * count
      totalElevation += (Number(item.data.elevation) || 0) * count
    }

    const regions = [...regionMap.values()]
      .map(entry => ({
        name: entry.name,
        total: entry.total,
        completed: entry.completed,
        locations: [...entry.locations].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      }))
      .sort((a, b) => b.completed - a.completed || b.total - a.total || a.name.localeCompare(b.name, 'zh-CN'))

    const completedRegions = regions.filter(r => r.completed > 0).length

    // 累计海拔天际线：按打卡时间先后将已走路线海拔剖面首尾相连
    const completedChrono = hikes
      .filter(item => item.data.hikeCount > 0)
      .sort((a, b) => a.data.hikeLatestDate - b.data.hikeLatestDate)

    const allProfileVals = completedChrono.flatMap(item => item.data.eleProfile || [])
    const maxPeak = allProfileVals.length > 0 ? Math.max(...allProfileVals, 1) : 1
    const minPeak = allProfileVals.length > 0 ? Math.min(...allProfileVals, 0) : 0
    const eleSpan = Math.max(1, maxPeak - minPeak)
    const segCount = completedChrono.length
    const skylineSegments = []

    if (segCount > 0 && allProfileVals.length >= 2) {
      const segW = 1000 / segCount
      completedChrono.forEach((item, idx) => {
        const profile = item.data.eleProfile?.length >= 2 ? item.data.eleProfile : [minPeak, maxPeak * 0.4, minPeak]
        const x0 = idx * segW
        const coordsPts = profile.map((ele, pi) => {
          const x = x0 + (pi / (profile.length - 1)) * segW
          const y = 48 - ((ele - minPeak) / eleSpan) * 40
          return `${x.toFixed(1)},${y.toFixed(1)}`
        })
        const lineD = `M${coordsPts.join(' L')}`
        const areaD = `${lineD} L${(x0 + segW).toFixed(1)},52 L${x0.toFixed(1)},52 Z`
        skylineSegments.push({
          title: item.data.title,
          url: item.url,
          date: dayjs(item.data.hikeLatestDate).format('YYYY-MM-DD'),
          distance: Number(item.data.distance) || 0,
          elevation: Number(item.data.elevation) || 0,
          count: item.data.hikeCount,
          lineD,
          areaD,
        })
      })
    }

    const everestRatio = (totalElevation / 8848.86).toFixed(2)
    const taishanRatio = (totalElevation / 1545).toFixed(1)
    const elevationComparison = totalElevation >= 8849
      ? `≈ ${everestRatio} 座珠穆朗玛峰`
      : `≈ ${taishanRatio} 座泰山 · ${everestRatio} 座珠峰`

    return {
      totalRoutes: hikes.length,
      completedRoutes,
      plannedRoutes,
      multiRoutes,
      totalCheckins,
      totalDistance: Number(totalDistance.toFixed(1)),
      totalElevation: Math.round(totalElevation),
      locations: [...locationsSet].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      regions,
      completedRegions,
      skyline: {
        segments: skylineSegments,
        comparison: elevationComparison,
        maxPeak: Math.round(maxPeak),
      },
    }
  })

  // 首页近况脉冲：最近完成徒步 + 近 12 个月写作/徒步活跃度
  eleventyConfig.addCollection('homePulse', (collection) => {
    const hikes = getHikeItems(collection)
    const completedHikes = hikes.filter(item => item.data.hikeCount > 0)
    const latest = completedHikes[0] || null

    const nonHikePosts = collection
      .getFilteredByGlob('src/posts/**/*.md')
      .filter(item => item.data.layout !== 'map-post.njk')

    const monthCounts = new Map()
    const anchor = dayjs()
    const months = []
    for (let i = 11; i >= 0; i--) {
      const m = anchor.subtract(i, 'month')
      const key = m.format('YYYY-MM')
      const bucket = {
        key,
        shortLabel: m.format('M月'),
        posts: 0,
        hikes: 0,
      }
      monthCounts.set(key, bucket)
      months.push(bucket)
    }

    for (const post of nonHikePosts) {
      const key = dayjs(post.date).format('YYYY-MM')
      const bucket = monthCounts.get(key)
      if (bucket)
        bucket.posts += 1
    }

    for (const hike of completedHikes) {
      const checkins = hike.data.hikeCheckins || []
      if (checkins.length > 0) {
        for (const c of checkins) {
          const key = dayjs(c.date || hike.data.hikeLatestDate).format('YYYY-MM')
          const bucket = monthCounts.get(key)
          if (bucket)
            bucket.hikes += 1
        }
      }
      else {
        const key = dayjs(hike.data.hikeLatestDate).format('YYYY-MM')
        const bucket = monthCounts.get(key)
        if (bucket)
          bucket.hikes += hike.data.hikeCount
      }
    }

    let postCount12m = 0
    let hikeCount12m = 0
    const enrichedMonths = months.map((m) => {
      const total = m.posts + m.hikes
      postCount12m += m.posts
      hikeCount12m += m.hikes
      const level = total === 0 ? 0 : (total === 1 ? 1 : (total <= 3 ? 2 : 3))
      return { ...m, total, level }
    })

    return {
      latestHike: latest
        ? {
            title: latest.data.title,
            url: latest.url,
            date: dayjs(latest.data.hikeLatestDate).format('YYYY-MM-DD'),
            location: latest.data.location || '',
            distance: latest.data.distance,
            elevation: latest.data.elevation,
            duration: latest.data.duration || latest.data.hikeCheckins?.[0]?.duration || '',
            count: latest.data.hikeCount,
            trackSvg: latest.data.trackSvg || '',
          }
        : null,
      months: enrichedMonths,
      postCount12m,
      hikeCount12m,
      completedRoutes: completedHikes.length,
    }
  })
}
