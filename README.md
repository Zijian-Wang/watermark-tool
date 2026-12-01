# Watermark / 水印工具

中文优先、可切换英文的照片和 PDF 水印工具。原文件和自定义文字仅在浏览器内处理；无登录、上传、分析脚本或远程字体。应用本身的静态文件由站点提供。

- 默认「仅供租房审核使用」，白色半透明带阴影、左下向右上；默认横向、纵向铺满；可改文字、字号、角度、间距、颜色和不透明度。
- 图片支持浏览器可解码的格式。JPEG 导出 JPEG，其他图片导出 PNG；原像素尺寸保留，超过 32MP 或单边 16,384px 的图片需先缩小。动画图不保留动画，HEIC/RAW 取决于浏览器支持。
- PDF 按照可见页面放置水印，不把原页转成图片。加密 PDF 不支持。水印是新加的覆盖内容，可由 PDF 编辑软件去除；不是涂黑、脱敏或防篡改功能。请在分享前自行遮挡不必要的信息。
- 首次联网打开后点「准备离线使用」，等显示「离线已就绪」后可断网重开。离线资源由浏览器缓存；清理站点数据后需重新准备。文件不会放进离线缓存。

## Development

Node 22+; use `npm ci && npm run build && npm start`. Open `http://127.0.0.1:4178/tools/watermark/`. The build is static and has no backend. To run the browser tests, use an installed Chrome (`CHROME_BIN` to override) or install Playwright Chromium, then run `npm test`.

A push to `main` builds and publishes to GitHub Pages with Actions. All application and offline asset URLs are relative to the project root. The Portfolio links in the standalone navigation are outbound only; the Portfolio site does not link back to the tool. The initial bundle is small; PDF.js, its worker and fallback assets load on demand, or as a single package when users opt into offline use.

Dependencies: Mozilla PDF.js (Apache-2.0) for PDF preview and pdf-lib (MIT) for stamping. The build retains library and resource license notices.
