#!/usr/bin/env node
/**
 * WordPress Modular Plugin Generator (Pure Node.js CLI — npx ready)
 *
 * - Zero Python required; runs directly via `npx github:art-tech-fuzion/create-wp-kit`
 * - Supports Frontend Only, Admin Only, Both, and `--add-admin <plugin_dir>`
 * - Generates Node.js `build.js` + `package.json` (`npm run build`), `plugin.config.json`,
 *   `loader.php`, `registry.php`, `admin-registry.php`, optional `routing.php`.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const GITIGNORE_TPL = `# OS & Editor
.DS_Store
Thumbs.db
.idea/
.vscode/
*.swp

# Logs & Backups
*.log
*.bak

# Dependencies, Build & Production Artifacts
node_modules/
vendor/
*.zip
assets/bundles/
`;

function slugify(text) {
  return String(text || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'my-plugin';
}

function cleanPrefix(text) {
  return String(text || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '') || 'myplug';
}

function writeText(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function tplFrontendGlobalCss(prefix) {
  return `/* ============================================================================
 * 1. FRONTEND DESIGN TOKENS
 * ============================================================================ */
:root {
  --${prefix}-primary: #171717;
  --${prefix}-secondary: #ffffff;
  --${prefix}-accent: #e08e00;
  --${prefix}-border: #e2e8f0;
  --${prefix}-light: #f7f7f7;
}

/* ============================================================================
 * 2. FRONTEND BASE RESET (Zero-Specificity :where() Guards)
 * ============================================================================ */
*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  -webkit-tap-highlight-color: transparent;
  outline: 0;
}

html {
  font-size: 10px;
  scroll-behavior: smooth;
}

:where(img) {
  max-width: 100%;
  height: auto;
  display: block;
}

:where(a) {
  color: inherit;
  text-decoration: none;
}

:where(button) {
  font-family: inherit;
  border: none;
  background: none;
  cursor: pointer;
}

:where(svg:not([width]):not([height])) {
  width: 1em;
  height: 1em;
  display: inline-block;
  flex-shrink: 0;
}

/* ============================================================================
 * 3. LAYOUT CONTAINER & SHELL
 * ============================================================================ */
.${prefix}-inner {
  width: clamp(280px, 95%, 1500px);
  position: relative;
  margin-left: auto;
  margin-right: auto;
}

body.${prefix}-body {
  background-color: var(--${prefix}-secondary);
  color: var(--${prefix}-primary);
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  width: 100%;
}

.${prefix}-wrapper {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  position: relative;
  width: 100%;
}

.${prefix}-main-content {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  align-items: center;
  width: 100%;
}
`;
}

function tplAdminGlobalCss(prefix) {
  return `/* ============================================================================
 * 1. ADMIN DESIGN TOKENS
 * ============================================================================ */
:root {
  --${prefix}-admin-primary: #0a0a0a;
  --${prefix}-admin-secondary: #ffffff;
  --${prefix}-admin-accent: #e08e00;
  --${prefix}-admin-border: #e2e8f0;
  --${prefix}-admin-light: #f7f7f7;
}

/* ============================================================================
 * 2. SHARED ADMIN SHELL LAYOUT
 * ============================================================================ */
.${prefix}-admin-wrap,
.${prefix}-admin-wrap *,
.${prefix}-admin-wrap *::before,
.${prefix}-admin-wrap *::after {
  box-sizing: border-box;
}

.${prefix}-admin-wrap {
  margin: 1.25rem 1.25rem 1.25rem 0.125rem;
  color: var(--${prefix}-admin-primary);
}
`;
}

function tplPackageJson(slug, version, author) {
  return JSON.stringify(
    {
      name: slug,
      version,
      private: true,
      author,
      scripts: { build: 'node build.js' },
      devDependencies: { terser: '^5.37.0' },
    },
    null,
    2
  ) + '\n';
}

function tplRootIndex(name, slug, prefix, version, author, hasFrontend, hasAdmin, hasRouting) {
  const upper = prefix.toUpperCase();
  const reqs = [];
  if (hasFrontend) reqs.push(`require_once ${upper}_PLUGIN_DIR . 'includes/registry.php';`);
  if (hasAdmin) reqs.push(`require_once ${upper}_PLUGIN_DIR . 'includes/admin-registry.php';`);
  reqs.push(`require_once ${upper}_PLUGIN_DIR . 'includes/loader.php';`);
  if (hasRouting) reqs.push(`require_once ${upper}_PLUGIN_DIR . 'includes/routing.php';`);
  if (hasFrontend) reqs.push(`require_once ${upper}_PLUGIN_DIR . 'frontend/frontend-main.php';`);
  if (hasAdmin) reqs.push(`require_once ${upper}_PLUGIN_DIR . 'admin/admin-main.php';`);

  return `<?php
/**
 * Plugin Name: ${name}
 * Description: Modular WordPress plugin built with Dev-to-Prod bundle architecture.
 * Version:     ${version}
 * Author:      ${author}
 * Text Domain: ${slug}
 */

if (!defined('ABSPATH')) {
    exit;
}

define('${upper}_VERSION', '${version}');
define('${upper}_PLUGIN_DIR', plugin_dir_path(__FILE__));
define('${upper}_PLUGIN_URL', plugin_dir_url(__FILE__));
define('${upper}_ASSETS_URL', ${upper}_PLUGIN_URL . 'assets/images');

/*
 * Optional Lifecycle Hooks (Uncomment only if you need DB/Rewrite setup on activation):
 *
 * register_activation_hook(__FILE__, function () {
 *     // Create custom DB tables or call flush_rewrite_rules();
 * });
 *
 * register_deactivation_hook(__FILE__, function () {
 *     // Cleanup scheduled hooks or call flush_rewrite_rules();
 * });
 */

${reqs.join('\n')}
`;
}

function tplCommonHelper(prefix, name) {
  return `<?php

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Log an error to PHP server logs, and expose console error when WP_DEBUG is active.
 *
 * @param string $source  Component or module label.
 * @param string $message Error message details.
 * @return void
 */
function ${prefix}_report_error($source, $message)
{
    $source  = trim((string) $source);
    $message = trim((string) $message);
    $full    = '' !== $source ? ($source . ' - ' . $message) : $message;

    error_log('[${name}] ' . $full);

    if (defined('WP_DEBUG') && WP_DEBUG) {
        $encoded       = wp_json_encode($full);
        $target_handle = (function_exists('${prefix}_active_bundle_handle') && '' !== ${prefix}_active_bundle_handle())
            ? ${prefix}_active_bundle_handle()
            : '${prefix}-global-site_core';
        wp_add_inline_script($target_handle, 'console.error(' . $encoded . ');');
    }
}
`;
}

function tplRegistry(prefix) {
  return `<?php

/**
 * ============================================================================
 * FRONTEND REGISTRY BOOK
 * ============================================================================
 * Central map of all frontend templates, global assets, helpers, and components.
 * Both Dev Mode (loader.php) and Production Build (build.js) read this file.
 */

if (!defined('ABSPATH')) {
    exit;
}

function ${prefix}_get_registry()
{
    return array(
        /* ====================================================================
         * 1. TEMPLATES (Full Pages & WordPress Custom Page Templates)
         * --------------------------------------------------------------------
         * WHY: Registers full-page templates in WordPress Page Attributes and
         *      tells build.js which pages need their own 1 CSS + 1 JS bundle.
         * HOW TO USE:
         *   'my-page' => array(
         *       'label' => 'My Custom Page', // Shows in WP Page Template dropdown
         *       'php'   => 'frontend/templates/my-page/my-page.php',
         *       'css'   => 'frontend/templates/my-page/my-page.css',
         *       'js'    => 'frontend/templates/my-page/my-page.js',
         *   ),
         * ==================================================================== */
        'templates' => array(
            'homepage' => array(
                'label' => 'Custom Homepage',
                'php'   => 'frontend/templates/homepage/homepage.php',
                'css'   => 'frontend/templates/homepage/homepage.css',
                'js'    => 'frontend/templates/homepage/homepage.js',
            ),
        ),

        /* ====================================================================
         * 2. GLOBALS (Shared Design Tokens, Core JS & Conditional Libraries)
         * --------------------------------------------------------------------
         * WHY: Loaded on every frontend page before template/component assets.
         * OPTIONAL FLAGS FOR EXTERNAL / CONDITIONAL LIBRARIES:
         *   'bundle'    => false,                // Keep standalone (not merged into page bundle)
         *   'condition' => 'desktop' | 'mobile' | 'all'
         * EXAMPLE:
         *   'smooth-scroll' => array(
         *       'js'        => 'assets/libs/smooth-scroll.js',
         *       'bundle'    => false,
         *       'condition' => 'desktop',
         *   ),
         * ==================================================================== */
        'globals' => array(
            'site_core' => array(
                'css' => 'assets/frontend/global.css',
                'js'  => 'assets/frontend/global.js',
            ),
        ),

        /* ====================================================================
         * 3. ITEMS (PHP-Only Helpers & Reusable UI / Section Components)
         * --------------------------------------------------------------------
         * WHY: Any helper or component registered here can be loaded anywhere
         *      using: $Comp = ${prefix}_import('registry/key'); $Comp();
         *      CSS & JS are auto-enqueued (Dev) or auto-bundled (Production).
         * - PHP-only helper (no 'css'/'js'): included immediately on import.
         * - UI component (has 'php' + optional 'css'/'js'): returns a render closure.
         * ==================================================================== */
        'items' => array(
            'common-helper' => array(
                'php' => 'includes/helpers/common-helper.php',
            ),
            'header' => array(
                'php' => 'frontend/components/header/header.php',
                'css' => 'frontend/components/header/header.css',
                'js'  => 'frontend/components/header/header.js',
            ),
        ),
    );
}
`;
}

function tplAdminRegistry(prefix, name, slug) {
  const upper = prefix.toUpperCase();
  return `<?php

/**
 * ============================================================================
 * ADMIN REGISTRY BOOK
 * ============================================================================
 * Central map of WordPress Admin menu pages, shared admin assets, and reusable
 * admin UI components. Keeps backend code 100% isolated from the frontend.
 */

if (!defined('ABSPATH')) {
    exit;
}

function ${prefix}_get_admin_registry()
{
    return array(
        /* ====================================================================
         * 1. ADMIN PAGES (Top-Level or Submenu Pages in /wp-admin/)
         * --------------------------------------------------------------------
         * WHY: Registers WP admin menu entries and auto-enqueues matching CSS/JS
         *      ONLY on that specific admin page (zero bloat on other WP screens).
         * ==================================================================== */
        'pages' => array(
            'dashboard' => array(
                'page_title' => '${name}',
                'menu_title' => '${name}',
                'capability' => 'manage_options',
                'menu_slug'  => '${slug}',
                'php'        => 'admin/templates/dashboard/dashboard.php',
                'css'        => 'admin/templates/dashboard/dashboard.css',
                'js'         => 'admin/templates/dashboard/dashboard.js',
            ),
        ),

        /* ====================================================================
         * 2. ADMIN GLOBALS (Shared Admin CSS/JS loaded on all plugin admin pages)
         * ==================================================================== */
        'globals' => array(
            'admin_core' => array(
                'css' => 'assets/admin/global.css',
                'js'  => 'assets/admin/global.js',
            ),
        ),

        /* ====================================================================
         * 3. ADMIN COMPONENTS (Reusable Admin Cards, Modals, Tables, Toasts)
         * --------------------------------------------------------------------
         * HOW TO USE:
         *   $Card = ${prefix}_admin_import('card'); $Card(array('title' => 'Stats'));
         * ==================================================================== */
        'components' => array(
            'card' => array(
                'php' => 'admin/components/card/card.php',
                'css' => 'admin/components/card/card.css',
                'js'  => 'admin/components/card/card.js',
            ),
        ),
    );
}

/**
 * Import and render a reusable Admin component from admin-registry.php.
 *
 * @param string $key Component key inside 'components'.
 * @return callable Renderer closure.
 */
function ${prefix}_admin_import($key)
{
    static $loaded = array();
    $reg  = ${prefix}_get_admin_registry();
    $comp = $reg['components'][$key] ?? array();
    if (empty($comp)) {
        return function () {};
    }
    if (empty($loaded[$key])) {
        $loaded[$key] = true;
        if (!empty($comp['css']) && file_exists(${upper}_PLUGIN_DIR . $comp['css'])) {
            wp_enqueue_style('${prefix}-adm-comp-' . sanitize_key($key), ${upper}_PLUGIN_URL . $comp['css'], array(), filemtime(${upper}_PLUGIN_DIR . $comp['css']));
        }
        if (!empty($comp['js']) && file_exists(${upper}_PLUGIN_DIR . $comp['js'])) {
            wp_enqueue_script('${prefix}-adm-comp-' . sanitize_key($key), ${upper}_PLUGIN_URL . $comp['js'], array('jquery'), filemtime(${upper}_PLUGIN_DIR . $comp['js']), true);
        }
    }
    $phpPath = !empty($comp['php']) ? ${upper}_PLUGIN_DIR . $comp['php'] : '';
    if (!$phpPath || !file_exists($phpPath)) {
        return function () {};
    }
    return function ($args = array()) use ($phpPath) {
        include $phpPath;
    };
}

add_action('admin_menu', function () {
    $reg = ${prefix}_get_admin_registry();
    foreach ($reg['pages'] ?? array() as $page) {
        add_menu_page(
            $page['page_title'],
            $page['menu_title'],
            $page['capability'],
            $page['menu_slug'],
            function () use ($page) {
                $php_file = ${upper}_PLUGIN_DIR . $page['php'];
                if (file_exists($php_file)) {
                    include $php_file;
                }
            },
            'dashicons-admin-generic',
            58
        );
    }
});

add_action('admin_enqueue_scripts', function ($hook) {
    $reg     = ${prefix}_get_admin_registry();
    $matched = false;
    foreach ($reg['pages'] ?? array() as $page) {
        if (false !== strpos((string) $hook, $page['menu_slug'])) {
            $matched = true;
            break;
        }
    }
    if (!$matched) {
        return;
    }

    $manifest = function_exists('${prefix}_get_bundle_manifest') ? ${prefix}_get_bundle_manifest() : array();
    if (!empty($manifest['admin']) && is_array($manifest['admin'])) {
        $adm = $manifest['admin'];
        $ver = !empty($adm['ver']) ? (string) $adm['ver'] : '1.0.0';
        if (!empty($adm['css']) && file_exists(${upper}_PLUGIN_DIR . $adm['css'])) {
            wp_enqueue_style('${prefix}-bundle-admin', ${upper}_PLUGIN_URL . $adm['css'], array(), $ver);
        }
        if (!empty($adm['js']) && file_exists(${upper}_PLUGIN_DIR . $adm['js'])) {
            wp_enqueue_script('${prefix}-bundle-admin', ${upper}_PLUGIN_URL . $adm['js'], array('jquery'), $ver, true);
        }
        return;
    }

    foreach ($reg['pages'] ?? array() as $key => $page) {
        if (false === strpos((string) $hook, $page['menu_slug'])) {
            continue;
        }
        if (!empty($page['css']) && file_exists(${upper}_PLUGIN_DIR . $page['css'])) {
            wp_enqueue_style('${prefix}-admin-' . sanitize_key($key), ${upper}_PLUGIN_URL . $page['css'], array(), filemtime(${upper}_PLUGIN_DIR . $page['css']));
        }
        if (!empty($page['js']) && file_exists(${upper}_PLUGIN_DIR . $page['js'])) {
            wp_enqueue_script('${prefix}-admin-' . sanitize_key($key), ${upper}_PLUGIN_URL . $page['js'], array('jquery'), filemtime(${upper}_PLUGIN_DIR . $page['js']), true);
        }
    }
    if (!empty($reg['globals'])) {
        foreach ($reg['globals'] as $gKey => $gAssets) {
            if (!empty($gAssets['css']) && file_exists(${upper}_PLUGIN_DIR . $gAssets['css'])) {
                wp_enqueue_style('${prefix}-adm-global-' . sanitize_key($gKey), ${upper}_PLUGIN_URL . $gAssets['css'], array(), filemtime(${upper}_PLUGIN_DIR . $gAssets['css']));
            }
            if (!empty($gAssets['js']) && file_exists(${upper}_PLUGIN_DIR . $gAssets['js'])) {
                wp_enqueue_script('${prefix}-adm-global-' . sanitize_key($gKey), ${upper}_PLUGIN_URL . $gAssets['js'], array(), filemtime(${upper}_PLUGIN_DIR . $gAssets['js']), true);
            }
        }
    }
});
`;
}

function tplLoader(prefix, hasFrontend, hasRouting) {
  const upper = prefix.toUpperCase();
  const routeCheck = hasRouting
    ? `
    if ('' === $bundle_key && function_exists('${prefix}_get_active_route_keys')) {
        foreach (${prefix}_get_active_route_keys() as $route_key) {
            if (isset($manifest[$route_key])) {
                $bundle_key = $route_key;
                break;
            }
        }
    }`
    : '';

  const frontendBlock = hasFrontend
    ? `
function ${prefix}_register_plugin_templates($templates)
{
    if (!function_exists('${prefix}_get_registry')) {
        return $templates;
    }
    $registry = ${prefix}_get_registry();
    if (!empty($registry['templates'])) {
        foreach ($registry['templates'] as $t) {
            if (!empty($t['php']) && !empty($t['label'])) {
                $templates[$t['php']] = $t['label'];
            }
        }
    }
    return $templates;
}
add_filter('theme_templates', '${prefix}_register_plugin_templates', 10, 4);
add_filter('theme_page_templates', '${prefix}_register_plugin_templates', 10, 4);

function ${prefix}_load_plugin_template($template)
{
    $page_id = get_queried_object_id();
    if (!$page_id || !function_exists('${prefix}_get_registry')) {
        return $template;
    }
    $page_template = get_post_meta($page_id, '_wp_page_template', true);
    $registry      = ${prefix}_get_registry();
    if (!empty($registry['templates'])) {
        foreach ($registry['templates'] as $t) {
            if (!empty($t['php']) && $page_template === $t['php'] && file_exists(${upper}_PLUGIN_DIR . $t['php'])) {
                return ${upper}_PLUGIN_DIR . $t['php'];
            }
        }
    }
    return $template;
}
add_filter('template_include', '${prefix}_load_plugin_template', 99);

function ${prefix}_get_bundle_manifest()
{
    static $manifest = null;
    if (null !== $manifest) {
        return $manifest;
    }
    $path = ${upper}_PLUGIN_DIR . 'assets/bundles/manifest.json';
    if (!file_exists($path)) {
        $manifest = array();
        return $manifest;
    }
    $decoded  = json_decode((string) file_get_contents($path), true);
    $manifest = is_array($decoded) ? $decoded : array();
    return $manifest;
}

function ${prefix}_resolve_active_bundle_key()
{
    static $resolved = null;
    if (is_admin()) {
        return '';
    }
    global $wp_query;
    if (!($wp_query instanceof WP_Query)) {
        return '';
    }
    if (null !== $resolved) {
        return $resolved;
    }
    $manifest = ${prefix}_get_bundle_manifest();
    if (empty($manifest)) {
        $resolved = '';
        return $resolved;
    }
    $registry   = function_exists('${prefix}_get_registry') ? ${prefix}_get_registry() : array();
    $bundle_key = '';
    $page_id    = get_queried_object_id();
    if ($page_id && !empty($registry['templates'])) {
        $current_template = get_post_meta($page_id, '_wp_page_template', true);
        foreach ($registry['templates'] as $t_key => $t_data) {
            if (!empty($t_data['php']) && $current_template === $t_data['php'] && isset($manifest[$t_key])) {
                $bundle_key = $t_key;
                break;
            }
        }
    }${routeCheck}
    $resolved = $bundle_key;
    return $resolved;
}

function ${prefix}_is_bundle_mode()
{
    return '' !== ${prefix}_resolve_active_bundle_key();
}

function ${prefix}_active_bundle_handle($set_handle = null)
{
    static $active = '';
    if (null !== $set_handle) {
        $active = (string) $set_handle;
    }
    if ('' === $active) {
        $bundle_key = ${prefix}_resolve_active_bundle_key();
        if ('' !== $bundle_key) {
            $manifest = ${prefix}_get_bundle_manifest();
            if (!empty($manifest[$bundle_key]['js'])) {
                return '${prefix}-bundle-' . sanitize_key($bundle_key);
            }
        }
    }
    return $active;
}

function ${prefix}_pending_localized_assets($entry = null)
{
    static $queue = array();
    if (null !== $entry) {
        $queue[] = $entry;
        return $queue;
    }
    $pending = $queue;
    $queue   = array();
    return $pending;
}

function ${prefix}_localize_asset($default_handle, $object_name, $data)
{
    $bundle_handle = ${prefix}_active_bundle_handle();
    $target_handle = '' !== $bundle_handle ? $bundle_handle : $default_handle;

    if (wp_script_is($target_handle, 'registered')) {
        return wp_localize_script($target_handle, $object_name, $data);
    }

    ${prefix}_pending_localized_assets(array(
        'default_handle' => $default_handle,
        'object_name'    => $object_name,
        'data'           => $data,
    ));

    return true;
}

function ${prefix}_flush_localized_assets()
{
    $pending = ${prefix}_pending_localized_assets();
    if (empty($pending)) {
        return;
    }
    $bundle_handle = ${prefix}_active_bundle_handle();
    foreach ($pending as $item) {
        $target_handle = '' !== $bundle_handle ? $bundle_handle : $item['default_handle'];
        if (wp_script_is($target_handle, 'registered')) {
            wp_localize_script($target_handle, $item['object_name'], $item['data']);
        }
    }
}
add_action('wp_enqueue_scripts', '${prefix}_flush_localized_assets', 998);

function ${prefix}_should_load_global($assets)
{
    $condition = !empty($assets['condition']) ? $assets['condition'] : 'all';
    if ('desktop' === $condition) {
        return !function_exists('wp_is_mobile') || !wp_is_mobile();
    }
    if ('mobile' === $condition) {
        return function_exists('wp_is_mobile') && wp_is_mobile();
    }
    return true;
}

function ${prefix}_enqueue_template_bundle($template_key)
{
    $manifest = ${prefix}_get_bundle_manifest();
    if (empty($manifest[$template_key]) || !is_array($manifest[$template_key])) {
        return false;
    }
    $bundle   = $manifest[$template_key];
    $version  = !empty($bundle['ver']) ? (string) $bundle['ver'] : '1.0.0';
    $registry = function_exists('${prefix}_get_registry') ? ${prefix}_get_registry() : array();
    $js_deps  = array();

    if (!empty($registry['globals']) && is_array($registry['globals'])) {
        foreach ($registry['globals'] as $group_key => $assets) {
            if (false !== ($assets['bundle'] ?? true) || !${prefix}_should_load_global($assets)) {
                continue;
            }
            if (!empty($assets['css']) && file_exists(${upper}_PLUGIN_DIR . $assets['css'])) {
                wp_enqueue_style('${prefix}-global-' . sanitize_key($group_key), ${upper}_PLUGIN_URL . $assets['css'], array(), filemtime(${upper}_PLUGIN_DIR . $assets['css']));
            }
            if (!empty($assets['js']) && file_exists(${upper}_PLUGIN_DIR . $assets['js'])) {
                $dep_handle = '${prefix}-global-' . sanitize_key($group_key);
                wp_enqueue_script($dep_handle, ${upper}_PLUGIN_URL . $assets['js'], array(), filemtime(${upper}_PLUGIN_DIR . $assets['js']), true);
                wp_script_add_data($dep_handle, 'strategy', 'defer');
                $js_deps[] = $dep_handle;
            }
        }
    }

    if (!empty($bundle['css']) && file_exists(${upper}_PLUGIN_DIR . $bundle['css'])) {
        wp_enqueue_style('${prefix}-bundle-' . sanitize_key($template_key), ${upper}_PLUGIN_URL . $bundle['css'], array(), $version);
    }
    if (!empty($bundle['js']) && file_exists(${upper}_PLUGIN_DIR . $bundle['js'])) {
        $js_handle = '${prefix}-bundle-' . sanitize_key($template_key);
        wp_enqueue_script($js_handle, ${upper}_PLUGIN_URL . $bundle['js'], $js_deps, $version, true);
        wp_script_add_data($js_handle, 'strategy', 'defer');
        ${prefix}_active_bundle_handle($js_handle);
        wp_localize_script($js_handle, '${prefix}Config', array(
            'ajaxUrl' => admin_url('admin-ajax.php'),
            'homeUrl' => home_url('/'),
            'debug'   => (defined('WP_DEBUG') && WP_DEBUG),
        ));
    }
    return '' !== ${prefix}_active_bundle_handle();
}

function ${prefix}_enqueue_plugin_assets()
{
    if (!function_exists('${prefix}_get_registry')) {
        return;
    }
    $bundle_key = ${prefix}_resolve_active_bundle_key();
    if ('' !== $bundle_key && ${prefix}_enqueue_template_bundle($bundle_key)) {
        return;
    }

    $registry = ${prefix}_get_registry();
    if (!empty($registry['globals'])) {
        $standalone_deps = array();
        foreach ($registry['globals'] as $group_key => $assets) {
            if (!${prefix}_should_load_global($assets)) {
                continue;
            }
            if (!empty($assets['css']) && file_exists(${upper}_PLUGIN_DIR . $assets['css'])) {
                wp_enqueue_style('${prefix}-global-' . sanitize_key($group_key), ${upper}_PLUGIN_URL . $assets['css'], array(), filemtime(${upper}_PLUGIN_DIR . $assets['css']));
            }
            if (!empty($assets['js']) && file_exists(${upper}_PLUGIN_DIR . $assets['js'])) {
                $handle  = '${prefix}-global-' . sanitize_key($group_key);
                $js_deps = ('site_core' === $group_key) ? $standalone_deps : array();
                wp_enqueue_script($handle, ${upper}_PLUGIN_URL . $assets['js'], $js_deps, filemtime(${upper}_PLUGIN_DIR . $assets['js']), true);
                if (false === ($assets['bundle'] ?? true)) {
                    $standalone_deps[] = $handle;
                }
                if ('site_core' === $group_key) {
                    wp_localize_script($handle, '${prefix}Config', array(
                        'ajaxUrl' => admin_url('admin-ajax.php'),
                        'homeUrl' => home_url('/'),
                        'debug'   => (defined('WP_DEBUG') && WP_DEBUG),
                    ));
                }
            }
        }
    }
}
add_action('wp_enqueue_scripts', '${prefix}_enqueue_plugin_assets');

function ${prefix}_enqueue_imported_item($key, $items, &$visited)
{
    if (isset($visited[$key]) || !isset($items[$key])) {
        return;
    }
    $visited[$key] = true;
    $item          = $items[$key];
    if (is_admin() || (empty($item['css']) && empty($item['js'])) || ${prefix}_is_bundle_mode()) {
        return;
    }
    if (!empty($item['css']) && file_exists(${upper}_PLUGIN_DIR . $item['css'])) {
        wp_enqueue_style('${prefix}-' . sanitize_key($key), ${upper}_PLUGIN_URL . $item['css'], array('${prefix}-global-site_core'), filemtime(${upper}_PLUGIN_DIR . $item['css']));
    }
    if (!empty($item['js']) && file_exists(${upper}_PLUGIN_DIR . $item['js'])) {
        wp_enqueue_script('${prefix}-' . sanitize_key($key), ${upper}_PLUGIN_URL . $item['js'], array(), filemtime(${upper}_PLUGIN_DIR . $item['js']), true);
    }
    if (!empty($item['php']) && file_exists(${upper}_PLUGIN_DIR . $item['php'])) {
        $contents = file_get_contents(${upper}_PLUGIN_DIR . $item['php']);
        if ($contents && preg_match_all('/${prefix}_import\\s*\\(\\s*[\\x27"](?:registry\\/)?([a-zA-Z0-9_-]+)[\\x27"]\\s*\\)/', $contents, $matches)) {
            foreach ($matches[1] as $nested_key) {
                ${prefix}_enqueue_imported_item($nested_key, $items, $visited);
            }
        }
    }
}

function ${prefix}_import($path)
{
    static $visited = array();
    if (!function_exists('${prefix}_get_registry')) {
        return function () {};
    }
    $key      = preg_replace('/^registry\\//', '', trim((string) $path));
    $registry = ${prefix}_get_registry();
    $items    = $registry['items'] ?? array();
    if (!isset($items[$key])) {
        return function () {};
    }
    ${prefix}_enqueue_imported_item($key, $items, $visited);
    $item     = $items[$key];
    $php_path = !empty($item['php']) ? ${upper}_PLUGIN_DIR . $item['php'] : '';
    if (!$php_path || !file_exists($php_path)) {
        return function () {};
    }
    if (empty($item['css']) && empty($item['js'])) {
        include_once $php_path;
        return function () {};
    }
    $contents = file_get_contents($php_path);
    $use_once = $contents && preg_match('/^\\s*(?:class|function)\\s+/m', $contents);
    return function ($passed_data = array()) use ($php_path, $use_once) {
        $args = $passed_data;
        if ($use_once) {
            include_once $php_path;
        } else {
            include $php_path;
        }
    };
}
`
    : '';

  return `<?php

/**
 * Central Plugin Driver & Asset Loader
 * Handles template resolution, recursive component imports, and Dev/Prod bundle switching.
 */

if (!defined('ABSPATH')) {
    exit;
}
${frontendBlock}`;
}

function tplRouting(prefix) {
  const upper = prefix.toUpperCase();
  return `<?php

/**
 * Custom URL Routing
 * Example starter showing how to register custom rewrite URLs and map them to templates.
 */

if (!defined('ABSPATH')) {
    exit;
}

add_action('init', function () {
    // Example custom route: /example-page/
    // add_rewrite_rule('^example-page/?$', 'index.php?${prefix}_example_page=1', 'top');
});

add_filter('query_vars', function ($vars) {
    $vars[] = '${prefix}_example_page';
    return $vars;
});

function ${prefix}_get_active_route_keys()
{
    $keys = array();
    if ('1' === (string) get_query_var('${prefix}_example_page')) {
        $keys[] = 'homepage';
    }
    return $keys;
}

add_filter('template_include', function ($template) {
    if ('1' === (string) get_query_var('${prefix}_example_page')) {
        $target = ${upper}_PLUGIN_DIR . 'frontend/templates/homepage/homepage.php';
        if (file_exists($target)) {
            return $target;
        }
    }
    return $template;
}, 99);

add_action('wp_enqueue_scripts', function () {
    if (function_exists('${prefix}_is_bundle_mode') && ${prefix}_is_bundle_mode()) {
        return;
    }
    $keys     = ${prefix}_get_active_route_keys();
    $registry = function_exists('${prefix}_get_registry') ? ${prefix}_get_registry() : array();
    foreach ($keys as $key) {
        $item = $registry['templates'][$key] ?? array();
        if (!empty($item['css']) && file_exists(${upper}_PLUGIN_DIR . $item['css'])) {
            wp_enqueue_style('${prefix}-route-' . sanitize_key($key) . '-css', ${upper}_PLUGIN_URL . $item['css'], array('${prefix}-global-site_core'), filemtime(${upper}_PLUGIN_DIR . $item['css']));
        }
        if (!empty($item['js']) && file_exists(${upper}_PLUGIN_DIR . $item['js'])) {
            wp_enqueue_script('${prefix}-route-' . sanitize_key($key) . '-js', ${upper}_PLUGIN_URL . $item['js'], array(), filemtime(${upper}_PLUGIN_DIR . $item['js']), true);
        }
    }
}, 20);
`;
}

function tplReadme(name, slug, prefix) {
  return `# ${name} (\`${slug}\`)

Built with **create-wp-kit** (Modular WordPress Architecture + Node.js Bundler).

---

## Folder & File Guide (A to Z)

| File / Folder | Purpose |
|---|---|
| \`index.php\` | WordPress plugin header, constants, optional activation hooks, and core \`require_once\` calls. |
| \`package.json\` | Defines \`npm run build\` and \`terser\` devDependency. |
| \`plugin.config.json\` | Configures plugin slug, prefix, \`version\`, registry path, \`bundleDir\`, and zip \`excludeDirs\`/\`excludeFiles\`. |
| \`build.js\` | Production bundler: merges & minifies per-page \`1 CSS + 1 JS\`, prunes bundled \`frontend/\` CSS/JS, generates \`manifest.json\`, syncs version, strips PHP comments, injects security \`index.php\`, and builds \`${slug}.zip\`. |
| \`includes/loader.php\` | Core engine: \`${prefix}_import()\`, template loader, and Dev vs Production \`manifest.json\` switcher. |
| \`includes/registry.php\` | Frontend map: \`templates\` (pages), \`globals\` (global CSS/JS & conditional libs), \`items\` (helpers & UI components). |
| \`includes/admin-registry.php\` | Admin map: \`pages\` (WP menu pages), \`globals\`, and \`components\` (\`${prefix}_admin_import()\`). |
| \`includes/routing.php\` | Optional custom URL rewrite rules and route-to-template mapping. |
| \`includes/helpers/common-helper.php\` | Shared PHP helpers and \`WP_DEBUG\`-aware error logger (\`${prefix}_report_error()\`). |
| \`assets/frontend/global.css\` & \`global.js\` | Frontend design tokens (\`:root\`), zero-specificity reset, layout container (\`.${prefix}-inner\`), and global frontend JS. |
| \`assets/admin/global.css\` & \`global.js\` | Admin design tokens (\`:root\`), admin wrapper styles, and global admin JS. |
| \`frontend/frontend-main.php\` | Frontend bootstrap file for global hooks, shortcodes, or storefront filters. |
| \`frontend/templates/\` | Full frontend page templates (each with \`.php\`, \`.css\`, \`.js\`). |
| \`frontend/components/\` | Reusable frontend components imported via \`${prefix}_import('registry/key')\`. |
| \`admin/admin-main.php\` | Admin bootstrap file for global admin hooks, settings registration, or notices. |
| \`admin/templates/\` | Admin dashboard/settings pages. |
| \`admin/components/\` | Reusable admin UI components imported via \`${prefix}_admin_import('key')\`. |

---

## 5 Architecture Rules

1. **Component Imports:** Always load frontend components via \`${prefix}_import('registry/component-key')\` and admin components via \`${prefix}_admin_import('component-key')\`.
2. **Registry Entries:** Register all templates, components, helpers, and global libraries in \`includes/registry.php\` or \`includes/admin-registry.php\`.
3. **Conditional Libraries:** Add \`'bundle' => false, 'condition' => 'desktop' | 'mobile' | 'all'\` in \`registry.php['globals']\` for standalone libraries.
4. **Dynamic PHP Data:** Use \`window.${prefix}Config\` for global URLs/settings and HTML \`data-*\` attributes (or \`${prefix}_localize_asset()\`) for per-component data.
5. **Production Build:** Run \`npm install && npm run build\` to output \`${slug}.zip\`.
`;
}

function tplBuildJs() {
  return `#!/usr/bin/env node
/**
 * Production Build Script (Node.js — React/Next.js-style Bundler for WordPress)
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');

const ROOT_DIR = __dirname;
const CONFIG_PATH = path.join(ROOT_DIR, 'plugin.config.json');

const PHP_STRIP_COMMENTS_SCRIPT = \`
$file = $argv[1];
$code = file_get_contents($file);
$tokens = token_get_all($code);
$out = '';
foreach ($tokens as $tok) {
    if (is_array($tok)) {
        [$id, $text] = $tok;
        if ($id === T_COMMENT || $id === T_DOC_COMMENT) {
            if (substr($text, -2) === "\\\\r\\\\n") {
                $out .= "\\\\r\\\\n";
            } elseif (substr($text, -1) === "\\\\n") {
                $out .= "\\\\n";
            }
            continue;
        }
        if ($id === T_INLINE_HTML) {
            $text = preg_replace('/<!--(?!\\\\[if).*?-->/s', '', $text);
        }
        $out .= $text;
    } else {
        $out .= $tok;
    }
}
$out = preg_replace("/\\\\n{3,}/", "\\\\n\\\\n", $out);
file_put_contents($file, $out);
\`;

function walkFiles(dir, baseDir = dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, baseDir, list);
    else list.push(path.relative(baseDir, full));
  }
  return list;
}

function minifyCss(css) {
  let out = '';
  const n = css.length;
  let i = 0;
  while (i < n) {
    const ch = css[i];
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let j = i + 1;
      while (j < n) {
        if (css[j] === '\\\\') { j += 2; continue; }
        if (css[j] === quote) { j++; break; }
        j++;
      }
      out += css.slice(i, j);
      i = j;
    } else if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
    } else {
      let j = i;
      while (j < n && css[j] !== "'" && css[j] !== '"' && !(css[j] === '/' && css[j + 1] === '*')) j++;
      let chunk = css.slice(i, j).replace(/\\s+/g, ' ').replace(/\\s*([{};,])\\s*/g, '$1').replace(/:\\s+/g, ':').replace(/;}/g, '}');
      out += chunk;
      i = j;
    }
  }
  return out.trim();
}

function rewriteCssUrls(cssText, sourceRelPath, bundleRelDir) {
  const sourceDir = path.posix.dirname(sourceRelPath.replace(/\\\\/g, '/'));
  const bundleDir = bundleRelDir.replace(/^\\/+|\\/+$/g, '');
  return cssText.replace(/url\\(\\s*(['"]?)([^)'"]+)\\1\\s*\\)/gi, (full, quote, rawUrl) => {
    const trimmed = rawUrl.trim();
    if (!trimmed || /^(data:|https?:|\\/\\/|\\/|#)/i.test(trimmed)) return full;
    let suffix = '';
    let pathOnly = trimmed;
    for (const sep of ['?', '#']) {
      const idx = pathOnly.indexOf(sep);
      if (idx !== -1) { suffix = pathOnly.slice(idx) + suffix; pathOnly = pathOnly.slice(0, idx); }
    }
    const resolved = path.posix.normalize(path.posix.join(sourceDir === '.' ? '' : sourceDir, pathOnly));
    return \`url(\${quote}\${path.posix.relative(bundleDir, resolved)}\${suffix}\${quote})\`;
  });
}

function findTerserCommand() {
  const localBin = path.join(ROOT_DIR, 'node_modules', '.bin', process.platform === 'win32' ? 'terser.cmd' : 'terser');
  if (fs.existsSync(localBin)) return { cmd: localBin, prefixArgs: [] };
  const probe = spawnSync('terser', ['--version'], { stdio: 'ignore', shell: process.platform === 'win32' });
  if (probe.status === 0) return { cmd: 'terser', prefixArgs: [] };
  return { cmd: 'npx', prefixArgs: ['--yes', 'terser'] };
}

function minifyJsFile(terserCmd, srcPath, outPath) {
  execFileSync(terserCmd.cmd, [...terserCmd.prefixArgs, srcPath, '--compress', '--mangle', '--output', outPath], {
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
}

function resolveTemplateComponents(fileRel, items, prefix, stageDir, visited = new Set()) {
  if (!fileRel || visited.has(fileRel)) return [];
  const fullPath = path.join(stageDir, fileRel);
  if (!fs.existsSync(fullPath)) return [];
  visited.add(fileRel);
  const content = fs.readFileSync(fullPath, 'utf8');
  const regex = new RegExp(\`\${prefix}_import\\\\s*\\\\(\\\\s*['"](?:registry/)?([a-zA-Z0-9_-]+)['"]\\\\s*\\\\)\`, 'g');
  const ordered = [];
  let m;
  while ((m = regex.exec(content)) !== null) {
    if (!ordered.includes(m[1])) ordered.push(m[1]);
    const subPhp = items[m[1]] && items[m[1]].php ? items[m[1]].php : '';
    if (subPhp) {
      for (const s of resolveTemplateComponents(subPhp, items, prefix, stageDir, visited)) {
        if (!ordered.includes(s)) ordered.push(s);
      }
    }
  }
  return ordered;
}

function main() {
  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const slug = config.slug;
  const stageParent = os.tmpdir();
  const stageDir = path.join(stageParent, slug);
  const outZip = path.join(ROOT_DIR, config.outputZip || \`\${slug}.zip\`);
  const excludeDirs = new Set(config.excludeDirs || []);
  const excludeFiles = new Set(config.excludeFiles || []);
  const bundleDirRel = (config.bundleDir || 'assets/bundles').replace(/^\\/+|\\/+$/g, '');
  const terserCmd = findTerserCommand();

  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.rmSync(outZip, { force: true });

  for (const rel of walkFiles(ROOT_DIR)) {
    const parts = rel.split(/[\\\\/]/);
    const name = parts[parts.length - 1];
    if (parts.some((p) => excludeDirs.has(p) || p.startsWith('._')) || excludeFiles.has(name) || /\\.(zip|log)$/i.test(name)) continue;
    const dst = path.join(stageDir, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(ROOT_DIR, rel), dst);
  }

  let bundleCount = 0;
  const bundledFiles = new Set();
  const manifest = {};
  const bundleDirAbs = path.join(stageDir, bundleDirRel);
  if (config.registryFile && fs.existsSync(path.join(stageDir, config.registryFile))) {
    const phpCode = \`define('ABSPATH', __DIR__ . '/'); require_once '\${config.registryFile}'; echo json_encode(\${config.registryFunction}());\`;
    const registry = JSON.parse(execFileSync('php', ['-r', phpCode], { cwd: stageDir, encoding: 'utf8' }));
    fs.mkdirSync(bundleDirAbs, { recursive: true });

    for (const [tplKey, tplData] of Object.entries(registry.templates || {})) {
      const tplPhp = tplData.php || tplData.path || '';
      if (!tplPhp || !fs.existsSync(path.join(stageDir, tplPhp))) continue;
      const usedKeys = resolveTemplateComponents(tplPhp, registry.items || {}, config.prefix, stageDir);
      if (registry.items && registry.items.header && !usedKeys.includes('header')) usedKeys.unshift('header');

      const cssFiles = [];
      const jsFiles = [];
      for (const g of Object.values(registry.globals || {})) {
        if (!g || typeof g !== 'object' || g.bundle === false) continue;
        if (g.css && !cssFiles.includes(g.css)) cssFiles.push(g.css);
        if (g.js && !jsFiles.includes(g.js)) jsFiles.push(g.js);
      }
      for (const k of usedKeys) {
        const c = (registry.items || {})[k] || {};
        if (c.css && !cssFiles.includes(c.css)) cssFiles.push(c.css);
        if (c.js && !jsFiles.includes(c.js)) jsFiles.push(c.js);
      }
      if (tplData.css && !cssFiles.includes(tplData.css)) cssFiles.push(tplData.css);
      if (tplData.js && !jsFiles.includes(tplData.js)) jsFiles.push(tplData.js);

      const entry = {};
      const hash = crypto.createHash('sha1');
      if (cssFiles.length) {
        const parts = cssFiles.filter((r) => fs.existsSync(path.join(stageDir, r))).map((r) => { bundledFiles.add(r.replace(/\\\\/g, '/')); return rewriteCssUrls(fs.readFileSync(path.join(stageDir, r), 'utf8'), r, bundleDirRel); });
        const minCss = minifyCss(parts.join('\\n'));
        const cssOut = \`\${bundleDirRel}/\${tplKey}.min.css\`;
        fs.writeFileSync(path.join(stageDir, cssOut), minCss, 'utf8');
        hash.update(minCss);
        entry.css = cssOut;
      }
      if (jsFiles.length) {
        const parts = jsFiles.filter((r) => fs.existsSync(path.join(stageDir, r))).map((r) => { bundledFiles.add(r.replace(/\\\\/g, '/')); return fs.readFileSync(path.join(stageDir, r), 'utf8') + ';'; });
        const rawJs = path.join(bundleDirAbs, \`\${tplKey}.raw.js\`);
        const jsOut = \`\${bundleDirRel}/\${tplKey}.min.js\`;
        fs.writeFileSync(rawJs, parts.join('\\n'), 'utf8');
        minifyJsFile(terserCmd, rawJs, path.join(stageDir, jsOut));
        fs.unlinkSync(rawJs);
        hash.update(fs.readFileSync(path.join(stageDir, jsOut)));
        entry.js = jsOut;
      }
      if (Object.keys(entry).length) {
        entry.ver = hash.digest('hex').slice(0, 10);
        manifest[tplKey] = entry;
        bundleCount++;
      }
    }
  }

  // Build Admin bundle (globals -> components -> pages) when admin-registry.php exists
  if (config.adminRegistryFile && fs.existsSync(path.join(stageDir, config.adminRegistryFile))) {
    const admPhp = \`define('ABSPATH', __DIR__ . '/'); define('\${String(config.prefix || '').toUpperCase()}_PLUGIN_DIR', __DIR__ . '/'); define('\${String(config.prefix || '').toUpperCase()}_PLUGIN_URL', ''); function add_action() {} require_once '\${config.adminRegistryFile}'; echo json_encode(\${config.prefix}_get_admin_registry());\`;
    const admReg = JSON.parse(execFileSync('php', ['-r', admPhp], { cwd: stageDir, encoding: 'utf8' }));
    fs.mkdirSync(bundleDirAbs, { recursive: true });
    const admCss = [];
    const admJs = [];
    for (const grp of [admReg.globals || {}, admReg.components || {}, admReg.pages || {}]) {
      for (const item of Object.values(grp)) {
        if (item && item.css && !admCss.includes(item.css)) admCss.push(item.css);
        if (item && item.js && !admJs.includes(item.js)) admJs.push(item.js);
      }
    }
    const admEntry = {};
    const admHash = crypto.createHash('sha1');
    if (admCss.length) {
      const parts = admCss.filter((r) => fs.existsSync(path.join(stageDir, r))).map((r) => { bundledFiles.add(r.replace(/\\\\/g, '/')); return rewriteCssUrls(fs.readFileSync(path.join(stageDir, r), 'utf8'), r, bundleDirRel); });
      const minCss = minifyCss(parts.join('\\n'));
      const cssOut = \`\${bundleDirRel}/admin.min.css\`;
      fs.writeFileSync(path.join(stageDir, cssOut), minCss, 'utf8');
      admHash.update(minCss);
      admEntry.css = cssOut;
    }
    if (admJs.length) {
      const parts = admJs.filter((r) => fs.existsSync(path.join(stageDir, r))).map((r) => { bundledFiles.add(r.replace(/\\\\/g, '/')); return fs.readFileSync(path.join(stageDir, r), 'utf8') + ';'; });
      const rawJs = path.join(bundleDirAbs, 'admin.raw.js');
      const jsOut = \`\${bundleDirRel}/admin.min.js\`;
      fs.writeFileSync(rawJs, parts.join('\\n'), 'utf8');
      minifyJsFile(terserCmd, rawJs, path.join(stageDir, jsOut));
      fs.unlinkSync(rawJs);
      admHash.update(fs.readFileSync(path.join(stageDir, jsOut)));
      admEntry.js = jsOut;
    }
    if (Object.keys(admEntry).length) {
      admEntry.ver = admHash.digest('hex').slice(0, 10);
      manifest.admin = admEntry;
      bundleCount++;
    }
  }

  if (Object.keys(manifest).length) {
    fs.writeFileSync(path.join(bundleDirAbs, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  }

  // Prune bundled frontend & admin CSS/JS from staged zip
  for (const relFile of bundledFiles) {
    if (relFile.startsWith('frontend/') || relFile.startsWith('admin/')) {
      const target = path.join(stageDir, relFile);
      if (fs.existsSync(target)) fs.rmSync(target, { force: true });
    }
  }

  let phpCount = 0; let cssCount = 0; let jsCount = 0;
  for (const rel of walkFiles(stageDir)) {
    const relPosix = rel.replace(/\\\\/g, '/');
    if (relPosix.startsWith(\`\${bundleDirRel}/\`)) continue;
    const full = path.join(stageDir, rel);
    if (relPosix.endsWith('.php')) {
      if (relPosix !== 'index.php') { execFileSync('php', ['-r', PHP_STRIP_COMMENTS_SCRIPT, full], { stdio: 'pipe' }); phpCount++; }
      execFileSync('php', ['-l', full], { stdio: 'pipe' });
    } else if (relPosix.endsWith('.css') && !relPosix.endsWith('.min.css')) {
      fs.writeFileSync(full, minifyCss(fs.readFileSync(full, 'utf8')), 'utf8');
      cssCount++;
    } else if (relPosix.endsWith('.js') && !relPosix.endsWith('.min.js')) {
      minifyJsFile(terserCmd, full, full);
      jsCount++;
    }
  }

  // Sync version from plugin.config.json into staged index.php
  const stagedIndex = path.join(stageDir, 'index.php');
  if (config.version && fs.existsSync(stagedIndex)) {
    let idxContent = fs.readFileSync(stagedIndex, 'utf8');
    const upperPrefix = String(config.prefix || '').toUpperCase();
    idxContent = idxContent.replace(/^(\\s*\\*\\s*Version:\\s*).*$/m, \`$1\${config.version}\`);
    if (upperPrefix) {
      idxContent = idxContent.replace(
        new RegExp(\`(define\\\\s*\\\\(\\\\s*['"]\${upperPrefix}_VERSION['"]\\\\s*,\\\\s*['"])[^'"]*(['"]\\\\s*\\\\))\`),
        \`$1\${config.version}$2\`
      );
    }
    fs.writeFileSync(stagedIndex, idxContent, 'utf8');
    execFileSync('php', ['-l', stagedIndex], { stdio: 'pipe' });
  }

  // Inject security index.php into every staged directory for the production zip
  const silencePhp = "<?php\\n// Silence is golden.\\n";
  (function injectSilence(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const sub = path.join(dir, entry.name);
      const idx = path.join(sub, 'index.php');
      if (!fs.existsSync(idx)) fs.writeFileSync(idx, silencePhp, 'utf8');
      injectSilence(sub);
    }
  })(stageDir);

  execFileSync('zip', ['-r', '-9', outZip, slug], { cwd: stageParent, stdio: 'ignore' });
  fs.rmSync(stageDir, { recursive: true, force: true });
  console.log(\`Built \${outZip} (\${(fs.statSync(outZip).size / (1024 * 1024)).toFixed(2)} MB) | Template Bundles: \${bundleCount} | PHP: \${phpCount} | CSS: \${cssCount} | JS: \${jsCount}\`);
}

main();
`;
}

function addAdminModule(targetDir) {
  const cfgPath = path.join(targetDir, 'plugin.config.json');
  if (!fs.existsSync(cfgPath)) {
    console.error(`Error: plugin.config.json not found in ${targetDir}`);
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  if (cfg.hasAdmin) {
    console.log('Admin support is already enabled in this plugin.');
    return;
  }
  const { prefix, name, slug } = cfg;
  const upper = prefix.toUpperCase();
  writeText(path.join(targetDir, 'includes/admin-registry.php'), tplAdminRegistry(prefix, name, slug));
  writeText(path.join(targetDir, 'assets/admin/global.css'), tplAdminGlobalCss(prefix));
  writeText(path.join(targetDir, 'assets/admin/global.js'), `(function () { 'use strict'; })();\n`);
  writeText(path.join(targetDir, 'admin/admin-main.php'), `<?php\nif (!defined('ABSPATH')) {\n    exit;\n}\n// Global admin hooks, notices, or settings registration.\n`);
  writeText(path.join(targetDir, 'admin/components/card/card.php'), `<?php if (!defined('ABSPATH')) exit; $title = $args['title'] ?? 'Card Title'; $body = $args['body'] ?? ''; ?>\n<div class="${prefix}-adm-card"><h3><?php echo esc_html($title); ?></h3><p><?php echo esc_html($body); ?></p></div>\n`);
  writeText(path.join(targetDir, 'admin/components/card/card.css'), `.${prefix}-adm-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1.25rem; margin-top: 1rem; }\n`);
  writeText(path.join(targetDir, 'admin/components/card/card.js'), `(function () { 'use strict'; })();\n`);
  writeText(path.join(targetDir, 'admin/templates/dashboard/dashboard.php'), `<?php if (!defined('ABSPATH')) exit; $Card = ${prefix}_admin_import('card'); ?>\n<div class="wrap ${prefix}-admin-wrap"><h1>${name} Dashboard</h1><?php $Card(array('title' => 'Overview', 'body' => 'Admin module ready.')); ?></div>\n`);
  writeText(path.join(targetDir, 'admin/templates/dashboard/dashboard.css'), `.${prefix}-admin-wrap { padding: 1.5rem; }\n`);
  writeText(path.join(targetDir, 'admin/templates/dashboard/dashboard.js'), `(function () { 'use strict'; })();\n`);

  const idxPath = path.join(targetDir, 'index.php');
  if (fs.existsSync(idxPath)) {
    let idx = fs.readFileSync(idxPath, 'utf8');
    const req = `require_once ${upper}_PLUGIN_DIR . 'includes/admin-registry.php';`;
    const mainReq = `require_once ${upper}_PLUGIN_DIR . 'admin/admin-main.php';`;
    if (!idx.includes(req)) {
      idx = idx.replace(`require_once ${upper}_PLUGIN_DIR . 'includes/loader.php';`, `${req}\nrequire_once ${upper}_PLUGIN_DIR . 'includes/loader.php';`);
    }
    if (!idx.includes(mainReq)) {
      idx = `${idx.trimEnd()}\n${mainReq}\n`;
    }
    fs.writeFileSync(idxPath, idx, 'utf8');
  }
  cfg.hasAdmin = true;
  cfg.adminRegistryFile = 'includes/admin-registry.php';
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  console.log(`Added Admin module cleanly to ${targetDir}`);
}

async function createNewPlugin() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const lineIt = rl[Symbol.asyncIterator]();
  const ask = async (q, def = '') => {
    process.stdout.write(def ? `${q} [${def}]: ` : `${q}: `);
    const { value, done } = await lineIt.next();
    if (done) return def;
    const ans = String(value || '').trim();
    return ans || def;
  };

  console.log('\n=== create-wp-kit (WordPress Modular Plugin Generator) ===');
  const name = await ask('1. Plugin Name (e.g. MyStore Ecom)', 'MyStore Ecom');
  const slug = slugify(await ask('2. Plugin Slug / Folder', slugify(name)));
  const prefix = cleanPrefix(await ask('3. Unique Prefix', cleanPrefix(slug.split('-')[0])));
  console.log('4. Plugin Mode:\n   1) Frontend Only\n   2) Admin Only\n   3) Both (Frontend + Admin)');
  const mode = await ask('   Choose', '3');
  const hasFrontend = mode === '1' || mode === '3';
  const hasAdmin = mode === '2' || mode === '3';
  const hasRouting = hasFrontend ? (await ask('5. Include Custom URL Routing (y/n)', 'n')).toLowerCase() === 'y' : false;
  const author = await ask('6. Author Name', 'Art Tech Fuzion');
  const version = await ask('7. Initial Version', '1.0.0');
  const parentDir = path.resolve(await ask('8. Parent Directory', '.'));
  rl.close();

  const targetDir = path.join(parentDir, slug);
  if (fs.existsSync(targetDir)) {
    console.error(`Error: Directory already exists: ${targetDir}`);
    process.exit(1);
  }
  fs.mkdirSync(targetDir, { recursive: true });

  const config = {
    name,
    slug,
    prefix,
    version,
    hasFrontend,
    hasAdmin,
    registryFile: hasFrontend ? 'includes/registry.php' : '',
    registryFunction: hasFrontend ? `${prefix}_get_registry` : '',
    adminRegistryFile: hasAdmin ? 'includes/admin-registry.php' : '',
    bundleDir: 'assets/bundles',
    excludeDirs: ['.git', '.agents', '.vscode', '.idea', 'uploads', 'node_modules', 'vendor'],
    excludeFiles: ['.DS_Store', 'plugin.config.json', 'package.json', 'package-lock.json', 'build.js', 'README.md'],
    outputZip: `${slug}.zip`,
  };

  writeText(path.join(targetDir, 'package.json'), tplPackageJson(slug, version, author));
  writeText(path.join(targetDir, 'plugin.config.json'), JSON.stringify(config, null, 2) + '\n');
  writeText(path.join(targetDir, '.gitignore'), GITIGNORE_TPL);
  writeText(path.join(targetDir, 'README.md'), tplReadme(name, slug, prefix));
  writeText(path.join(targetDir, 'build.js'), tplBuildJs());
  writeText(path.join(targetDir, 'index.php'), tplRootIndex(name, slug, prefix, version, author, hasFrontend, hasAdmin, hasRouting));
  writeText(path.join(targetDir, 'includes/loader.php'), tplLoader(prefix, hasFrontend, hasRouting));
  writeText(path.join(targetDir, 'includes/helpers/common-helper.php'), tplCommonHelper(prefix, name));

  if (hasFrontend) {
    writeText(path.join(targetDir, 'includes/registry.php'), tplRegistry(prefix));
    if (hasRouting) writeText(path.join(targetDir, 'includes/routing.php'), tplRouting(prefix));
    writeText(path.join(targetDir, 'frontend/frontend-main.php'), `<?php\nif (!defined('ABSPATH')) {\n    exit;\n}\n// Global frontend hooks, shortcodes, or shared filters.\n`);
    writeText(path.join(targetDir, 'assets/frontend/global.css'), tplFrontendGlobalCss(prefix));
    writeText(path.join(targetDir, 'assets/frontend/global.js'), `(function () { 'use strict'; })();\n`);
    writeText(path.join(targetDir, 'frontend/components/header/header.php'), `<?php if (!defined('ABSPATH')) exit; ?>\n<header class="${prefix}-header"><div class="${prefix}-inner">${name}</div></header>\n`);
    writeText(path.join(targetDir, 'frontend/components/header/header.css'), `.${prefix}-header { width: 100%; padding: 1.4rem 0; }\n`);
    writeText(path.join(targetDir, 'frontend/components/header/header.js'), `(function () { 'use strict'; })();\n`);
    writeText(path.join(targetDir, 'frontend/templates/homepage/homepage.php'), `<?php if (!defined('ABSPATH')) exit; $Header = ${prefix}_import('registry/header'); ?>\n<!DOCTYPE html><html <?php language_attributes(); ?>><head><meta charset="<?php bloginfo('charset'); ?>"><meta name="viewport" content="width=device-width, initial-scale=1.0"><?php wp_head(); ?></head><body <?php body_class('${prefix}-body'); ?>><?php $Header(); ?><main class="${prefix}-main-content"><div class="${prefix}-wrapper"></div></main><?php wp_footer(); ?></body></html>\n`);
    writeText(path.join(targetDir, 'frontend/templates/homepage/homepage.css'), `.${prefix}-main { min-height: 60vh; }\n`);
    writeText(path.join(targetDir, 'frontend/templates/homepage/homepage.js'), `(function () { 'use strict'; })();\n`);
  }

  if (hasAdmin) {
    writeText(path.join(targetDir, 'includes/admin-registry.php'), tplAdminRegistry(prefix, name, slug));
    writeText(path.join(targetDir, 'assets/admin/global.css'), tplAdminGlobalCss(prefix));
    writeText(path.join(targetDir, 'assets/admin/global.js'), `(function () { 'use strict'; })();\n`);
    writeText(path.join(targetDir, 'admin/admin-main.php'), `<?php\nif (!defined('ABSPATH')) {\n    exit;\n}\n// Global admin hooks, notices, or settings registration.\n`);
    writeText(path.join(targetDir, 'admin/components/card/card.php'), `<?php if (!defined('ABSPATH')) exit; $title = $args['title'] ?? 'Card Title'; $body = $args['body'] ?? ''; ?>\n<div class="${prefix}-adm-card"><h3><?php echo esc_html($title); ?></h3><p><?php echo esc_html($body); ?></p></div>\n`);
    writeText(path.join(targetDir, 'admin/components/card/card.css'), `.${prefix}-adm-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1.25rem; margin-top: 1rem; }\n`);
    writeText(path.join(targetDir, 'admin/components/card/card.js'), `(function () { 'use strict'; })();\n`);
    writeText(path.join(targetDir, 'admin/templates/dashboard/dashboard.php'), `<?php if (!defined('ABSPATH')) exit; $Card = ${prefix}_admin_import('card'); ?>\n<div class="wrap ${prefix}-admin-wrap"><h1>${name} Dashboard</h1><?php $Card(array('title' => 'Overview', 'body' => 'Admin module ready.')); ?></div>\n`);
    writeText(path.join(targetDir, 'admin/templates/dashboard/dashboard.css'), `.${prefix}-admin-wrap { padding: 1.5rem; }\n`);
    writeText(path.join(targetDir, 'admin/templates/dashboard/dashboard.js'), `(function () { 'use strict'; })();\n`);
  }

  console.log(`\nCreated modular WordPress plugin at: ${targetDir}`);
  console.log(`Run \`cd ${targetDir} && npm install && npm run build\` to build ${slug}.zip!\n`);
}

const args = process.argv.slice(2);
if (args[0] === '--add-admin' && args[1]) {
  addAdminModule(path.resolve(args[1]));
} else {
  createNewPlugin();
}
