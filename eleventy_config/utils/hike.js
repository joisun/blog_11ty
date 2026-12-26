import dayjs from 'dayjs'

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
