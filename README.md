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

GitHub Pages 部署静态站点。Cloudflare Workers Builds 从根目录的 `wrangler.toml` 构建反向代理和投稿管理 API。主分支推送时，GitHub Actions 运行离线测试和构建检查，避免两个流水线同时发布。若要从 Actions 手动发布，需单独配置 `CF_API_TOKEN` 和 `CLOUDFLARE_ACCOUNT_ID`。也可在仓库根目录登录 Wrangler 后执行 `wrangler deploy`。

曲库索引保存在 Cloudflare D1（绑定 DB），用 `schema.sql` 初始化。新文件存入 KV_LOCK，投稿不会写进 GitHub。浏览器通过 `/api/library` 同步上架记录。原有静态索引用于首次渲染和网络故障时回退。下架在目录中隐藏记录，原仓库的历史文件不受影响。

Worker Secrets 包含 `SUBMIT_PASSWORD`、`ADMIN_PASSWORD` 和独立随机的 `DEVICE_KEY`。管理时需同时提供密码与同值的本地设备文件，凭证不得提交到仓库。每次投稿进入待审核列表。管理员可下载校对、编辑曲名与分区、发布、下架、恢复和查阅日志。未配置投稿时可通过邮件联系站长。

自行部署时需替换 Worker 内的 GitHub 仓库地址、D1 和 KV 绑定、前端 API 地址及域名。测试用例使用内存数据库和模拟文件，在 Node.js 24 或更高版本运行 `node tests/worker.mjs`。

## 第三方资源

读谱组件来自 [alphaTab 1.8.4](https://github.com/CoderLine/alphaTab)。原版脚本、Bravura 字体与 Sonivox 音色库随各自的许可文件存放于 `assets/alphatab/`。曲谱权利归各自权利人所有。
