"""Build a source archive without user files, local settings, or binary build caches."""
from pathlib import Path
import hashlib
import json
import zipfile

root=Path(__file__).resolve().parent.parent
version=json.loads((root/'package.json').read_text(encoding='utf-8'))['version']
dest=root/f'release/OSPDF-Source-{version}.zip'
excluded={'node_modules','dist','build','storage','runtime','__pycache__','test-artifacts','tessdata','release','.git','.agents','.cache'}
extensions={'.log','.db','.db-journal','.pyc','.tsbuildinfo','.spec','.bak','.tmp','.pem','.key','.pfx','.p12'}
top=['package.json','pnpm-lock.yaml','pnpm-workspace.yaml','tsconfig.base.json','README.md','WINDOWS.md','LICENSE','THIRD_PARTY_NOTICES.md','.gitignore']
with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED) as archive:
    for name in top:
        source=root/name
        if source.exists(): archive.write(source,name)
    for folder in ('apps','packages','desktop','docs'):
        for source in (root/folder).rglob('*'):
            relative=source.relative_to(root)
            if set(relative.parts)&excluded or any(part.startswith('.env') for part in relative.parts): continue
            if source.is_file() and source.suffix not in extensions: archive.write(source,str(relative))
print(dest)
lines=[]
for source in sorted((root/'release').glob('*')):
    if source.is_file() and source.suffix in ('.exe','.zip','.gz'):
        with source.open('rb') as content:
            digest=hashlib.file_digest(content,'sha256').hexdigest()
        lines.append(f'{digest}  {source.name}')
(root/'release/SHA256SUMS.txt').write_text('\n'.join(lines)+'\n',encoding='utf-8')
