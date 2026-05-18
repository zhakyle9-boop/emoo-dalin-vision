#!/usr/bin/env python3
"""
张量空间科技官网启动脚本
用于启动本地开发服务器
"""

import http.server
import socketserver
import webbrowser
import os
import sys

# 设置端口号
PORT = 8000

# 获取当前脚本所在目录
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class MyHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)
    
    def end_headers(self):
        # 添加CORS头，方便开发
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()

def main():
    # 检查端口是否被占用
    import socket
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    result = sock.connect_ex(('localhost', PORT))
    sock.close()
    
    if result == 0:
        print(f"端口 {PORT} 已被占用，尝试使用端口 {PORT + 1}")
        PORT_NEW = PORT + 1
    else:
        PORT_NEW = PORT
    
    # 启动服务器
    with socketserver.TCPServer(("", PORT_NEW), MyHandler) as httpd:
        print(f"=" * 50)
        print(f"张量空间科技官网已启动")
        print(f"=" * 50)
        print(f"本地访问地址: http://localhost:{PORT_NEW}")
        print(f"按 Ctrl+C 停止服务器")
        print(f"=" * 50)
        
        # 自动打开浏览器
        try:
            webbrowser.open(f"http://localhost:{PORT_NEW}")
            print("正在打开浏览器...")
        except:
            print("无法自动打开浏览器，请手动访问上述地址")
        
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务器已停止")
            httpd.shutdown()

if __name__ == "__main__":
    main()