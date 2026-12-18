import { mkdir, writeFile } from 'node:fs/promises';

const adaptiveIcon = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;

const launcherBackground = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#000000</color>
</resources>
`;

const dir = 'android/app/src/main/res/mipmap-anydpi-v26';
await mkdir(dir, { recursive: true });
await writeFile(`${dir}/ic_launcher.xml`, adaptiveIcon);
await writeFile(`${dir}/ic_launcher_round.xml`, adaptiveIcon);
await writeFile('android/app/src/main/res/values/ic_launcher_background.xml', launcherBackground);

console.log('Fixed Android adaptive icon XML and background colour.');
