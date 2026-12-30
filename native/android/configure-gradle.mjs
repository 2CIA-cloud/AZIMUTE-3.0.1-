import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRootDir = path.resolve(__dirname, '..', '..');

const VERSION_COMMENT = '// Versionamento AZIMUTE: incremente VERSION_CODE (+1) e VERSION_NAME em native/android/version.properties';
const KEYSTORE_LOADER_MARKER = '// === AZIMUTE KEYSTORE PROPERTIES (sem senhas expostas no build.gradle) ===';

/**
 * Faz o parse de um arquivo .properties simples (chave=valor, ignorando comentarios # e !).
 * @param {string} rawText
 * @returns {Record<string, string>}
 */
export function parsePropertiesFile(rawText) {
  const out = {};
  for (const rawLine of String(rawText || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (key) out[key] = val;
  }
  return out;
}

/**
 * Valida e normaliza as configuracoes de versao Android lidas de native/android/version.properties.
 * @param {Record<string, string>} props
 * @param {string} [expectedAppId]
 */
export function validateVersionConfig(props, expectedAppId = 'br.com.azimute.app') {
  const applicationId = String(props?.APPLICATION_ID || expectedAppId).trim();
  if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(applicationId)) {
    throw new Error(`APPLICATION_ID invalido em version.properties: "${applicationId}"`);
  }
  if (expectedAppId && applicationId !== expectedAppId) {
    throw new Error(`APPLICATION_ID (${applicationId}) diverge do appId em capacitor.config.json (${expectedAppId})`);
  }
  const versionCode = Number(props?.VERSION_CODE);
  if (!Number.isInteger(versionCode) || versionCode < 1) {
    throw new Error(`VERSION_CODE deve ser inteiro positivo em version.properties (recebido: "${props?.VERSION_CODE}")`);
  }
  const versionName = String(props?.VERSION_NAME || '').trim();
  if (!versionName) {
    throw new Error('VERSION_NAME nao pode ser vazio em version.properties');
  }
  return { applicationId, versionCode, versionName };
}

function ensureAndroidDependencies(gradleText) {
  let out = gradleText;
  const requiredDeps = [
    "implementation 'com.google.mlkit:text-recognition:16.0.1'",
    "implementation 'com.google.mlkit:barcode-scanning:17.3.0'",
    "implementation 'androidx.browser:browser:1.8.0'",
    "implementation 'com.google.android.gms:play-services-location:21.3.0'"
  ];
  const missing = requiredDeps.filter((dep) => {
    const artifact = dep.match(/'([^']+):[^']+'/)?.[1] || dep;
    return !out.includes(artifact);
  });
  if (missing.length > 0) {
    out = out.replace(
      /dependencies\s*\{/,
      `dependencies {\n    ${missing.join('\n    ')}`
    );
  }
  return out;
}

/**
 * Configura android/app/build.gradle de forma idempotente para:
 * - ler credenciais locais de android/keystore.properties (e override via -Paz.signing.* no CI);
 * - configurar signingConfigs.release e aplica-lo ao buildTypes.release;
 * - manter applicationId fixo e atualizar versionCode / versionName.
 * @param {string} gradleSrc
 * @param {{ applicationId: string, versionCode: number, versionName: string }} versionCfg
 * @returns {string}
 */
export function patchAppBuildGradle(gradleSrc, versionCfg) {
  let gradle = String(gradleSrc || '');

  // 1. Bloco de leitura de android/keystore.properties no topo (antes de android {)
  if (!gradle.includes('azKeystorePropertiesFile')) {
    const loaderBlock = [
      KEYSTORE_LOADER_MARKER,
      'def azKeystorePropertiesFile = rootProject.file("keystore.properties")',
      'def azKeystoreProperties = new Properties()',
      'if (azKeystorePropertiesFile.exists()) {',
      '    azKeystorePropertiesFile.withInputStream { stream ->',
      '        azKeystoreProperties.load(stream)',
      '    }',
      '}',
      '',
      'android {'
    ].join('\n');
    if (!/\bandroid\s*\{/.test(gradle)) {
      throw new Error('Bloco "android {" nao encontrado em android/app/build.gradle');
    }
    gradle = gradle.replace(/\bandroid\s*\{/, loaderBlock);
  }

  // 2. applicationId fixo + versionCode + versionName em defaultConfig
  if (!/^\s*applicationId\s*(?:=\s*)?["'][^"']+["']/m.test(gradle)) {
    throw new Error('applicationId nao encontrado em android/app/build.gradle');
  }
  gradle = gradle.replace(
    /^([ \t]*applicationId\s*(?:=\s*)?)["'][^"']+["'][^\r\n]*/m,
    `$1"${versionCfg.applicationId}"`
  );

  gradle = gradle.replace(
    new RegExp(`^[ \\t]*${VERSION_COMMENT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\r?\\n`, 'gm'),
    ''
  );
  if (!/^\s*versionCode\s*(?:=\s*)?\d+/m.test(gradle)) {
    throw new Error('versionCode nao encontrado em android/app/build.gradle');
  }
  gradle = gradle.replace(
    /^([ \t]*)(versionCode\s*(?:=\s*)?)\d+[^\r\n]*/m,
    `$1${VERSION_COMMENT}\n$1$2${versionCfg.versionCode}`
  );

  if (!/^\s*versionName\s*(?:=\s*)?["'][^"']*["']/m.test(gradle)) {
    throw new Error('versionName nao encontrado em android/app/build.gradle');
  }
  gradle = gradle.replace(
    /^([ \t]*versionName\s*(?:=\s*)?)["'][^"']*["'][^\r\n]*/m,
    `$1"${versionCfg.versionName}"`
  );

  // 3. Aplicacao de signingConfig em buildTypes.release (antes de inserir signingConfigs.release para evitar match ambíguo)
  if (!gradle.includes('signingConfig signingConfigs.release')) {
    const buildTypesReleaseRe = /(\bbuildTypes\s*\{[\s\S]*?\brelease\s*\{)/;
    if (!buildTypesReleaseRe.test(gradle)) {
      throw new Error('Bloco buildTypes.release nao encontrado em android/app/build.gradle');
    }
    gradle = gradle.replace(
      buildTypesReleaseRe,
      '$1\n            if (project.findProperty("az.signing.store.file") || (azKeystorePropertiesFile.exists() && azKeystoreProperties.getProperty("storeFile"))) {\n                signingConfig signingConfigs.release\n            }'
    );
  }

  // 4. Definicao de signingConfigs.release antes de buildTypes
  if (!/\bsigningConfigs\s*\{/.test(gradle)) {
    const signCfgBlock = [
      '    signingConfigs {',
      '        release {',
      '            def ciStoreFile = project.findProperty("az.signing.store.file")',
      '            if (ciStoreFile) {',
      '                storeFile rootProject.file(ciStoreFile)',
      '                storePassword project.findProperty("az.signing.store.password")',
      '                keyAlias project.findProperty("az.signing.key.alias")',
      '                keyPassword project.findProperty("az.signing.key.password")',
      '            } else if (azKeystorePropertiesFile.exists() && azKeystoreProperties.getProperty("storeFile")) {',
      '                storeFile rootProject.file(azKeystoreProperties.getProperty("storeFile").trim())',
      '                storePassword azKeystoreProperties.getProperty("storePassword")?.trim()',
      '                keyAlias azKeystoreProperties.getProperty("keyAlias")?.trim()',
      '                keyPassword (azKeystoreProperties.getProperty("keyPassword")?.trim() ?: azKeystoreProperties.getProperty("storePassword")?.trim())',
      '            }',
      '        }',
      '    }',
      '    buildTypes {'
    ].join('\n');
    gradle = gradle.replace(/^([ \t]*)buildTypes\s*\{/m, signCfgBlock);
  }

  // 5. Dependencias nativas (ML Kit + Custom Tabs)
  gradle = ensureAndroidDependencies(gradle);
  return gradle;
}

function copyDirRecursive(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

/**
 * Aplica version.properties, keystore.properties loader, .gitignore e keystore.properties.example na pasta android/.
 */
export function configureAndroidProject({ rootDir = defaultRootDir, syncNative = false } = {}) {
  const androidDir = path.join(rootDir, 'android');
  const gradlePath = path.join(androidDir, 'app', 'build.gradle');
  if (!fs.existsSync(gradlePath)) {
    throw new Error(
      'Pasta android/app/build.gradle ainda nao existe neste workspace. ' +
      'No fluxo atual, ela e gerada via `npx cap add android` (local ou no GitHub Actions).'
    );
  }

  const capCfgPath = path.join(rootDir, 'capacitor.config.json');
  const capCfg = fs.existsSync(capCfgPath) ? JSON.parse(fs.readFileSync(capCfgPath, 'utf8')) : {};
  const versionJsonPath = path.join(rootDir, 'www', 'data', 'version.json');
  const versionPropsPath = path.join(rootDir, 'native', 'android', 'version.properties');
  let rawProps = fs.existsSync(versionPropsPath)
    ? parsePropertiesFile(fs.readFileSync(versionPropsPath, 'utf8'))
    : {};
  if (fs.existsSync(versionJsonPath)) {
    try {
      const vj = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
      if (vj && vj.versionCode) rawProps.VERSION_CODE = String(vj.versionCode);
      if (vj && vj.versionName) rawProps.VERSION_NAME = String(vj.versionName);
    } catch (_) {}
  }
  const versionCfg = validateVersionConfig(rawProps, capCfg.appId || 'br.com.azimute.app');

  const updatedGradle = patchAppBuildGradle(fs.readFileSync(gradlePath, 'utf8'), versionCfg);
  fs.writeFileSync(gradlePath, updatedGradle, 'utf8');

  // Copia arquivos auxiliares para a pasta android/ gerada
  fs.copyFileSync(
    path.join(rootDir, 'native', 'android', 'android.gitignore'),
    path.join(androidDir, '.gitignore')
  );
  fs.copyFileSync(
    path.join(rootDir, 'native', 'android', 'keystore.properties.example'),
    path.join(androidDir, 'keystore.properties.example')
  );

  if (syncNative) {
    const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
    if (fs.existsSync(resDir)) {
      for (const ent of fs.readdirSync(resDir, { withFileTypes: true })) {
        if (ent.isDirectory() && ent.name.startsWith('mipmap-')) {
          const mipDir = path.join(resDir, ent.name);
          for (const f of fs.readdirSync(mipDir)) {
            if (f.endsWith('.webp') || f.endsWith('.png') || (ent.name === 'mipmap-anydpi-v26' && f.endsWith('.xml'))) {
              fs.unlinkSync(path.join(mipDir, f));
            }
          }
        }
      }
    }
    const javaDst = path.join(androidDir, 'app', 'src', 'main', 'java', 'br', 'com', 'azimute', 'app');
    const javaSrc = path.join(rootDir, 'native', 'android', 'app', 'src', 'main', 'java', 'br', 'com', 'azimute', 'app');
    fs.mkdirSync(javaDst, { recursive: true });
    for (const f of fs.readdirSync(javaSrc)) {
      if (f.endsWith('.java')) {
        fs.copyFileSync(path.join(javaSrc, f), path.join(javaDst, f));
      }
    }
    copyDirRecursive(
      path.join(rootDir, 'native', 'android', 'app', 'src', 'main', 'res'),
      resDir
    );
  }

  return versionCfg;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const syncNative = process.argv.includes('--sync-native');
  const cfg = configureAndroidProject({ syncNative });
  console.log(JSON.stringify({
    configured: true,
    applicationId: cfg.applicationId,
    versionCode: cfg.versionCode,
    versionName: cfg.versionName,
    syncNative
  }, null, 2));
}
