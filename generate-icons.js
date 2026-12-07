const sharp = require('../nesora/node_modules/sharp');
const path = require('path');
const fs = require('fs');

async function run() {
  const sourcePath = path.resolve(__dirname, '../nesora/public/icons.png');
  const imagesDir = path.resolve(__dirname, './assets/images');

  console.log('Reading source icon from:', sourcePath);
  const rawSource = fs.readFileSync(sourcePath);

  // 1. Cleanly isolate the terracotta Nesora mark and remove any dark/white border bars
  const { data, info } = await sharp(rawSource)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cleaned = Buffer.from(data);
  for (let i = 0; i < cleaned.length; i += 4) {
    const r = cleaned[i];
    const g = cleaned[i + 1];
    const b = cleaned[i + 2];
    const a = cleaned[i + 3];

    // Keep only warm terracotta/orange pixels (remove dark/black bars, pure white/gray background, and noise).
    const isNeutral = Math.abs(r - g) < 12 && Math.abs(g - b) < 12;
    const isWhite = r > 235 && g > 235 && b > 235;
    if (a < 30 || isNeutral || isWhite || r < 55 || r <= g) {
      cleaned[i] = 0;
      cleaned[i + 1] = 0;
      cleaned[i + 2] = 0;
      cleaned[i + 3] = 0;
    }
  }

  // Auto-trim transparent margins so the mark is perfectly centered with no border artifacts
  const cleanBuffer = await sharp(cleaned, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .trim({ threshold: 10 })
    .png()
    .toBuffer();

  const trimmedMeta = await sharp(cleanBuffer).metadata();
  console.log('Clean mark dimensions:', trimmedMeta.width, 'x', trimmedMeta.height);

  // Crisp light background (#FFFFFF)
  const LIGHT_BG = { r: 255, g: 255, b: 255, alpha: 1 };

  // 2. Main App Icon (1024x1024, solid white background, mark centered at 640x640)
  const mark1024 = await sharp(cleanBuffer)
    .resize(640, 640, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .toBuffer();

  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: LIGHT_BG },
  })
    .composite([{ input: mark1024, gravity: 'center' }])
    .flatten({ background: '#ffffff' })
    .png()
    .toFile(path.join(imagesDir, 'icon.png'));
  console.log('Generated icon.png (1024x1024, #ffffff)');

  // 3. Android Adaptive Foreground (1024x1024, transparent, mark centered inside 60% safe zone = 560px)
  const markAdaptive = await sharp(cleanBuffer)
    .resize(560, 560, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .toBuffer();

  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: markAdaptive, gravity: 'center' }])
    .png()
    .toFile(path.join(imagesDir, 'android-icon-foreground.png'));
  console.log('Generated android-icon-foreground.png (1024x1024)');

  // 4. Android Adaptive Background (1024x1024 solid #ffffff)
  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: LIGHT_BG },
  })
    .flatten({ background: '#ffffff' })
    .png()
    .toFile(path.join(imagesDir, 'android-icon-background.png'));
  console.log('Generated android-icon-background.png (1024x1024, #ffffff)');

  // 5. Splash Icon (512x512, transparent, mark centered at 340x340)
  const splashMark = await sharp(cleanBuffer)
    .resize(340, 340, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .toBuffer();

  await sharp({
    create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: splashMark, gravity: 'center' }])
    .png()
    .toFile(path.join(imagesDir, 'splash-icon.png'));
  console.log('Generated splash-icon.png (512x512)');

  // 6. Web/App light icon (512x512 solid #ffffff) -> nesora-app/assets/images/icons.png & nesora/public/icons.png
  const mark512 = await sharp(cleanBuffer)
    .resize(340, 340, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .toBuffer();

  const lightIcon512 = await sharp({
    create: { width: 512, height: 512, channels: 4, background: LIGHT_BG },
  })
    .composite([{ input: mark512, gravity: 'center' }])
    .flatten({ background: '#ffffff' })
    .png()
    .toBuffer();

  fs.writeFileSync(path.join(imagesDir, 'icons.png'), lightIcon512);
  fs.writeFileSync(sourcePath, lightIcon512);
  console.log('Updated icons.png (512x512, #ffffff) in both mobile and web');

  // 7. Favicon (48x48 on #ffffff)
  const mark48 = await sharp(cleanBuffer)
    .resize(34, 34, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .toBuffer();

  await sharp({
    create: { width: 48, height: 48, channels: 4, background: LIGHT_BG },
  })
    .composite([{ input: mark48, gravity: 'center' }])
    .flatten({ background: '#ffffff' })
    .png()
    .toFile(path.join(imagesDir, 'favicon.png'));
  console.log('Generated favicon.png (48x48, #ffffff)');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
