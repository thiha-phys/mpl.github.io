# ESP32-C3 two 5mm LED control

The ESP32-C3 Super Mini switches two 5mm LEDs independently. Connect GPIO4 and GPIO5 to the LEDs through one 330 ohm series resistor per LED. The example uses 3.3V GPIO outputs; do not connect 12V to either GPIO.

## Upload and operate

1. Install Espressif's ESP32 Arduino board package in Arduino IDE.
2. Open `LED_5mm_Bluetooth.ino` and select **ESP32C3 Dev Module**.
3. Confirm the board pin labels. The sketch uses GPIO4 for LED 1 and GPIO5 for LED 2.
4. Wire each LED's long leg (anode) toward its GPIO through its own resistor. Connect each short leg (cathode) to GND.
5. Verify and upload. At 115200 baud, Serial Monitor should show `MPL-G11-LED-2 ready`.
6. Open `bridge.html` on the laptop in Chrome or Edge. Connect to `MPL-G11-LED-2` over Bluetooth and leave the page open.
7. Open `led-control.html` on a phone over Wi-Fi/internet. Either LED can then be switched from the site.

The control page and laptop bridge relay through Cloudflare Pages Functions and a Durable Object Worker. No visitor account, admin approval, or roles are used. Anyone who can reach the public control page can switch the LEDs while the bridge is online.

## LED resistor note

330 ohm is a conservative starting value for a typical red 5mm LED on a 3.3V GPIO. LED forward voltage varies by color and part; if the LED's datasheet or measured brightness calls for another value, calculate the resistor from `(3.3 V - LED forward voltage) / desired current`. Keep within the LED and ESP32 GPIO ratings. Each LED needs its own resistor.

No Arduino compile or physical test has been run in this workspace. Check polarity and wiring with the ESP32 unpowered before connecting USB power.
