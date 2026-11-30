# Assinatura Fixa do APK Android (Release Sideload sem Play Store)

Sem uma keystore fixa, o GitHub Actions gera automaticamente um APK **Debug** válido para testar. Para distribuir atualizações ao grupo restrito **instalando por cima sem desinstalar** (preservando pins, croquis e bases offline), cadastre uma única chave `.jks` nos **Secrets** do repositório GitHub.

## 1. Gerar a Keystore Privada (uma única vez)

Com Java JDK instalado (ou no Git Bash / Linux / macOS / WSL), gere seu arquivo privado **fora da pasta do repositório** para nunca subir no Git:

```bash
keytool -genkeypair -v -keystore azimute-release.jks -alias azimute \
  -keyalg RSA -keysize 2048 -validity 10000
```

Converta para Base64 (no PowerShell do Windows):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("azimute-release.jks")) | Set-Clipboard
```

*(Guarde o arquivo `azimute-release.jks` em local seguro — se perdê-lo, futuras versões exigirão reinstalar o app).*

## 2. Cadastrar nos Secrets do GitHub

No repositório **2CIA-cloud/AZIMUTE-3.0.1-**, acesse **Settings → Secrets and variables → Actions → New repository secret** e crie exatamente estes 4 segredos:

| Secret | Conteúdo |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Texto Base64 copiado do seu `azimute-release.jks` |
| `ANDROID_KEY_ALIAS` | `azimute` *(ou o alias escolhido no comando)* |
| `ANDROID_KEYSTORE_PASSWORD` | Senha da keystore |
| `ANDROID_KEY_PASSWORD` | Senha da chave (geralmente igual à da keystore) |

Assim que os 4 segredos existirem, o workflow `.github/workflows/build-apk.yml` detecta automaticamente e compila `./gradlew assembleRelease` usando `signingConfigs.release` (`az.signing.*`, compatível com AGP 8).
