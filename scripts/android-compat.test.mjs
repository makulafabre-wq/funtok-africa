import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileAndroidCss } from './android-css.mjs';
import { androidVariables, androidBridgeSource } from './prepare-android.mjs';
import { packageApk } from './package-apk.mjs';

test('successful Android builds publish Streamy.apk as the latest GitHub release', async () => {
  const workflow = await readFile(new URL('../.github/workflows/build-apk.yml', import.meta.url), 'utf8');
  assert.match(workflow, /contents: write/);
  assert.match(workflow, /cp android\/app\/build\/outputs\/apk\/debug\/app-debug\.apk android\/app\/build\/outputs\/apk\/debug\/Streamy\.apk/);
  assert.match(workflow, /GH_TOKEN: \$\{\{ github.token \}\}/);
  assert.match(workflow, /gh release create "\$tag"/);
  assert.match(workflow, /--latest/);
  assert.ok(workflow.indexOf('Publish latest Streamy Android download') > workflow.indexOf('./gradlew assembleDebug'));
  assert.match(workflow, /appId: "com.funtok.app"/);
});

test('Android 7 is the minimum install target (API 24)', () => {
  assert.equal(androidVariables('ext { minSdkVersion = 23 }'), 'ext { minSdkVersion = 24 }');
  assert.throws(() => androidVariables('ext {}'));
});
test('original Android 7 WebView (Chrome 51) passes the transpiled bridge guard', () => {
  assert.equal(androidBridgeSource('public static final int MINIMUM_ANDROID_WEBVIEW_VERSION = 55;'), 'public static final int MINIMUM_ANDROID_WEBVIEW_VERSION = 51;');
  assert.throws(() => androidBridgeSource('unknown bridge'));
});
test('APK CSS compiler flattens layers and lowers unsupported syntax', async () => {
  const css = await compileAndroidCss('@property --tw-x { syntax:"*"; initial-value:0; inherits:false } @layer base { :root { --primary:oklch(0.645 0.236 14.5) } } @layer utilities { .test:where(.active) {color:var(--primary);height:100dvh;padding:env(safe-area-inset-top); translate:0 50%;} }');
  assert.equal(/@layer|@property|oklch\(|:where\(|\d+dvh|\benv\(/.test(css), false);
  assert.match(css, /height:\s*100vh/);
  assert.match(css, /transform:\s*translate\(0,50%\)/);
});
test('packaging uses only local SPA assets with a legacy bootstrap', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'funtok-apk-'));
  const source = path.join(dir, 'client'), target = path.join(dir, 'apk');
  try {
    await mkdir(path.join(source, 'assets'), { recursive: true });
    await writeFile(path.join(source, '_shell.html'), '<html><head></head><body><script>window.test=()=>true;</script><script type="module" src="/assets/client-modern.js"></script></body></html>');
    await writeFile(path.join(source, 'native-modern-entries.json'), JSON.stringify([{ file:'assets/client-modern.js', facade:'client' }]));
    await writeFile(path.join(source, 'native-legacy-entries.json'), JSON.stringify([{ file:'assets/client-legacy-test.js', facade:'client' }]));
    await writeFile(path.join(source, 'assets/client-legacy-test.js'), 'System.register([],function(){return {execute:function(){}};});');
    await writeFile(path.join(source, 'assets/polyfills-legacy-test.js'), 'window.System={import:function(){}};');
    await packageApk(source, target);
    const html = await readFile(path.join(target, 'index.html'), 'utf8');
    assert.match(html, /System.import\('\/assets\/client-legacy-test.js'\)/);
    assert.equal(html.includes('type="module"'), false);
    assert.equal(await readFile(path.join(target, 'chat/index.html'), 'utf8'), html);
    assert.ok(html.indexOf('polyfills-legacy-test.js') < html.indexOf('window.test'));
  } finally { await rm(dir, { recursive:true, force:true }); }
});
