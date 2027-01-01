# fw 吉他谱

[打开曲库](https://fwjita.de5.net/) · [GitHub Pages](https://cleanwrite.github.io/fwjita-share/) · [反馈问题](https://github.com/cleanwrite/fwjita-share/issues)

浏览器里的吉他练习室。按下 `/` 搜索曲名、分类和贡献者，还能按文件类型筛选。收藏和最近打开的 30 份曲谱保存在当前浏览器中。

![吉他插画](assets/guitar-small.webp)

- **本地读谱** 支持 Guitar Pro、PDF 和图片。选择文件后仅在本地读取。投稿是独立操作。
- **读谱器** 首次打开 GP 文件时再加载 alphaTab，支持切换显示音轨和调速。PDF 预览取决于浏览器，手机上也可单独打开。
- **练习室** 包含 24 种和弦指法、24 组手指练习、带重拍的节拍器和点击测速。切出页面后停止节拍。
- **曲谱来源** 现有曲库和社区投稿。请仅提交原创或已获授权的文件。版权问题请联系站点页脚邮箱。

## 开发和部署

在仓库根目录运行 `python -m http.server 8000`，然后访问 `http://localhost:8000`。静态界面使用原生 HTML、CSS 和 JavaScript，无需打包。索引为 `assets/js/tabs-data.js`，路径相对于仓库根目录。只改界面时可用 Git 稀疏检出跳过 `assets/tabs`。

GitHub Pages 部署静态站点。Worker 负责反向代理和投稿管理，配置在 `fwjita-worker/wrangler.toml`。部署流水线使用 GitHub Actions 的 `CF_API_TOKEN`，多账户时另设 `CLOUDFLARE_ACCOUNT_ID`。运行时在 Cloudflare Worker 的 Secrets 中分别配置 `GITHUB_TOKEN`、`SUBMIT_PASSWORD` 和 `ADMIN_PASSWORD`。管理接口只接受独立的管理密码。不要将凭据写入源码。

自行部署时需替换 Worker 内的 GitHub 仓库地址、KV 绑定和 `assets/js/community.js` 内的 API 地址。测试用例使用模拟数据，在 Node.js 24 或更高版本运行 `node tests/worker.mjs`。

## 第三方资源

读谱组件来自 [alphaTab 1.8.4](https://github.com/CoderLine/alphaTab)。原版脚本、Bravura 字体与 Sonivox 音色库随各自的许可文件存放于 `assets/alphatab/`。曲谱权利归各自权利人所有。
