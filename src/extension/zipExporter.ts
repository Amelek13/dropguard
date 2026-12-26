import JSZip from 'jszip';
import type { ExtensionConfig } from '../types';
import { generateExtensionFiles } from './extensionFiles';

function renderIconPng(size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context unavailable'));
      return;
    }

    const r = Math.round(size * 0.22);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#7c3aed');
    grad.addColorStop(1, '#4c1d95');
    ctx.fillStyle = grad;
    ctx.fill();

    // Minimal geometric shield + drop mark
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    const cx = size * 0.5;
    const topY = size * 0.22;
    const botY = size * 0.78;
    const w = size * 0.28;
    ctx.moveTo(cx, topY);
    ctx.quadraticCurveTo(cx + w * 1.15, size * 0.52, cx + w * 0.72, size * 0.68);
    ctx.quadraticCurveTo(cx, botY, cx - w * 0.72, size * 0.68);
    ctx.quadraticCurveTo(cx - w * 1.15, size * 0.52, cx, topY);
    ctx.closePath();
    ctx.fill();

    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to render PNG icon'));
      },
      'image/png'
    );
  });
}

export async function exportExtensionZip(config: ExtensionConfig): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('dropguard-twitch-extension');
  if (!root) throw new Error('Unable to initialize ZIP folder');

  const files = generateExtensionFiles(config);
  for (const file of files) {
    root.file(file.path, file.content);
  }

  const iconsFolder = root.folder('icons');
  if (iconsFolder) {
    const sizes = [16, 48, 128];
    const blobs = await Promise.all(sizes.map((size) => renderIconPng(size)));
    sizes.forEach((size, index) => {
      iconsFolder.file(`icon${size}.png`, blobs[index]);
    });
  }

  const archive = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(archive);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'dropguard-twitch-extension-mv3.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
