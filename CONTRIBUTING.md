# 如何参与

## 纠正一处错误

在 Issues 中提供可复现的例子。地名请附旧称、今名和坐标，事件请附时间、原始文献或研究出处，边界请注明条约文字、勘界情况和说明适用的地图尺度。涉及笔记时请使用虚构例子，避免上传自己的 JSON 备份。

## 修改数据或程序

1. 先读[使用与维护](使用与维护.md)，了解各文件的含义。手工资料优先放在 `data/sources.js`、`gazetteer.js`、`history.js`、`actors.js` 或 `frontiers.js`。生成的地理文件请附上来源、许可、版本和处理方法。
2. 用起止年限定历史记录。注明政权中心、直接统治、军事据点、活动范围与关系的区别。边界存在分歧时，请保留不同判断的依据，允许留白。
3. 替换源数据后按[重建说明](使用与维护.md)刷新对应概览文件。从项目根目录运行 `node tools/overview.cjs --check` 和 `node tools/catalogue.cjs`。它们检查概览、主要河道与汇口、地名别称、年代、参考资料键、地图文件和分享参数。自动检查只覆盖结构与部分已知事实。
4. 打开 `index.html`，检查 1636 年首屏、黑龙江水系、1860 年分屏和笔记导入导出。修改界面时同时测试手机竖屏与横屏，特别注意键盘出现后能否保存和切换地点。
5. 提交前检查文件清单，排除本地路径、笔记、访问凭据和下载缓存。请勿提交书籍正文或未明确允许再分发的底图。

## 可选的持续集成

[GitHub Actions 示例](docs/check.yml.example)可以在推送和提交拉取请求时检查脚本语法及目录数据。默认使用本地检查。维护者可在有工作流写入权限时将示例复制为 `.github/workflows/check.yml`，按需要启用。

## 发布

本仓库从 `main` 分支根目录发布静态站点，`.nojekyll` 保留原始文件。若自行部署到其他地址，请同时修改 `app/share.js` 的 `site`、`repo` 和文档中的链接。

发布新版本时先在干净的提交上检查，再制作独立离线包。以下命令只打包已提交的运行文件、署名、说明和数据工具。

```sh
node tools/overview.cjs --check
node tools/catalogue.cjs
git archive --format=zip --prefix=east-asia-atlas/ --output=../east-asia-atlas-offline.zip HEAD -- index.html app data vendor tools LICENSE NOTICE.md 使用与维护.md
```

解压后断网打开首页检查。将 `east-asia-atlas-offline.zip` 附到对应的 GitHub Release，并保持这个文件名，方便「分享」里的下载链接指向最新版本。
