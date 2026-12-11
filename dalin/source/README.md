# 摩托车架视觉检测工作台

这套源码生成上层目录里的单文件演示页面。它呈现整架工件的外观预标注、模拟连续取景、厂方公开的制造录像和本机录像复核。图中的检测结果使用预先标注的位置。现场录像需要配套的逐帧 JSON。

## 启动本机工作台

使用 Node.js 22.12 或更新版本与 npm。在本目录运行：

```sh
npm ci
npm run dev
```

访问 <http://localhost:5816/screens/inspection>。选择「缺陷视频演练」可播放本地四段 15 秒素材，选择「整架工件」可查看单图结果并导出。浏览器的「现场录像」提供配套 MP4 和标注 JSON 示例，导入录像时两份文件仅在当前页面读取。

「车架制造实拍」使用发布方提供的在线录像。三段制造录像的本机加速服务还需 Python 3.9 或更新版本，仅用 Python 标准库。系统默认使用 macOS / Linux 的 `python3` 或 Windows 的 `python`，可通过环境变量 `PYTHON` 指定解释器。厂方公开源需可通过系统的 HTTPS 配置访问。程序验证源版本及字节范围后在内存里重封装，缓存上限 80 MiB、闲置 30 分钟后释放。可以运行 `python3 tests/check_official_media.py --port 5816` 逐段预热并校验文件摘要。EVST 工位录像在用户点播后才加载官方播放器，第三方网络的可用性会影响点播。

## 重建单文件页面

```sh
npm run build
```

产物为 `../index.html`。克隆仓库后从 `dalin/source/` 运行此命令会重建 `dalin/index.html`。可直接以浏览器打开文件，或按现有仓库导航发布到静态托管。单文件内含可通过「外形参考」打开的车架参考原图、4 张生成工位样张、2 张公开裸车架照片、4 段模拟取景视频、相应封面和带框下载版及人工标注。静态托管与文件版都直接使用内嵌演练素材。厂方视频通过外部原片或官方播放器在线提供。文件协议下的 EVST 工位提供本机工作台和厂方原片链接。

## 目录

- `src/screens/inspection.tsx` 为工作台入口。单图查看、视频播放、时序标注、结果导出及现场录像导入位于 `src/prelabels/`。
- `public/inspection/` 收录页面的内嵌媒体。`src/prelabels/frame.json` 保留公开照片的作者、许可、原始出处和裁切说明。
- `tools/build.mjs` 使用 Vite 构建并内联客户端和本地媒体。`tools/official-media.mjs` 仅在本机 Vite 进程注册固定来源的只读媒体服务。
- `tools/index-official-media.py` 用于维护厂方原片字节索引。日常启动和发布构建直接使用已有索引；重新制作索引需要依法获取同版本片源，并安装 FFmpeg/FFprobe。

版权及来源见 [NOTICE.md](./NOTICE.md)。
