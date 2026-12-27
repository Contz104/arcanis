# ARCANIS — Device Pairing, Sync & Streaming Guide

## 1. Temporary QR Code Pairing (Milestone 01)
1. Open **Devices & Sync** on Device A (e.g. Desktop) and press **Generate QR Code**.
2. ARCANIS renders a scannable ISO-18004 QR code encoding a clickable HTTPS link (`https://contz104.github.io/arcanis/?pair=...`) with a random 96-bit temporary token expiring in **5 minutes**.
3. Scan the QR code with Device B's camera app (or paste the URL into **Validate & Pair**).
4. Device B opens ARCANIS and displays an **explicit confirmation dialog**. Approving registers the peer in IndexedDB (`device_records`).
5. **Security Note:** QR pairing NEVER grants automatic camera access or starts live video streaming. You can **Disconnect** or permanently **Revoke** any paired device at any time.

---

## 2. Choosing a Synchronization Transport (Milestone 02)
Because GitHub Pages provides static HTTPS hosting with no built-in WebSocket server, ARCANIS offers 3 replaceable transport options:

1. **Local Tab Sync (`BroadcastChannel`) — Zero Server:** Click **Enable Local Tab Sync** in two ARCANIS tabs on the same browser (e.g. one in Desktop View, one in Smartphone View) to test instant real-time metadata sync.
2. **Serverless Manual WebRTC SDP — Zero Server (Cross-Device):**
   - Device A: Click **1. Create WebRTC Offer** → copy the JSON.
   - Device B: Paste into Remote SDP box → click **2. Accept Offer → Answer** → copy Answer JSON.
   - Device A: Paste Answer JSON → click **3. Apply Answer** to open an encrypted P2P WebRTC DataChannel.
3. **Optional WebSocket Signaling Adapter (`wss://...`):** Enter your own free/self-hosted signaling WebSocket URL and click **Connect WS Signaling** to automate SDP exchange across devices.

---

## 3. Optional Opt-In Live Camera Streaming (Milestone 03)
- Live camera streaming is **optional** and **disabled by default**.
- After establishing a WebRTC peer connection and starting your local camera, click **Stream to Peer** / **Stream Camera** and confirm the consent modal.
- A visible **● STREAMING TO PEER** / **● REMOTE LIVE** indicator appears with an immediate **Stop Stream** button. Streams are never recorded automatically, and local AI detection continues running independently.

---

## 4. Offline Synchronization Queue (Milestone 04-A)
- When offline or disconnected from a paired peer, outbound metadata envelopes queue in IndexedDB `synchronization_queue`.
- On reconnect or network recovery, ARCANIS automatically flushes pending items, deduplicates envelopes, and resolves timestamp conflicts safely (Last-Write-Wins) without deleting valid local records.
