# 素材与代码依赖

工作台内的车架外形参考图由委托方提供并确认可公开展示。四张工位样张以该参考图为依据生成，相关场景元数据保留原生成提示词。本演示包含 EMOO 制作的四张 AI 整架工位样张、基于这四张图模拟取景的四段演练视频，以及 EMOO 的人工预标注和观察时序。视频目录的无框版、带框版和封面均来自生成样张。EMOO 标识用于本演示的来源识别。代码依赖与第三方资料各自采用下列许可或使用条款。

| 公开照片 | 作者与许可 | 本演示的处理 |
| --- | --- | --- |
| [RGV Frame with GSXR shock](https://commons.wikimedia.org/wiki/File:RGV_Frame_with_GSXR_shock_(3639725912).jpg) | Andrew Napier，[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | 裁切、缩放并标出连接板和横撑观察点。 |
| [Welding Motorcycle Frame](https://commons.wikimedia.org/wiki/File:Welding_Motorcycle_Frame_(1025121815).jpg) | Chris Yarzab，[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | 以原幅展示并标出工位观察点。 |

- 宁波 Tower Industry 的三个 15 秒制造片段由发布方提供在线播放。随源码提供时码、字节索引与观察框，影片权利归原作者。[厂方原页](https://www.motorcycle-frames.com/Video/index.html)
- EVST ROBOT 焊接工位使用官方播放器，按需连接。川崎重工焊道偏移案例链接到独立报告图 5。[EVST 工位原页](https://www.evsrobot.com/motorcycle-frame-welding-robot-two-fixture-tables.html) · [EVST 使用条款](https://www.evsrobot.com/terms-of-use) · [川崎报告](https://global.kawasaki.com/en/corp/rd/magazine/184/pdf/n184en07.pdf#page=4) · [川崎网站条款](https://global.kawasaki.com/en/site_policy/)
- React、React DOM、Scheduler 与 Phosphor Icons React 采用 MIT 许可。完整声明在各 npm 包的 LICENSE 文件中，构建时同步嵌入单文件页面的 source-notices 节点。Vite 与 TypeScript 是开发工具，其分发包附有各自的许可。
