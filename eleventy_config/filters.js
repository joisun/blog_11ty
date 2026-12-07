import dayjs from 'dayjs'
import readingTime from 'reading-time'

export default function (eleventyConfig) {
  // Filters
  eleventyConfig.addFilter('formatDate', (dateObj) => {
    return dayjs(dateObj).format('MMM DD, YYYY')
  })

  // 标准 ISO 日期格式，供 <time datetime="..."> 使用
  eleventyConfig.addFilter('isoDate', (dateObj) => {
    return dayjs(dateObj).format('YYYY-MM-DD')
  })

  // 通用日期格式化
  eleventyConfig.addFilter('date', (dateObj, format) => {
    return dayjs(dateObj).format(format)
  })

  eleventyConfig.addFilter('readingTime', (content) => {
    if (!content)
      return '0 min read'
      // Adjust speed for Chinese/Technical content (default is 200)
    const stats = readingTime(content, { wordsPerMinute: 220 })
    return stats.text // returns "X min read"
  })

  eleventyConfig.addFilter('currentYear', () => {
    return new Date().getFullYear()
  })

  // console.log filter
  eleventyConfig.addFilter('log', (value) => {
    console.warn('\n\n\n↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓COBSOLE_LOG_FILTER↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓\n', value, '\n↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑COBSOLE_LOG_FILTER↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑\n\n\n')
  })
}
