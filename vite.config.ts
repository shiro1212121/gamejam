import { defineConfig } from 'vite';

// base: './' 让构建产物可以直接扔到任意静态托管路径（jam 提交用）
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5173 },
  build: { target: 'es2022', outDir: 'dist' },
});
