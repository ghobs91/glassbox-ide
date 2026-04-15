# Glassbox — Extension Marketplace

## Overview

Glassbox uses [Open VSX](https://open-vsx.org) as its default extension registry
instead of the proprietary Microsoft Visual Studio Code Marketplace.

This is a deliberate architectural decision. The VS Code Marketplace Terms of Use
restrict access to Microsoft-branded products. Since Glassbox is an independent
fork (like Cursor, Windsurf, VSCodium), it cannot legally use the Microsoft
marketplace.

Open VSX is the open-source, vendor-neutral alternative operated by the
Eclipse Foundation.

---

## Configuration

### Default Registry (product.json)

```json
{
  "extensionsGallery": {
    "serviceUrl": "https://open-vsx.org/vscode/gallery",
    "itemUrl": "https://open-vsx.org/vscode/item",
    "resourceUrlTemplate": "https://open-vsx.org/vscode/unpkg/{publisher}/{name}/{version}/{path}",
    "controlUrl": "",
    "nlsBaseUrl": "",
    "publisherUrl": ""
  }
}
```

### Adding Additional Registries

Users can configure additional extension registries in Glassbox settings:

```json
{
  "glassbox.extensions.additionalRegistries": [
    {
      "name": "Company Internal",
      "serviceUrl": "https://registry.internal.example.com/vscode/gallery",
      "itemUrl": "https://registry.internal.example.com/vscode/item"
    }
  ]
}
```

Private Open VSX instances can be deployed for organizations that need to
host proprietary extensions.

---

## Extension Availability

### Available on Open VSX (popular extensions)

The following widely-used extensions are available on Open VSX:

| Extension | Publisher | Available |
|---|---|---|
| ESLint | dbaeumer | Yes |
| Prettier | esbenp | Yes |
| GitLens | eamodio | Yes |
| Docker | ms-azuretools | Yes |
| Go | golang | Yes |
| Rust Analyzer | rust-lang | Yes |
| Python | ms-python | Yes |
| Java Extension Pack | vscjava | Yes |
| C/C++ | (open-source alternative) | Yes |
| YAML | redhat | Yes |
| XML | redhat | Yes |
| Markdown All in One | yzhang | Yes |
| Thunder Client | thunderclient | Yes |
| Vim | vscodevim | Yes |
| Material Icon Theme | pkief | Yes |
| One Dark Pro | zhuangtongfa | Yes |
| Error Lens | usernamehw | Yes |
| TODO Highlight | wayou | Yes |
| Path Intellisense | christian-kohler | Yes |

### NOT Available on Open VSX (proprietary / restricted)

| Extension | Reason | Alternative |
|---|---|---|
| GitHub Copilot | Microsoft proprietary | Glassbox AI layer (built-in) |
| GitHub Copilot Chat | Microsoft proprietary | Glassbox AI layer (built-in) |
| C# Dev Kit | Microsoft proprietary | Open-source C# extension |
| Pylance | Microsoft proprietary | Pyright (open-source, same engine) |
| Remote - SSH | Microsoft proprietary | Open Remote SSH |
| Remote - Containers | Microsoft proprietary | Dev Containers OSS |
| Live Share | Microsoft proprietary | No direct equivalent |
| IntelliCode | Microsoft proprietary | Glassbox AI layer |

### Handling Missing Extensions

If a user searches for an extension not available on Open VSX:

1. Show a clear message: "This extension is not available on Open VSX."
2. If a known alternative exists, suggest it.
3. Provide a link to the extension's source repository if open-source,
   so the user can request Open VSX publication.
4. Offer to install from `.vsix` file if the user has one.

---

## Installing Extensions from VSIX

Users can sideload extensions by:

1. **Command palette:** "Extensions: Install from VSIX..."
2. **CLI:** `glassbox --install-extension path/to/extension.vsix`

This bypasses the registry entirely and works for any compatible extension.

---

## For Extension Authors

Extension authors who want their extension available in Glassbox should:

1. Publish to Open VSX: https://open-vsx.org
2. Open VSX supports the same `vsce` packaging tool
3. Automated publishing via `ovsx` CLI or GitHub Actions

Most extensions that work in VS Code will work in Glassbox without modification,
as long as they use only the public `vscode` extension API.

---

## Future: Glassbox Extension API Extensions

In future phases, Glassbox may provide additional extension API surface for:

- Registering custom security scan providers
- Registering custom spec templates
- Integrating with the agent task queue
- Adding system map overlays

These will be documented as `glassbox.*` API contributions and will be
additive to the standard VS Code extension API — never replacing it.
