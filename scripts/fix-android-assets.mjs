import { mkdir, writeFile } from 'node:fs/promises';

const adaptiveIcon = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;

const dir = 'android/app/src/main/res/mipmap-anydpi-v26';
await mkdir(dir, { recursive: true });
await writeFile(`${dir}/ic_launcher.xml`, adaptiveIcon);
await writeFile(`${dir}/ic_launcher_round.xml`, adaptiveIcon);

console.log('Fixed Android adaptive icon XML.');
