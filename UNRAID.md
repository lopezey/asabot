# Running AsaBot on Unraid (Native Docker GUI)

Asa runs as a **single Unraid container** with her crochet doll icon, Start/Stop/Logs controls, and all settings (`DISCORD_TOKEN`, `OLLAMA_MODEL`, `VOICE`, `MODE`, `PERSONALITY`, etc.) editable directly in the Unraid Docker GUI.

## 1. Install the Unraid Template (one-time)

Open the Unraid terminal (`>_`) and run:

```bash
mkdir -p /boot/config/plugins/dockerMan/templates-user
curl -fsSL https://raw.githubusercontent.com/lopezey/asabot/main/unraid/my-asa-local-ai.xml -o /boot/config/plugins/dockerMan/templates-user/my-asa-local-ai.xml
```

## 2. Add & Configure Asa in the Unraid GUI

1. In Unraid, go to the **Docker** tab → scroll down → click **Add Container**.
2. Under **Template**, select **`AsaBot`**.
3. Paste your **`Discord Bot Token`** and **`Discord Server (Guild) ID`**.
4. Leave `Ollama Model` and `Whisper STT Model` on **`auto`** (on a Ryzen 5 3600 + 32 GB RAM CPU-only server, Asa automatically picks `qwen3:4b-instruct` + `tiny.en`).
5. `Image Backend` defaults to **`pollinations`** (free, 0% CPU on Unraid, with local meme captions). The free tier allows one image every 45 seconds per network; Asa waits out the cooldown, or you can set `Pollinations API Key` to remove the limit. You can also set it to `sd-turbo`, `comfyui`, or `off`. To use a GPU PC on your network, start ComfyUI there with `--listen 0.0.0.0 --port 8188`, allow port 8188 through its firewall, then set `ComfyUI Image Generation` to `true` and `ComfyUI URL` to `http://<pc-ip>:8188`. With `Image Backend` on `auto`, Asa uses the PC when it's on and Pollinations when it's off.
6. Click **Apply**.

> **Image tags:** The template uses `ghcr.io/lopezey/asa-local-ai:cpu` (~2 GB smaller, strips unused CUDA/ROCm libraries for CPU-only Unraid `docker.img` space). If you pass through an NVIDIA or AMD GPU, switch the Repository to `ghcr.io/lopezey/asa-local-ai:latest`.

First boot downloads `qwen3:4b-instruct` (~2.5 GB), `tiny.en`, and Kokoro voices into `/mnt/user/appdata/asa-local-ai/`. After that, you can manage Asa right from your Unraid Dashboard and edit any setting anytime by clicking her icon → **Edit**.

## Extras: Wrapped, server butler and Telegram

All optional. Set them in Asa's **Edit** screen. If you installed her before these existed, Unraid kept your old copy of the template, so add the missing ones with **Add another Path, Port, Variable, Label or Device** (or re-run the `curl` line above and add the container again).

| Setting | Type | What to put |
|---|---|---|
| `WRAPPED_CHANNEL_ID` | Variable | Channel for the automatic monthly recap (right-click a channel → Copy Channel ID). `/wrapped` works without it. |
| `/var/local/emhttp` → `/host/emhttp` | Path, **read only** | Lets her read disk temperatures, space, errors and parity checks. |
| `/var/run/docker.sock` → `/var/run/docker.sock` | Path, **read only** | Lets her see container status and memory. She only sends read (GET) requests, but Docker's socket is powerful: anyone who controls the container could control Docker, so only add it if you're fine with that. |
| `BUTLER_USER_IDS` | Variable | Discord user ids (comma separated) who get server alerts and may ask about the server. Defaults to the Discord server's owner. Alerts always come as DMs, never in a channel. |
| `TELEGRAM_BOT_TOKEN` | Variable, masked | Create a bot with [@BotFather](https://t.me/BotFather) on Telegram and paste its token. |
| `TELEGRAM_LINKS` | Variable | `telegram_id:discord_id` pairs, comma separated. Message the bot once and it replies with your Telegram id. |

Alerts: a disk at 50 °C or hotter (`BUTLER_DISK_TEMP_C`), 90 % full or more (`BUTLER_DISK_FULL_PCT`), a disk leaving `DISK_OK` or gaining errors, a parity check starting or finishing, and a container crashing, stuck restarting, unhealthy or coming back. Each problem is reported once until it clears.

## Reminders, birthdays and patch alerts

Nothing to set up for reminders and birthdays. She goes by your server's time zone, which Unraid passes along by itself (**Settings → Date and Time**); the time she confirms shows up in each person's own time zone. Anyone living elsewhere can tell her "my time zone is pacific" once, and from then on "at 8" means 8 where they are.

Patch alerts are off until you turn them on. In Discord, as someone with Manage Server:

1. `/patches action:Add a game game:Deadlock` for each game.
2. `/patches action:Turn on here` in the channel you want them in.

She checks once an hour and only posts patches that come out after you added the game.

## Speed

On a server without a graphics card, the slow part is loading the model: about a minute for `qwen3:30b`. So she keeps it in RAM all the time, about 19 GB for that one.

If other containers start running out of memory, set `KEEP_ALIVE` to `20m`: the model then leaves RAM after 20 quiet minutes, and the first message after that waits for it to load. If you installed her before this setting existed, add it as a Variable.

Pictures take her about 10 to 20 seconds. They use a small second model, `qwen3-vl:2b-instruct`, which she downloads by herself (about 2 GB) the first time she starts and which needs about 2 GB of RAM while in use. If you set `VISION_MODEL` to `gemma3:4b` before, remove it: that one is about half as fast and needs twice the RAM.

## Her opinions

Her favorites and hot takes are in `/mnt/user/appdata/asa-local-ai/data/persona.txt`, created the first time she starts. One per line, what brings it up and then what she thinks:

```text
favorite game, best game ever: disco elysium
pineapple pizza: a crime
```

All the words of a topic have to be in the message; separate different ways of bringing it up with commas. Save the file and it applies to her next reply, no restart needed. Delete a line and she makes up her own mind.
