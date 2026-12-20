# QuickBoard — Simple Online Whiteboard

A small browser-based whiteboard built with React, TypeScript, Vite and Konva.

## Features

- **Select mode:** select, drag and resize an object.
- **Draw mode:** draw smooth freehand strokes; choose a colour and line thickness.
- **Text mode:** insert text and change its content, colour and font size.
- **Images:** upload an image and move/resize it on the board.
- Responsive layout for desktop, tablet and phone.
- Autosaves the current board in the current browser using local storage.

## Run locally

You need Node.js 20.19+ (or 22.12+) and npm.

```bash
npm install
npm run dev
```

Open the local address printed by Vite, usually `http://localhost:5173`.

To test from another device on the same Wi-Fi network:

```bash
npm run dev -- --host 0.0.0.0
```

Then open `http://YOUR-COMPUTER-LAN-IP:5173` on the other device. Both devices must be on the same network, and the computer firewall must allow the connection.

## Production build

```bash
npm run build
npm run preview
```

The production website is generated in `dist/`.

## Publish it so other devices can open it

### Simplest method: Vercel Drop

1. Unzip the project folder.
2. Sign in to Vercel.
3. Open <https://vercel.com/drop>.
4. Drag the `quickboard` project folder (or its ZIP) onto the page.
5. Vercel detects the Vite project, builds it and gives you a public `*.vercel.app` URL.
6. Send that URL to the person using another PC or phone. They only need a browser and an internet connection.

You do not need to create a GitHub repository for this first deployment. A dropped project is not automatically redeployed when you change source files; upload the updated folder again, or connect a Git repository for automatic deployments. Vercel documents this flow at <https://vercel.com/docs/drop>.

### Optional: automatic deployment from GitHub

1. Create a GitHub repository and upload/push the contents of this folder.
2. In Vercel, choose **New Project** and import that GitHub repository.
3. Keep the detected Vite settings: build command `npm run build`, output directory `dist`.
4. Deploy. Later pushes to the production branch trigger new deployments.

## Important MVP limitation

This version is a **hosted, browser-local whiteboard**, not a shared collaborative board. The website can be opened from any internet-connected device, but each browser has its own saved board. The board is stored in that browser's local storage; it is not synchronized between users or devices. Real-time shared editing needs a backend (for example, Supabase or Firebase) and a board-sharing/room system.

Uploaded images are limited to 1.2 MB each in this MVP to reduce the chance of filling browser storage. Clearing browser data can remove the locally saved board.
