import React from 'react';
// 构建期由 scripts/build-client.mjs 先用 Tailwind 生成（esbuild text loader 内联为字符串）。
import tailwindCss from './styles/generated.css';

// Tailwind utilities 注入点：必须排在 WorkbenchStyles / LaepStyles 之后渲染，
// 让工具类在相同特异性下覆盖迁移期的存量语义类。
export function TailwindStyles() {
    return <style>{tailwindCss}</style>;
}
