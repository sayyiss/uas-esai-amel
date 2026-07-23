# 🏠 Smart Home & Security Hub - ESP32 MQTT Web Dashboard

![ESP32 IoT Platform](https://img.shields.io/badge/ESP32-Smart%20Home%20System-7c3aed?style=for-the-badge&logo=espressif)
![MQTT Protocol](https://img.shields.io/badge/MQTT-EMQX%20Cloud-0891b2?style=for-the-badge&logo=mqtt)
![Vite Web App](https://img.shields.io/badge/Vite-WebSockets-059669?style=for-the-badge&logo=vite)

Sistem Otomasi & Monitoring Keamanan Dapur Berbasis **ESP32 DevKitC V4**, **MQTT WebSockets**, dan **Web Dashboard Real-Time**. Proyek ini dikembangkan untuk memenuhi tugas UAS Mata Kuliah **Mikrokontroler & Mikroprosesor** (Dosen Penguji: **Asep Hardiyanto Nugroho, S.Kom., M.Kom.**).

---

## 👥 Anggota Kelompok

- **Esai Septiana** (`2304030034`)
- **Nazwa Amelia** (`2304030035`)

---

## ⚡ Fitur Utama System

1. **🚨 Deteksi Kebocoran Gas LPG (MQ-2 / MQ-6)**:
   - Alarm sirine **Buzzer** + **LED Indikator** otomatis menyala jika gas $\ge 1500$.
   - **Ventilasi Darurat**: Pintu Dapur (**Servo**) otomatis terbuka 90° untuk membuang gas bocor out.
   - Notifikasi bahaya instan terkirim ke Web Dashboard & Tampilan LCD `BAHAYA!`.
2. **💡 Lampu Dapur Otomatis (PIR Motion Sensor)**:
   - Lampu (Relay) menyala otomatis saat ada orang masuk pintu dapur.
   - Lampu otomatis mati setelah **5 detik** tidak ada gerakan.
3. **🚪 Pintu Dapur Otomatis (Ultrasonic HC-SR04 & Emergency Gas Override)**:
   - Pintu dapur (**Servo**) terbuka 90° otomatis jika jarak orang/tangan $< 50\text{ cm}$ dari pintu ATAU terdeteksi kebocoran gas.
   - Pintu dapur otomatis tertutup kembali (0°) setelah gas aman dan orang menjauh selama **3 detik**.
4. **🖥️ Display LCD Dapur 16x2 (Library `hd44780`)**:
   - Menampilkan nilai gas, status keamanan dapur (`AMAN`/`BAHAYA!`), status lampu (`ON`/`OFF`), dan status pintu dapur (`Pnt:BUKA`/`TUTUP`) secara real-time.
5. **🌐 Web Dashboard Responsif & Modal Pengaturan**:
   - Mengontrol seluruh aktuator secara dua arah (_bi-directional_) via MQTT WebSockets.
   - Form konfigurasi WebSocket tersembunyi dengan rapi di dalam modal dialog pengaturan.

---

## 📊 Diagram Arsitektur & Logika Sistem

### 1. Diagram Arsitektur Komunikasi MQTT

```mermaid
graph TD
    subgraph HARDWARE ESP32
        MQ2["Sensor Gas MQ-2/MQ-6"] --> ESP32["ESP32 DevKitC V4"]
        PIR["Sensor Gerak PIR"] --> ESP32
        HC["Sensor HC-SR04 (Pintu Dapur)"] --> ESP32
        
        ESP32 --> BUZZER["Buzzer Sirine"]
        ESP32 --> LED["LED Status"]
        ESP32 --> RELAY["Relay Lampu Dapur"]
        ESP32 --> SERVO["Servo Pintu Dapur"]
        ESP32 --> LCD["LCD 16x2 I2C"]
    end

    subgraph CLOUD BROKER
        BROKER[("EMQX MQTT Broker<br/>Port 8883 / 8084 WSS")]
    end

    subgraph WEB DASHBOARD
        WEB["Web Dashboard Client<br/>(HTML5 / JS / Tailwind)"]
    end

    ESP32 -- "Publish MQTTS" --> BROKER
    BROKER -- "Subscribe Cmd" --> ESP32
    WEB -- "Publish/Subscribe WSS" --> BROKER
```

### 2. Diagram Alur (Flowchart) Logika Sistem Dapur

```mermaid
flowchart TD
    Start(["Mulai Loop ESP32"]) --> ReadSensors["Baca Data Sensor:<br/>MQ-2 Gas, PIR Motion, HC-SR04 Jarak"]
    
    ReadSensors --> GasCheck{"Nilai Gas >= 1500 PPM?"}
    GasCheck -- "Ya (Bahaya)" --> GasOn["Buzzer ON, LED ON, Servo 90° (Ventilasi)<br/>LCD: BAHAYA!"]
    GasCheck -- "Tidak (Aman)" --> GasOff["Buzzer OFF & LED OFF<br/>LCD: AMAN"]
    
    ReadSensors --> PIRCheck{"PIR Motion = HIGH?"}
    PIRCheck -- "Ya (Ada Gerakan)" --> LampOn["Relay Lampu = ON<br/>Reset Timer 5s"]
    PIRCheck -- "Tidak" --> PIRTimer{"> 5s Tanpa Gerakan?"}
    PIRTimer -- "Ya" --> LampOff["Relay Lampu = OFF"]
    PIRTimer -- "Tidak" --> KeepLamp["Lampu Tetap Menyala"]

    ReadSensors --> DistCheck{"Jarak HC-SR04 < 50 cm?"}
    DistCheck -- "Ya (Orang Mendekat)" --> DoorOpen["Servo Rotate 90° (Buka Pintu)<br/>Reset Timer 3s"]
    DistCheck -- "Tidak" --> DoorTimer{"> 3s Menjauh?"}
    DoorTimer -- "Ya" --> DoorClose["Servo Rotate 0° (Tutup Pintu)"]
    DoorTimer -- "Tidak" --> KeepDoor["Pintu Tetap Terbuka"]

    GasOn & GasOff & LampOn & LampOff & KeepLamp & DoorOpen & DoorClose & KeepDoor --> MQTTTele["Publish Telemetri & State ke Broker MQTT"]
    MQTTTele --> LoopEnd["Tunggu Loop Interval (1.5 Detik)"]
    LoopEnd --> Start
```

---

## 📂 Struktur Repositori Kode Program (Directory Tree)

```text
uas-esai-amel/
├── .gitignore               # Berkas pengabaian Git (node_modules, dist, .env)
├── README.md                # Dokumentasi utama proyek GitHub
├── index.html               # Halaman utama Web Dashboard Smart Home
├── package.json             # Dependensi npm (Vite, TailwindCSS v4, MQTT.js, Lucide Icons)
├── vite.config.js           # Konfigurasi bundler Vite
├── firmware/
│   └── firmware.ino        # Kode sumber firmware ESP32 (Arduino C++)
└── src/
    ├── main.js              # Logika JavaScript frontend (Koneksi WebSockets, Modal, DOM)
    ├── style.css            # Styling Vanilla CSS + TailwindCSS (Glassmorphism & Animasi)
    └── assets/              # Aset visual pendukung
```

---

## 🔌 Skema Wiring Pinout Hardware (ESP32 DevKitC V4)

| Komponen          | Pin Hardware            | Pin ESP32 DevKitC V4                   | Fungsi                                               |
| :---------------- | :---------------------- | :------------------------------------- | :--------------------------------------------------- |
| **LCD 16x2 I2C**  | VCC / GND / SDA / SCL   | **VIN (5V) / GND / GPIO 21 / GPIO 22** | Tampilan Layar Dapur Real-time (`Gas`, `Lmp`, `Pnt`) |
| **MQ-2 / MQ-6**   | VCC / GND / AO          | **5V / GND / GPIO 34**                 | Input Analog Sensor Gas LPG                          |
| **PIR Motion**    | VCC / GND / OUT         | **5V / GND / GPIO 13**                 | Input Digital Deteksi Gerakan Lampu                  |
| **HC-SR04**       | VCC / GND / TRIG / ECHO | **5V / GND / GPIO 33 / GPIO 18**       | Input Jarak Orang/Tangan Pintu Dapur                 |
| **Servo Motor**   | VCC / GND / PWM         | **5V / GND / GPIO 14**                 | Aktuator Buka/Tutup Pintu Dapur                      |
| **Relay Lampu**   | VCC / GND / IN          | **5V / GND / GPIO 26**                 | Aktuator Lampu Dapur AC 220V                         |
| **Buzzer Sirine** | VCC / GND               | **GPIO 27 / GND**                      | Alarm Kebocoran Gas                                  |
| **LED Status**    | Anoda / Katoda          | **GPIO 32 / GND**                      | Indikator Visual Bahaya Gas                          |

---

## 📡 Daftar Topik MQTT

- `devices/esp32/status` - Status LWT konektivitas ESP32 (`online` / `offline`)
- `devices/esp32/sensor/gas` - Telemetri nilai analog gas
- `devices/esp32/sensor/pir` - Telemetri gerakan PIR (`1` / `0`)
- `devices/esp32/sensor/jarak` - Telemetri jarak ultrasonik (cm)
- `devices/esp32/state/*` - State feedback aktuator (`led`, `buzzer`, `relay`, `servo`)
- `devices/esp32/cmd/*` - Perintah kontrol jarak jauh dari Web Dashboard

---

## 🚀 Cara Menjalankan Proyek Lokal

### 1. Web Dashboard (Node.js & Vite)

```bash
# Clone repositori
git clone https://github.com/username/repository-name.git
cd repository-name

# Install dependensi
npm install

# Jalankan server dev lokal
npm run dev

# (Opsional) Build bundle produksi
npm run build
```

### 2. Upload Firmware ESP32

1. Buka berkas `firmware/firmware.ino` di **Arduino IDE**.
2. Pastikan library terinstall: `hd44780`, `PsychicMqttClient`, `ESP32Servo`.
3. Pilih Board **ESP32 Dev Module** dan Port COM yang sesuai.
4. Klik **Upload**.

---

_UAS Mikrokontroler & Mikroprosesor (2026)_
