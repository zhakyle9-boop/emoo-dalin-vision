# 张量空间科技官网

这是一个基于HTML5、CSS3和JavaScript构建的现代化公司官网，用于展示张量空间科技（Tensor Space）的企业智能化解决方案。

## 大林摩托车架视觉检测

[在线工作台](https://zhakyle9-boop.github.io/emoo-dalin-vision/dalin/) · [演示文件](dalin/index.html) · [运行与构建说明](dalin/README.md)

## 项目结构

```
project1/
├── index.html          # 首页
├── about.html          # 关于我们
├── products.html       # 产品服务
├── solutions.html      # 解决方案
├── contact.html        # 联系我们
├── css/
│   └── style.css       # 样式文件
├── js/
│   └── main.js         # JavaScript文件
├── favicon.svg         # 网站图标
└── README.md           # 项目说明
```

## 功能特性

### 页面内容
1. **首页** - 公司介绍、核心产品、团队简介、客户案例
2. **关于我们** - 公司详细介绍、团队成员介绍、服务客户
3. **产品服务** - EMOOSearch产品详细介绍、核心功能、技术架构
4. **解决方案** - 企业AI落地步骤、行业案例、现状分析
5. **联系我们** - 联系方式、联系表单、常见问题

### 设计特点
- 现代化响应式设计，支持移动端适配
- 科技感十足的蓝色系主色调
- 平滑的页面过渡和动画效果
- 清晰的导航结构和用户交互

### 技术栈
- HTML5 语义化标签
- CSS3 Flexbox/Grid布局
- CSS3 动画和过渡效果
- JavaScript ES6+
- Font Awesome 图标库
- Google Fonts 字体

## 运行方式

### 方法一：直接打开
1. 在文件管理器中找到项目文件夹
2. 双击 `index.html` 文件即可在浏览器中打开

### 方法二：使用本地服务器（推荐）
1. 安装Python（如果尚未安装）
2. 在项目目录中打开终端/命令行
3. 运行以下命令启动本地服务器：
   ```bash
   # Python 3
   python -m http.server 8000
   
   # 或者使用Node.js（如果已安装）
   npx serve .
   ```
4. 在浏览器中访问 `http://localhost:8000`

### 方法三：使用VS Code Live Server扩展
1. 在VS Code中安装Live Server扩展
2. 右键点击 `index.html` 文件
3. 选择"Open with Live Server"

## 自定义修改

### 修改内容
- 所有文本内容都在HTML文件中，可以直接编辑
- 图片和图标可以在相应位置替换
- 联系方式信息在 `contact.html` 中修改

### 修改样式
- 颜色主题在 `css/style.css` 的 `:root` 部分修改
- 布局和间距可以在相应的CSS类中调整
- 动画效果在CSS和JS文件中修改

### 添加新页面
1. 复制现有HTML文件作为模板
2. 修改页面标题和内容
3. 在导航栏中添加新页面链接
4. 更新页脚中的链接

## 浏览器兼容性

- Chrome 60+
- Firefox 55+
- Safari 12+
- Edge 79+

## 注意事项

1. 所有页面都使用了相对路径，确保文件结构保持完整
2. 外部资源（Font Awesome、Google Fonts）需要网络连接
3. 联系表单目前只是前端展示，需要后端支持才能实际发送邮件
4. 建议使用现代浏览器以获得最佳体验

## 联系方式

如有任何问题或建议，请联系：
- 邮箱：contact@tensorspace.com
- 地址：海安高新区星安智海OPC社区

---

© 2026 张量空间科技 Tensor Space. All rights reserved.
