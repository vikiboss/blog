export function proxyDoubanImg(url: string) {
  const originalUrl = url.replace('doubanio.viki.moe', 'img9.doubanio.com')
  return proxyImg(originalUrl, 'https://movie.douban.com/')
}

export function proxyImg(url: string, referer?: string) {
  if (!url) return ''
  const u = new URL(url)
  const proxied = new URL('https://nettools-img3.oxyry.com/image-proxy')
  proxied.searchParams.set('url', u.toString())
  proxied.searchParams.set('referer', referer ?? u.host)
  return proxied.toString()
}
