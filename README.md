# ⚡ FitForge AI — Mobile App (Expo Go) + C++ Backend

## 📁 Project Structure

```
FitForge_Mobile/
├── App.js                  ← React Native frontend (Expo Go)
├── package.json
├── app.json
├── babel.config.js
└── README.md

fitforge_backend.cpp        ← Your C++ REST API (unchanged)
```

---

## 🚀 STEP 1 — Run C++ Backend (WSL on Windows)

### Install WSL (if not installed)
Open **PowerShell as Administrator** and run:
```powershell
wsl --install
```
Restart your PC. Ubuntu will be installed.

### Inside WSL Terminal:
```bash
# 1. Install dependencies
sudo apt update && sudo apt install g++ libsqlite3-dev curl -y

# 2. Download httplib.h
mkdir -p ~/fitforge/include
curl -o ~/fitforge/include/httplib.h \
  https://raw.githubusercontent.com/yhirose/cpp-httplib/master/httplib.h

# 3. Copy your cpp file into WSL
# In Windows Explorer → type \\wsl$ in address bar → Ubuntu → home → yourusername
# Copy fitforge_backend.cpp into ~/fitforge/

# 4. Compile
cd ~/fitforge
g++ -std=c++17 -o fitforge_server fitforge_backend.cpp \
    -lsqlite3 -lpthread -I./include

# 5. Run
./fitforge_server
# You'll see: FitForge Backend started! http://localhost:3000
```

---

## 🔌 STEP 2 — Find Your PC's IP Address

In Windows, open **Command Prompt** and run:
```cmd
ipconfig
```
Look for **IPv4 Address** under your WiFi adapter.
Example: `192.168.1.105`

---

## 📱 STEP 3 — Connect Mobile App to Backend

Open `App.js` and change line 18:
```js
// Change this:
const BASE_URL = 'http://192.168.1.100:3000';

// To your actual IP:
const BASE_URL = 'http://192.168.1.105:3000';  // ← your IP here
```

⚠️ Your phone and laptop must be on the **same WiFi network**.

---

## 📦 STEP 4 — Run the Mobile App

### Install Node.js first
Download from: https://nodejs.org (LTS version)

### Then in Command Prompt / Terminal:
```bash
# Go into the mobile folder
cd FitForge_Mobile

# Install packages
npm install

# Start Expo
npx expo start
```

A **QR code** will appear in the terminal.

---

## 📲 STEP 5 — Open in Expo Go

1. Install **Expo Go** from Play Store (Android) or App Store (iPhone)
2. Open Expo Go → Scan the QR code from your terminal
3. App opens! 🎉

---

## 🌐 STEP 6 — Get Shareable Link (ngrok)

1. Sign up free at https://ngrok.com
2. Download ngrok for Windows
3. In a new terminal run:
```bash
ngrok http 3000
```
This gives: `https://abc123.ngrok.io` ← share this with your mam!

For the frontend, run in another terminal:
```bash
cd FitForge_Mobile
npx expo start --tunnel
```
This gives an Expo tunnel link anyone can open in Expo Go without being on same WiFi.

---

## 🎓 OODP Concepts to Explain to Your Mam

| Concept | Where in Backend |
|---|---|
| **Abstraction** | `Entity` abstract base class with pure virtual `toJson()` |
| **Encapsulation** | `User`, `Workout` classes — all data private with getters/setters |
| **Inheritance** | `User`, `Workout`, `NutritionLog` all inherit from `Entity` |
| **Polymorphism** | `WorkoutFactory::create()` returns different workout types via base pointer |
| **SQL / SQLite3** | `DatabaseManager` class — all CRUD operations |
| **REST API** | `FitForgeAPIServer` — GET/POST endpoints using cpp-httplib |

---

## 🔗 API Endpoints (C++ Backend)

| Method | Endpoint | Description |
|---|---|---|
| GET | /health | Backend health check |
| POST | /api/users | Register user |
| GET | /api/users/:id | Get user |
| POST | /api/workouts | Log workout |
| GET | /api/workouts/user/:id | Get user workouts |
| POST | /api/nutrition | Log meal |
| POST | /api/progress | Log daily progress |

---

## ⚡ Quick Demo Script (for your mam)

1. Open app → fill onboarding form → tap "Start My Journey"
2. Show Home tab — steps, calories, macros, today's workout
3. Tap a workout → show it logs to C++ backend
4. Go to Nutrition → log a meal → show it hits the API
5. Go to AI Coach → ask "Build me a 7-day plan"
6. Show Profile → BMI, TDEE, BMR all calculated from OODP classes

Good luck! 🔥
