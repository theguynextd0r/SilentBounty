# SilentBounty web app

React + Vite front end for the SilentBounty contracts on BSC testnet. Encryption and decryption run in the
browser with `@fhevm/sdk` (single-threaded WASM, embedded in the bundle, so any static host works).

```
npm install
npm run dev      # local
npm run build    # production build in dist/
```

Deploy: Vercel, project root `web`, framework preset Vite.
