# AZIMUTE 3.0.1

Ecossistema tático modular de orientação, cartografia offline, QTH com numeral e integração DJI Mavic 3 Enterprise — **100% Custo Zero** (PWA no GitHub Pages para iPhone/Desktop + APK Android privado via Capacitor).

## Estrutura

- `www/` — Código único de execução (Web/PWA + empacotado no Capacitor Android)
- `docs/` — Arquitetura e contratos de eventos (`ARCHITECTURE.md`, `EVENT_CONTRACTS.md`)
- `tests/` — Auditoria de sintaxe/SW, testes unitários e E2E em Chrome headless
- `.github/workflows/` — Publicação grátis no GitHub Pages (`pages.yml`) e compilação de APK Android (`build-apk.yml`)

## Subindo para o GitHub e Gerando Páginas / APK

```bash
git add .
git commit -m "chore: estrutura inicial azimute v3.0.1"
git push -u origin main
```

1. **GitHub Pages (iPhone/Web):** no repositório GitHub → `Settings` → `Pages` → `Source: GitHub Actions`.
2. **APK Android privado (sem Play Store):** na aba `Actions` → `Build Android APK (Capacitor)` → baixe o artefato `azimute-android-apk` e compartilhe com o grupo restrito.
3. **Assinatura fixa (atualizações por cima sem desinstalar):** siga o guia [docs/APK_SIGNING.md](./docs/APK_SIGNING.md) para gerar sua chave `.jks` uma vez e cadastrar os 4 Secrets.
