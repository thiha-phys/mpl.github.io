/*
  MPL Grade 11: Two 5 mm LED ON/OFF controller
  Board: ESP32-C3 Super Mini
  The presenter laptop connects over BLE. Phones send commands to the
  Cloudflare Pages site; its bridge WebSocket forwards them to this device.
  Each LED has its own 330 ohm current-limiting resistor.
*/

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

constexpr uint8_t LED1_PIN = 4;
constexpr uint8_t LED2_PIN = 5;
constexpr char DEVICE_NAME[] = "MPL-G11-LED-2";
constexpr char SERVICE_UUID[] = "9a4c0001-82c7-4b6d-9b8e-7a1f254c1100";
constexpr char STATE_UUID[] = "9a4c0002-82c7-4b6d-9b8e-7a1f254c1100";
constexpr char COMMAND_UUID[] = "9a4c0003-82c7-4b6d-9b8e-7a1f254c1100";

BLECharacteristic *stateCharacteristic = nullptr;
uint8_t stateBits = 0; // bit 0 = LED 1, bit 1 = LED 2. Both start OFF.
portMUX_TYPE stateMux = portMUX_INITIALIZER_UNLOCKED;

uint8_t readState() {
  portENTER_CRITICAL(&stateMux);
  const uint8_t snapshot = stateBits;
  portEXIT_CRITICAL(&stateMux);
  return snapshot;
}

bool setChannel(uint8_t channel, bool on) {
  if (channel != 1 && channel != 2) return false;
  const uint8_t bit = channel == 1 ? 0b01 : 0b10;
  portENTER_CRITICAL(&stateMux);
  if (on) stateBits |= bit;
  else stateBits &= static_cast<uint8_t>(~bit);
  const uint8_t snapshot = stateBits;
  portEXIT_CRITICAL(&stateMux);

  digitalWrite(channel == 1 ? LED1_PIN : LED2_PIN, on ? HIGH : LOW);
  if (stateCharacteristic) {
    stateCharacteristic->setValue(&snapshot, 1);
    stateCharacteristic->notify();
  }
  return true;
}

class CommandCallbacks final : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *characteristic) override {
    const String value = characteristic->getValue();
    if (value.length() != 2) return;
    const uint8_t channel = static_cast<uint8_t>(value[0]);
    const uint8_t desired = static_cast<uint8_t>(value[1]);
    if (desired <= 1) setChannel(channel, desired == 1);
  }
};

class ServerCallbacks final : public BLEServerCallbacks {
  void onDisconnect(BLEServer *) override { BLEDevice::startAdvertising(); }
};

void setup() {
  digitalWrite(LED1_PIN, LOW);
  digitalWrite(LED2_PIN, LOW);
  pinMode(LED1_PIN, OUTPUT);
  pinMode(LED2_PIN, OUTPUT);

  Serial.begin(115200);
  BLEDevice::init(DEVICE_NAME);
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());
  BLEService *service = server->createService(SERVICE_UUID);

  stateCharacteristic = service->createCharacteristic(
      STATE_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  stateCharacteristic->addDescriptor(new BLE2902());
  const uint8_t initialState = 0;
  stateCharacteristic->setValue(&initialState, 1);

  BLECharacteristic *command = service->createCharacteristic(
      COMMAND_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  command->setCallbacks(new CommandCallbacks());
  service->start();
  BLEAdvertising *advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(SERVICE_UUID);
  advertising->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("MPL-G11-LED-2 ready. BLE advertising started; both LEDs are OFF.");
}

void loop() { delay(100); }
