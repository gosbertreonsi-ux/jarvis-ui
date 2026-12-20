# JARVIS UI

## Architecture and request flow

```mermaid
flowchart LR
N0["Browser console"] --> N1["WebSocket localhost:8080/jarvis-core"] --> N2["Telemetry and command UI"]
```

## Actual selected folder structure

```text
jarvis-ui/
src/app/{page.tsx,layout.tsx,globals.css}
src/context/AuthContext.tsx
public/
vault/
package.json
package-lock.json
next.config.mjs
tailwind.config.ts
README.md
```

Paths are from inspected repository listings; braces group actual siblings. Unexpanded directories and ancillary configuration are omitted.

## Local installation

Use a maintained Node.js version compatible with the manifest. Run npm.cmd ci. Run npm.cmd run dev and open http://localhost:3000.

## Engineering review

Legacy WebSocket client; compatibility with current Nexora core not established. Review authentication, speech permission, vault contents without exposing secrets, and Next.js dependency security.

## Verification and release

Run npm.cmd run build and verify responsive pages and error states. Capture genuine screenshots after running. No verified public URL. Source review only: no runtime tests, screenshots or application repairs performed.
