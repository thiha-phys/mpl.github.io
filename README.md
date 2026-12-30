# MPL Grade 11 Physics Projects

This repository contains the school project site and an ESP32-C3 project that switches two 5mm LEDs.

## Control flow

1. Deploy this repository as a **Cloudflare Pages** project connected to GitHub. GitHub Pages alone cannot run the `/api/*` Functions required by this demo.
2. Deploy the Durable Object coordinator in `coordinator/` as its own Worker.
3. Set the same private `COORDINATOR_INTERNAL_TOKEN` secret on the Worker and the Pages project.
4. Flash `LED_5mm_Bluetooth/LED_5mm_Bluetooth.ino` to the ESP32-C3 Super Mini.
5. On the laptop, open the deployed `bridge.html` in Chrome or Edge, connect to `MPL-G11-LED-2` over BLE, and leave that tab open.
6. Phones open `led-control.html` over Wi-Fi/internet and send commands through Cloudflare to the laptop bridge and then to the ESP32.

No website account, approval, or role is used. Anyone who can reach the public control page can switch either LED while the laptop bridge is online. The laptop must stay powered, nearby, and connected to the internet.

## Cloudflare setup

- Connect the GitHub repository to Cloudflare Pages. Use the repository root as the output directory and no build command.
- Deploy `coordinator/wrangler.toml` as the `mpl-g11-led-coordinator` Worker. Its first deployment applies the Durable Object class migration.
- Add the same generated secret value as `COORDINATOR_INTERNAL_TOKEN` to the Worker and Pages project settings. Do not commit the value.
- Keep the Durable Object binding in the root `wrangler.toml` aligned with the coordinator Worker name and class.

Pages Functions in `functions/` relay the browser bridge, live state, and LED commands through the Durable Object. The coordinator keeps demo state in memory; if the Worker restarts, the laptop bridge must reconnect. After ESP32 reset, both GPIO outputs start LOW (LEDs OFF).

## Files

- `index.html` — project landing page.
- `led-control.html` — public two-LED control page.
- `bridge.html` — laptop Web Bluetooth bridge.
- `LED_5mm_Bluetooth/` — ESP32 firmware and LED wiring instructions.

Cloudflare deployment and physical hardware operation have not been performed from this workspace.
