export default function (eleventyConfig) {
  // https://www.11ty.dev/docs/dev-server/
  eleventyConfig.setServerOptions({
    showAllHosts: true,
    port: 9999,
  })
}
