@echo off
REM 张量空间科技官网启动脚本

echo ==========================================
echo 张量空间科技官网启动脚本
echo ==========================================

REM 检查Python是否安装
python --version >nul 2>&1
if errorlevel 1 (
    echo 错误: 未找到Python，请先安装Python
    pause
    exit /b 1
)

REM 启动服务器
echo 正在启动本地服务器...
python start_server.py

pause