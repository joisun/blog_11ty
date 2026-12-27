import dayjs from 'dayjs'

const PROVINCE_PREFIXES = [
  '黑龙江',
  '内蒙古',
  '浙江',
  '云南',
  '四川',
  '新疆',
  '西藏',
  '青海',
  '甘肃',
  '安徽',
  '福建',
  '广东',
  '广西',
  '湖南',
  '湖北',
  '江西',
  '江苏',
  '山东',
  '山西',
  '陕西',
  '河南',
  '河北',
  '辽宁',
  '吉林',
  '贵州',
  '海南',
  '宁夏',
  '北京',
  '上海',
  '天津',
  '重庆',
  '香港',
  '澳门',
  '台湾',
]

const CITY_TO_PROVINCE = {
  杭州: '浙江',
  宁波: '浙江',
  温州: '浙江',
  绍兴: '浙江',
  湖州: '浙江',
  嘉兴: '浙江',
  金华: '浙江',
  衢州: '浙江',
  台州: '浙江',
  丽水: '浙江',
  舟山: '浙江',
  南京: '江苏',
  苏州: '江苏',
  无锡: '江苏',
  常州: '江苏',
  黄山: '安徽',
  宣城: '安徽',
  成都: '四川',
  甘孜: '四川',
  阿坝: '四川',
  凉山: '四川',
  丽江: '云南',
  大理: '云南',
  迪庆: '云南',
  香格里拉: '云南',
  昆明: '云南',
  桂林: '广西',
  伊犁: '新疆',
  阿勒泰: '新疆',
  乌鲁木齐: '新疆',
  拉萨: '西藏',
  林芝: '西藏',
}

export function normalizeHikeCheckins(rawCheckins) {
  if (!Array.isArray(rawCheckins))
    return []

  const normalized = []

  for (const entry of rawCheckins) {
    if (!entry)
      continue

    if (typeof entry === 'string' || entry instanceof Date) {
      const parsed = dayjs(entry)
      if (parsed.isValid())
        normalized.push({ date: parsed.format('YYYY-MM-DD') })
      continue
    }

    if (typeof entry === 'object') {
      const record = {}

      if (entry.date) {
        const parsed = dayjs(entry.date)
        if (parsed.isValid())
          record.date = parsed.format('YYYY-MM-DD')
      }

      if (entry.duration != null && String(entry.duration).trim())
        record.duration = String(entry.duration).trim()

      const steps = Number(entry.steps)
      if (entry.steps != null && Number.isFinite(steps) && steps > 0)
        record.steps = Math.round(steps)

      if (record.date || record.duration || record.steps)
        normalized.push(record)
    }
  }

  return normalized.sort((a, b) => {
    if (a.date && b.date)
      return b.date.localeCompare(a.date)
    if (a.date)
      return -1
    if (b.date)
      return 1
    return 0
  })
}

export function resolveHikeCount(rawCount, checkins = []) {
  if (Array.isArray(checkins) && checkins.length > 0)
    return checkins.length

  if (typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount >= 0)
    return Math.floor(rawCount)

  return 1
}

export function resolveHikeLatestDate(fallbackDate, checkins = []) {
  const dated = Array.isArray(checkins) ? checkins.find(item => item.date) : null
  if (dated)
    return new Date(`${dated.date}T00:00:00Z`)

  return fallbackDate
}

export function resolveHikeRegion(location, rawProvince) {
  const cleanLoc = typeof location === 'string' ? location.trim() : ''
  const cleanProvince = typeof rawProvince === 'string' ? rawProvince.trim() : ''

  if (cleanProvince) {
    return {
      region: cleanProvince,
      area: cleanLoc || cleanProvince,
    }
  }

  if (!cleanLoc)
    return { region: '其他', area: '其他' }

  const parts = cleanLoc.split(/[·/\-\s]+/).filter(Boolean)
  if (parts.length >= 2) {
    return {
      region: parts[0],
      area: parts.slice(1).join('·'),
    }
  }

  for (const prov of PROVINCE_PREFIXES) {
    if (cleanLoc.startsWith(prov)) {
      const rest = cleanLoc.slice(prov.length).trim()
      return {
        region: prov,
        area: rest || prov,
      }
    }
  }

  for (const [city, prov] of Object.entries(CITY_TO_PROVINCE)) {
    if (cleanLoc.startsWith(city)) {
      return {
        region: prov,
        area: cleanLoc,
      }
    }
  }

  return {
    region: cleanLoc,
    area: cleanLoc,
  }
}

const PI = Math.PI
const EE = 0.006693421622965943
const AXIS = 6378245.0

function outOfChina(lng, lat) {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271
}

function transformLat(x, y) {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320.0 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0
  return ret
}

function transformLng(x, y) {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0
  return ret
}

export function wgs84ToGcj02(lng, lat) {
  if (outOfChina(lng, lat))
    return [lng, lat]

  let dLat = transformLat(lng - 105.0, lat - 35.0)
  let dLng = transformLng(lng - 105.0, lat - 35.0)
  const radLat = (lat / 180.0) * PI
  let magic = Math.sin(radLat)
  magic = 1 - EE * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180.0) / (((AXIS * (1 - EE)) / (magic * sqrtMagic)) * PI)
  dLng = (dLng * 180.0) / ((AXIS / sqrtMagic) * Math.cos(radLat) * PI)
  return [lng + dLng, lat + dLat]
}

export function extractTrackOverview(coords, maxPoints = 90) {
  if (!Array.isArray(coords) || coords.length < 2)
    return null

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

  let minLng = Infinity
  let maxLng = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity

  const points = sampled.map((c) => {
    const [gLng, gLat] = wgs84ToGcj02(c[0], c[1])
    const lng = Number(gLng.toFixed(5))
    const lat = Number(gLat.toFixed(5))
    if (lng < minLng)
      minLng = lng
    if (lng > maxLng)
      maxLng = lng
    if (lat < minLat)
      minLat = lat
    if (lat > maxLat)
      maxLat = lat
    return [lng, lat]
  })

  return {
    center: [
      Number(((minLng + maxLng) / 2).toFixed(5)),
      Number(((minLat + maxLat) / 2).toFixed(5)),
    ],
    bounds: [minLng, minLat, maxLng, maxLat],
    points,
  }
}

export function extractElevationProfile(coords, maxPoints = 24) {
  if (!Array.isArray(coords) || coords.length < 2)
    return []

  const valid = coords.filter(c => typeof c[2] === 'number' && Number.isFinite(c[2]))
  if (valid.length < 2)
    return []

  const sampled = []
  if (valid.length <= maxPoints) {
    sampled.push(...valid)
  }
  else {
    const step = (valid.length - 1) / (maxPoints - 1)
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(valid[Math.round(i * step)])
    }
  }

  return sampled.map(c => Math.round(c[2]))
}
