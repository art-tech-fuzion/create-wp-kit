# create-wp-kit - V1.2.0

> **A React / Next.js-style modular WordPress plugin generator and Node.js production bundler.**  
> Write clean, component-based `.php`, `.css`, and `.js` files in development — ship per-page `1 CSS + 1 JS` bundles, `manifest.json`, and comment-stripped PHP in production.

**Repository:** [https://github.com/art-tech-fuzion/create-wp-kit](https://github.com/art-tech-fuzion/create-wp-kit)

---

## Why Use `create-wp-kit`?

| Feature | Traditional WP Plugin | **create-wp-kit** |
|---|---|---|
| **Development Style** | Monolithic files or manual `wp_enqueue_*` | Modular component folders + `{prefix}_import()` |
| **HTTP Requests (Live)** | 15–30+ separate CSS/JS files | **1 CSS + 1 JS** per page (`manifest.json`) |
| **JS Compression** | Manual or unminified | AST-safe **`terser`** minification (`defer`) |
| **CSS `url(...)` Paths** | Breaks when bundled into another folder | **Auto-rewritten** relative to bundle output |
| **PHP Output** | Raw comments shipped or broken | **Comments stripped** (`index.php` untouched) |
| **Plugin Modes** | One-size-fits-all | **Frontend Only**, **Admin Only**, or **Both** |
| **Security** | Often forgotten | `ABSPATH` guards + `index.php` in every folder |

---

## Requirements

- **Node.js** `>= 18` (`npm` / `npx`)
- **PHP** `>= 7.4` (for `php -l` syntax validation & PHP comment stripping)
- **`zip`** CLI (pre-installed on macOS/Linux; on Windows use Git Bash / WSL)

---

## Quick Start (Zero Local Install)

### 1. Create a New Modular Plugin

Run directly from GitHub anywhere on your machine:

```bash
npx github:art-tech-fuzion/create-wp-kit
```

### 2. Add Admin Module Later (to a Frontend-Only Plugin)

If you started with **Frontend Only** and later need an **Admin Dashboard**, run:

```bash
npx github:art-tech-fuzion/create-wp-kit --add-admin ./mystore-ecom
```
*(Replace `./mystore-ecom` with your actual plugin folder path.)*

### 3. Build Production `.zip`

Inside the generated plugin folder (for example `mystore-ecom`):

```bash
cd mystore-ecom
npm install
npm run build
```

This creates `mystore-ecom.zip` ready to upload in **WordPress Admin → Plugins → Add New → Upload Plugin**.

---

## How It Works (Architecture & Build Pipeline)

### Dev Mode vs Production Build

```mermaid
flowchart LR
    A["Developer Writes Modular Code"] --> B{"Mode?"}
    B -->|"Dev Mode (No manifest.json)"| C["loader.php loads individual CSS & JS"]
    B -->|"Run: npm run build"| D["build.js reads plugin.config.json & registry.php"]
    D --> E["Resolves recursive import() tree per template"]
    E --> F["Merges & minifies 1 CSS + 1 JS per page"]
    E --> G["Rewrites CSS url() paths & strips PHP comments"]
    F --> H["Generates assets/bundles/manifest.json + .zip"]
    H --> I["Live Site: loader.php serves 1 CSS + 1 JS with defer"]
```

### Runtime Component Graph

```mermaid
flowchart TD
    Root["index.php (Plugin Entry & Constants)"] --> Reg["includes/registry.php (Frontend Map)"]
    Root --> Adm["includes/admin-registry.php (Optional Admin Map)"]
    Root --> Load["includes/loader.php (Engine & Bundle Switcher)"]
    Root --> Route["includes/routing.php (Optional Custom URLs)"]
    Load --> Tpl["frontend/templates/homepage/homepage.php"]
    Tpl -->|"prefix_import('registry/header')"| Comp["frontend/components/header/"]
    Load -->|"Dev Mode"| Ind["Individual CSS & JS Files"]
    Load -->|"Prod Mode (manifest.json)"| Bun["assets/bundles/homepage.min.css + .min.js"]
```

---

## Interactive Setup Prompts

When running `npx github:art-tech-fuzion/create-wp-kit`, the CLI asks:

1. **Plugin Name** *(e.g. `MyStore Ecom`)*
2. **Plugin Slug / Folder** *(e.g. `mystore-ecom`)*
3. **Unique Prefix** *(e.g. `mystore` → generates `mystore_`, `mystore-`, `MYSTORE_`)*
4. **Plugin Mode:**
   - `1) Frontend Only`
   - `2) Admin Only`
   - `3) Both (Frontend + Admin)`
5. **Include Custom URL Routing (`includes/routing.php`)?** *(`y/n`)*
6. **Author Name & Initial Version**
7. **Parent Directory**

---

## Generated Project Structure (Example: `mystore-ecom`)

```text
mystore-ecom/
├── package.json              # Scripts ("build": "node build.js") & terser devDependency
├── plugin.config.json        # Plugin metadata, bundleDir & zip exclude rules
├── build.js                  # Node.js bundler, PHP comment stripper & zip builder
├── .gitignore                # Ignores node_modules/, *.zip, assets/bundles/
├── README.md                 # Project quick-reference
├── index.php                 # WP plugin header, constants & optional lifecycle hooks
├── includes/
│   ├── loader.php            # Core engine: mystore_import(), Dev vs Prod manifest loader
│   ├── registry.php          # (Frontend) Templates, globals, libraries & components
│   ├── admin-registry.php    # (Admin) Menu pages, globals & reusable admin components
│   ├── routing.php           # (Optional) Custom URL rewrite rules example
│   └── helpers/
│       └── common-helper.php # Core utilities & WP_DEBUG error logger
├── assets/
│   ├── global.css            # Global CSS variables, base reset & .mystore-inner layout
│   └── global.js             # Global frontend scripts
├── frontend/
│   ├── frontend-main.php     # Frontend bootstrap (global hooks, shortcodes, filters)
│   ├── templates/homepage/   # Sample template (.php, .css, .js)
│   └── components/header/    # Sample component (.php, .css, .js)
└── admin/
    ├── admin-main.php        # Admin bootstrap (global admin hooks, settings, notices)
    ├── templates/dashboard/  # Sample admin page (.php, .css, .js)
    └── components/card/      # Sample admin component (.php, .css, .js)
```

---

## Every File & Folder Explained (A to Z)

| File / Folder | What It Does & When to Edit |
|---|---|
| **`index.php`** | WordPress plugin header, constants (`MYSTORE_PLUGIN_DIR`, `MYSTORE_PLUGIN_URL`), optional activation/deactivation hooks, and loads `includes/` + `frontend-main.php` / `admin-main.php`. |
| **`package.json`** | Holds `"build": "node build.js"` and `terser` devDependency. Run `npm install` once. |
| **`plugin.config.json`** | Build settings: plugin slug, prefix, `bundleDir`, `outputZip`, and `excludeDirs` / `excludeFiles`. |
| **`build.js`** | Production bundler: reads `registry.php`, merges & minifies per-template `1 CSS + 1 JS`, rewrites CSS `url(...)`, generates `manifest.json`, strips PHP comments, injects security `index.php`, and creates `.zip`. |
| **`includes/loader.php`** | Framework engine: `mystore_import()`, template dropdown registration, and automatic Dev vs Production (`manifest.json`) switching. **No edits needed.** |
| **`includes/registry.php`** | Frontend map with 3 sections: `'templates'` (pages), `'globals'` (global CSS/JS & conditional libs), `'items'` (helpers & UI components). |
| **`includes/admin-registry.php`** | Admin map with 3 sections: `'pages'` (WP menu pages), `'globals'`, and `'components'` (`mystore_admin_import()`). |
| **`includes/routing.php`** | *(Optional)* Custom URL rewrite rules and route-to-template mapping. |
| **`includes/helpers/common-helper.php`** | Shared PHP helpers and `WP_DEBUG`-aware error logger (`mystore_report_error()`). |
| **`assets/global.css` & `global.js`** | Design tokens (`:root`), base reset, `.mystore-inner` container, and global frontend JS. |
| **`frontend/frontend-main.php`** | Global frontend WordPress hooks, shortcodes, or filters. |
| **`frontend/templates/` & `components/`** | Modular frontend pages and reusable UI components (`.php`, `.css`, `.js`). |
| **`admin/admin-main.php`** | Global admin WordPress hooks, notices, or settings registration. |
| **`admin/templates/` & `components/`** | Admin dashboard pages and reusable admin UI components (`.php`, `.css`, `.js`). |

> During `npm run build`, `build.js` automatically injects a security `index.php` (`// Silence is golden.`) into every folder inside the production `.zip` to prevent directory browsing.

---

## Developer Guide (How to Add Features)

### 1. Register & Import a New Component
Add your component in `includes/registry.php` under `'items'`:
```php
'hero-banner' => array(
    'php' => 'frontend/components/hero-banner/hero-banner.php',
    'css' => 'frontend/components/hero-banner/hero-banner.css',
    'js'  => 'frontend/components/hero-banner/hero-banner.js',
),
```
Then call it inside any template (or inside another component):
```php
$HeroBanner = mystore_import('registry/hero-banner');
$HeroBanner();
```

### 2. Add a Desktop-Only / Mobile-Only Library
In `includes/registry.php` under `'globals'`, set `'bundle' => false` so it stays standalone instead of merging into page bundles:
```php
'smooth-scroll' => array(
    'js'        => 'assets/libs/smooth-scroll.js',
    'bundle'    => false,
    'condition' => 'desktop', // 'all' | 'desktop' | 'mobile'
),
```

### 3. Pass Dynamic PHP Data to JS
- **Global settings:** Automatically available in `window.mystoreConfig` (`ajaxUrl`, `homeUrl`, `debug`).
- **Component-specific data:** Use HTML `data-*` attributes on your component wrapper, or call:
  ```php
  mystore_localize_asset('mystore-hero-banner', 'mystoreHeroData', array(
      'nonce' => wp_create_nonce('mystore_hero'),
  ));
  ```

### 4. Configure What Stays Out of Production `.zip`
Edit `plugin.config.json`:
- `excludeDirs`: Folders skipped during `npm run build` (e.g. `.git`, `node_modules`, `uploads`).
- `excludeFiles`: Dev files skipped during `npm run build` (e.g. `package.json`, `build.js`, `plugin.config.json`).

---

## Troubleshooting

- **`terser` not found:** Run `npm install` inside your generated plugin folder before `npm run build`.
- **Custom URL route returns 404:** After adding a new `add_rewrite_rule()` in `includes/routing.php`, go to **WordPress Admin → Settings → Permalinks → Save Changes** (or flush on activation).
- **Changes not visible on live site:** Re-run `npm run build`, upload the new `.zip`, and purge your WordPress/server page cache.
