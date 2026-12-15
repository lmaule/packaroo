<div align="center">

<img src="public/favicon.svg" alt="Packaroo logo: a green suitcase with kangaroo ears" width="120" height="120" />

# Packaroo

### Your cosy, clever travel companion 🦘🧳

Plan the route, pack the bag, keep the budget, and enjoy the trip, all in one calm desktop app.

![Windows](https://img.shields.io/badge/Windows-0078D4?style=for-the-badge&logo=windows&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-000000?style=for-the-badge&logo=apple&logoColor=white)
![Linux](https://img.shields.io/badge/Linux-FCC624?style=for-the-badge&logo=linux&logoColor=black)
![AI](https://img.shields.io/badge/Powered_by-Claude-3F7D58?style=for-the-badge)
![Offline first](https://img.shields.io/badge/Offline-first-2F6B4F?style=for-the-badge)

**🗺️ Plan** · **🤖 AI itinerary** · **🧳 Pack** · **💸 Budget** · **📍 On the trip**

</div>

---

## ✨ Why Packaroo?

Trips are easier when everything lives in one place. Packaroo gives you a full-screen map, a clean itinerary, and friendly helpers for the boring parts, so you can spend your energy looking forward to the adventure. It works fully offline with no account, and sign-in unlocks syncing and sharing with your travel crew.

## 📸 A peek inside

<div align="center">

| Itinerary | Packing |
|:---:|:---:|
| <img src="docs/screenshots/itinerary-light.png" alt="Itinerary tab in the light theme" width="420" /> | <img src="docs/screenshots/packing-light.png" alt="Packing tab in the light theme" width="420" /> |
| **Budget** | **Today (dark theme)** |
| <img src="docs/screenshots/budget-light.png" alt="Budget tab in the light theme" width="420" /> | <img src="docs/screenshots/today-dark.png" alt="Today tab in the dark theme" width="420" /> |

<sub>Shown with sample trip data. The map basemap is not loaded in these captures.</sub>

</div>

---

## 🧭 Features

### 🗺️ Trip planner

| | |
|---|---|
| 📍 **Map-first planning** | Search any place and add it as a stop on a full-screen map. |
| 🗓️ **Day-by-day itinerary** | Nights per stop, dated days, and plans for each day. |
| 🚆 **Getting around** | Record how you travel between stops. |
| ✋ **Drag and drop** | Reorder stops and plans by dragging. |
| 🔀 **Smart route order** | One click to suggest a stop order that shortens the distance. |
| 💡 **Ideas board** | Save places you might visit, and vote on favourites together. |
| 🎟️ **Bookings** | Keep flights, stays and tickets with their details together. |
| 🔔 **Gentle nudges** | Tips that point out missing transport, empty days or unpacked items. |

### 🤖 AI assistant (bring your own Claude key)

| | |
|---|---|
| 🪄 **Itinerary builder** | Describe your dream trip and get a suggested route with nights per stop. |
| 🌅 **Plan a day** | Ask for activities near a stop, then add the ones you like. |
| 📧 **Booking from email** | Paste a confirmation email and Packaroo fills in the booking. |
| 📋 **Import places** | Paste an article or list and turn the places mentioned into stops. |
| 💬 **Trip chat** | Ask questions about your own trip and get practical suggestions. |

Your API key stays on your computer, and AI is entirely optional.

### 🧳 Packing

- 🗂️ **Categorised lists** for Clothing, Toiletries, Essentials, Electronics, Health and Extras, ready to go.
- ⭕ **Progress rings** show how much of each category is packed.
- ➕ **Make it yours** with custom categories, and delete any category or item you don't need.

### 💸 Budget

- 💶 **Spend in any currency** with 25 currencies and your own exchange rate, converted to your home currency.
- 🏷️ **Categories** for stay, transport, food, activities, shopping and other.
- 🤝 **Who owes who** keeps shared costs fair between travellers.

### 📍 On the trip

| | |
|---|---|
| 📆 **Today** | Today's plans in order, with the next one highlighted. |
| ✅ **Tick things off** | Mark plans as done as you go. |
| 📔 **Journal** | A daily diary with photos that stays with you. |

### ☁️ Sign-in, sync and sharing

- 🔐 **Optional accounts** with email and password.
- 🔄 **Sync across devices** and keep working offline.
- 👨‍👩‍👧 **Invite family and friends** by email to plan together.
- ⚡ **Live updates** when someone else makes a change.

### 🎨 Look and feel

- 🌿 **Eucalyptus-green design** with floating glass panels over the map.
- 🌗 **Light and dark themes**, remembered between visits.
- 🔤 **Friendly typography** that stays easy to read.

### 📤 Take it with you

- 🖨️ **Printable itinerary** you can save as a PDF.
- 📅 **Calendar export** (.ics) for your phone or computer calendar.
- 💾 **Backup and restore** so your trips are always safe.

### 🔄 Always up to date

Packaroo checks for new versions when it opens and offers **Update and restart** when one is ready. Updates are cryptographically verified.

---

## 🖥️ Platforms

| Windows | macOS | Linux | iOS | Android |
|:---:|:---:|:---:|:---:|:---:|
| ✅ | ✅ | ✅ | 🔜 v2 | 🔜 v2 |

Download the latest installer from the [Releases page](https://github.com/lmaule/packaroo/releases).

---

<details>
<summary><b>🛠️ For developers</b></summary>

<br />

Packaroo is built with Tauri 2, React and TypeScript. Quick start (Node 22, Rust stable and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)):

```sh
npm install
npm run tauri dev
```

Setup for cloud sync, releases and auto-update is in the [developer guide](docs/DEVELOPMENT.md).

</details>

<div align="center">

Made with 💚 for happy travels.

</div>
