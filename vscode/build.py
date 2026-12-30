"""Build a deterministic, dependency-free VSIX for manual installation."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json
root = Path(__file__).resolve().parent
meta = json.loads((root/'package.json').read_text())
manifest = f'''<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
<Metadata>
<Identity Language="en-US" Id="{meta['name']}" Version="{meta['version']}" Publisher="{meta['publisher']}"/>
<DisplayName>{meta['displayName']}</DisplayName><Description>{meta['description']}</Description>
<Categories>Other</Categories>
<Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="{meta['engines']['vscode']}"/></Properties>
</Metadata>
<Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
<Dependencies/>
<Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/></Assets>
</PackageManifest>'''
types = '''<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="json" ContentType="application/json"/>
<Default Extension="js" ContentType="application/javascript"/>
<Default Extension="vsixmanifest" ContentType="text/xml"/>
</Types>'''
with ZipFile(root.parent/'frontend/public/devintel.vsix','w') as z:
    for path,body in [('extension.vsixmanifest',manifest),('[Content_Types].xml',types),
                      ('extension/package.json',(root/'package.json').read_text()),
                      ('extension/extension.js',(root/'extension.js').read_text())]:
        z.writestr(ZipInfo(path),body,compress_type=ZIP_DEFLATED)
