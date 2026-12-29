# 来源、许可和署名

项目中的原创程序、图标与使用文档采用 [MIT 许可](LICENSE)。将图谱提供给别人时，请一并保留本文件、各项声明和下列源数据的署名。以下内容分别遵循原始许可。

| 内容 | 来源及处理 | 使用条件 |
| --- | --- | --- |
| `vendor/leaflet.js`、`leaflet.css` | [Leaflet 1.9.4](https://leafletjs.com/) · Volodymyr Agafonkin、CloudMade | [BSD 2-Clause 全文](vendor/Leaflet-LICENSE.txt) |
| `data/Coasts.js`、`Boundaries.js`、`Localities.js`、`Physical.js`、`Overview.js` 及部分补充河线 | [Natural Earth](https://www.naturalearthdata.com/) 1∶1000 万数据。裁切、简化、选取标注并补充中文名。[概览生成程序](tools/overview.cjs) | [公共领域声明](https://www.naturalearthdata.com/about/terms-of-use/) |
| `data/Hydro.js` | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。通过 [WaterwayMap](https://waterwaymap.org/river/) 提取，抽稀、按河段选取并校接汇流点。部分河段来自 Natural Earth | 独立衍生数据库按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。[下载数据库](data/Hydro.js) · [源河段清单](tools/inputs.json) · [处理程序](tools/vectors.py) |
| `data/Outlines.js` | Ed Chalstrey、James Bennett，[Cliopatria v0.2.2](https://doi.org/10.5281/zenodo.24518977)，Seshat Global History Databank。选取部分时段与陆上线，裁去证据不足处，简化、合并并附中文标注。[处理程序](tools/frontiers.py) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `data/terrain/*.webp` | [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 高程数值的分层设色和晕渲图。源数据含 GMTED2010、SRTM、ETOPO1 等 | [各来源的完整署名](vendor/Terrain-Credits.txt) · [上游说明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |

图谱中的历史事件、地名和专题界段可在地图详情中追溯依据，链接汇总于 [data/sources.js](data/sources.js)。地图预览图也包含上述地图资料。外部文章、书名、章名和第三方数据的权利归相应权利人所有。

章节导航核对自宋念申《发现东亚》2024 年修订版（新星出版社，ISBN 9787513356183），参见[版本与目录](https://read.douban.com/ebook/471182148/)。这是独立制作的读图辅助工具。时间节点和读图提示由项目整理，不代表作者或出版社的观点。项目未收录书籍正文。
