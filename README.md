# KOVO Footwear

A React and TypeScript storefront built with Vite. The default page opens the men's collection. Select the KOVO logo to see the full catalog.

## Run locally

Use Node.js 24 and npm. On the original Mac, a project-local Node.js installation is available. Run the following from the project folder to use it in the current shell.

```sh
export PATH="$PWD/.tools/bin:$PATH"
```

Install dependencies on a fresh checkout and start the development server.

```sh
npm ci
npm run dev
```

Run `npm run build` to type-check the frontend and build the static site in `dist/`. Run `npm test` with Google Chrome installed for Playwright checks at 320, 390 and 1366 pixels.

## Sample data and WordPress

- The 18 sample products, EU sizes, prices in NPR and delivery charges live in [src/catalog.ts](src/catalog.ts). The generated images are in [public/images](public/images). Replace the product data and photos with real inventory before launch.
- Map future WordPress products to the Product type and replace the local fixtures. Use stable product and variant IDs for wishlist and bag entries. The current bag identifies a variant by product ID and size.
- [src/App.tsx](src/App.tsx) manages navigation and saves the wishlist and bag in browser storage. [src/Storefront.tsx](src/Storefront.tsx) renders the catalog, filters and navigation. [src/Shopping.tsx](src/Shopping.tsx) handles the product view, search, bag and checkout preview.
- Delivery form values stay in memory while checkout is open. There is no payment or order submission. Connect checkout to the backend and validate stock, prices and delivery fees on the server before enabling purchases.
