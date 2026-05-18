#!/bin/bash

# 张量空间科技官网启动脚本

echo "=========================================="
echo "张量空间科技官网启动脚本"
echo "=========================================="

# 检查Python是否安装
if ! command -v python3 &> /dev/null; then
    echo "错误: 未找到Python3，请先安装Python3"
    exit 1
fi

# 启动服务器
echo "正在启动本地服务器..."
python3 start_server.py