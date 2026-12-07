# Assinatura Fixa e Versionamento do APK Android (Atualizar por cima)

Sem uma keystore fixa, o GitHub Actions gera um APK **Debug**. Para distribuir novas versões aos operadores **instalando por cima (botão "Atualizar") sem desinstalar nem perder dados locais** (`IndexedDB`, pins, croquis e bases offline), mantenha sempre o mesmo `applicationId` (`br.com.azimute.app`), a mesma keystore `.jks` e incremente o número da versão a cada entrega.

> **Importante na 1ª troca:** se o celular hoje usa o APK **Debug** antigo, será necessário desinstalar **1 única vez** para instalar o primeiro APK **Release** assinado com a `azimute-release.jks`. Daí em diante, toda atualização usará o botão **Atualizar**.

## 1. Gerar a Keystore Privada (uma única vez, fora do Git)

Com Java JDK 17 instalado (`winget install EclipseAdoptium.Temurin.17.JDK` no Windows), gere a chave **fora da pasta do repositório**:

```powershell
mkdir "$env:USERPROFILE\azimute-keystore" -Force
keytool -genkeypair -v -keystore "$env:USERPROFILE\azimute-keystore\azimute-release.jks" -alias azimute -keyalg RSA -keysize 2048 -validity 10000
```

*(Guarde o arquivo `azimute-release.jks` e as senhas em backup seguro — se perdê-lo, futuras versões exigirão reinstalar o app).*

## 2. Opção principal: Assinar na nuvem pelo GitHub Actions

Converta o `.jks` para Base64 no PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\azimute-keystore\azimute-release.jks")) | Set-Clipboard
```

No repositório **2CIA-cloud/AZIMUTE-3.0.1-**, acesse **Settings → Secrets and variables → Actions → New repository secret** e cadastre exatamente estes 4 Secrets:

| Secret | Conteúdo |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Texto Base64 copiado para a área de transferência |
| `ANDROID_KEY_ALIAS` | `azimute` *(ou o alias escolhido)* |
| `ANDROID_KEYSTORE_PASSWORD` | Senha da keystore |
| `ANDROID_KEY_PASSWORD` | Senha da chave *(ou igual à da keystore)* |

## 3. Incrementar versão antes de cada novo APK

Edite o arquivo [`native/android/version.properties`](../native/android/version.properties):

```properties
APPLICATION_ID=br.com.azimute.app
VERSION_CODE=3
VERSION_NAME=3.0.2
```

* `APPLICATION_ID`: **nunca altere** (`br.com.azimute.app`).
* `VERSION_CODE`: inteiro que **sempre sobe +1** a cada build enviado à tropa (`2 -> 3 -> 4...`).
* `VERSION_NAME`: texto exibido nas informações do app (`3.0.1 -> 3.0.2 -> 4.0.0`).

Ao fazer `git push` para `main`, o workflow [`.github/workflows/build-apk.yml`](../.github/workflows/build-apk.yml) lê `native/android/version.properties`, executa [`native/android/configure-gradle.mjs`](../native/android/configure-gradle.mjs) e gera o APK Release assinado (`app-release.apk`).

## 4. Opção local no PC (quando houver Node.js + JDK 17 + Android SDK instalados)

Caso gere o projeto `android/` localmente (`npx cap add android && npx cap sync android && npm run android:configure`):

1. Copie `android/keystore.properties.example` para `android/keystore.properties` (ignorado pelo `.gitignore` raiz e por `android/.gitignore`).
2. Preencha `storeFile`, `storePassword`, `keyAlias` e `keyPassword`.
3. Compile o APK Release assinado:
   * PowerShell (Windows): `cd android; .\gradlew.bat assembleRelease`
   * Linux / macOS / Git Bash: `cd android && ./gradlew assembleRelease`
   * Saída esperada: `android/app/build/outputs/apk/release/app-release.apk`.
