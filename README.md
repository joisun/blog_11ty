# less is more

Fork on [11ty-no-style-please](https://github.com/stopnoanime/11ty-no-style-please)

A minimalist blog template for the [eleventy](https://www.11ty.dev/) static site generator.

---

## [我的博客页面](https://sunzy.site/)

# Features

- Simple design
- Fast, minimal amount of CSS to download
- Pre-configured CMS
- Easy to use and deploy
- Better read expreience
- Prepared github workflow action ci
- With Recent Posts, Tags, Archive Pages
- Fully responsive
- Supports Site visit summarize, google analysis
- Giscus

# Usage

Fork -> Clone -> New Post -> Push ->(auto github actions running. Deploying to github page: https://your_github_id_xxx.github.io/blog_11ty/)

---

You can also run eleventy locally and then deploy it manually:

### 1. Clone the repository ( or use it as a template then clone )

`git clone https://github.com/joisun/blog_11ty`

### 2. Install the required packages

`pnpm i`

### 3. Serve the site for local development

`pnpm start`

### 4. Clean cache and re-start

`pnpm run clean`

### 4. Build the site

`pnpm run build`

# Hikes（徒步线路）

徒步线路统一存放在 `src/posts/Hikes/` 下，每条线路一个目录，包含 `index.md` 和可选的 `track.kml` 轨迹文件：

<!-- eslint-skip -->

```text
src/posts/Hikes/
└── 2025-11-10-杭州疯浙线/
    ├── index.md
    └── track.kml
```

### Frontmatter 字段

<!-- eslint-skip -->

```yaml
---
title: 杭州疯浙线
date: '2025-11-10'
layout: map-post.njk
count: 1
location: 杭州临安
distance: 22.5
duration: 13h40m
elevation: 1580
checkins:
  - date: '2025-11-10'
    duration: 13h40m
    steps: 38200
route:
  - 浙西天池
  - 仙人顶
  - 清凉峰
---
```

| 字段 | 说明 |
| --- | --- |
| `layout` | 必填，固定为 `map-post.njk`，页面会按此归入 `/hikes/` 列表 |
| `count` | 打卡次数：`0` 表示收藏/计划线路（卡片轨迹显示虚线，不计入累计统计）；`1` 表示已走过；`>= 2` 表示多刷（显示 `×N`）。省略时默认按 `1` 处理；若填写了 `checkins`，会自动以 `checkins` 条数为准 |
| `checkins` | 可选，多刷打卡记录数组，按日期倒序展示在详情页；每项支持 `date`（日期，可选）、`duration`（运动耗时，可选）、`steps`（步数，可选），也可简写为日期字符串。列表页会自动取最近一次有日期的打卡记录并按此排序 |
| `location` | 地区名称，列表页与足迹地图会自动按此聚合筛选；跨省线路推荐写成 `云南·迪庆` 或额外指定 `province: 云南`，超过 1 个省份时会自动启用「省 → 地区」两级筛选与全国聚合视图 |
| `distance` / `elevation` / `duration` | 距离（km）、累计爬升（m）、耗时，用于排序和顶部累计统计（按 `count` 累加） |
| `route` | 途经点数组，卡片与详情页标题下方展示 |

### 引用 KML 轨迹

在 `index.md` 正文中使用 `map` 代码块指定同目录下的 KML 文件，构建时会自动生成列表页轨迹预览 SVG 并在详情页渲染交互地图：

<!-- eslint-skip -->

````markdown
```map
track.kml
```
````

# Configuration

All configuration files are located in the `_data` folder and are in `json` format.
Here I describe what each field means:

### - site.json

<!-- eslint-skip -->

```
title: default page title
description: global page description
language: HTML language value
back_home_text: text to show on "back home" button on every post
url: site url, used in Netlify CMS
google_analytics_id: "G-xxxxxx" , google analysis support id

```

### - homepage.json

<!-- eslint-skip -->

```
title: homepage title
subtitle: text to show under homepage title
menu: The menu object, configures how the menu looks
```

#### - The menu object

It should be an array of entires, each entry has the following parameters:

<!-- eslint-skip -->

```
title: entry title
url: if set, the entry is a link pointing to this url
folder_name: accepts a string, if set, the entry will show a nested list of all posts with the tag that folder_name is set to
entries: an nested array of entries with the same available parameters
```

For example use, look at the default menu object

<!-- eslint-skip -->

```json
"category": [
    {
        "title": "read more here",
        "entries": [
            {
                "title": "github",
                "url": "http://github.com/stopnoanime/11ty-no-style-please"
            }
        ]
    },
    {
        "title": "all posts with the 'post' tag",
        "folder_name": "post"
    }
]
```

#### - The footer object

<!-- eslint-skip -->

```json
  "footer": {
    "desc": "",
    "subdesc": "",
    "logo": "",
    "navs": [
      {
        "title": "xxxx",
        "url": "#"
      }
    ],
    "links": [
      {
        "title": "xxxx",
        "url": "https://xxxxx",
        "iconPath": "M12 2A10 ...."
      },
      {
        "title": "xxxx",
        "url": "https://xxxx",
        "iconPath": "M12 2A10 ....."
      }
    ]
  }
```

### More

build:

<!-- eslint-skip -->

```bash
    "build": "env NODE_ENV=production SITE_PREFIX=blog_11ty npx @11ty/eleventy --pathprefix 'blog_11ty'",
```

`SITE_PREFIX` 是用于 markdown-it-eleventy-img 这个插件，重写 图片路径的， `pathprefix` 是eleventy 的一个参数，用于定义路由根路径， 它会影响 njk 模板中的url 变量。
如果不单独定义 `SITE_PREFIX` 这个变量，那么图片在 dev 环境可以预览， 但是生产环境下，路径就是错的，需要加一个前缀。

注意： 资源引用路劲中不要使用中文字符，很可能会解析错误！

如果你需要支持 Giscus 评论系统， 你需要修改 \_includes/post.njk 中的

<!-- eslint-skip -->

```
{# giscus 评论系统 #}
<script src="https://giscus.app/client.js"
        data-repo="joisun/blog_11ty"
        data-repo-id="xxxx"
        data-category="General"
        data-category-id="xxxx"
        data-mapping="pathname"
        data-strict="0"
        data-reactions-enabled="1"
        data-input-position="top"
        data-theme="noborder_light"
        data-lang="zh-CN"
        crossorigin="anonymous"
        async>
</script>
```

为你自己的 giscus [文档](https://giscus.app/zh-CN)
