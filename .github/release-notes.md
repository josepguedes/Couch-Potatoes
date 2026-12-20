# Couch Potatoes Beta for desktop · Couch Potatoes Beta para computador

> **BETA:** the app is still being tested and things may break. For now it is the only way to watch.
> **BETA:** a app ainda está em testes e algumas coisas podem falhar. Para já é a única forma de ver.

The private family app for **Mac** and **Windows**. It is free, but you still need an account approved by the owner to sign in.
A app privada da família para **Mac** e **Windows**. É gratuita, mas precisas de uma conta aprovada pelo dono para entrar.

## Which file do I download? · Que ficheiro descarrego?

| Your computer · O teu computador | File · Ficheiro |
| --- | --- |
| 🍎 Mac with Apple Silicon (M1, M2, M3, M4…) | `Couch-Potatoes-mac-arm64.dmg` |
| 🍎 Mac with an Intel chip | `Couch-Potatoes-mac-x64.dmg` |
| 🪟 Windows 10 or 11 (64-bit) | `Couch-Potatoes-windows-x64.exe` |

Not sure which Mac you have? Apple menu → **About This Mac**: "Chip: Apple M…" is Apple Silicon, "Processor: Intel…" is Intel.
Não sabes que Mac tens? Menu Apple → **Acerca deste Mac**: "Chip: Apple M…" é Apple Silicon, "Processador: Intel…" é Intel.

---

## 🍎 macOS

1. Download the `.dmg` that matches your Mac.
2. Open it and drag **Couch Potatoes** into **Applications**.
3. Open the app. macOS says Apple could not verify it: press **OK**. This is expected.
4. Open **System Settings → Privacy & Security**, scroll to **Security** and click **Open Anyway** next to Couch Potatoes Beta. Confirm with your password. Only the first time.
5. Open the app again and sign in with your approved account.

**No warnings at all (Terminal):** open **Terminal**, paste this and press Enter. It downloads and installs the right version for your Mac, and macOS shows no warning:

```
curl -fL -o ~/Downloads/CouchPotatoesBeta.dmg https://github.com/josepguedes/Couch-Potatoes/releases/latest/download/Couch-Potatoes-mac-$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64).dmg && hdiutil attach -nobrowse -quiet -mountpoint /tmp/cp-install ~/Downloads/CouchPotatoesBeta.dmg && cp -R "/tmp/cp-install/Couch Potatoes Beta.app" /Applications/ && hdiutil detach -quiet /tmp/cp-install && open -a "Couch Potatoes Beta"
```

If macOS says the app is **damaged** and offers to move it to the Bin, it is not damaged: macOS just doesn't trust apps that aren't from the App Store. Open **Terminal** and run this once, then open the app again:

```
xattr -cr "/Applications/Couch Potatoes Beta.app"
```

Requires a recent version of macOS.

**Português:** descarrega o `.dmg` certo, arrasta a app para **Aplicações**, abre a app e carrega em **OK** no aviso. Depois vai a Definições do Sistema → Privacidade e Segurança → **Abrir mesmo assim** (só da primeira vez). Se disser que a app está **danificada**, não está: abre o **Terminal**, corre `xattr -cr "/Applications/Couch Potatoes Beta.app"` e abre a app outra vez.

---

## 🪟 Windows

1. Download `Couch-Potatoes-windows-x64.exe`.
2. Run it. If Windows shows "Windows protected your PC", click **More info** and then **Run anyway**.
3. Open **Couch Potatoes** from the Start menu and sign in with your approved account.

Requires Windows 10 or 11, 64-bit.

**Português:** corre o `.exe`. Se o Windows avisar "O Windows protegeu o seu PC", clica em **Mais informações** e depois **Executar mesmo assim**.

---

## Good to know · Bom saber

- **Why the warnings?** The app is not code-signed (that costs money every year), so Mac and Windows warn the first time. It is safe if you downloaded it from this page. · **Porquê os avisos?** A app não está assinada (custa dinheiro todos os anos), por isso o Mac e o Windows avisam à primeira.
- **Everything runs on your computer.** The app starts its own streaming server while it is open and stops it when you close it, so sources and subtitles work without anything else running. · **Tudo corre no teu computador.** A app liga o seu próprio servidor de streaming enquanto está aberta e desliga-o ao fechar.
- **Updating:** from this version on the app tells you when a new one is out and updates itself: press **Restart and update**. Older versions need this one installed by hand, once. · **Atualizar:** a partir desta versão a app avisa quando há uma nova e atualiza-se sozinha: carrega em **Reiniciar e atualizar**. As versões antigas precisam de instalar esta à mão, uma vez.
- **Problems?** See the Support page on the website. · **Problemas?** Vê a página de Suporte no site.
