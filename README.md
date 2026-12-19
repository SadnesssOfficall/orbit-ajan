# orbit-ajan

Claude Code skill'i: [Orbit](https://orbit.sorvia.net) yapay zekâ merkezindeki modelleri Claude'un **yardımcı ajanı** yapar.
Claude kod yazma, mimari ve hata ayıklama gibi ağır işleri kendisi yapar; özet, taslak, çeviri, ikinci görüş ve toplu metin işlerini Orbit modellerine dağıtır.

## Kurulum

```bash
git clone https://github.com/SadnesssOfficall/orbit-ajan ~/.claude/skills/orbit-ajan
mkdir -p ~/.config/orbit-ajan
cat > ~/.config/orbit-ajan/env <<'X'
ORBIT_BASE=https://orbit.sorvia.net/v1
ORBIT_API_KEY=orb_...
ORBIT_MODEL=534b47a290df0657/gpt-5.6-terra
ORBIT_FALLBACK=534b47a290df0657/gpt-5.6-luna,534b47a290df0657/gpt-6-luna
X
chmod 600 ~/.config/orbit-ajan/env
node ~/.claude/skills/orbit-ajan/scripts/orbit.mjs models
```

Windows (PowerShell):

```powershell
git clone https://github.com/SadnesssOfficall/orbit-ajan "$HOME\.claude\skills\orbit-ajan"
New-Item -ItemType Directory -Force "$HOME\.config\orbit-ajan" | Out-Null
notepad "$HOME\.config\orbit-ajan\env"
```

API anahtarını Orbit panelindeki **API anahtarları** bölümünden kendi hesabınla oluştur. Model kimlikleri hesaba göre değişir; `models` komutuyla kendi listene bak ve `ORBIT_MODEL`'i ona göre ayarla.

## Yerel alt ajanlar

- **Codex**: `npm i -g @openai/codex` + `codex login` yeterli; `node scripts/orbit.mjs codex "görev" --dir <klasör>`.
- **Ollama**: kuruluysa `node scripts/orbit.mjs local "istem"`.

## Kullanım

Claude Code'da "orbit'e sor", "ikinci görüş al", "bunu orbit modellerine dağıt" demen yeterli. Elle:

```bash
node scripts/orbit.mjs ask "özetle" --file uzun.log
node scripts/orbit.mjs fan --models a,b "bu plandaki riskler" --file plan.md
```

Ayrıntı: [SKILL.md](SKILL.md). Lisans: MIT.
