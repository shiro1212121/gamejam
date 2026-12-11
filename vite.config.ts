import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const entry = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// base: './' 让构建产物可以直接扔到任意静态托管路径（jam 提交用）
// 双入口：游戏 index.html + 可视化配置台 editor/index.html
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5173 },
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: {
      input: { main: entry('./index.html'), editor: entry('./editor/index.html') },
    },
  },
});
